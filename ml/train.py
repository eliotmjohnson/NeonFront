#!/usr/bin/env python3
"""Train the neural Trained-bot model from your recorded matches (imitation learning / behaviour cloning).

    ml/.venv/bin/python ml/train.py                  # matches the dev helper saved in ml/data/, plus nothing else
    ml/.venv/bin/python ml/train.py export.json      # an export from Settings > Export training (more can be given)
    ml/.venv/bin/python ml/train.py --force          # replace the current model even if the new one looks worse

ml/serve.py runs this by itself after enough new play. With no arguments and no ml/data/, it falls back to the newest
~/Downloads/neonfront-training*.json. Writes ml/neonfront-model.json; `python3 build.py` builds it into index.html.

How a run goes:
  1. Hold out the newest matches the current model has never seen, and train on the rest. That gives an honest
     "does it predict you in a match it hasn't seen" score.
  2. Keep-if-better: if the current model predicts those held-out matches clearly better (by more than --margin), the
     new one is set aside as neonfront-model.candidate.json and nothing changes.
  3. Otherwise retrain on everything, including the newest matches, for the same number of rounds, and save that.

The network (mirrored by hand in src/07n_neural.js; keep the two in step):
    normalise -> visible-enemy encoder (shared Linear+ReLU per enemy, max-pooled) -> concat with everything else
    -> Linear+ReLU -> GRU memory -> one softmax head per action group.
"""
import argparse, base64, glob, json, math, os, sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

VERSION = 2                               # must match NN_VERSION in src/07n_neural.js
SELF, K, ENT = 14, 3, 8                   # must match NN_SELF / NN_K / NN_ENT in src/07n_neural.js
USED = ['move', 'sprint', 'stance', 'ads', 'fire', 'nade', 'jump', 'slide']   # heads the game uses (decide whether a new model is better)
OWN = list(range(2, 9)) + [76, 77, 78]      # your own stance / ADS / sprint / velocity, and trigger (burst time, since last shot) / sliding
HERE = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- data
def decode_match(m, D, heads, scale):
    n = m['n']
    obs = np.frombuffer(base64.b64decode(m['obs']), dtype='<i2').reshape(n, D).astype(np.float32) / scale
    act = np.frombuffer(base64.b64decode(m['act']), dtype=np.uint8).reshape(n, len(heads)).astype(np.int64)
    ep = np.frombuffer(base64.b64decode(m['ep']), dtype=np.uint8)
    return dict(id=m['id'], date=m['date'], map=m['map'], mode=m['mode'], obs=obs, act=act, ep=ep)


def load_data_dir(d):
    """Matches saved by ml/serve.py: one file per match in <d>/matches/."""
    heads, D, out = None, None, []
    for f in sorted(glob.glob(os.path.join(d, 'matches', '*.json'))):
        j = json.load(open(f))
        if j.get('format') != 'neonfront-match' or j.get('v') != VERSION: print(f'skipping {os.path.basename(f)}: older recording format'); continue
        heads, D = j['heads'], j['obsDim']
        out.append(decode_match(j['match'], D, heads, j['obsScale']))
    return heads, D, out


def load_export(path):
    j = json.load(open(path))
    if j.get('format') != 'neonfront-recordings' or j.get('v') != VERSION:
        sys.exit(f'{path}: not a NEON FRONT recordings export for this version (re-export from the game).')
    heads, D, scale = j['heads'], j['obsDim'], j['obsScale']
    matches = [decode_match(m, D, heads, scale) for m in j['matches']]
    matches.sort(key=lambda m: m['date'])
    return heads, D, matches


def episodes(m, lo=0, hi=None):
    """Split a match's frames [lo, hi) into lives (an episode starts at each ep flag). Each carries the match's weight."""
    hi = len(m['obs']) if hi is None else hi
    starts = [i for i in range(lo, hi) if m['ep'][i] or i == lo]
    return [(m['obs'][a:b], m['act'][a:b], m.get('w', 1.0)) for a, b in zip(starts, starts[1:] + [hi]) if b - a >= 4]


def recency_weights(matches, half_life, floor=0.2):
    """Newer play counts more, so the model follows how you play now. A match's weight halves for every `half_life`
    minutes of play recorded after it (play time, not calendar days: a break doesn't age your matches), never below
    `floor`, so old habits fade but aren't forgotten. half_life 0 = all matches count the same."""
    after = 0.0
    for m in sorted(matches, key=lambda m: m['date'], reverse=True):
        m['w'] = 1.0 if half_life <= 0 else max(floor, 0.5 ** (after / half_life))
        after += len(m['obs']) / 600


def windows(eps, L=64, stride=32, burn=16):
    """Cut episodes into training windows. The net starts each window with empty memory; frames before `burn` are
    only used to warm the memory up, unless the window starts at the start of a life (like a bot after spawning)."""
    O, A, M, W = [], [], [], []
    for obs, act, w in eps:
        n = len(obs)
        for s in range(0, max(1, n - burn), stride):
            e = min(n, s + L); o = np.zeros((L, obs.shape[1]), np.float32); a = np.zeros((L, act.shape[1]), np.int64); mk = np.zeros(L, np.float32)
            o[:e - s] = obs[s:e]; a[:e - s] = act[s:e]; mk[:e - s] = 1
            if s > 0: mk[:burn] = 0
            if mk.sum() > 0: O.append(o); A.append(a); M.append(mk); W.append(w)
            if e == n: break
    return torch.tensor(np.array(O)), torch.tensor(np.array(A)), torch.tensor(np.array(M)), torch.tensor(W, dtype=torch.float32)


# ---------------------------------------------------------------- model
class NeonNet(nn.Module):
    def __init__(self, D, heads, enc=32, mlp=128, hidden=64):
        super().__init__()
        self.D, self.enc_n, self.mlp_n, self.hidden, self.heads_spec = D, enc, mlp, hidden, dict(heads)
        self.rest = [k for k in range(D) if k < SELF or k >= SELF + K * ENT]
        self.register_buffer('mean', torch.zeros(D)); self.register_buffer('std', torch.ones(D))
        self.enc = nn.Linear(ENT, enc)
        self.fc = nn.Linear(enc + len(self.rest), mlp)
        self.gru = nn.GRU(mlp, hidden, batch_first=True)
        self.head = nn.ModuleDict({k: nn.Linear(hidden, c) for k, c in heads.items()})

    def forward(self, raw, h0=None):
        x = ((raw - self.mean) / self.std).clamp(-6, 6)
        B, T, _ = raw.shape
        slots = x[:, :, SELF:SELF + K * ENT].reshape(B, T, K, ENT)
        present = (raw[:, :, SELF:SELF + K * ENT].reshape(B, T, K, ENT)[..., 0] > 0.5).float().unsqueeze(-1)
        pooled = (F.relu(self.enc(slots)) * present).amax(dim=2)          # relu >= 0, so absent slots (0) never win
        z = F.relu(self.fc(torch.cat([pooled, x[:, :, self.rest]], -1)))
        h, hn = self.gru(z, h0)
        return {k: m(h) for k, m in self.head.items()}, hn


def losses(model, O, A, M, heads):
    out, _ = model(O)
    per = {}
    for i, k in enumerate(heads):
        ce = F.cross_entropy(out[k].reshape(-1, heads[k]), A[:, :, i].reshape(-1), reduction='none')
        per[k] = (ce * M.reshape(-1)).sum() / M.sum().clamp(min=1)
    return per, out


@torch.no_grad()
def evaluate(model, O, A, M, heads, prior):
    model.eval(); per, out = losses(model, O, A, M, heads); model.train()
    res, m = {}, M.reshape(-1) > 0
    for i, k in enumerate(heads):
        y = A[:, :, i].reshape(-1)[m]; pred = out[k].reshape(-1, heads[k])[m].argmax(-1)
        p = prior[k]; base = (y == int(np.argmax(p))).float().mean().item() if len(y) else 0
        base_nll = float(-np.log(np.maximum(p[y.cpu().numpy()], 1e-6)).mean()) if len(y) else 0
        res[k] = dict(acc=round((pred == y).float().mean().item(), 4), base=round(base, 4), nll=round(per[k].item(), 4), baseNll=round(base_nll, 4))
    return res


# ---------------------------------------------------------------- model file (read by src/07n_neural.js)
def b64f(t): return base64.b64encode(t.detach().cpu().float().contiguous().numpy().astype('<f4').tobytes()).decode()


def export(model, meta, ood):
    sd = model.state_dict(); w = {}
    for k, v in sd.items():
        if k in ('mean', 'std'): continue
        name = k.replace('_l0', '')
        w[name] = dict(shape=list(v.shape), data=b64f(v))
    return dict(format='neonfront-nn', v=VERSION, obsDim=model.D, enc=model.enc_n, mlp=model.mlp_n, hidden=model.hidden, heads=model.heads_spec,
                mean=[round(float(x), 6) for x in model.mean], std=[round(float(x), 6) for x in model.std], oodThresh=ood, weights=w, meta=meta)


def import_model(j):
    model = NeonNet(j['obsDim'], j['heads'], j['enc'], j['mlp'], j['hidden'])
    sd = {}
    for k, v in j['weights'].items():
        key = k.replace('gru.weight_ih', 'gru.weight_ih_l0').replace('gru.weight_hh', 'gru.weight_hh_l0').replace('gru.bias_ih', 'gru.bias_ih_l0').replace('gru.bias_hh', 'gru.bias_hh_l0')
        sd[key] = torch.tensor(np.frombuffer(base64.b64decode(v['data']), dtype='<f4').copy()).reshape(v['shape'])
    sd['mean'] = torch.tensor(j['mean']); sd['std'] = torch.tensor(j['std'])
    model.load_state_dict(sd); return model


# ---------------------------------------------------------------- main
def stats_of(eps, D, heads):
    allobs = np.concatenate([e[0] for e in eps]); allact = np.concatenate([e[1] for e in eps])
    mean = allobs.mean(0); std = np.maximum(allobs.std(0), 0.05)
    prior = {k: np.bincount(allact[:, i], minlength=c).astype(np.float64) + 1 for i, (k, c) in enumerate(heads.items())}
    prior = {k: v / v.sum() for k, v in prior.items()}
    rest = [k for k in range(D) if k < SELF or k >= SELF + K * ENT]
    zs = np.abs((allobs[:, rest] - mean[rest]) / std[rest]).clip(0, 6).mean(1)
    return dict(mean=mean, std=std, prior=prior, ood=float(np.percentile(zs, 99.5) * 1.1))


def score(res): return sum(res[k]['nll'] for k in USED)


def fit(a, dev, D, heads, st, tr, va=None, epochs=None, log=True):
    """Train one model. With held-out data `va`, keeps the round that predicted it best and returns that round."""
    torch.manual_seed(a.seed)
    Otr, Atr, Mtr, Wtr = (t.to(dev) for t in windows(tr))
    if va is not None: Ova, Ava, Mva, _ = (t.to(dev) for t in windows(va))
    even = bool((Wtr == Wtr[0]).all())
    model = NeonNet(D, heads, hidden=a.hidden)
    model.mean.copy_(torch.tensor(st['mean'])); model.std.copy_(torch.tensor(st['std']))
    # Start each head from your overall action mix, so an untrained head already guesses your proportions.
    with torch.no_grad():
        for k, m in model.head.items(): m.weight.mul_(0.1); m.bias.copy_(torch.tensor(np.log(st['prior'][k]), dtype=torch.float32))
    model.to(dev)
    opt = torch.optim.Adam(model.parameters(), lr=a.lr, weight_decay=1e-4)
    best, best_state, best_ep, bs = 1e9, None, (epochs or a.epochs) - 1, 64
    for ep in range(epochs or a.epochs):
        # Each round draws as many windows as there are, newer matches more often (recency weights); all equal = a shuffle.
        perm = torch.randperm(len(Otr), device=dev) if even else torch.multinomial(Wtr, len(Otr), replacement=True)
        for s in range(0, len(Otr), bs):
            idx = perm[s:s + bs]; O = Otr[idx]
            if a.own_noise > 0:
                # "Copycat" guard: on some frames, swap in your own stance / ADS / sprint / velocity from another moment.
                # Those inputs predict the next frame almost perfectly (you keep doing what you were doing), so without
                # this the net learns momentum instead of reacting to the situation, and a bot drifts off on its own habits.
                B, T, _ = O.shape; O = O.clone()
                swap = torch.rand(B, T, device=dev) < a.own_noise
                src = O.reshape(B * T, -1)[torch.randint(0, B * T, (B, T), device=dev)][..., OWN]
                O[..., OWN] = torch.where(swap.unsqueeze(-1), src, O[..., OWN])
            per, _ = losses(model, O, Atr[idx], Mtr[idx], heads)
            loss = sum(per.values()); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step()
        if va is not None:
            res = evaluate(model, Ova, Ava, Mva, heads, st['prior']); sc = score(res)
            if sc < best: best, best_ep, best_state = sc, ep, {k: v.detach().clone() for k, v in model.state_dict().items()}
            if log and (ep % 5 == 0 or ep == (epochs or a.epochs) - 1):
                print(f'round {ep + 1:3d}  held-out loss {sc:.3f}  ' + '  '.join(f"{k} {res[k]['acc'] * 100:.0f}%" for k in USED))
    if best_state: model.load_state_dict(best_state)
    return model.cpu(), best_ep


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('exports', nargs='*', help='recording exports from the game (Settings > Export training)')
    ap.add_argument('--data', default=os.path.join(HERE, 'data'), help='folder of matches saved by ml/serve.py')
    ap.add_argument('--out', default=os.path.join(HERE, 'neonfront-model.json'))
    ap.add_argument('--epochs', type=int, default=40, help='most training rounds to try')
    ap.add_argument('--hidden', type=int, default=64, help='GRU memory size (the plan allows up to ~128 once there are many hours of data)')
    ap.add_argument('--lr', type=float, default=2e-3)
    ap.add_argument('--device', default='auto', help='auto (Mac GPU via MPS when available), mps or cpu')
    ap.add_argument('--margin', type=float, default=0.02, help='new model may be this much worse (2%%) on held-out play and still replace the old one')
    ap.add_argument('--force', action='store_true', help='replace the existing model even if the new one looks worse')
    ap.add_argument('--seed', type=int, default=0)
    ap.add_argument('--half-life', type=float, default=300, help='minutes of play after which a match counts half as much (0 = all equal)')
    ap.add_argument('--own-noise', type=float, default=0.3, help='share of frames whose own-state inputs are scrambled (copycat guard)')
    a = ap.parse_args()
    np.random.seed(a.seed)

    heads, D, matches, sources = None, None, [], []
    if os.path.isdir(os.path.join(a.data, 'matches')):
        h, d, ms = load_data_dir(a.data)
        if ms: heads, D, matches = h, d, ms; sources.append(os.path.relpath(a.data))
    paths = a.exports or ([] if matches else sorted(glob.glob(os.path.expanduser('~/Downloads/neonfront-training*.json')), key=os.path.getmtime)[-1:])
    for p in paths:
        h, d, ms = load_export(p); heads, D = h, d; sources.append(os.path.basename(p))
        seen = {m['id'] for m in matches}; matches += [m for m in ms if m['id'] not in seen]
    if not matches: sys.exit('RESULT: no recordings found. Play through ml/serve.py, or export from Settings and pass the file.')
    matches.sort(key=lambda m: m['date'])
    frames = sum(len(m['obs']) for m in matches)
    recency_weights(matches, a.half_life)
    if frames < 600: sys.exit(f'RESULT: only {frames / 600:.1f} min recorded so far; play a few matches first.')
    print(f'{len(matches)} matches, {frames} frames ({frames / 600:.1f} min of your play) from {", ".join(sources)}')

    old = None
    if os.path.exists(a.out):
        try:
            oj = json.load(open(a.out))
            if oj.get('obsDim') == D and oj.get('heads') == heads: old = (import_model(oj), set(oj.get('meta', {}).get('matchIds', [])))
            else: print('the current model is for an older recording format; it will be replaced')
        except Exception as e: print(f'(could not read the current model: {e})')

    # 1) Held-out set: the newest matches the current model has never seen (or simply the newest ~20%).
    unseen = [m for m in matches if not old or m['id'] not in old[1]]
    if old and old[1] and not unseen and not a.force:
        print('RESULT: no new matches since the current model; nothing to do.'); return
    nv = max(1, min(len(unseen) or len(matches), round(len(matches) * 0.2)))
    if len(matches) >= 3:
        va_ids = {m['id'] for m in (unseen or matches)[-nv:]}
        tr_eps = [e for m in matches if m['id'] not in va_ids for e in episodes(m)]; va_eps = [e for m in matches if m['id'] in va_ids for e in episodes(m)]
        print(f'held out the newest {len(va_ids)} match(es) for checking')
    else:
        tr_eps, va_eps = [], []
        for m in matches: c = int(len(m['obs']) * 0.8); tr_eps += episodes(m, 0, c); va_eps += episodes(m, c)
        print('fewer than 3 matches: held out the last 20% of each match instead (a weaker check)')

    dev = a.device
    if dev == 'auto': dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    t0 = time.time()
    st = stats_of(tr_eps, D, heads)
    model, best_ep = fit(a, dev, D, heads, st, tr_eps, va_eps)
    Ova, Ava, Mva, _ = windows(va_eps)
    res = evaluate(model, Ova, Ava, Mva, heads, st['prior'])
    params = sum(p.numel() for p in model.parameters())
    print(f'{params:,} parameters on {dev}; best after {best_ep + 1} rounds. On held-out play (accuracy vs always guessing your commonest action):')
    for k in heads: print(f"  {k:7s} {res[k]['acc'] * 100:5.1f}%  vs {res[k]['base'] * 100:5.1f}%   (loss {res[k]['nll']:.3f} vs {res[k]['baseNll']:.3f})")

    # 2) Keep-if-better, on the same held-out matches.
    if old and not a.force:
        old_res = evaluate(old[0], Ova, Ava, Mva, heads, st['prior'])
        if score(res) > score(old_res) * (1 + a.margin):
            cand = a.out.replace('.json', '.candidate.json')
            json.dump(export(model, dict(trained=time.strftime('%Y-%m-%dT%H:%M:%S'), frames=frames, matches=len(matches), params=params, val=res), st['ood']), open(cand, 'w'))
            print(f'RESULT: kept the current model (it predicts your newest play better: {score(old_res):.3f} vs {score(res):.3f}). The new one is in {os.path.basename(cand)}.')
            return
        print(f'new model {score(res):.3f} vs current {score(old_res):.3f} on held-out play: replacing it')

    # 3) Final model: everything, including the newest matches, for the same number of rounds.
    all_eps = tr_eps + va_eps
    st_all = stats_of(all_eps, D, heads)
    final, _ = fit(a, dev, D, heads, st_all, all_eps, epochs=best_ep + 1, log=False)
    meta = dict(trained=time.strftime('%Y-%m-%dT%H:%M:%S'), frames=frames, matches=len(matches), params=params, val=res,
                matchIds=[m['id'] for m in matches])
    tmp = a.out + '.tmp'; json.dump(export(final, meta, st_all['ood']), open(tmp, 'w')); os.replace(tmp, a.out)
    mv = res['move']
    print(f'done in {time.time() - t0:.0f}s')
    print(f"RESULT: new model from {frames / 600:.0f} min ({len(matches)} matches); predicts your movement {mv['acc'] * 100:.0f}% (guessing {mv['base'] * 100:.0f}%).")


if __name__ == '__main__':
    main()

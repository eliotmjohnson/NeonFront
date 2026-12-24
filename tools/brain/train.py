"""Trains fight sense on the practice data and writes src/06e_fightnet.js.
    .venv/bin/python tools/brain/train.py r1 [r2 ...] [--dry]
Learns the expected result of each option from the random tries, and checks itself on matches it never saw: the tries where it would have
picked the option that happened to be tried show what following it would have given (each weighted by how many options there were).
"""
import argparse, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); ARMS = ['rules', 'stay', 'cover', 'push', 'move']
ap = argparse.ArgumentParser(); ap.add_argument('data', nargs='+'); ap.add_argument('--dry', action='store_true'); ap.add_argument('--hidden', type=int, default=24); ap.add_argument('--decay', type=float, default=3e-3); ap.add_argument('--lean', type=float, default=0.12); a = ap.parse_args()
D = [np.load(f'{HERE}/data/{n}.npz') for n in a.data]
X = np.concatenate([d['X'] for d in D]); can = np.concatenate([d['can'] for d in D]); arm = np.concatenate([d['arm'] for d in D]); out = np.concatenate([d['out'] for d in D])
off = np.cumsum([0] + [len(d['info']) for d in D[:-1]]); match = np.concatenate([d['match'] + o for d, o in zip(D, off)]); hp = X[:, 27] > 0.5   # the mode, as fightFacts lists it
C = ((can[:, None] >> np.arange(5)) & 1).astype(bool); nc = C.sum(1); lost = X[:, 0] > 0.5

# What counts: your own kills and deaths, a share of the rest of the team's, and in Hardpoint the hill points gained over the other team.
def reward(o, hp):
    own = o[:, 1, 0] - o[:, 1, 1]; team = o[:, 1, 4] - o[:, 1, 5] - own; pts = o[:, 1, 2] - o[:, 1, 3]
    return np.where(hp, 0.5 * own + 0.1 * team + pts / 10, own + 0.25 * team)
R = reward(out, hp)
print(f'{len(X)} tries from {match.max() + 1} matches; result spread TDM {R[~hp].std():.2f}, Hardpoint {R[hp].std():.2f}')
def table(name, m):
    base = R[m & (arm == 0)].mean(); print(f'  {name:26}' + ''.join(f'{ARMS[k]:>7} {R[m & (arm == k)].mean() - base:+.3f} ±{1.96 * R[m & (arm == k)].std() / max(1, (m & (arm == k)).sum()) ** .5:.3f}' for k in range(1, 5) if (m & (arm == k)).sum() > 50))
print('Against the rules, on average:'); H = X[:, 1]
for n, m in (('TDM', ~hp), ('Hardpoint', hp), ('fight, healthy', ~lost & (H > .6)), ('fight, hurt', ~lost & (H <= .6) & (H > .3)), ('fight, nearly dead', ~lost & (H <= .3)), ('lost sight, healthy', lost & (H > .6)), ('lost sight, hurt', lost & (H <= .6))): table(n, m)

def fit(tr, va, seed, H=a.hidden, epochs=40):
    rng = np.random.default_rng(seed); mean, sd = X[tr].mean(0), X[tr].std(0) + 0.05; Z = np.clip((X - mean) / sd, -6, 6)
    P = [rng.normal(0, 1 / np.sqrt(X.shape[1]), (H, X.shape[1])), np.zeros(H), np.zeros((5, H)), np.full(5, R[tr].mean())]; m = [np.zeros_like(p) for p in P]; v = [np.zeros_like(p) for p in P]; t = 0; best = (1e9, None); bad = 0
    f = lambda P, Z: np.tanh(Z @ P[0].T + P[1]) @ P[2].T + P[3]
    for ep in range(epochs):
        for ix in np.array_split(rng.permutation(tr), max(1, len(tr) // 512)):
            z = Z[ix]; h = np.tanh(z @ P[0].T + P[1]); q = h @ P[2].T + P[3]; e = np.zeros_like(q); r = np.arange(len(ix)); e[r, arm[ix]] = (q[r, arm[ix]] - R[ix]) / len(ix)
            gh = (e @ P[2]) * (1 - h * h); G = [gh.T @ z + a.decay * P[0], gh.sum(0), e.T @ h + a.decay * P[2], e.sum(0)]; t += 1; lr = 2e-3 * min(1, t / 200) * (0.5 ** (ep / 12))
            for i, g in enumerate(G): m[i] = .9 * m[i] + .1 * g; v[i] = .999 * v[i] + .001 * g * g; P[i] = P[i] - lr * (m[i] / (1 - .9 ** t)) / (np.sqrt(v[i] / (1 - .999 ** t)) + 1e-8)
        l = ((f(P, Z[va])[np.arange(len(va)), arm[va]] - R[va]) ** 2).mean()
        if l < best[0] - 1e-5: best = (l, [p.copy() for p in P]); bad = 0
        elif (bad := bad + 1) >= 6: break
    return best[1], mean, sd, ep + 1, f
def choose(Q, C, margin=0.05): S = np.where(C, Q, -9); S[:, 0] += margin; return S.argmax(1)

# Five rounds, each holding out a fifth of the matches: what would following the model have given there?
fold = np.random.default_rng(1).permutation(match.max() + 1)[match] % 5; pick = np.zeros(len(X), int); eps = []
for k in range(5):
    te = fold == k; va = np.where(fold == (k + 1) % 5)[0]; tr = np.where(~te & (fold != (k + 1) % 5))[0]; P, mean, sd, ep, f = fit(tr, va, k); eps.append(ep); pick[te] = choose(f(P, np.clip((X[te] - mean) / sd, -6, 6)), C[te])
W = nc * R; gain = W * (pick == arm) - W * (arm == 0)
def worth(m): g = np.bincount(match[m], gain[m]); n = np.bincount(match[m]); g, n = g[n > 0], n[n > 0]; t = g.sum() / n.sum(); return t, 1.96 * np.sqrt(((g - t * n) ** 2).sum()) / n.sum()   # spread between matches, not between choices
print('On unseen matches, following it instead of the rules, per choice (positive = better):')
for n, m in (('all', hp | ~hp), ('TDM', ~hp), ('Hardpoint', hp)): t, c = worth(m); print(f'  {n:10} {t:+.3f} ±{c:.3f}   picks ' + ', '.join(f'{ARMS[k]} {(pick[m] == k).mean():.0%}' for k in range(5)))
if a.dry: sys.exit()
va = np.where(fold == 0)[0]; tr = np.where(fold != 0)[0]; P, mean, sd, ep, f = fit(tr, va, 9)
assert (hp == np.isin(match, np.where(np.concatenate([d['info'][:, 1] for d in D]) == 'hp')[0])).all(), 'the mode input is not where this script looks for it'
r = lambda A, d=4: [float(f'{x:.{d}g}') for x in np.asarray(A).ravel()]
net = {'n': X.shape[1], 'lean': a.lean, 'mean': r(mean), 'sd': r(sd), 'W1': r(P[0]), 'b1': r(P[1]), 'W2': r(P[2]), 'b2': r(P[3])}
open(f'{ROOT}/src/06e_fightnet.js', 'w').write('// Fight sense: what each option is expected to bring (06f_fightsense.js). Built by tools/brain/train.py from bot matches, don\'t edit.\nconst FIGHT_NET = ' + json.dumps(net, separators=(',', ':')) + ';\n')
q = f(P, np.clip((X[:3] - mean) / sd, -6, 6)); json.dump({'x': X[:3].tolist(), 'q': q.tolist()}, open(f'{HERE}/data/parity.json', 'w')); print(f"wrote src/06e_fightnet.js, {sum(p.size for p in P)} numbers, {os.path.getsize(f'{ROOT}/src/06e_fightnet.js') / 1000:.0f} KB")

#!/usr/bin/env python3
"""Practice data and behaviour checks for the neural Trained bots, from headless bot-only matches.

    # 1) ~10 hours of Master bots' play (every bot in each match is recorded, like you are):
    ml/.venv/bin/python ml/simulate.py record --level master --hours 10 --out ml/sim/master
    # 2) train on it (kept apart from your real data and model):
    ml/.venv/bin/python ml/train.py --data ml/sim/master --out ml/sim/master-model.json
    # 3) do Trained bots with that model play like Master bots? (vs Trained bots with no model)
    ml/.venv/bin/python ml/simulate.py compare --level master --model ml/sim/master-model.json

Matches alternate TDM / Hardpoint on Skydock / Spire. Needs tests/node_modules (cd tests && npm install).
"""
import argparse, asyncio, json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT); sys.path.insert(0, os.path.join(ROOT, 'tests'))
import build  # noqa: E402
from _harness import PAGE, PORT, serve, ready  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

CONFIGS = [('tdm', 'skydock'), ('hp', 'spire'), ('tdm', 'spire'), ('hp', 'skydock')]
LOCAL3 = '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'
HOOK = r'''window.__eval = s => eval(s);
// One headless bot-only match (Spectate: no human). `each` runs every frame once the match is live.
function simRun(mode, level, maxSecs, each) {
  settings.difficulty = level; settings.mode = mode; settings.learn = false;
  $('spectate').click();
  const dt = 1/30, t0 = gameTime, steps = Math.ceil((INTRO_LEN + COUNT_LEN + 1 + maxSecs) / dt);
  for (let i = 0; i < steps && !game.over; i++) {
    gameTime += dt; game.updatePhase(dt);
    if (game.phase !== 'intro' && game.live) for (const e of ENTITIES) if (!e.inactive && !e.dead) e.update(dt);
    updateExplosives(dt); game.update(dt); hpVisuals(gameTime); input.pressed.clear();
    if (game.live && !game.over) each();
  }
  const out = { scores: game.scores.slice(), secs: Math.round(gameTime - t0), over: game.over };
  game.over = true; game.state = 'menu'; return out;
}
window.__record = (mode, level, maxSecs, tag) => {
  const R = new Map();
  const res = simRun(mode, level, maxSecs, () => { for (const e of ENTITIES) if (!e.isPlayer && !e.inactive && !e.dead) { let r = R.get(e); if (!r) R.set(e, r = nnRecorder()); nnRecordTick(e, r); } });
  res.records = [];
  for (const [e, r] of R) if (r.match && r.match.obs.length >= 50) {
    r.match.id = tag + '-' + e.name.replace(/[^\w.-]/g, ''); const p = nnPack(r.match);
    res.records.push({ id: p.id, date: p.date, map: p.map, mode: p.mode, n: p.n, obsDim: p.obsDim, obs: b64(p.obs), act: b64(p.act), ep: b64(p.ep) });
  }
  return res;
};
// Behaviour the net controls, measured the same way for any group of bots, 10 times a second.
window.__measure = (mode, level, maxSecs, model) => {
  NN.model = null; if (model) { const M = nnLoadModel(model, false); }
  const S = { move: new Array(9).fill(0), ads: [[0, 0], [0, 0], [0, 0]], sprint: [0, 0], push: [0, 0], net: { used: 0, unsure: 0, ood: 0 }, kills: 0,
    fire: [0, 0], bursts: [], gaps: [], nades: 0, nadeD: [], nadeSeen: 0, slides: 0, jumps: 0, botSecs: 0 };
  const orig = Bot.prototype.decideSearch, origThrow = Bot.prototype.throwAt;
  Bot.prototype.decideSearch = function (T) { const before = this.search; orig.call(this, T); if (this.search && this.search !== before) S.push[this.search.mode === 'push' ? 0 : 1]++; };
  Bot.prototype.throwAt = function (...a) { S.nades++; const p = a[0]; if (p) S.nadeD.push(Math.hypot(p.x - this.pos.x, p.z - this.pos.z)); if (this.target && !this.target.dead && this.canSee(this.target)) S.nadeSeen++; return origThrow.apply(this, a); };
  const M = new Map();   // per bot: last frame's ground / slide / shot, and the current burst
  let next = 0;
  const res = simRun(mode, level, maxSecs, () => {
    for (const e of ENTITIES) {   // every frame: jumps, slides, bursts (shots less than 0.25 s apart) and the pauses between them
      if (e.isPlayer || e.inactive || e.dead) continue;
      let m = M.get(e); if (!m) M.set(e, m = { g: e.onGround, sl: false, lf: e.lastFire, b0: null, b1: null });
      if (m.g && !e.onGround && e.vel.y > 3.5) S.jumps++;
      const sl = gameTime < (e.slideUntil ?? -1); if (sl && !m.sl) S.slides++;
      if (e.lastFire !== m.lf) {
        if (m.b1 !== null && e.lastFire - m.b1 <= 0.25) m.b1 = e.lastFire;
        else { if (m.b1 !== null) { S.bursts.push(m.b1 - m.b0); if (e.lastFire - m.b1 < 3) S.gaps.push(e.lastFire - m.b1); } m.b0 = m.b1 = e.lastFire; }
      }
      m.g = e.onGround; m.sl = sl; m.lf = e.lastFire; S.botSecs += 1 / 30;
    }
    if (gameTime < next) return; next = gameTime + 0.1;
    for (const e of ENTITIES) {
      if (e.isPlayer || e.inactive || e.dead) continue;
      const sp = Math.hypot(e.vel.x, e.vel.z), t = e.target;
      if (e.state === 'engage' && t && !t.dead && e.canSee(t)) {
        const y = e.yaw, vf = -Math.sin(y) * e.vel.x - Math.cos(y) * e.vel.z, vr = Math.cos(y) * e.vel.x - Math.sin(y) * e.vel.z;
        S.move[sp < 1.2 ? 0 : 1 + ((Math.round(Math.atan2(vr, vf) / (Math.PI / 4)) % 8) + 8) % 8]++;
        const d = Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z), b = d < 15 ? 0 : d < 30 ? 1 : 2; S.ads[b][0]++; if (e.adsA > 0.5) S.ads[b][1]++;
        S.fire[0]++; if (gameTime - e.lastFire < 0.1) S.fire[1]++;
        const o = e.nnS && e.nnS.out; if (o) { if (o.ood) S.net.ood++; else if (o.unsure) S.net.unsure++; else S.net.used++; }
      } else if (!t) { S.sprint[0]++; if (sp > 6.5) S.sprint[1]++; }
    }
  });
  Bot.prototype.decideSearch = orig; Bot.prototype.throwAt = origThrow;
  S.kills = game.roster.reduce((a, r) => a + r.k, 0); S.secs = res.secs; return S;
};
'''


def page_html():
    html = build.build(hook=HOOK)
    html = re.sub(r'<script type="importmap">.*?</script>', LOCAL3, html, count=1)
    html = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)
    return html.replace('\n}\n</script>', '\nwindow.__ready = 1;\n}\n</script>', 1)


async def open_page(p, mapname):
    b = await p.chromium.launch(channel='chrome', headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = await b.new_page(viewport={'width': 960, 'height': 540})
    pg.on('pageerror', lambda e: print('PAGEERROR', e))
    await pg.goto(f'http://localhost:{PORT}/{PAGE}' + ('#map=spire' if mapname == 'spire' else '')); await ready(pg)
    return b, pg


async def record(a):
    os.makedirs(os.path.join(a.out, 'matches'), exist_ok=True)
    heads = json.loads(re.sub(r'(\w+):', r'"\1":', re.search(r'const NN_HEADS = (\{[^}]*\})', open(os.path.join(ROOT, 'src/07n_neural.js')).read()).group(1)))
    ver = int(re.search(r'const NN_VERSION = (\d+)', open(os.path.join(ROOT, 'src/07n_neural.js')).read()).group(1))
    target, state = a.hours * 3600 * 10, {'frames': 0, 'match': 0}
    for f in os.listdir(os.path.join(a.out, 'matches')):   # keep adding to what's there
        try: state['frames'] += json.load(open(os.path.join(a.out, 'matches', f)))['match']['n']
        except Exception: pass
    print(f'target {a.hours:g} h of {a.level} bot play ({target:,} frames); {state["frames"] / 36000:.1f} h already there'); t0 = time.time()

    async def worker(p, w):
        while state['frames'] < target:
            k = state['match']; state['match'] += 1; mode, mapname = CONFIGS[k % len(CONFIGS)]
            b, pg = await open_page(p, mapname)
            try:
                r = await pg.evaluate('([m, l, s, t]) => window.__record(m, l, s, t)', [mode, a.level, a.secs, f'sim{int(time.time())}{w}{k}'])
            finally: await b.close()
            for m in r['records']:
                json.dump({'format': 'neonfront-match', 'v': ver, 'obsDim': m['obsDim'], 'obsScale': 1000, 'heads': heads, 'match': m},
                          open(os.path.join(a.out, 'matches', m['id'] + '.json'), 'w'))
                state['frames'] += m['n']
            print(f"  match {k + 1}: {mode} {mapname}, {r['secs']}s, score {r['scores']}, {len(r['records'])} bots recorded"
                  f" -> {state['frames'] / 36000:.1f} h total ({time.time() - t0:.0f}s)", flush=True)

    async with async_playwright() as p:
        await asyncio.gather(*[worker(p, w) for w in range(a.jobs)])
    print(f'done: {state["frames"] / 36000:.1f} h of {a.level} play in {a.out}/matches ({time.time() - t0:.0f}s)')


def med(a): a = sorted(a); return a[len(a) // 2] if a else 0


def summarise(name, runs):
    move = [sum(r['move'][i] for r in runs) for i in range(9)]; mt = max(1, sum(move))
    ads = [[sum(r['ads'][b][0] for r in runs), sum(r['ads'][b][1] for r in runs)] for b in range(3)]
    spr = [sum(r['sprint'][i] for r in runs) for i in range(2)]; push = [sum(r['push'][i] for r in runs) for i in range(2)]
    net = {k: sum(r['net'][k] for r in runs) for k in ('used', 'unsure', 'ood')}
    g = lambda i: move[i] / mt
    return dict(name=name, move=[m / mt for m in move],
                still=g(0), forward=g(1) + g(2) + g(8), strafe=g(3) + g(7), back=g(4) + g(5) + g(6),
                ads=[x[1] / max(1, x[0]) for x in ads], sprint=spr[1] / max(1, spr[0]), push=push[0] / max(1, sum(push)), pushN=sum(push),
                net=net, kills=sum(r['kills'] for r in runs) / max(1, sum(r['secs'] for r in runs)) * 60,
                nadeD=med([x for r in runs for x in r['nadeD']]), nadeSeen=sum(r['nadeSeen'] for r in runs) / max(1, sum(r['nades'] for r in runs)),
                fire=sum(r['fire'][1] for r in runs) / max(1, sum(r['fire'][0] for r in runs)),
                burst=med([b for r in runs for b in r['bursts']]), gap=med([g for r in runs for g in r['gaps']]),
                **{k: sum(r[k] for r in runs) / max(1, sum(r['botSecs'] for r in runs)) * 60 for k in ('nades', 'slides', 'jumps')})


async def compare(a):
    model = json.load(open(a.model)) if a.model else None
    groups = [(f'{a.level.title()} bots (target)', a.level, None), ('Trained + model', 'trained', model), ('Trained, no model', 'trained', None)]
    if not model: groups = groups[:1] + groups[2:]
    out = {}
    async with async_playwright() as p:
        async def run(gname, level, m, mode, mapname):
            b, pg = await open_page(p, mapname)
            try: return gname, await pg.evaluate('([mo, l, s, m]) => window.__measure(mo, l, s, m)', [mode, level, a.secs, m])
            finally: await b.close()
        jobs = [run(g, l, m, mode, mp) for g, l, m in groups for (mode, mp) in CONFIGS[:a.matches]]
        sem = asyncio.Semaphore(a.jobs)
        async def lim(c):
            async with sem: return await c
        for gname, r in await asyncio.gather(*[lim(j) for j in jobs]): out.setdefault(gname, []).append(r)
    S = [summarise(g, out[g]) for g, _, _ in groups]
    pct = lambda x: f'{x * 100:5.1f}%'
    print(f"\n{'':30s}" + ''.join(f'{s["name"]:>24s}' for s in S))
    rows = [('fights: standing still', 'still'), ('fights: moving forward', 'forward'), ('fights: strafing', 'strafe'), ('fights: backing off', 'back')]
    for label, k in rows: print(f'{label:30s}' + ''.join(f'{pct(s[k]):>24s}' for s in S))
    for b, label in enumerate(['ADS in fights < 15 m', 'ADS in fights 15-30 m', 'ADS in fights > 30 m']): print(f'{label:30s}' + ''.join(f'{pct(s["ads"][b]):>24s}' for s in S))
    print(f'{"sprinting between fights":30s}' + ''.join(f'{pct(s["sprint"]):>24s}' for s in S))
    print(f'{"push after losing sight":30s}' + ''.join(f'{pct(s["push"]) + " of " + str(s["pushN"]):>24s}' for s in S))
    print(f'{"firing when on target":30s}' + ''.join(f'{pct(s["fire"]):>24s}' for s in S))
    print(f'{"burst length (median)":30s}' + ''.join(f'{s["burst"]:>23.2f}s' for s in S))
    print(f'{"pause between bursts (median)":30s}' + ''.join(f'{s["gap"]:>23.2f}s' for s in S))
    print(f'{"grenade: distance (median)":30s}' + ''.join(f'{s["nadeD"]:>23.1f}m' for s in S))
    print(f'{"grenade: enemy in view":30s}' + ''.join(f'{pct(s["nadeSeen"]):>24s}' for s in S))
    for k, label in (('nades', 'grenades per bot-minute'), ('slides', 'slides per bot-minute'), ('jumps', 'jumps per bot-minute')):
        print(f'{label:30s}' + ''.join(f'{s[k]:>24.2f}' for s in S))
    print(f'{"kills per minute (all bots)":30s}' + ''.join(f'{s["kills"]:>24.1f}' for s in S))
    tgt = S[0]
    def gap(s):   # how far a group is from the target on the net-controlled behaviours (0 = identical)
        tv = 0.5 * sum(abs(x - y) for x, y in zip(s['move'], tgt['move']))
        return tv, sum(abs(x - y) for x, y in zip(s['ads'], tgt['ads'])) / 3, abs(s['sprint'] - tgt['sprint']), abs(s['push'] - tgt['push']), abs(s['fire'] - tgt['fire'])
    print('\nDistance from the target (0 = identical):  movement mix | ADS by range | sprint | push | firing')
    for s in S[1:]:
        m, ad, sp, pu, fi = gap(s); n = s['net']; tot = max(1, sum(n.values()))
        print(f'  {s["name"]:22s} {m:.3f} | {ad:.3f} | {sp:.3f} | {pu:.3f} | {fi:.3f}' + (f'   (net in control {n["used"] / tot * 100:.0f}% of fight time, unsure {n["unsure"] / tot * 100:.0f}%, unfamiliar {n["ood"] / tot * 100:.0f}%)' if n['used'] + n['unsure'] + n['ood'] else ''))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('record'); r.add_argument('--level', default='master'); r.add_argument('--hours', type=float, default=10)
    r.add_argument('--out', default=os.path.join(HERE, 'sim', 'master')); r.add_argument('--secs', type=int, default=600); r.add_argument('--jobs', type=int, default=4)
    c = sub.add_parser('compare'); c.add_argument('--level', default='master'); c.add_argument('--model')
    c.add_argument('--secs', type=int, default=300); c.add_argument('--matches', type=int, default=4); c.add_argument('--jobs', type=int, default=6)
    a = ap.parse_args()
    open(os.path.join(ROOT, 'tests', PAGE), 'w').write(page_html()); srv = serve()
    try: asyncio.run(record(a) if a.cmd == 'record' else compare(a))
    finally: srv.terminate()


if __name__ == '__main__':
    main()

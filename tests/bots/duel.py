"""One bot against another of the same rank, facing each other in the open at a set distance: how often each gun wins, when
the first shot comes and how much a shot does. A quick way to compare guns without the noise of a whole match.

    .venv/bin/python tests/bots/duel.py scatter rebound            each against the VX-9 at 4, 8, 14, 25, 40 m
    .venv/bin/python tests/bots/duel.py wasp --vs kodiak --rank 0.8 --n 80
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402

HOOK = r'''
window.__duel = (ga, gb, dist, n, rank) => {
  settings.mode = 'tdm'; if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); const dt = 1 / 60;
  const A = game.roster[1].ent, B = game.roster[6].ent; for (const e of ENTITIES) if (e !== A && e !== B) { e.dead = true; if (e.model) e.model.group.visible = false; }
  /* every straight open line of the right length on the map, with some room beside it */
  const lines = [], k = Math.max(1, Math.round(dist / CELL)); for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) { let ok = true; for (let i = 0; i <= k && ok; i++) for (const s of dist > 20 ? [0] : [-1, 0, 1]) if (!MAP.walkable(x + dx * i + dy * s, y + dy * i + dx * s)) { ok = false; break; } if (ok) lines.push([MAP.toWorld(x, y), MAP.toWorld(x + dx * k, y + dy * k)]); }
  if (!lines.length) return null;
  const o = { n: 0, win: 0, lose: 0, draw: 0, t: 0, a: { shots: 0, dmg: 0, first: 0, fn: 0, miss: 0 }, b: { shots: 0, dmg: 0, first: 0, fn: 0, miss: 0 } };
  for (let i = 0; i < n; i++) {
    game.scores[0] = game.scores[1] = 0; game.over = false; game.state = 'play'; game.phase = 'live';   /* or the match ends at 75 kills and the rest don't count */
    for (const r of game.roster) { r.streak = 0; r.ent.pendingOrbital = false; }   /* no orbital strikes: they never land here, the other bot just keeps fleeing them */
    const L = lines[randInt(0, lines.length - 1)], mid = V3().addVectors(L[0], L[1]).multiplyScalar(0.5), u = V3().subVectors(L[1], L[0]).normalize(), p = V3().copy(mid).addScaledVector(u, -dist / 2), q = V3().copy(mid).addScaledVector(u, dist / 2), sw = i % 2;
    for (const [e, g, at, to] of [[A, ga, sw ? q : p, sw ? p : q], [B, gb, sw ? p : q, sw ? q : p]]) { e.P = makePersona(rank, 'slayer'); /* fresh habits every time, or one bot's quirks decide the whole row */ e.P.gun = g; e.P.pistol = 'sidearm'; e.spawn(at.clone(), yawTo(at, to) + gauss() * 0.25); e.shieldUntil = 0; e.grenades = 0; }
    const t0 = gameTime, seen = new Map(), log = (e, s) => { const f = e.tryFire; delete e.tryFire; const orig = Combatant.prototype.tryFire; e.tryFire = function (c) { const R = orig.call(this, c); if (R.fired) { if (!seen.has(e)) { seen.set(e, 1); s.first += gameTime - t0; s.fn++; } s.shots++; s.dmg += R.dmg; if (!R.dmg) s.miss++; } return R; }; };
    log(A, o.a); log(B, o.b);
    while (!A.dead && !B.dead && gameTime - t0 < 12) { gameTime += dt; const [x, y] = Math.random() < 0.5 ? [A, B] : [B, A]; x.update(dt); if (!y.dead) y.update(dt); updateFx(dt); }
    o.n++; if (A.dead && B.dead) o.draw++; else if (B.dead) o.win++; else if (A.dead) o.lose++; else o.draw++; o.t += gameTime - t0; delete A.tryFire; delete B.tryFire;
  }
  const s = x => ({ first: +(x.first / Math.max(1, x.fn)).toFixed(2), shots: +(x.shots / n).toFixed(1), dmg: +(x.dmg / Math.max(1, x.shots)).toFixed(0), miss: +(x.miss / Math.max(1, x.shots)).toFixed(2) });
  return { win: o.win, lose: o.lose, draw: o.draw, secs: +(o.t / n).toFixed(1), a: s(o.a), b: s(o.b) };
};'''


async def main():
    import glob, re
    ap = argparse.ArgumentParser(); ap.add_argument('guns', nargs='+'); ap.add_argument('--vs', default='rifle'); ap.add_argument('--rank', type=float, default=0.5); ap.add_argument('--n', type=int, default=240); ap.add_argument('--dist', default='4,8,14,25,40'); a = ap.parse_args()
    src = open(f'{ROOT}/src/shell.html').read(); js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    body = body.replace('/*TEST_HOOK*/', HOOK).replace('requestAnimationFrame(frame);\n', '')
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    open(f'{ROOT}/tests/{PAGE}', 'w').write(re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)); srv = serve(); jobs = asyncio.Semaphore(8)
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); errs = []
        async def one(g, d):
            async with jobs:
                pg = await br.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); r = await pg.evaluate(f"window.__duel('{g}', '{a.vs}', {d}, {a.n}, {a.rank})"); await pg.close(); return g, d, r
        out = await asyncio.gather(*(one(g, float(d)) for g in a.guns for d in a.dist.split(',')))
        await br.close()
    srv.terminate(); print(f'rank {a.rank}, {a.n} duels each, against the {a.vs}: won-lost, then first shot (s), shots, damage per shot, share missed for this gun | for the {a.vs}')
    for g, d, r in out:
        if r: print(f"{g:9}{d:5.0f} m  {r['win']:3}-{r['lose']:<3} ({100 * r['win'] / max(1, r['win'] + r['lose']):3.0f}%)  {r['secs']} s   {r['a']} | {r['b']}")
    print(errs[:5] or 'no page errors')

asyncio.run(main())

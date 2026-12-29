"""Why do bots hit what they hit? Logs every bot shot in headless bot-only matches with its situation and reports
hit rate by distance, ADS, shooter moving, target moving / strafing, time into the fight, crosshair error, rank.
    .venv/bin/python tests/bots/shots.py [--secs 150] [--level varied]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__shots = (level, secs) => {
  settings.difficulty = level; document.getElementById('spectate').click();
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 4) * 60; i++) logic(1 / 60);
  const out = [], o = Bot.prototype.botShot;
  Bot.prototype.botShot = function () {
    const e = this.target, E = this.eng, eye = this.eyePos(V3()), dir = this.aimDir(V3());
    let err = -1, L = -1, tv = 0, flip = 0;
    if (e) { const to = V3(e.pos.x - eye.x, e.pos.y + e.eye * 0.75 - eye.y, e.pos.z - eye.z); L = to.length(); err = Math.acos(clamp(dir.dot(to.divideScalar(L)), -1, 1)) / Math.atan2(0.4, L);
      tv = Math.hypot(e.vel.x, e.vel.z); flip = e.strafeFlipT != null ? gameTime - e.strafeFlipT : 9; }
    const h0 = this.statHits || 0, s0 = this.statShots || 0, r = o.call(this);
    if ((this.statShots || 0) > s0) out.push([+L.toFixed(1), +this.adsA.toFixed(2), +Math.hypot(this.vel.x, this.vel.z).toFixed(1), +tv.toFixed(1),
      E ? +(gameTime - E.react).toFixed(2) : -1, +err.toFixed(2), (this.statHits || 0) > h0 ? 1 : 0, +this.P.rank.toFixed(2), this.onGround ? 0 : 1, e && !e.onGround ? 1 : 0, e ? e.stance[0] : '-', e && e.isPlayer ? 1 : 0, +flip.toFixed(2)]);
    return r;
  };
  const pv = new Map();
  for (let i = 0; i < secs * 60; i++) {
    logic(1 / 60);
    for (const e of ENTITIES) { const v = V3(e.vel.x, 0, e.vel.z), p = pv.get(e); if (p && v.length() > 1.5 && p.length() > 1.5 && v.dot(p) < 0) e.strafeFlipT = gameTime; if (v.length() > 1.5) pv.set(e, v); }
  }
  return out;
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=150); ap.add_argument('--level', default='varied'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); rows = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(h):
            pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
            rows.extend(await pg.evaluate('([l, s]) => window.__shots(l, s)', [a.level, a.secs])); await pg.close()
        await few(one(h) for h in HASHES)
        await br.close()
    srv.terminate()
    print(f'{len(rows)} shots, hit rate {100*sum(r[6] for r in rows)/len(rows):.0f}%')
    def tab(name, key, edges):
        parts = []
        for lo, hi in zip(edges, edges[1:]):
            g = [r for r in rows if lo <= key(r) < hi]
            if g: parts.append(f'{lo:g}-{hi:g}: {100*sum(r[6] for r in g)/len(g):.0f}% ({100*len(g)/len(rows):.0f}% of shots)')
        print(f'{name:22}', ' | '.join(parts))
    tab('distance m', lambda r: r[0], [0, 8, 15, 25, 40, 200])
    tab('ADS', lambda r: r[1], [0, 0.5, 1.01])
    tab('shooter speed m/s', lambda r: r[2], [0, 0.5, 3, 20])
    tab('target speed m/s', lambda r: r[3], [0, 0.5, 3, 20])
    tab('s since reacting', lambda r: r[4], [-9, 0.3, 0.6, 1.2, 99])
    tab('crosshair err (bw)', lambda r: r[5], [-2, 0.5, 1, 1.5, 2.5, 99])
    tab('rank', lambda r: r[7], [0, 0.35, 0.65, 1.01])
    tab('s since target flipped', lambda r: r[12] if len(r) > 12 else 9, [0, 0.15, 0.3, 0.6, 1.5, 99])
    flips = [r for r in rows if r[12] < 1.5]; print('flip rate: target reversed within 1.5 s before', round(100*len(flips)/len(rows)), '% of shots')
    import math, statistics as st
    for lo, hi in [(0, 8), (8, 15), (15, 25), (25, 40), (40, 200)]:
        g = [r for r in rows if lo <= r[0] < hi and r[5] >= 0]
        if g:
            deg = sorted(r[5] * math.degrees(math.atan2(0.4, r[0])) for r in g)
            print(f'  {lo}-{hi} m: crosshair off by median {st.median(deg):.2f} deg (body half-width {math.degrees(math.atan2(0.4, (lo+hi)/2)):.2f}), 75th {deg[int(len(deg)*.75)]:.2f}')
    for lo, hi in [(0, 8), (8, 15), (15, 30), (30, 200)]:
        g = [r for r in rows if lo <= r[0] < hi]
        if g: print(f'  {lo}-{hi} m: {100*sum(r[1] >= 0.5 for r in g)/len(g):.0f}% of shots aimed down sights')
    tab('shooter in air', lambda r: r[8], [0, 1, 2]); tab('target in air', lambda r: r[9], [0, 1, 2])

asyncio.run(main())

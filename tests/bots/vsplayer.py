"""How lethal are bots to you, and does moving well beat them? A test player stands in the middle of a real match
(invulnerable, not shooting) and moves in one of several ways; enemy bots find and shoot it. Reports per difficulty
and movement: bot hit rate on you, damage per minute, and "lives" (each 100 damage) per minute.
    .venv/bin/python tests/bots/vsplayer.py [--secs 120]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__vs = (level, how, secs) => {
  settings.difficulty = level;
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play';
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 1) * 60; i++) logic(1 / 60);
  const home = V3(0, 0, 0); { const [x, y] = nearestWalkable(...MAP.cellOf(home)); MAP.toWorld(x, y, 0, home); }
  player.pos.copy(home); player.vel.set(0, 0, 0);
  const bd = [[0, 0], [0, 0], [0, 0]]; let dmg = 0, shots = 0, hits = 0, sw = 0, dir = 1, nextJ = 0;
  const oD = player.onDamaged.bind(player); player.onDamaged = (a, s, d) => { if (s && s.team !== player.team) dmg += a; return oD(a, s, d); };
  const oShot = Bot.prototype.botShot; Bot.prototype.botShot = function () { const t = this.target === player, h0 = this.statHits || 0, s0 = this.statShots || 0, r = oShot.call(this); if (t && (this.statShots || 0) > s0) { shots++; const hit = (this.statHits || 0) > h0; if (hit) hits++; const d = this.pos.distanceTo(player.pos), b = d < 10 ? 0 : d < 20 ? 1 : 2; bd[b][0]++; if (hit) bd[b][1]++; } return r; };
  const T0 = gameTime;
  for (let i = 0; i < secs * 60; i++) {
    const T = gameTime; input.down.clear();
    if (how === 'steady') { if (T >= sw) { dir = -dir; sw = T + 1.5; } input.down.add(dir > 0 ? 'KeyD' : 'KeyA'); }
    if (how === 'adad' || how === 'jumpy') { if (T >= sw) { dir = -dir; sw = T + 0.2 + Math.random() * 0.45; } input.down.add(dir > 0 ? 'KeyD' : 'KeyA'); }
    if (how === 'jumpy' && T >= nextJ) { input.pressed.add('Space'); input.down.add('Space'); nextJ = T + 0.6 + Math.random() * 0.8; }
    logic(1 / 60); input.pressed.clear();
    if (player.dead) { player.dead = false; }
    player.health = 100;
    if (player.pos.distanceTo(home) > 5 || player.pos.y < -1) { player.pos.copy(home); player.vel.set(0, 0, 0); }
  }
  const mins = (gameTime - T0) / 60;
  return { bd, hit: shots ? hits / shots : 0, shots, dpm: dmg / mins, lives: dmg / 100 / mins };
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=120); ap.add_argument('--map', default='#mode=tdm'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    levels, hows = ['recruit', 'regular', 'veteran', 'master'], ['still', 'steady', 'adad', 'jumpy']
    out = {}
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        sem = asyncio.Semaphore(os.cpu_count() or 8)
        async def one(l, h, rep):
            async with sem:
                pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/{PAGE}{a.map}'); await ready(pg)
                r = await pg.evaluate('([l, h, s]) => window.__vs(l, h, s)', [l, h, a.secs]); await pg.close()
                if errs: print('PAGEERROR', l, h, errs[:2])
                out.setdefault((l, h), []).append(r)
        await asyncio.gather(*(one(l, h, k) for l in levels for h in hows for k in range(2)))
        await br.close()
    srv.terminate()
    print(f"{'':9}" + ''.join(f'{h:>26}' for h in hows))
    for l in levels:
        cells = []
        for h in hows:
            rs = out[(l, h)]; sh = sum(r['shots'] for r in rs); hit = sum(r['hit'] * r['shots'] for r in rs) / max(1, sh)
            cells.append(f"{100*hit:3.0f}% hit {sum(r['lives'] for r in rs)/len(rs):4.1f} lives/min")
        print(f'{l:9}' + ''.join(f'{c:>26}' for c in cells))
    for l in levels:
        for h in hows:
            bd = [[sum(r['bd'][b][k] for r in out[(l, h)]) for k in (0, 1)] for b in range(3)]
            print(f'  {l:8} {h:7} shots <10m {bd[0][0]:4} ({100*bd[0][1]/max(1,bd[0][0]):3.0f}%)  10-20m {bd[1][0]:4} ({100*bd[1][1]/max(1,bd[1][0]):3.0f}%)  20m+ {bd[2][0]:4} ({100*bd[2][1]/max(1,bd[2][0]):3.0f}%)')

asyncio.run(main())

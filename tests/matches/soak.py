"""Full matches at every difficulty, map and mode, played to the end (bot-only, headless): do they finish, are
there errors, does anything pile up (scene objects, grenades, memory), how much CPU per game second.
    .venv/bin/python tests/matches/soak.py [--cap 900]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__soak = (level, cap) => {
  settings.difficulty = level; document.getElementById('spectate').click();
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); };
  const count = () => { let n = 0; scene.traverse(() => n++); return n; };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 2) * 60; i++) logic(1 / 60);
  const s0 = count(), m0 = performance.memory ? performance.memory.usedJSHeapSize : 0, t0 = performance.now(), g0 = gameTime;
  let peak = 0;
  for (let i = 0; i < cap * 60 && !game.over; i++) { logic(1 / 60); if (i % 600 === 0) peak = Math.max(peak, count()); }
  const ms = performance.now() - t0, secs = gameTime - g0;
  return { over: game.over, secs: Math.round(secs), scores: [...game.scores], objs: [s0, peak, count()], gren: GRENADES.length, strikes: STRIKES.length,
    heapMB: performance.memory ? Math.round((performance.memory.usedJSHeapSize - m0) / 1e6) : null, msPerSec: +(ms / secs).toFixed(1),
    stuck: BOT_STATS.acts['hop:stuck'] || 0, kills: game.roster.reduce((a, r) => a + r.k, 0) };
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--cap', type=int, default=900); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--enable-precise-memory-info'])
        sem = asyncio.Semaphore(os.cpu_count() or 8)
        async def one(l, h):
            async with sem:
                pg = await br.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
                r = await pg.evaluate('([l, c]) => window.__soak(l, c)', [l, a.cap]); await pg.close()
                out.append((l, h, r, errs))
        await few(one(l, h) for l in ['recruit', 'regular', 'veteran', 'master', 'varied'] for h in HASHES)
        await br.close()
    srv.terminate()
    for l, h, r, errs in sorted(out, key=lambda x: (x[0], x[1])):
        print(f"{l:8} {h:20} ended={r['over']!s:5} {r['secs']:4}s score {r['scores'][0]:3}-{r['scores'][1]:3} kills {r['kills']:3} stuck {r['stuck']:2} | objects {r['objs'][0]}->{r['objs'][1]}->{r['objs'][2]} live nades {r['gren']} strikes {r['strikes']} heap +{r['heapMB']} MB | {r['msPerSec']} ms/game-s" + (f"  ERRORS {errs[:2]}" if errs else ''))

asyncio.run(main())

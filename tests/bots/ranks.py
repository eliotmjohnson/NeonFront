"""Does rank win? Bot-only matches with each team's rank set (small spread inside the team), both maps and modes,
sides swapped so map side doesn't count. Reports who won, the score margin and each team's K/D.
    .venv/bin/python tests/bots/ranks.py [--secs 240] [--pairs 0.15:0.85,0.4:0.6,0.5:0.5]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__ranks = (r0, r1, secs) => {
  document.getElementById('spectate').click();
  for (const r of game.roster) if (!r.player && r.ent.P) r.ent.P = makePersona(clamp((r.team === 0 ? r0 : r1) + gauss() * 0.04, 0.02, 0.99), r.ent.P.style);
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + secs) * 60 && !game.over; i++) logic(1 / 60);
  const kd = t => { const rs = game.roster.filter(r => !r.player && !r.inactive && r.team === t); return [rs.reduce((a, r) => a + r.k, 0), rs.reduce((a, r) => a + r.d, 0)]; };
  return { scores: [...game.scores], kd: [kd(0), kd(1)] };
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=240); ap.add_argument('--pairs', default='0.15:0.85,0.4:0.6,0.5:0.5'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    pairs = [tuple(map(float, p.split(':'))) for p in a.pairs.split(',')]
    jobs = [(lo, hi, h, sw) for lo, hi in pairs for h in HASHES for sw in (0, 1)]
    out = {}
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        sem = asyncio.Semaphore(os.cpu_count() or 8)
        async def one(lo, hi, h, sw):
            async with sem:
                pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
                r0, r1 = (hi, lo) if sw else (lo, hi)
                res = await pg.evaluate('([a, b, s]) => window.__ranks(a, b, s)', [r0, r1, a.secs]); await pg.close()
                lo_i, hi_i = (1, 0) if sw else (0, 1)   # which team had which rank
                out.setdefault((lo, hi), []).append((h, res['scores'][lo_i], res['scores'][hi_i], res['kd'][lo_i], res['kd'][hi_i]))
        await few(one(*j) for j in jobs)
        await br.close()
    srv.terminate()
    for (lo, hi), rows in out.items():
        wins = sum(1 for r in rows if r[2] > r[1]); ties = sum(1 for r in rows if r[2] == r[1])
        kdl = sum(r[3][0] for r in rows) / max(1, sum(r[3][1] for r in rows)); kdh = sum(r[4][0] for r in rows) / max(1, sum(r[4][1] for r in rows))
        print(f"rank {lo:.2f} vs {hi:.2f}: the {hi:.2f} team won {wins} of {len(rows)} (ties {ties}); K/D {kdl:.2f} vs {kdh:.2f}; scores " + ', '.join(f"{r[0].replace('#','').replace('&mode=',' ').replace('map=','').replace('mode=','skydock ')} {r[1]}-{r[2]}" for r in sorted(rows)))

asyncio.run(main())

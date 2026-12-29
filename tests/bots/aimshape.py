"""Shape of bot aim, frame by frame (is it human?). Headless bot-only matches; for every engagement it records the
crosshair's angle to the target's body from the moment the bot notices, and reports by rank:
  - does the crosshair move before the reaction time is up (it must not, beyond the idle look-around)
  - flick: duration, peak speed, overshoot (passes the target and comes back), corrections afterwards
  - time until the crosshair is on the body
Human references (mouse/stick aiming studies and pro FPS footage): reaction 0.2-0.35 s, a 30 deg flick takes
0.15-0.35 s with peak speed a few hundred deg/s, overshoot in roughly a third to half of flicks, 1-2 small corrections.

    .venv/bin/python tests/bots/aimshape.py [--secs 120] [--level varied]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, os, sys, statistics as st
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK_RUN = r'''
(level, secs) => {
  settings.difficulty = level; document.getElementById('spectate').click();
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 4) * 60; i++) logic(1 / 60);
  const out = [], open = new Map();
  for (let i = 0; i < secs * 60; i++) {
    logic(1 / 60);
    for (const r of game.roster) {
      const b = r.ent; if (!(b instanceof Bot) || b.inactive) continue;
      const E = b.eng;
      if (!E || b.dead || E.e.dead || b.target !== E.e) { const o = open.get(b); if (o) { out.push(o); open.delete(b); } continue; }
      let o = open.get(b);
      if (!o || o.t0 !== E.t0) { if (o) out.push(o); o = { t0: E.t0, rank: b.P.rank, react: E.react - E.t0, d: E.e.pos.distanceTo(b.pos), y: [], p: [], m: [], fd: null, why: (b.hitFrom && gameTime - b.hitFrom.t < 1.2) ? 'shot' : (b.heard && gameTime - b.heard.t < 1.5) ? 'heard' : b.windup ? 'nade' : b.state }; open.set(b, o); }
      if (o.y.length >= 90) continue;
      const pt = V3(E.e.pos.x, E.e.pos.y + E.e.eye * 0.75, E.e.pos.z), [ty, tp] = b.anglesTo(pt);
      o.y.push(+wrapAngle(b.yaw - ty).toFixed(4)); o.p.push(+(b.pitch - tp).toFixed(4)); o.m.push(E.mode[0]); if (E.fd) o.fd = E.fd;
    }
  }
  return out.filter(o => o.y.length >= 20);
}
'''

def analyse(o):
    R = 57.2958; dt = 1 / 60
    y = [v * R for v in o['y']]; p = [v * R for v in o['p']]; err = [ (a * a + b * b) ** 0.5 for a, b in zip(y, p)]
    w = 2 * 57.2958 * 0.36 / max(o['d'], 1)                # body half-width in degrees, both ways
    ri = next((i for i, m in enumerate(o['m']) if m != 'r'), None)
    if ri is None: return None
    pre_move = abs(err[ri] - err[0])                       # how much the error changed during the reaction time
    fi = next((i for i in range(ri, len(o['m'])) if o['m'][i] != 'f'), len(err) - 1)   # end of the first (main) flick
    sp = [abs(y[i + 1] - y[i]) / dt for i in range(ri, min(fi + 1, len(y) - 1))]
    s0 = 1 if y[ri] > 0 else -1
    over = any(v * s0 < -w / 2 for v in y[ri:fi + 6])      # crossed the target by more than a quarter body
    corr = sum(1 for i in range(1, len(o['m'])) if o['m'][i] == 'd' and o['m'][i - 1] != 'd')   # separate corrective moves
    on = next((i for i in range(ri, len(err)) if err[i] < w), None)
    return dict(rank=o['rank'], react=o['react'], start=err[ri], pre=pre_move, fd=(fi - ri) * dt, peak=max(sp) if sp else 0, over=over, corr=corr,
                on=(on * dt) if on is not None else None, d=o['d'], why=o['why'])

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=120); ap.add_argument('--level', default='varied'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html('window.__aim = ' + HOOK_RUN.strip() + ';')); srv = serve()
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        res = []
        async def one(h):
            pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
            res.extend(await pg.evaluate('([l, s]) => window.__aim(l, s)', [a.level, a.secs])); await pg.close()
        await few(one(h) for h in HASHES)
        await br.close()
    srv.terminate()
    rows = [r for r in map(analyse, res) if r]
    print(f'{len(rows)} engagements')
    def med(v): v = [x for x in v if x is not None]; return st.median(v) if v else float('nan')
    for name, lo, hi in [('low', 0, .35), ('mid', .35, .65), ('high', .65, 1.01)]:
        g = [r for r in rows if lo <= r['rank'] < hi]; big = [r for r in g if r['start'] > 8]
        if not g: continue
        print(f"{name:4} n={len(g):4}  react {med([r['react'] for r in g]):.2f}s  moved before reacting {med([r['pre'] for r in g]):.1f}deg (90th {sorted(r['pre'] for r in g)[int(len(g)*.9)]:.1f})"
              f"  | flicks >8deg n={len(big)}: start {med([r['start'] for r in big]):.0f}deg, takes {med([r['fd'] for r in big]):.2f}s, peak {med([r['peak'] for r in big]):.0f}deg/s,"
              f" overshoot {100*sum(r['over'] for r in big)/max(1,len(big)):.0f}%, corrections {med([r['corr'] for r in big]):.0f}  | on body after reacting {med([r['on'] for r in g]):.2f}s"
              f" (never in 1.5s: {100*sum(r['on'] is None for r in g)/len(g):.0f}%)")
    from collections import Counter
    big = [r for r in rows if r['pre'] > 8]; print('turned >8deg before reacting:', len(big), 'of', len(rows), dict(Counter(r['why'] for r in big)), ' all:', dict(Counter(r['why'] for r in rows)))
    json.dump(res[:40], open('/private/tmp/claude-501/s/107891499867/scratchpad/aim_samples.json', 'w'))

asyncio.run(main())

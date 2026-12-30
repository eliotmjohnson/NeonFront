"""Whole bot-only matches, headless and as fast as they go, several at once. Shared by tests/bots/brainduel.py and tools/bots/moveprofile.py."""
import asyncio, os, re, socket, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, 'tests')]; import _paths  # noqa: E402
from clips import page_html  # noqa: E402
from _maps import MAPS  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

# __match(o): one full match, 6 v 6 (ACE in your place). o.ranks: 'level' or one rank for everybody; o.old: the team that gets o.base (2 both, -1 none); the other gets o.probe.
HOOK = r'''
window.__match = o => {
  settings.mode = settings.specMode = o.mode; settings.difficulty = settings.specLevel = o.level || 'varied'; settings.specMap = MAP_ID;   /* Spectate has a pick of its own */ window.__begin && window.__begin(o);
  if (window.__on) game.reset(); else { document.getElementById('spectate').click(); window.__on = 1; }
  for (const r of game.roster) if (r.ent.P && !r.player) {
    if (o.mirror) { /* the same six players on both teams, so only the brain differs */
      const i = r.team === 0 ? (r.spare ? 0 : r.ent.rosterIndex) : r.ent.rosterIndex - 6; if (!o.six) o.six = [0, 1, 2, 3, 4, 5].map(k => { const P = makePersona(clamp(o.rank + gauss() * 0.08, 0.02, 0.99), Object.keys(PLAYSTYLES)[(k + (o.seed || 0)) % 6]); rollGuns(P); return P; });
      const P = o.six[i]; r.ent.P = { ...P, q: { ...P.q }, mood: 0, kills: 0, deaths: 0 };
    }
    if (o.old !== 2 && o.old !== r.team) Object.assign(r.ent.P, o.probe || {}); else Object.assign(r.ent.P, o.base || {});
  }
  if (o.mirror) for (const r of game.roster) if (!r.inactive) r.ent.spawn(r.ent.pos.clone(), r.ent.yaw);
  const dt = 1 / 60; let cpu = performance.now(), n = 0;
  game.phase = 'countdown'; intro.end(); game.phaseT = COUNT_LEN - 0.1;
  let live = 0; while (!game.over && n++ < 60 * 1500) { if (game.live) live += dt;
    gameTime += dt; game.updatePhase(dt);
    for (const e of ENTITIES) if (!e.inactive && !e.dead && game.live) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); input.pressed.clear(); window.__each && window.__each(dt, o);
  }
  const rs = game.roster.filter(r => !r.inactive), sum = (t, k) => rs.reduce((a, r) => a + (r.team === t ? r[k] : 0), 0);
  return { scores: [...game.scores], k: [sum(0, 'k'), sum(1, 'k')], secs: Math.round(live), ms: Math.round(performance.now() - cpu), over: game.over, won: game.draw ? -1 : game.winner, stats: window.__out && window.__out(o) };
};'''


async def play(jobs, workers=6, each=None, hook=''):
    """Plays every job (dicts for __match, plus 'map'); calls each(job, result) as they finish. One page per map and worker, so maps aren't rebuilt."""
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(hook + HOOK)); srv = serve(); errs, fails = [], []
    lanes = [[] for _ in range(workers)]; by = {}
    for j in jobs: by.setdefault(j['map'], []).append(j)
    todo = [js[i:i + 6] for js in by.values() for i in range(0, len(js), 6)]; todo.sort(key=len); done = []
    async with async_playwright() as p:
        async def lane():
            br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)   # a browser each: truly side by side
            while todo:
                batch = todo.pop(); pg = None
                try:
                    pg = await br.new_page(viewport={'width': 320, 'height': 200}); pg.set_default_timeout(300000); pg.on('pageerror', lambda e: errs.append(str(e)))
                    await pg.goto(f"http://localhost:{PORT}/{PAGE}#map={batch[0]['map']}&mode={batch[0]['mode']}"); await ready(pg)
                    while batch:
                        r = await pg.evaluate('o => window.__match(o)', {k: v for k, v in batch[0].items() if k != 'map'}); j = batch.pop(0); done.append((j, r)); each and each(j, r)
                except Exception as e:   # a page that didn't start or died: the rest of its matches go back in the queue
                    fails.append(str(e).split('\n')[0]); print('retry:', fails[-1], flush=True)
                    if len(fails) > 12 or any(k in fails[-1] for k in ('TypeError', 'ReferenceError', 'RangeError')): raise   # the game itself went wrong: never just try again
                    todo.insert(0, batch)
                try: pg and await pg.close()
                except Exception: pass
            await br.close()
        await asyncio.gather(*(lane() for _ in lanes))
    srv.terminate()
    if errs: print('PAGE ERRORS', len(errs), errs[:3])
    return done

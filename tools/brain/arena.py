"""Whole bot-only matches, headless and as fast as they go, several at once. Shared by simulate.py (practice data) and tests/brainduel.py."""
import asyncio, os, re, socket, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, 'tests')]
from clips import page_html  # noqa: E402
from _maps import MAPS  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

# __match(o): one full match, 6 v 6 (ACE in your place). o.ranks: 'level' or one rank for everybody; o.old: the team that plays by the plain rules (-1 none).
HOOK = r'''
/* one fixed habit instead of the model, to see whether a choice matters at all: x[0] lost sight, x[1] health */
const HABITS = { stay: (x, c) => (x[0] ? 0 : 1), cover: (x, c) => (x[1] < 0.6 && c[2] ? 2 : 0), holdlost: (x, c) => (x[0] ? 1 : 0), pushlost: (x, c) => (x[0] && c[3] ? 3 : 0), move: (x, c) => (!x[0] && c[4] ? 4 : 0) }, modelChoice = fightChoice;
window.__match = o => {
  fightChoice = o.habit ? (bot, x, can) => (bot.P.oldFight ? 0 : HABITS[o.habit](x, can)) : modelChoice;
  settings.mode = o.mode; settings.difficulty = o.level || 'varied'; FS.explore = o.explore || 0;
  if (window.__on) game.reset(); else { document.getElementById('spectate').click(); window.__on = 1; }
  for (const r of game.roster) if (r.ent.P && !r.player) {
    if (o.mirror) { /* the same six players on both teams, so only the brain differs */
      const i = r.team === 0 ? (r.spare ? 0 : r.ent.rosterIndex) : r.ent.rosterIndex - 6; if (!o.six) o.six = [0, 1, 2, 3, 4, 5].map(k => { const P = makePersona(clamp(o.rank + gauss() * 0.08, 0.02, 0.99), Object.keys(PLAYSTYLES)[(k + (o.seed || 0)) % 6]); rollGuns(P); return P; });
      const P = o.six[i]; r.ent.P = { ...P, q: { ...P.q }, mood: 0, kills: 0, deaths: 0 };
    }
    r.ent.P.oldFight = o.old === 2 || o.old === r.team;
    if (!r.ent.P.oldFight) Object.assign(r.ent.P, o.probe || {}); else Object.assign(r.ent.P, o.base || {});
  }
  if (o.mirror) for (const r of game.roster) if (!r.inactive) r.ent.spawn(r.ent.pos.clone(), r.ent.yaw);
  const S = [], open = [], byEnt = new Map(game.roster.map(r => [r.ent, r])), snap = r => [r.k, r.d, game.scores[r.team], game.scores[1 - r.team], game.roster.reduce((a, q) => a + (q.team === r.team ? q.k : 0), 0), game.roster.reduce((a, q) => a + (q.team !== r.team ? q.k : 0), 0)];
  FS.log = o.explore ? (bot, x, can, arm) => { const r = byEnt.get(bot), s = { x: x.map(v => Math.round(v * 1000) / 1000), can: can.reduce((a, c, i) => a + (c ? 1 << i : 0), 0), arm, t: gameTime, r, a: snap(r), out: [] }; S.push(s); open.push(s); } : null;
  const dt = 1 / 60, HS = [6, 14]; let cpu = performance.now(), n = 0;
  game.phase = 'countdown'; intro.end(); game.phaseT = COUNT_LEN - 0.1;
  while (!game.over && n++ < 60 * 640) {
    gameTime += dt; game.updatePhase(dt);
    for (const e of ENTITIES) if (!e.inactive && !e.dead && game.live) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); input.pressed.clear();
    if (n % 6 === 0) for (let i = open.length - 1; i >= 0; i--) { const s = open[i]; if (gameTime - s.t >= HS[s.out.length]) { const b = snap(s.r); s.out.push(b.map((v, k) => v - s.a[k])); if (s.out.length === HS.length) open.splice(i, 1); } }
  }
  const rs = game.roster.filter(r => !r.inactive), sum = (t, k) => rs.reduce((a, r) => a + (r.team === t ? r[k] : 0), 0); FS.log = null;
  return { scores: [...game.scores], k: [sum(0, 'k'), sum(1, 'k')], secs: Math.round(gameTime - game.start), ms: Math.round(performance.now() - cpu), over: game.over,
    acts: Object.fromEntries(Object.entries(BOT_STATS.acts).filter(([k]) => /^(sense|cover|back-off)/.test(k))), S: S.filter(s => s.out.length === HS.length).map(s => [s.x, s.can, s.arm, s.out]) };
};'''


async def play(jobs, workers=6, each=None):
    """Plays every job (dicts for __match, plus 'map'); calls each(job, result) as they finish. One page per map and worker, so maps aren't rebuilt."""
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); errs, fails = [], []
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
                    if len(fails) > 12: raise
                    todo.insert(0, batch)
                try: pg and await pg.close()
                except Exception: pass
            await br.close()
        await asyncio.gather(*(lane() for _ in lanes))
    srv.terminate()
    if errs: print('PAGE ERRORS', len(errs), errs[:3])
    return done

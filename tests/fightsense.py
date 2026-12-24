"""Fight sense (06f_fightsense.js): it only gets what the player could know, gives the same numbers as the trainer, leaves weak players to the
plain rules, and really makes choices in a match.
    .venv/bin/python tests/fightsense.py
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import page_html, ROOT  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
const run = secs => { for (let i = 0; i < secs * 60; i++) { gameTime += 1 / 60; game.updatePhase(1 / 60); for (const e of ENTITIES) if (!e.inactive && !e.dead && game.live) e.update(1 / 60); updateExplosives(1 / 60); game.update(1 / 60); updateDebris(1 / 60); updateFx(1 / 60); } };
window.__t = mode => {
  settings.mode = mode; settings.difficulty = 'master'; const spec = document.getElementById('spectate'); if (window.__on) game.reset(); else spec.click(); window.__on = 1;
  game.phase = 'countdown'; intro.end(); game.phaseT = COUNT_LEN - 0.1;
  const o = { facts: 0, leaks: [], bad: 0, weak: 0, n: 0 }, real = fightFacts;
  /* at every real choice: change what the player can't know and ask again */
  fightFacts = (bot, lost, foe, E, cover) => {
    const x = real(bot, lost, foe, E, cover), hidden = ENTITIES.filter(e => e.team !== bot.team && !e.dead && !e.inactive), was = hidden.map(e => [e.health, e.pos.clone(), e.mag.mag, e.reloading]); o.facts++;
    if (x.some(v => !Number.isFinite(v))) o.bad++; o.n = x.length;
    for (const e of hidden) { e.health = 1; e.mag.mag = 0; e.reloading = !e.reloading; if (lost || e !== foe.e) e.pos.add(V3(7, 0, -9)); }
    const y = real(bot, lost, foe, E, cover); hidden.forEach((e, i) => { [e.health, , e.mag.mag, e.reloading] = was[i]; e.pos.copy(was[i][1]); });
    x.forEach((v, i) => { if (Math.abs(v - y[i]) > 1e-9 && !o.leaks.includes(i)) o.leaks.push(i); }); return x;
  };
  for (const k in BOT_STATS.acts) delete BOT_STATS.acts[k]; run(60); o.acts = Object.fromEntries(Object.entries(BOT_STATS.acts).filter(([k]) => k.startsWith('sense:')));
  for (const k in BOT_STATS.acts) delete BOT_STATS.acts[k]; for (const r of game.roster) if (r.ent.P) r.ent.P.ab = botAbilities(0.05, { ...r.ent.P.q, sense: 0 }); run(30); o.weak = Object.keys(BOT_STATS.acts).filter(k => k.startsWith('sense:')).length;
  fightFacts = real; return o;
};
window.__vals = xs => xs.map(x => fightValues(FS.net, x));
'''
bad = []
def ok(c, what): print(('ok    ' if c else 'FAIL  ') + what); c or bad.append(what)

async def main():
    if not os.path.exists(f'{ROOT}/src/06e_fightnet.js'): print('fightsense: SKIPPED, no trained model in src/ (parked: it did not win more than the rules)'); return
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); errs = []
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await br.new_page(viewport={'width': 320, 'height': 200}); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for m in ('tdm', 'hp'):
            o = await pg.evaluate('m => window.__t(m)', m); print(m, o)
            ok(o['facts'] > 50 and not o['leaks'], f"{m}: {o['facts']} choices, none changes with hidden positions, health or ammo {o['leaks']}"); ok(not o['bad'], f'{m}: every input is a real number')
            ok(sum(o['acts'].values()) > 5, f'{m}: it does overrule the rules now and then'); ok(o['weak'] == 0, f'{m}: weak players are left to the plain rules')
        f = f'{ROOT}/tools/brain/data/parity.json'
        if os.path.exists(f):
            d = json.load(open(f)); v = await pg.evaluate('x => window.__vals(x)', d['x']); far = max(abs(a - b) for r, s in zip(v, d['q']) for a, b in zip(r, s)); ok(far < 0.01, f'same numbers as the trainer (furthest off {far:.4f})')
        await br.close()
    srv.terminate(); ok(not errs, f'no page errors {errs[:2]}'); print('fightsense: ALL PASS' if not bad else f'fightsense: {len(bad)} FAIL')

asyncio.run(main())

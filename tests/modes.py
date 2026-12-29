"""The rules of the newer modes, by their numbers (Eliot's, 2026-12-28), played through the real loop with everyone placed by hand.
    .venv/bin/python tests/modes.py [dom ...]        --plant: break each rule once in the page; every one of them must then be noticed"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t), near = (a, b, d) => Math.abs(a - b) <= d, DT = 1 / 60;
const says = []; { const old = game.say; game.say = function (t, c, b) { says.push(t); old.call(this, t, c, b); }; }
/* everyone stands where `put` says; bots don't think or shoot */
const spot = new Map(), put = (slot, p) => spot.set(slot, p.clone()), away = i => MAP.toWorld(...nearestWalkable(1 + i % 6, i < 6 ? MAP.h - 2 : 1));
const E = i => game.roster[i].ent, hold = () => { for (let i = 0; i < 12; i++) { const e = E(i); if (e.dead) continue; e.pos.copy(spot.get(i) || away(i)); e.vel.set(0, 0, 0); e.health = 100; } };
const run = (s, stop) => { let t = 0; while (t < s && !(stop && stop())) { gameTime += DT; t += DT; hold(); game.update(DT); } return t; };
const start = mode => { settings.mode = mode; $('play').click(); intro.end(); game.phase = 'live'; game.start = gameTime; spot.clear(); says.length = 0; hold(); };
const RULES = {
  dom() {
    start('dom'); const [A, B, C] = DOM.flags, cell = (f, k = 0) => f.cells[k];
    must(DOM.flags.length === 3 && DOM.flags.every(f => f.owner < 0), 'three flags, all untaken'); put(0, cell(B)); let t = run(15, () => B.owner === 0); must(near(t, 10, 0.1), `one player takes a flag in 10 s (${t.toFixed(2)})`); must(says.includes('WE TOOK B'), 'and it is called out');
    put(1, cell(A)); put(2, cell(A, 1)); t = run(15, () => A.owner === 0); must(near(t, 6, 0.1), `two in 6 s (${t.toFixed(2)})`);
    for (const i of [1, 2, 3, 4]) put(i, cell(C, i)); t = run(15, () => C.owner === 0); must(near(t, 4, 0.1), `four in 4 s, like three (${t.toFixed(2)})`);
    spot.clear(); says.length = 0; put(6, cell(B)); t = run(5); must(B.owner === 0 && near(B.pv, 0.5, 0.02), 'half way the old owner still has it'); must(says.filter(s => s === 'LOSING B').length === 1, 'LOSING B, once'); spot.clear(); run(8); must(near(B.pv, 0.5, 0.02) && B.pt === 1, 'they leave: their progress stays');
    put(6, cell(B)); put(0, cell(B, 1)); run(3); must(B.both && near(B.pv, 0.5, 0.02), 'both on it: nothing moves'); must(MODES.dom.markers(player).length === 2 && flagLook(B, 0) === '#ffd23d' && flagShape(B, 0) === 'circle', 'contested is yellow and keeps the holder\'s shape'); spot.delete(6); t = run(9, () => B.pv === 0); must(near(t, 5, 0.1), `the owner clears it at the same speed (${t.toFixed(2)})`);
    spot.clear(); put(6, cell(B)); t = run(15, () => B.owner === 1); must(near(t, 10, 0.1) && says.includes('ENEMY TOOK B'), `an enemy flag flips in one step (${t.toFixed(2)})`); must(flagShape(B, 0) === 'triangle' && flagLook(B, 0) === '#ff3b4e', 'theirs is a red triangle');
    spot.clear(); game.scores = [0, 0]; DOM.pay = 5; run(20.05); must(game.scores[0] === 8 && game.scores[1] === 4, `a point per flag every 5 s (${game.scores})`); const s0 = [...game.scores]; game.notifyKilled(E(7), E(1), 'x', false); must(game.scores.join() === s0.join(), 'a kill gives the team nothing');
    resetFlags(); put(1, cell(B)); run(4); spot.clear(); put(7, cell(B)); run(3); must(B.pt === 0 && near(B.pv, 0.1, 0.02), 'on an untaken flag they first clear yours'); run(3); must(B.pt === 1 && near(B.pv, 0.2, 0.03), 'then build their own');
    resetFlags(); A.owner = 0; C.owner = 1; put(6, cell(A)); run(11); must(!DOM.flip && domHome(0) === A, 'a lost home flag alone moves nobody'); spot.clear(); put(1, cell(C)); run(11); must(DOM.flip && domHome(0) === C && domHome(1) === A, 'sides swapped: the spawns flip');
    { DOM.flip = false; const q = [0, 1].map(t => { const r = game.roster[t ? 6 : 1], L = SPAWN_CANDIDATES.map(c => [MODES.dom.spawnScore(r, c.p), c.p]).sort((a, b) => b[0] - a[0]).slice(0, 12); return L.filter(l => l[1].distanceTo(domHome(t).center) < l[1].distanceTo(domHome(1 - t).center)).length; }); must(q[0] === 12 && q[1] === 12, `spawns lean to the home flag (${q} of 12)`); }
    game.scores = [198, 150]; A.owner = B.owner = 0; C.owner = 1; spot.clear(); DOM.pay = 0.1; run(1); must(game.over && game.winner === 0 && game.scores[0] === 200, 'first to 200 wins');
    start('dom'); DOM.flags[0].owner = 1; game.scores = [3, 9]; game.start = gameTime - 600; run(0.2); must(game.over && game.winner === 1, 'ahead after 10 minutes wins');
    must(twoWin(0, 100, 100, 300) && !twoWin(0, 50, 150, 300) && twoWin(0, 190, 194, 300), 'bots: two flags are enough only when they are');
  },
};
const PLANT = { dom: [() => { DOM_T[0] = 8; }, () => { DOM_T[1] = 7; }, () => { DOM_T[2] = 5; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { f(dt); for (const q of DOM.flags) if (!q.counts[0] && !q.counts[1]) q.pv = 0; }; }, () => { MODES.dom.kill = k => game.scores[k.K.team]++; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { const p = DOM.pay; f(dt); if (DOM.pay > p) DOM.pay -= 1; }; }, () => { MODES.dom.limit = 150; }, () => { DOM_COL.both = '#ff9a3d'; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { f(dt); DOM.flip = false; }; }] };
window.__rules = (mode, plant) => { if (plant >= 0) PLANT[mode][plant](); out.length = 0; try { RULES[mode](); } catch (e) { out.push('FAIL stopped: ' + e.message); } return out; };
window.__plants = Object.fromEntries(Object.entries(PLANT).map(([k, v]) => [k, v.length])); window.__modes = Object.keys(RULES);
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), PAGE), 'w').write(page_html(HOOK)); srv = serve(); bad = 0; plant = '--plant' in sys.argv
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(mode, k=-1):
            pg = await b.new_page(viewport={'width': 640, 'height': 400}); err = []; pg.on('pageerror', lambda e: err.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire'); await ready(pg); r = await pg.evaluate('([m, k]) => __rules(m, k)', [mode, k]); await pg.close(); return r + err
        pg = await b.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); modes = await pg.evaluate('__modes'); n = await pg.evaluate('__plants'); await pg.close()
        for m in [m for m in modes if m in sys.argv] or modes:
            r = await one(m); print(f'== {m}'); print('\n'.join(r)); bad += sum(x.startswith('FAIL') for x in r)
            for k in range(n.get(m, 0) if plant else 0):
                r = [x for x in await one(m, k) if x.startswith('FAIL')]; print(f"{'noticed' if r else 'FAIL not noticed'}: broken rule {k + 1}  {r[0][5:] if r else ''}"); bad += not r
        await b.close()
    srv.terminate(); print('MODES: ' + ('FAILED' if bad else 'ALL PASS')); return bool(bad)
if __name__ == '__main__': sys.exit(asyncio.run(main()))

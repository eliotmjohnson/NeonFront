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
  demo() {
    const work = new Map(), side = s => { const b = s.block, t = s.turn % 2, L = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([x, y]) => MAP.walkable(s.x + x, s.y + y)), [x, y] = L[0]; return V3(x ? (x > 0 ? b.maxx + 0.7 : b.minx - 0.7) : s.at.x, s.at.y, y ? (y > 0 ? b.maxz + 0.7 : b.minz - 0.7) : s.at.z); }, go = (s, stop) => run2(s, stop);
    const run2 = (s, stop) => { let t = 0; while (t < s && !(stop && stop())) { gameTime += DT; t += DT; game.updatePhase(DT); hold(); for (let i = 1; i < 12; i++) E(i).using = E(i).dead ? null : work.get(i) || null; game.update(DT); } return t; };
    const nBlocks = BLOCKS.length, rows = MAP_DEF.rows; start('demo'); const [A, B] = DEMO.sites;
    must(DEMO.att === 0 && DEMO.round === 1 && near(game.timeLeft(), 150, 0.1), 'round one: Vanguard attacks, 2:30 on the clock'); must(BLOCKS.length === nBlocks + 2 && MAP.at(A.x, A.y) === 'c' && !MAP.walkable(A.x, A.y), 'the machines are solid, bots walk round them');
    put(1, side(A)); work.set(1, A); let t = go(8, () => A.bomb); must(near(t, 5, 0.1) && says.includes('CHARGE PLANTED AT A'), `planting takes 5 s (${t.toFixed(2)})`); work.clear();
    A.bomb = null; work.set(1, A); go(3); work.clear(); go(0.1); work.set(1, A); t = go(8, () => A.bomb); must(near(t, 5, 0.1), `letting go starts it over (${t.toFixed(2)})`); work.clear();
    A.bomb = null; work.set(1, A); go(3); E(1).die(E(7), false, 'x'); go(0.1); must(!A.user && !A.bomb && A.prog === 0, 'dying starts it over'); work.clear(); spot.clear(); go(4);
    put(2, side(A)); put(3, side(A)); work.set(2, A); work.set(3, A); t = go(8, () => A.bomb); must(near(t, 5, 0.1), `two at once are no faster (${t.toFixed(2)})`); work.clear(); spot.clear();
    put(4, side(A)); must(!demoUse(E(4)), 'attackers can\'t touch a ticking charge'); spot.clear(); put(6, side(A)); hold(); must(demoUse(E(6)) === A && !demoUse(E(7)), 'defenders can, from beside it only');
    work.set(6, A); go(3); work.clear(); go(0.1); must(A.bomb && A.prog === 0, 'letting go of a defusal starts it over'); work.set(6, A); t = go(8, () => !A.bomb); must(near(t, 5, 0.1) && says.some(s => s === 'CHARGE AT A DEFUSED'), `defusing takes 5 s (${t.toFixed(2)})`); work.clear(); spot.clear();
    A.bomb = { t: gameTime, by: E(1), beep: 0 }; const l0 = game.timeLeft(); t = go(60, () => A.dead); must(near(t, 45, 0.1), `it blows after 45 s (${t.toFixed(2)})`); must(near(game.timeLeft(), l0 - 45 + 150, 0.3), `and gives 2:30 more (${game.timeLeft().toFixed(1)})`); must(A.block.maxy - A.block.miny < 0.8 && !DEMO.over, 'the wreck is lower, the round goes on'); put(1, side(A)); hold(); must(!demoUse(E(1)), 'nothing left to do there'); spot.clear();
    game.start = gameTime - game.length + 1; B.bomb = { t: gameTime - 40, by: E(1), beep: 0 }; go(3); must(!DEMO.over && game.timeLeft() <= 0, 'a planted charge plays out past zero'); game.notifyKilled(E(7), E(1), 'x', false); game.notifyKilled(E(8), E(1), 'x', false); go(3); must(DEMO.over && game.scores.join() === '1,0', 'both destroyed: the attackers win the round');
    const p0 = startSlot(0, 0).pos.clone(), p1 = startSlot(1, 0).pos.clone(); spot.clear(); t = 0; { let n = 0; while (DEMO.round < 2 && n++ < 400) { gameTime += DT; game.update(DT); } }
    must(DEMO.att === 1 && endOf(0) === 1 && E(1).pos.distanceTo(p1) < 12 && E(6).pos.distanceTo(p0) < 12, 'round two: the teams swapped ends'); must(E(1).team === 0 && !A.dead && near(A.block.maxy - A.block.miny, SITE.h, 1e-6) && game.phase === 'countdown', 'everyone keeps their team, the machines are whole, a countdown runs');
    t = go(12, () => game.phase === 'live'); must(t < 6 && near(game.timeLeft(), 150, 0.2), `the next round starts after ${t.toFixed(1)} s with a full clock`); put(6, side(B)); hold(); must(demoUse(E(6)) === B, 'now Syndicate plants'); spot.clear();
    { const mid = r => { const a = demoEnd(r.team), b = demoEnd(1 - r.team), L = SPAWN_CANDIDATES.map(c => [MODES.demo.spawnScore(r, c.p), c.p]).sort((x, y) => y[0] - x[0]).slice(0, 10); return L.filter(l => l[1].distanceTo(a) < l[1].distanceTo(b)).length; }; const q = [mid(game.roster[1]), mid(game.roster[6])]; must(q.join() === '10,10', `everyone comes back on their own side of this round (${q} of 10)`); }
    game.start = gameTime - 151; go(0.1); must(DEMO.over && game.scores.join() === '2,0' && game.over && game.winner === 0, 'time out: the defenders win it, and two rounds win the match');
    start('demo'); must(!SWAP && DEMO.att === 0 && game.scores.join() === '0,0' && !DEMO.sites.some(s => s.dead || s.bomb), 'a new match starts clean');
    const next = () => { const r = DEMO.round; let n = 0; while (DEMO.round === r && n++ < 400) { gameTime += DT; game.update(DT); } go(12, () => game.phase === 'live'); };
    game.start = gameTime - 151; go(0.1); next(); game.start = gameTime - 151; go(0.1); must(game.scores.join() === '1,1' && !game.over, 'one each'); DEMO.kills = [3, 9]; next(); must(DEMO.round === 3 && DEMO.att === 0 && !SWAP, 'the third round: the team with more kills defends'); DEMO.over = 0;
    { player.dead = false; player.onGround = true; spot.set(0, side(A)); hold(); const v = game.roster[0].ent.team; const p = MODES.demo.prompt(E(0)); must(!!p && /plant/.test(p.html) && /E|Reload|reload/.test(p.html), 'it says what to press: ' + (p && p.html.replace(/<[^>]*>/g, ''))); }
    must(MODES.demo.markers(player).length === 1 && MODES.demo.markers({ pos: V3(500, 0, 500) }).length === 2, 'a marker on each machine, not on the one you stand at');
    start('tdm'); must(BLOCKS.length === nBlocks && MAP.rows === rows, 'every other mode gets the map back as it was');
  },
  breach() {
    start('breach'); const n = MAP_DEF.breach.gates, W = BR.ways[1].L, stand = (slot, d = 0) => { const q = BR.pos; put(slot, V3(q.x + (d || (slot % 3) * 0.8), BR.pos.y - DRONE_Y, q.z)); }, ride = (L, s, stop) => { let t = 0; spot.clear(); while (t < s && !(stop && stop())) { for (const i of L) stand(i); t += run(DT); } return t; }, m = () => BR.u * W, fresh = () => { start('breach'); };
    must(BR.gates.length === n * 2 && game.length === 480 && near(BR.u, 0, 1e-6), `the drone starts in the middle, ${n} gates each, 8 minutes`);
    ride([0], 3); must(near(m(), 2.7, 0.05), `one pushes it at 0.9 m/s (${(m() / 3).toFixed(2)})`); let a = m(); ride([0, 1], 3); must(near(m() - a, 3.6, 0.06), `two at 1.2 (${((m() - a) / 3).toFixed(2)})`); a = m(); ride([0, 1, 2, 3], 1); must(near(m() - a, 1.5, 0.05), `three or more at 1.5 (${(m() - a).toFixed(2)})`);
    a = m(); stand(0); stand(7); run(2); must(near(m(), a, 0.01) && BR.who === 2 && says.includes('DRONE CONTESTED') && brCol(0) === '#ffd23d', 'both teams there: it stops, yellow'); spot.clear();
    stand(0, 5.9); run(0.1); must(BR.on[0] === 1, 'near enough at 5.9 m'); stand(0, 6.2); run(0.1); must(BR.on[0] === 0, 'not at 6.2 m'); spot.clear();
    fresh(); ride([0], 4); spot.clear(); a = m(); run(9.8); must(near(m(), a, 0.01), 'left alone it waits 10 s'); run(3); must(m() < a - 1 && m() > a - 2.2, `then drifts back slowly (${(a - m()).toFixed(1)} m in 3 s)`);
    fresh(); const g = BR.gates.find(q => q.t === 1 && q.i === 1); ride([0, 1, 2], 60, () => g.prog > 0); a = m(); let t = ride([0, 1, 2], 30, () => g.cut); must(near(t, 15, 0.15), `a gate takes 15 s, however many (${t.toFixed(1)})`); must(game.scores[0] === 1 && says.includes('GATE CUT') && near(m(), a, 0.02), 'it stands still for that; a gate is a point');
    ride([7], 40, () => BR.u < 0); must(g.cut && BR.u < 0, 'pushed back, the cut gate stays open'); ride([0], 60, () => BR.u > g.u + 0.03); must(BR.u > g.u && BR.gates.filter(q => q.cut).length === 1, 'and can be passed'); 
    { const g2 = BR.gates.find(q => q.t === 1 && q.i === 2); ride([0, 1, 2], 60, () => g2.prog > 0.4); ride([7], 3); must(g2.prog === 0, 'an unfinished cut is lost once the drone is pushed away'); }
    for (const q of BR.gates) if (q.t === 1) q.cut = true; must(rules().respawn(game.roster[7]) === 5 && rules().respawn(game.roster[1]) === 3, 'all gates cut: those defenders wait 5 s, the others 3'); ride([0, 1, 2], 90, () => BR.hack[0].prog > 0); t = ride([0, 1, 2], 30, () => game.over); must(near(t, 15, 0.15) && game.over && game.winner === 0 && BR.won === 0, `15 s at the core win at once (${t.toFixed(1)})`); breachVisuals(gameTime + 9); must(game.roster.filter(r => r.team === 1 && !r.inactive).every(r => r.ent.dead || r.ent.offA === 1), 'the other team shuts down');
    fresh(); must(BR.won < 0 && game.roster.every(r => !r.ent.offA) && BR.gates.every(q => !q.cut), 'a new match starts clean'); BR.gates.find(q => q.t === 0 && q.i === 1).cut = true; BR.far = [0.9, 0.3]; game.start = gameTime - 481; run(0.2); must(game.over && game.winner === 1, 'time out: more gates win');
    fresh(); BR.far = [0.31, 0.2]; game.start = gameTime - 481; run(0.2); must(game.over && game.winner === 0, 'level on gates: the furthest push wins');
    fresh(); stand(0); run(0.1); BR.far = [0.31, 0.2]; game.start = gameTime - 481; ride([0], 6); must(!game.over, 'someone at the drone: it plays on past zero'); spot.clear(); t = run(9, () => game.over); must(near(t, 3, 0.1), `until it has been alone for 3 s (${t.toFixed(1)})`);
    fresh(); BR.u = 0.1; placeDrone(); BR.far = [0.2, 0.2]; game.start = gameTime - 481; run(0.1); must(!game.over && BR.extra > 0 && says.includes('NEXT GATE WINS'), 'dead level: once more from the middle'); run(3); must(BR.u === 0 && !BR.back && near(game.timeLeft(), 117, 2), '2 minutes for it'); ride([7, 8, 9], 100, () => game.over); must(game.over && game.winner === 1 && game.scores[1] === 1, 'the next gate wins');
    fresh(); BR.far = [0, 0]; game.start = gameTime - 481; run(0.1); run(125, () => game.over); must(game.over && game.draw, 'nobody gets one: a draw');
    { const s0 = game.scores.join(); fresh(); game.notifyKilled(E(7), E(1), 'x', false); must(game.scores.join() === '0,0', 'a kill gives the team nothing'); }
    { BR.gates.find(q => q.t === 1 && q.i === 1).cut = true; BR.u = 0.55; placeDrone(); const best = t => SPAWN_CANDIDATES.map(c => [breachSpawn(game.roster[t ? 7 : 1], c.p), c.p]).sort((x, y) => y[0] - x[0]).slice(0, 12).map(q => q[1]), D = p => Math.hypot(p.x - BR.pos.x, p.z - BR.pos.z), A = best(0), B = best(1); must([...A, ...B].every(p => D(p) >= 20), 'nobody comes back within 20 m of the drone'); must(A.every(p => wayNear(p).u < g.u + 0.02), 'attackers behind the last gate they cut'); }
    start('tdm'); must(!BLOCKS.some(b => b.site) && MAP.rows === MAP_DEF.rows, 'every other mode gets the map back as it was');
  },
};
const PLANT = { dom: [() => { DOM_T[0] = 8; }, () => { DOM_T[1] = 7; }, () => { DOM_T[2] = 5; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { f(dt); for (const q of DOM.flags) if (!q.counts[0] && !q.counts[1]) q.pv = 0; }; }, () => { MODES.dom.kill = k => game.scores[k.K.team]++; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { const p = DOM.pay; f(dt); if (DOM.pay > p) DOM.pay -= 1; }; }, () => { MODES.dom.limit = 150; }, () => { DOM_COL.both = '#ff9a3d'; }, () => { const f = MODES.dom.tick; MODES.dom.tick = dt => { f(dt); DOM.flip = false; }; }],
  demo: [() => { DEMO_T.plant = 4; }, () => { DEMO_T.defuse = 6; }, () => { DEMO_T.fuse = 40; }, () => { DEMO_T.more = 100; }, () => { const f = MODES.demo.tick; MODES.demo.tick = dt => { const q = DEMO.sites.map(s => s.prog); f(dt); DEMO.sites.forEach((s, i) => { if (!s.user && q[i] > 0 && q[i] < 0.95 && !s.dead) s.prog = q[i]; }); for (const s of DEMO.sites) if (s.user && s.keep) { s.prog = Math.max(s.prog, s.keep); s.keep = 0; } else if (!s.user && s.prog) s.keep = s.prog; }; },
    () => { MODES.demo.timeUp = () => { if (!DEMO.over) endRound(1 - DEMO.att); return true; }; }, () => { const f = MODES.demo.tick; MODES.demo.tick = dt => { const r = DEMO.round; f(dt); if (DEMO.round !== r) SWAP = false; }; }, () => { MODES.demo.limit = 3; }, () => { const f = MODES.demo.tick; MODES.demo.tick = dt => { const r = DEMO.round; f(dt); if (DEMO.round === 3 && r === 2) DEMO.att = 1 - DEMO.att; }; }, () => { MODES.demo.spawnScore = () => 0; }],
  breach: [() => { BR_T.speed[0] = 1; }, () => { BR_T.speed[2] = 1.3; }, () => { BR_T.near = 7; }, () => { BR_T.idle = 6; }, () => { BR_T.drift = 1.2; }, () => { BR_T.cut = 12; }, () => { BR_T.hack = 20; }, () => { BR_T.late = 3; }, () => { BR_T.last = 0; }, () => { BR_T.extra = 60; }, () => { MODES.breach.timeUp = () => false; }, () => { MODES.breach.kill = k => game.scores[k.K.team]++; }, () => { const f = MODES.breach.tick; MODES.breach.tick = dt => { f(dt); if (BR.who === 1) for (const q of BR.gates) if (q.t === 1) q.cut = false; }; }, () => { MODES.breach.length = 600; }] };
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

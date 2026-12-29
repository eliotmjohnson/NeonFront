"""Zenith Station checks: layout (symmetry, what connects by walking and what only by jumping, pens out of sight),
the player clearing every jump the bots are told about, bots of each rank crossing them, a missed jump being fatal,
and nobody inside the hull. --shots also saves screenshots to tests/out/zen_*.png.

    .venv/bin/python tests/maps/zenith.py [--shots]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, glob, os, re, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, SLOT

HOOK = r'''
window.__layout = () => {
  const out = {}, W = MAP.w, H = MAP.h, swap = { a: 'b', b: 'a' };
  let bad = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = MAP.at(x, y); if ((swap[c] || c) !== MAP.at(W - 1 - x, H - 1 - y)) bad++; }
  out.asymmetric = bad; out.size = W + 'x' + H; out.badRows = MAP.rows.filter(r => r.length !== W).length;
  const flood = jumps => { const seen = new Set(), st = [MAP.cellOf(SPAWNS[0][0])]; seen.add(st[0][1] * W + st[0][0]);
    while (st.length) { const [x, y] = st.pop(), nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]; if (jumps) for (const L of JUMP_LINKS.get(y * W + x) || []) nb.push([L.to % W, (L.to / W) | 0]);
      for (const [a, b] of nb) if (MAP.walkable(a, b) && !seen.has(b * W + a)) { seen.add(b * W + a); st.push([a, b]); } } return seen; };
  const walk = flood(false), all = flood(true); let total = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAP.walkable(x, y)) total++;
  out.floor = total; out.unreachable = total - all.size;
  out.hills = HP.hills.map(h => { const c = h.cells.map(p => { const [x, y] = MAP.cellOf(p); return y * W + x; }); return [h.name, c.every(i => walk.has(i)) ? 'walk' : c.every(i => !walk.has(i)) ? 'jump only' : 'MIXED', c.length]; });
  out.links = [...JUMP_LINKS.values()].flat().filter(l => !l.box).reduce((o, l) => { o[l.n] = (o[l.n] || 0) + 1; return o; }, {});
  let see = 0; const pen = []; for (let x = 6.4; x < 14; x += 0.7) for (let y = 34.3; y < 37; y += 0.6) { const p = gridToWorld(x, y); if (MAP.floorUnder(p.x, p.z)) pen.push(p); }
  for (const p of pen) for (let i = 0; i < 6; i++) { const q = startSlot(1, i).pos; for (const h of [0.6, 1.65]) if (lineClear(V3(p.x, 1.65, p.z), V3(q.x, h, q.z))) see++; }
  out.penSight = see;
  const stuck = []; for (const t of [0, 1]) for (let i = 0; i < 6; i++) { const q = startSlot(t, i).pos; if (!MAP.floorUnder(q.x, q.z) || BLOCKS.some(b => q.x + 0.4 > b.minx && q.x - 0.4 < b.maxx && q.z + 0.4 > b.minz && q.z - 0.4 < b.maxz)) stuck.push([t, i]); }
  out.badSlots = stuck;
  const long = []; for (const [x, y] of all2()) { const p = MAP.toWorld(x, y, 1.6); for (const d of [V3(1, 0, 0), V3(0, 0, 1)]) long.push(Math.min(rayWorld(p, d, 200), 200)); }
  const rng = [[3, 5], [16, 31]].map(([x, y]) => { let n = 0; while (MAP.hasFloor(x, y + n) && gridLOS(x, y, x, y + n)) n++; return n * CELL; }); out.spineSight = rng[0];
  return out;
  function all2() { return [...all].map(i => [i % W, (i / W) | 0]); }
};
/* The player, with real input: run up, jump at the edge, thruster near the top when the gap is 3 cells. */
window.__playerJumps = (gun) => {
  const box = false;
  if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); const fails = []; let n = 0; const dt = 1 / 60;
  for (const [i, ls] of JUMP_LINKS) for (const L of ls) {
    if (!!L.box !== box) continue;
    n++; const a = MAP.toWorld(i % MAP.w, (i / MAP.w) | 0), b = MAP.toWorld(L.to % MAP.w, (L.to / MAP.w) | 0), d = b.clone().sub(a).normalize();
    player.spawn(a.clone().addScaledVector(d, -2.4), yawTo(a, b)); if (gun) { player.give([WEAPONS[gun], WEAPONS.sidearm]); player.onSwitch(); } player.pitch = 0; input.down.clear(); input.down.add('KeyW'); input.down.add('ShiftLeft');
    let ok = false, jumped = false, boosted = false;
    for (let k = 0; k < 200; k++) {
      gameTime += dt; const s = player.pos.clone().sub(a).dot(d);
      if (!jumped && s > 1.2) { input.pressed.add('Space'); jumped = true; }
      else if (jumped && !boosted && L.n === 3 && player.vel.y < 0.5) { input.pressed.add('Space'); boosted = true; }
      player.update(dt); input.pressed.clear();
      if (jumped && player.onGround && s > 3) { ok = player.pos.y >= 0; break; } if (player.pos.y < -3) break;
    }
    if (!ok) fails.push([i % MAP.w, (i / MAP.w) | 0, L.n]);
  }
  input.down.clear();
  /* No jump at all: you fall, stay outside the hull, and die. */
  const [i, L] = [...JUMP_LINKS].flatMap(([i, ls]) => ls.filter(l => !l.box).map(l => [i, l]))[0], a = MAP.toWorld(i % MAP.w, (i / MAP.w) | 0), b = MAP.toWorld(L.to % MAP.w, (L.to / MAP.w) | 0);
  player.spawn(a, yawTo(a, b)); input.down.add('KeyW'); input.down.add('ShiftLeft'); let inHull = 0, t = 0;
  for (; t < 6 && !player.dead; t += dt) { gameTime += dt; player.update(dt); if (player.pos.y < -0.5 && player.pos.y > -4 && MAP.floorUnder(player.pos.x, player.pos.z)) inHull++; }
  input.down.clear();
  return { jumps: n, failed: fails, missedJumpKills: player.dead, secondsToDie: +t.toFixed(1), framesInsideHull: inHull };
};
window.__botJumps = (rank, reps, box = false, gun = 'rifle') => {
  if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); const dt = 1 / 60, b = game.roster[6].ent; let n = 0, ok = 0, fell = 0, stuck = 0; const where = {}, ex = [];
  for (const r of game.roster) if (r.ent !== b) { r.ent.dead = true; }
  for (let rep = 0; rep < reps; rep++) for (const [i, ls] of JUMP_LINKS) for (const L of ls) {
    if (!!L.box !== box) continue;
    n++; const a = MAP.toWorld(i % MAP.w, (i / MAP.w) | 0), g = MAP.toWorld(L.to % MAP.w, (L.to / MAP.w) | 0);
    b.P.rank = rank; b.P.gun = gun; b.P.ab = botAbilities(rank, b.P.q); b.spawn(a, Math.random() * 6); b.nextThink = 1e9;
    b.state = 'plan'; const p = g.clone(); p.gap = { from: a, n: L.n, box: L.box }; b.path = [p]; b.pathIdx = 0; let res = 'stuck';
    for (let k = 0; k < 360; k++) { gameTime += dt; b.update(dt); if (b.pos.y < -3) { res = 'fell'; break; } if (b.onGround && !b.gap && b.pos.y > -0.1 && Math.hypot(b.pos.x - g.x, b.pos.z - g.z) < 6 && b.pos.distanceTo(a) > L.n * CELL + 1.5) { res = 'ok'; break; } }
    if (res === 'ok') ok++; else { if (res === 'fell') fell++; else stuck++; where[L.n] = (where[L.n] || 0) + 1; if (res === 'stuck' && ex.length < 6) ex.push([i % MAP.w, (i / MAP.w) | 0, L.n, +(b.pos.x - g.x).toFixed(1), +b.pos.y.toFixed(1), +(b.pos.z - g.z).toFixed(1), +(b.pos.distanceTo(a)).toFixed(1), JSON.stringify(b.gap), b.pathIdx, b.path.length, b.state]); }
  }
  return { rank, tries: n, ok, fell, stuck, byGap: where, stuckAt: ex };
};
window.__shot = (px, py, pz, tx, ty, tz, t, fov = 80, step = 0) => { game.state = 'menu'; for (const id of ['menu', 'hud']) if ($(id)) $(id).style.display = 'none'; vmPass.enabled = false; for (const b of barriers) b.visible = false; space.t = t; updateSpace(0.001); for (let i = 0; i < step; i++) updateSpace(1 / 30);
  camera.position.set(px, py, pz); camera.up.set(0, 1, 0); camera.lookAt(tx, ty, tz); camera.fov = vfov(fov); camera.updateProjectionMatrix(); composer.render(); };
'''


def page_html():
    src = open(f'{ROOT}/src/shell.html').read(); js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    body = body.replace('/*TEST_HOOK*/', HOOK).replace('requestAnimationFrame(frame);\n', '')
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    return re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)


VIEWS = {   # name: camera x y z, look x y z, scenery time, fov
    'dock': (-22, 1.65, 52, 0, 3, 0, 10), 'spine': (-42, 1.65, 44, -42, 1.4, -40, 60), 'island': (-41, 1.65, 26, -24, 0.6, 20, 40),
    'gap': (-36.6, 1.65, 20, -30, -14, 14, 40), 'core': (-10, 1.65, 6, 8, 1.5, -10, 30), 'habitat': (20, 1.65, 26, 30, 1.4, 34, 30),
    'ship': (0, 1.65, 26, 0, 60, -40, 42, 100), 'high': (70, 45, 85, 0, -6, 0, 40), 'far': (150, 90, 210, 0, -30, 0, 40), 'under': (75, -25, 60, 0, -50, 0, 30), 'east': (24, 1.65, 47, 120, 4, 0, 25),
}


async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html()); srv = serve(); ok = True
    def check(good, msg):
        nonlocal ok; ok = ok and good; print('PASS' if good else 'FAIL', msg)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        pg = await b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=zenith'); await ready(pg)
        L = await pg.evaluate('window.__layout()'); print(L)
        check(L['asymmetric'] == 0 and L['badRows'] == 0, 'same layout for both teams')
        check(L['unreachable'] == 0, 'every floor cell can be reached')
        check({h[0]: h[1] for h in L['hills']} == {'Reactor Core': 'walk', 'West Island': 'jump only', 'East Island': 'jump only', 'North Habitat': 'walk', 'South Habitat': 'walk'}, 'islands only by jumping, the rest on foot')
        check(L['penSight'] == 0, 'the starting pens cannot see each other'); check(not L['badSlots'], 'all starting spots are clear floor')
        if '--shots' in sys.argv:
            for n, v in VIEWS.items():
                await pg.evaluate(f"window.__shot({','.join(map(str, v))})"); await pg.screenshot(path=f'zen_{n}.png')
        # Each on its own page, at the same time: the player and bots with a normal gun, the slowest one and the fastest one.
        async def on_page(js):
          async with SLOT:
            q = await b.new_page(); q.on('pageerror', lambda e: errs.append(str(e)))
            await q.goto(f'http://localhost:{PORT}/{PAGE}#map=zenith'); await ready(q); r = await q.evaluate(js); await q.close(); return r
        guns = ('rifle', 'cyclone', 'wasp'); gaps = [(0.1, 6, 0.85, 'rifle'), (0.5, 6, 0.94, 'rifle'), (0.9, 6, 0.98, 'rifle'), (0.1, 4, 0.85, 'cyclone'), (0.9, 4, 0.98, 'cyclone'), (0.9, 4, 0.98, 'wasp')]; boxes = [(0.1, 0.9), (0.9, 0.97)]
        R = await asyncio.gather(*(on_page(f"window.__playerJumps('{g}')") for g in guns), *(on_page(f"window.__botJumps({r}, {n}, false, '{g}')") for r, n, _, g in gaps), *(on_page(f'window.__botJumps({r}, 2, true)') for r, _ in boxes))
        for g, J in zip(guns, R):
            print(J); check(not J['failed'], f"the player clears all {J['jumps']} jumps with the {g}"); check(J['missedJumpKills'] and J['framesInsideHull'] == 0, 'a missed jump is fatal, and you fall past the hull, not into it')
        for (r, _, floor, g), X in zip(gaps, R[3:]):
            print(X); check(X['ok'] / X['tries'] >= floor and X['stuck'] <= X['tries'] * 0.02, f"rank {r} bots make {X['ok'] / X['tries']:.0%} of jumps with the {g}")
        for (r, floor), X in zip(boxes, R[9:]):
            print(X); check(X['ok'] / X['tries'] >= floor and not X['fell'], f"rank {r} bots get over {X['ok'] / X['tries']:.0%} of boxes")
        await b.close()
    check(not errs, 'no page errors'); print('\n'.join(errs[:8])); print('ZENITH TEST:', 'ALL PASS' if ok else 'FAILURES'); srv.terminate()

asyncio.run(main())

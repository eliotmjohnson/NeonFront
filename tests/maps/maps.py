"""Every map, the same checks: layout (rows, half-turn symmetry (a map with `lopsided`: walking distances instead), ramps, everything reachable and no way to get stuck, hills, pens out of sight), the floor, ledges,
ramps and roofs (rays, bodies, grenades), the player walking every ramp, the intro and menu cameras clear of walls, and a bot match (stuck, falls, off the map).
    .venv/bin/python tests/maps/maps.py [map ...] [--shots]      no map named: all of them, and the small proving map in tests/maps/provemap.js
--shots: a plan and pictures of each map to tests/out/map_<id>_*.png (from above, eye level at the hills and spawns, intro)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS
from playwright.async_api import async_playwright
HOOK = r'''
const W = MAP.w, H = MAP.h, D = MAP_DEF, rnd = seeded(7), R = (a, b) => a + (b - a) * rnd();
const inOne = (b, x, y, z, r = 0, step = -1e9) => b.maxy > step && x > b.minx - r && x < b.maxx + r && z > b.minz - r && z < b.maxz + r && y > b.miny - r && y < b.maxy + r && !(b.cut || []).some(q => q[0] * x + q[1] * y + q[2] * z - q[3] > r);
const inBlock = (x, y, z, r = 0, step = -1e9) => BLOCKS.some(b => inOne(b, x, y, z, r, step));
const inShot = (x, y, z) => BLOCKS.some(b => b.parts ? b.parts.some(P => P.every(q => q[0] * x + q[1] * y + q[2] * z <= q[3])) && x > b.minx && x < b.maxx && z > b.minz && z < b.maxz && y > b.miny && y < b.maxy : inOne(b, x, y, z));   /* what stops a shot: crystals have gaps (b.parts) */
const solidAt = (x, y, z) => { const R0 = MAP.roofAt(x, z); return (MAP.floorUnder(x, z) && y < MAP.floorAt(x, z) && (MAP.T || y > -0.02)) || (MAP.T && R0 < 1e3 && MAP.floorUnder(x, z) && y > R0 && y < R0 + ROOF_T) || inShot(x, y, z); };
const cells = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAP.walkable(x, y)) cells.push([x, y]);
window.__size = Math.max(W, H) * CELL;
window.__layout = () => {
  const o = {}, swap = { a: 'b', b: 'a' }, turn = { '^': 'v', v: '^', '<': '>', '>': '<' }, at = (rows, x, y) => rows[y][x];
  o.badRows = ['rows', 'floor', 'roof'].flatMap(k => D[k] ? (D[k].length !== H ? [k] : []).concat(D[k].map((r, i) => r.length !== W ? k + i : 0).filter(Boolean)) : []);
  o.asym = []; if (!o.badRows.length) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = W - 1 - x, Y = H - 1 - y, c = at(D.rows, x, y); if ((swap[c] || c) !== at(D.rows, X, Y)) o.asym.push('rows ' + x + ',' + y); if (D.floor && (turn[at(D.floor, x, y)] || at(D.floor, x, y)) !== at(D.floor, X, Y)) o.asym.push('floor ' + x + ',' + y); if (D.roof && at(D.roof, x, y) !== at(D.roof, X, Y)) o.asym.push('roof ' + x + ',' + y); }
  o.asymN = o.asym.length; o.asym.length = Math.min(6, o.asymN);
  o.badRamps = []; o.low = []; if (MAP.T) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, s = (Math.abs(MAP.T.sx[i]) + Math.abs(MAP.T.sz[i])) * CELL; if (RAMPS[D.floor?.[y][x]] && (s > 1.26 || s < 0.3 || !MAP.walkable(x, y))) o.badRamps.push([x, y, +s.toFixed(2), MAP.at(x, y)]); if (MAP.walkable(x, y) && MAP.T.roof[i] - MAP.T.b[i] < 2.9) o.low.push([x, y]); }
  const flood = back => { const seen = new Set(), s = MAP.cellOf(SPAWNS[0][0]), st = [s]; seen.add(s[1] * W + s[0]); const rev = new Map(); if (back) for (const [i, ls] of JUMP_LINKS) for (const L of ls) (rev.get(L.to) || rev.set(L.to, []).get(L.to)).push(i);
    while (st.length) { const [x, y] = st.pop(), nb = DIRS4.filter(([a, b]) => MAP.walkable(x + a, y + b) && (back ? MAP.pass(x + a, y + b, -a, -b) : MAP.pass(x, y, a, b))).map(([a, b]) => [x + a, y + b]);
      for (const j of back ? rev.get(y * W + x) || [] : (JUMP_LINKS.get(y * W + x) || []).map(l => l.to)) nb.push([j % W, (j / W) | 0]); for (const [a, b] of nb) if (!seen.has(b * W + a)) { seen.add(b * W + a); st.push([a, b]); } } return seen; };
  const go = flood(false), ret = flood(true); o.unreachable = cells.filter(([x, y]) => !go.has(y * W + x)).slice(0, 8); o.traps = cells.filter(([x, y]) => go.has(y * W + x) && !ret.has(y * W + x)).slice(0, 8);
  const ways = (x, y) => DIRS4.filter(([a, b]) => MAP.walkable(x + a, y + b) && MAP.pass(x, y, a, b)).length; o.deadEnds = cells.filter(([x, y]) => ways(x, y) === 0).length;
  o.floor = cells.length; o.size = W + 'x' + H; o.spawns = [SPAWNS[0].length, SPAWNS[1].length, SPAWN_CANDIDATES.length];
  o.hills = HP.hills.map(h => [h.name, h.cells.length, h.cells.filter(p => { const [x, y] = MAP.cellOf(p); return !go.has(y * W + x); }).length]);
  o.badSlots = []; for (const t of [0, 1]) for (let i = 0; i < 6; i++) { const q = startSlot(t, i).pos; if (!MAP.floorUnder(q.x, q.z) || inBlock(q.x, q.y + 0.5, q.z, 0.4) || Math.abs(q.y - startSlot(t, 0).pos.y) > 0.01) o.badSlots.push([t, i]); }
  o.penSight = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const a = startSlot(0, i).pos, b = startSlot(1, j).pos; if (lineClear(V3(a.x, a.y + 1.65, a.z), V3(b.x, b.y + 1.2, b.z))) o.penSight++; }
  o.lopsided = !!D.lopsided; o.walks = !D.lopsided ? [] : HP.hills.map(h => [h.name, ...[0, 1].map(t => { const a = MAP.cellOf(startSlot(t, 0).pos), all = h.cells.map(c => findPath(...a, ...MAP.cellOf(c))).filter(Boolean).map(q => q.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - q[i][0], y - q[i][1]) * CELL, 0)); return Math.round(Math.min(...all)); })]);
  /* sightlines: how far people see each other along the floor, to compare maps */
  const d = []; for (let k = 0; k < 4000; k++) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = MAP.toWorld(x, y, 1.6), a = R(0, 6.283); d.push(Math.min(rayWorld(p, V3(Math.cos(a), 0, Math.sin(a)), 90), 90)); } d.sort((a, b) => a - b); o.sight = { median: +d[2000].toFixed(1), p90: +d[3600].toFixed(1) };
  return o;
};
window.__physics = () => {
  const o = {}; let rays = 0, wrong = 0, badN = 0; const ex = [];
  while (rays < 1500) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = MAP.toWorld(x, y); p.x += R(-1.4, 1.4); p.z += R(-1.4, 1.4); p.y = MAP.floorAt(p.x, p.z) + R(0.2, 2.6); if (solidAt(p.x, p.y, p.z)) continue; const a = R(0, 6.283), e = R(-0.7, 0.7), d = V3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), t = rayWorld(p, d, 14);
    let m = Infinity; for (let s = 0; s < 14; s += 0.01) if (solidAt(p.x + d.x * s, p.y + d.y * s, p.z + d.z * s)) { m = s; break; } rays++;
    if (!(t === m || Math.abs(t - m) < 0.0101)) { const T = Math.min(t, 14), at = u => [p.x + d.x * (T + u), p.y + d.y * (T + u), p.z + d.z * (T + u)], near = [-0.004, 0.004, 0.02].some(u => solidAt(...at(u))) || (MAP.T && [-1, 1].every(s => { const q = at(-0.01); return MAP.roofAt(s < 0 ? q[0] : at(0.01)[0], s < 0 ? q[2] : at(0.01)[2]) < 1e3; }) && at(0)[1] > MAP.roofAt(at(0.01)[0], at(0.01)[2]));   /* from one roof to a lower one there's a wall */ if (!(t < m && near) && !(m === Infinity && t > 13.98) && !(t === Infinity && m > 13.98)) { wrong++; if (ex.length < 4) ex.push([[p.x, p.y, p.z].map(v => +v.toFixed(2)), +t.toFixed(2), +m.toFixed(2)]); } }
    if (t < 14) { const n = hitNormal(p, d, t); if (Math.abs(n.length() - 1) > 1e-3 || n.dot(d) > 1e-4) badN++; } }
  Object.assign(o, { rays, wrong, badN, ex });
  /* bodies: run, turn, jump, use the thruster; nobody may end up in the ground, a wall or a roof, or outside */
  let steps = 0, inside = 0, out = 0; const at = [];
  for (let k = 0; k < 300; k++) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = MAP.toWorld(x, y); p.y = MAP.floorAt(p.x, p.z); const e = { pos: p, vel: V3(), radius: 0.38, height: 1.8, onGround: true }; let a = R(0, 6.283), sp = R(3, 11), boost = 0;
    for (let i = 0; i < 300; i++) { if (i % 50 === 49) a += R(-1.8, 1.8); e.vel.x = Math.cos(a) * sp; e.vel.z = Math.sin(a) * sp; if (e.onGround) { boost = 0; if (rnd() < 0.03) { e.vel.y = 5.4; e.onGround = false; } } else if (!boost && e.vel.y < 0 && rnd() < 0.1) { e.vel.y = 6.4; boost = 1; }
      moveBody(e, 1 / 60); steps++; const f = MAP.floorUnder(e.pos.x, e.pos.z); if (fallen(e)) { if (!MAP.rows.some(r => r.includes('~'))) { out++; at.push([x, y]); } break; }
      if ((f && e.pos.y < MAP.floorAt(e.pos.x, e.pos.z) - 0.05 && e.pos.y > MAP.floorAt(e.pos.x, e.pos.z) - 1 && !MAP.rows.some(r => r.includes('~'))) || inBlock(e.pos.x, e.pos.y + 0.6, e.pos.z, 0.36, e.pos.y + STEP) || (MAP.T && f && e.pos.y < MAP.roofAt(e.pos.x, e.pos.z) && e.pos.y + e.height > MAP.roofAt(e.pos.x, e.pos.z) + 0.02)) { inside++; if (at.length < 5) at.push([e.pos.x, e.pos.y, e.pos.z].map(v => +v.toFixed(2))); break; } } }
  Object.assign(o, { steps, inside, out, at });
  let nades = 0, sunk = 0; const na = []; for (let k = 0; k < 250; k++) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = MAP.toWorld(x, y); p.y = MAP.floorAt(p.x, p.z) + 1.5; const a = R(0, 6.283), g = new Grenade(player, p, V3(Math.cos(a) * R(4, 18), R(0, 6), Math.sin(a) * R(4, 18))); g.explode = () => { g.done = true; scene.remove(g.mesh); }; nades++;
    for (let i = 0; i < 180 && !g.done; i++) { g.update(1 / 60); if (g.pos.y > MAP.low - 1 && solidAt(g.pos.x, g.pos.y - 0.02, g.pos.z) && (!MAP.floorUnder(g.pos.x, g.pos.z) || g.pos.y < MAP.floorAt(g.pos.x, g.pos.z) - 0.03 || g.pos.y > MAP.roofAt(g.pos.x, g.pos.z))) { sunk++; if (na.length < 4) na.push([g.pos.x, g.pos.y, g.pos.z].map(v => +v.toFixed(2))); break; } } scene.remove(g.mesh); }
  Object.assign(o, { nades, sunk, na }); return o;
};
/* the player walks up and down every ramp with the real controls */
window.__ramps = () => { if (!MAP.T) return { ramps: 0, failed: [] }; if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); let n = 0; const failed = [];
  for (const [x, y] of cells) { const c = D.floor?.[y][x], d = RAMPS[c]; if (!d || D.floor[y - d[1]][x - d[0]] === c) continue; let k = 1; while (D.floor[y + d[1] * k][x + d[0] * k] === c) k++; const a = MAP.toWorld(x - d[0], y - d[1]), b = MAP.toWorld(x + d[0] * k, y + d[1] * k);
    for (const [p, q] of [[a, b], [b, a]]) { if (!MAP.walkable(...MAP.cellOf(p)) || !MAP.walkable(...MAP.cellOf(q))) { continue; } n++; player.spawn(p.clone(), yawTo(p, q)); player.pitch = 0; input.down.clear(); input.down.add('KeyW'); let ok = false, air = 0; for (let i = 0; i < 260; i++) { gameTime += 1 / 60; player.update(1 / 60); input.pressed.clear(); if (!player.onGround) air++; if (Math.hypot(player.pos.x - q.x, player.pos.z - q.z) < 0.8 && Math.abs(player.pos.y - q.y) < 0.2) { ok = true; break; } } if (!ok || air > 6) failed.push([x, y, ok, air]); } }
  input.down.clear(); return { ramps: n, failed: failed.slice(0, 6) }; };
window.__cams = () => { const bad = []; if (!game.roster.length) game.setup(); const look = (n, p) => { if (inBlock(p.x, p.y, p.z, 0.12) || (MAP.floorUnder(p.x, p.z) && (p.y < MAP.floorAt(p.x, p.z) + 0.4 || (MAP.T && p.y > MAP.roofAt(p.x, p.z) - 0.25 && p.y < MAP.roofAt(p.x, p.z) + ROOF_T + 0.25)))) bad.push([n, ...[p.x, p.y, p.z].map(v => +v.toFixed(1))]); };
  for (let t = 0; t < INTRO_LEN; t += 0.1) look('intro ' + t.toFixed(1), intro.shot(t)[0]);
  { const s = startSlot(0, 0).pos, hidden = []; for (let t = 2.4; t < INTRO_LEN; t += 0.2) { const [p] = intro.shot(t); if (!lineClear(p, V3(s.x, s.y + 1.5, s.z))) hidden.push(+t.toFixed(1)); } if (hidden.length > 4) bad.push(['you are hidden from the intro camera at', ...hidden]); }
  if (D.tour) { const c = new THREE.CatmullRomCurve3(D.tour.map(([x, y]) => gridToWorld(x, y).add(V3(0, 2.3, 0))), true, 'centripetal'); for (let i = 0; i < 400; i++) look('tour', c.getPointAt(i / 400)); } return { n: bad.length, bad: bad.slice(0, 6) }; };
window.__bots = secs => { settings.difficulty = 'varied'; if (!game.roster.length) game.setup(); else game.reset(); game.state = 'play'; const dt = 1 / 60, st = { stuck: 0, falls: 0, off: 0, botMin: 0, dists: [], where: {}, onHigh: 0, onLow: 0, roofed: 0, n: 0 }; const was = new Map(), dead = new Map();
  for (let i = 0; i < secs * 60; i++) { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); if (!player.dead) { player.health = 100; player.pos.set(0, -50, 0); player.vel.set(0, 0, 0); } input.pressed.clear();
    if (!game.live) continue; for (const r of game.roster) { const e = r.ent; if (r.player || r.inactive) continue; if (e.dead) { was.delete(e); if (!dead.get(e) && e.pos.y < MAP.low - 5) { st.falls++; } dead.set(e, 1); continue; } dead.set(e, 0); st.botMin += dt / 60; if (i % 15 === 0) { st.n++; if (MAP.T) { const f = MAP.floorAt(e.pos.x, e.pos.z); if (f > 0.1) st.onHigh++; if (f < -0.1) st.onLow++; if (MAP.roofAt(e.pos.x, e.pos.z) < 1e3) st.roofed++; } if (e.target) st.dists.push(e.target.pos.distanceTo(e.pos)); }
      const w = was.get(e) || { p: e.pos.clone(), t: gameTime }; if (e.pos.distanceTo(w.p) > 0.6 || e.wish.lengthSq() < 0.05 || e.target) { w.p.copy(e.pos); w.t = gameTime; } else if (gameTime - w.t > 2.5) { st.stuck++; const [x, y] = MAP.cellOf(e.pos), k = x + ',' + y; st.where[k] = (st.where[k] || 0) + 1; w.t = gameTime; } was.set(e, w); }
    if (game.over) break; }
  st.dists.sort((a, b) => a - b); const q = k => +(st.dists[Math.floor(st.dists.length * k)] || 0).toFixed(1); return { botMin: +st.botMin.toFixed(1), stuck: st.stuck, falls: st.falls, where: Object.entries(st.where).sort((a, b) => b[1] - a[1]).slice(0, 6), fight: [q(0.25), q(0.5), q(0.75)], high: +(st.onHigh / st.n * 100).toFixed(0), low: +(st.onLow / st.n * 100).toFixed(0), roofed: +(st.roofed / st.n * 100).toFixed(0), kills: game.roster.reduce((a, r) => a + r.k, 0), score: game.scores.join('-') }; };
const clean = () => { game.state = 'play'; game.phase = 'live'; intro.hide(); for (const q of ['menu', 'hud', 'spec', 'pause']) { const el = $(q); if (el) el.style.display = 'none'; } for (const e of ENTITIES) if (e.model) e.model.group.visible = false; if (selfModel) selfModel.group.visible = false; vmPass.enabled = false; };
window.__cam = (px, py, pz, tx, ty, tz, fov = 95) => { clean(); camera.position.set(px, py, pz); camera.up.set(0, 1, 0); camera.lookAt(tx, ty, tz); camera.fov = vfov(fov); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); updateSpace(0.001); updateTraffic(0.001); composer.render(); };
window.__eye = (cx, cy, yaw, pitch = -3, h = 1.65) => { const p = gridToWorld(cx, cy), d = dirFrom(yaw / 57.3, pitch / 57.3); window.__cam(p.x, p.y + h, p.z, p.x + d.x, p.y + h + d.y, p.z + d.z); };
window.__spots = () => { const s = startSlot(0, 0).pos, out = [['spawn', s.x, s.y + 1.65, s.z, 0, s.y + 1.2, 0]]; for (const h of HP.hills) { let best = null, bs = -1; for (const c of h.cells) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, d = Math.min(rayWorld(V3(c.x, c.y + 1.65, c.z), V3(Math.cos(a), 0, Math.sin(a)), 60), 60); if (d > bs) { bs = d; best = [c, a]; } } if (best) out.push(['hill' + h.num, best[0].x, best[0].y + 1.65, best[0].z, best[0].x + Math.cos(best[1]) * 10, best[0].y + 1.4, best[0].z + Math.sin(best[1]) * 10]); } return out; };
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('maps', nargs='*'); ap.add_argument('--shots', action='store_true'); ap.add_argument('--secs', type=int, default=90); a = ap.parse_args(); ids = a.maps or MAPS + ['proving']
    extra = open(f'{ROOT}/tests/maps/provemap.js').read(); html = page_html(HOOK); k = 'const MAP_FILES = {}, THEMES = {};'; assert k in html; open(f'{ROOT}/tests/{PAGE}', 'w').write(html.replace(k, k + '\n' + extra)); srv = serve(); every = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); sem = asyncio.Semaphore(3)
        async def one(m):
            async with sem:
                errs = []; pg = await b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg); r = {}
                for q, f in (('layout', '__layout()'), ('physics', '__physics()'), ('cams', '__cams()'), ('ramps', '__ramps()')): r[q] = await pg.evaluate('window.' + f)
                if a.shots:
                    S = await pg.evaluate('window.__size'); shot = lambda n: pg.locator('#stage canvas').screenshot(path=f'{ROOT}/tests/out/map_{m}_{n}.png'); os.makedirs(f'{ROOT}/tests/out', exist_ok=True)
                    for n, v in (('above', (0, S * 1.05, 0.1, 0, 0, 0)), ('corner', (S * 0.55, S * 0.45, S * 0.6, 0, 0, 0))): await pg.evaluate(f'window.__cam({",".join(map(str, v))})'); await shot(n)
                    for n, *v in await pg.evaluate('window.__spots()'): await pg.evaluate(f'window.__cam({",".join(map(str, v))})'); await shot(n)
                r['bots'] = await pg.evaluate(f'window.__bots({a.secs})'); await pg.close(); return m, r, errs
        res = await asyncio.gather(*map(one, ids)); await b.close()
    srv.terminate()
    for m, r, errs in res:
        L, P, B = r['layout'], r['physics'], r['bots']; print(m, json.dumps(r))
        C = [('no page errors', not errs), ('every row has the same length', not L['badRows']), ('the same after half a turn', not L['asymN'] or L['lopsided']), ('lopsided: both teams have about as far to go to the hills', not L['lopsided'] or abs(sum(w[1] for w in L['walks']) / sum(w[2] for w in L['walks']) - 1) <= 0.15), ('ramps at most 1.25 m a cell, nothing on them', not L['badRamps']), ('room to stand under every roof', not L['low']), ('every open cell can be reached', not L['unreachable']), ('and left again', not L['traps']), ('5 hills (Skydock 4), all reachable, at least 8 cells', len(L['hills']) == (4 if m == 'skydock' else 5) and all(n >= 8 and not u for _, n, u in L['hills'])), ('start places are clear and level', not L['badSlots']), ('teams cannot see each other from the pens', L['penSight'] <= {'skydock': 1, 'proving': 99}.get(m, 0)),
             ('rays match the map', P['wrong'] <= 2), ('surfaces face the shooter', P['badN'] == 0), ('nobody ends up inside anything', P['inside'] == 0), ('nobody gets out of the map', P['out'] == 0), ('grenades stay on the floor and under roofs', P['sunk'] == 0), ('the player walks every ramp', not r['ramps']['failed']), ('intro and menu cameras are clear', not r['cams']['n']), ('bots do not get stuck', B['stuck'] <= B['botMin'] * 0.15), ('bots do not fall off', B['falls'] <= B['botMin'] * 0.1)]
        for n, ok in C: every.append(ok); print('PASS' if ok else 'FAIL', f'{m}:', n)
        if errs: print(errs[:3])
    print('MAPS TEST:', 'ALL PASS' if all(every) else 'FAILED'); sys.exit(not all(every))
asyncio.run(main())

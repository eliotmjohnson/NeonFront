"""Cut blocks (rounded corners, tanks, barriers): what bodies, bullets and grenades meet is exactly the drawn outline.
Rays against a slow step-by-step march, bodies pushed around every block, bodies walked round every cut corner, thrown grenades."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = r'''
window.__shapes = () => {
  const out = {}, rnd = seeded(5), R = (a, b) => a + (b - a) * rnd(), cut = BLOCKS.filter(b => b.cut); out.blocks = BLOCKS.length; out.cut = cut.length; out.kinds = { round: cut.filter(b => b.corners).length, tanks: cut.filter(b => b.tank).length, sloped: cut.filter(b => b.sloped).length };
  const depth = (b, x, y, z, r = 0) => { let f = Math.max(b.minx - r - x, x - b.maxx - r, b.minz - r - z, z - b.maxz - r, y - b.maxy, b.miny - y); if (b.cut) for (const q of b.cut) f = Math.max(f, q[0] * x + q[1] * y + q[2] * z - q[3] - r); return -f; };
  const shot = (b, x, y, z) => { const f = depth(b, x, y, z); return b.parts && f > -1e-3 ? Math.min(f + 1e-3, Math.max(...b.parts.map(P => -Math.max(...P.map(q => q[0] * x + q[1] * y + q[2] * z - q[3]))))) : f; };   /* what stops a shot: b.parts instead of the whole block */
  /* the blocks that can matter at a spot (within half a metre), sorted by square metre once: going through all of them for every step took most of the test. Its own list, not the game's blocksNear, which is under test */
  const GRID = new Map(); for (const b of BLOCKS) for (let i = Math.floor(b.minx - 0.5); i <= Math.floor(b.maxx + 0.5); i++) for (let k = Math.floor(b.minz - 0.5); k <= Math.floor(b.maxz + 0.5); k++) { const q = i * 4096 + k; GRID.has(q) ? GRID.get(q).push(b) : GRID.set(q, [b]); }
  const by = (x, z) => GRID.get(Math.floor(x) * 4096 + Math.floor(z)) || [];
  const inAny = (x, y, z) => by(x, z).some(b => shot(b, x, y, z) > 0);
  /* maps with height: the floor's own height (0 on the flat maps) and roofs; near: how close a point is to either */
  const flo = (x, z) => MAP.T && MAP.floorUnder(x, z) ? MAP.floorAt(x, z) : 0, inRoofSlab = (x, y, z) => MAP.T && MAP.roofAt(x, z) < 1e3 && y > MAP.roofAt(x, z) && y < MAP.roofAt(x, z) + ROOF_T;
  const near = k => MAP.T && [[0, 0], [1e-3, 0], [-1e-3, 0], [0, 1e-3], [0, -1e-3]].some(([a, b]) => (MAP.floorUnder(k.x + a, k.z + b) && k.y < flo(k.x + a, k.z + b) + 1e-3) || inRoofSlab(k.x + a, k.y + 1e-3, k.z + b) || inRoofSlab(k.x + a, k.y - 1e-3, k.z + b));
  /* rays */
  let rays = 0, wrong = 0, worst = 0, badN = 0, onCut = 0;
  while (rays < 2500) { const b = cut[Math.floor(rnd() * cut.length)], cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, a = R(0, 6.283), o = V3(cx + Math.cos(a) * R(2, 4), R(0.3, 2.4), cz + Math.sin(a) * R(2, 4)); o.y += flo(o.x, o.z); if (inAny(o.x, o.y, o.z)) continue;
    const d = V3(cx + R(-1.6, 1.6) - o.x, R(MAP.T ? b.miny + 0.1 : 0.1, b.maxy) - o.y, cz + R(-1.6, 1.6) - o.z).normalize(), t = rayWorld(o, d, 8); let m = Infinity, r0 = 1e9; for (let s = 0; s < 8; s += 0.01) { const y = o.y + d.y * s; if (MAP.T) { const r1 = MAP.roofAt(o.x + d.x * s, o.z + d.z * s); if (s && r0 < 1e3 && r1 < r0 && y > r1) { m = s; break; } r0 = r1; }   /* between a higher and a lower roof the wall is closed */
      if (y < flo(o.x + d.x * s, o.z + d.z * s)) { if (MAP.floorUnder(o.x + d.x * s, o.z + d.z * s)) m = s; break; } if (inRoofSlab(o.x + d.x * s, y, o.z + d.z * s)) { m = s; break; } if (inAny(o.x + d.x * s, y, o.z + d.z * s)) { m = s; break; } }
    rays++; const e = t === m ? 0 : Math.abs(t - m); /* the march can step over a sliver thinner than its step */
    if (!(e < 0.0101)) { const k = o.clone().addScaledVector(d, Math.min(t, 8)); /* stopping early is only right where it really touches a block */ if (!(t < m && (near(k) || by(k.x, k.z).some(b => shot(b, k.x, k.y, k.z) > -1e-3)))) { wrong++; worst = Math.max(worst, Math.min(e, 99)); } }
    if (t < 8) { const n = hitNormal(o, d, t); if (Math.abs(n.length() - 1) > 1e-3 || n.dot(d) > 1e-6) badN++; if (Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) < 0.999) onCut++; } }
  Object.assign(out, { rays, wrong, worst, badN, onCut });
  /* bodies: pushed in a random direction, turning now and then */
  const body = (x, z) => ({ pos: V3(x, flo(x, z), z), vel: V3(), radius: 0.38, height: 1.8, onGround: true }); let inside = 0, steps = 0, deep = 0;
  const cells = []; for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) if (MAP.walkable(x, y)) cells.push([x, y]);
  let blockedCells = 0; for (const [x, y] of cells) { const p = MAP.toWorld(x, y); if (by(p.x, p.z).some(b => depth(b, p.x, flo(p.x, p.z) + 0.5, p.z, 0.38) > 0)) blockedCells++; } out.blockedCells = blockedCells;
  for (let k = 0; k < 260; k++) { const [x, y] = cells[Math.floor(rnd() * cells.length)], p = MAP.toWorld(x, y), e = body(p.x, p.z); let a = R(0, 6.283), sp = R(3, 13);
    for (let i = 0; i < 240; i++) { if (i % 60 === 59) a += R(-1.5, 1.5); e.vel.x = Math.cos(a) * sp; e.vel.z = Math.sin(a) * sp; moveBody(e, 1 / 60); if (e.pos.y < MAP.low - 0.1) break; steps++; for (const b of by(e.pos.x, e.pos.z)) { if (b.maxy <= e.pos.y + STEP) continue; const q = b.sloped ? { ...b, cut: null } : b, f = depth(q, e.pos.x, e.pos.y, e.pos.z, e.radius); if (f > 0.002) { inside++; deep = Math.max(deep, f); } } } }
  Object.assign(out, { steps, inside, deep: +deep.toFixed(3) });
  /* round every cut corner: walk straight at the middle of the corner's edge at 20 degrees to it; must slide past, not stop */
  let corners = 0, stuck = 0, narrow = 0; for (const b of cut) for (const c of b.corners || []) for (const s of [0, 1]) { const px = c.sx > 0 ? b.maxx : b.minx, pz = c.sz > 0 ? b.maxz : b.minz, k = 0.2, e = s ? body(px + c.sx * 1.2, pz - c.sz * k) : body(px - c.sx * k, pz + c.sz * 1.2); if (by(e.pos.x, e.pos.z).some(q => depth(q, e.pos.x, e.pos.y + 0.5, e.pos.z, 0.38) > 0)) continue;
    if (MAP.T && !(MAP.floorUnder(px - c.sx * 0.2, pz + c.sz * 1.2) && MAP.floorUnder(px + c.sx * 1.2, pz - c.sz * 0.2))) continue;   /* a corner over a shaft: nobody walks there */
    if (MAP.T) { let ledge = false; for (let u = -2; u <= 2; u += 0.5) for (let v = -2; v <= 2; v += 0.5) if (MAP.floorUnder(px + u, pz + v) && Math.abs(flo(px + u, pz + v) - b.miny) > STEP) ledge = true; if (ledge) continue; }   /* a ledge right beside the corner, up or down, stops you by itself */
    corners++; const from = e.pos.clone(); for (let i = 0; i < 40; i++) { e.vel.set(s ? -c.sx * 5 : c.sx * 1.5, 0, s ? c.sz * 1.5 : -c.sz * 5); moveBody(e, 1 / 60); } if (from.distanceTo(e.pos) < 1.2) {   /* held up by something else in a gap too narrow for a body? then it must be able to walk back out */
      const other = by(e.pos.x, e.pos.z).some(q => q !== b && depth(q, e.pos.x, e.pos.y + 0.5, e.pos.z, 0.4) > 0), at = e.pos.clone(); for (let i = 0; i < 40; i++) { e.vel.set(s ? c.sx * 5 : 0, 0, s ? 0 : c.sz * 5); moveBody(e, 1 / 60); } if (other && at.distanceTo(e.pos) > 0.5) narrow++; else { stuck++; (out.where ||= []).push([b.cx, b.cy, b.kind, c.sx, c.sz, s]); } } }
  Object.assign(out, { corners, stuck, narrow });
  /* grenades */
  let nades = 0, sunk = 0; for (let k = 0; k < 250; k++) { const b = cut[Math.floor(rnd() * cut.length)], a = R(0, 6.283), o = V3((b.minx + b.maxx) / 2 + Math.cos(a) * 3, 1.6, (b.minz + b.maxz) / 2 + Math.sin(a) * 3); o.y += flo(o.x, o.z); if (inAny(o.x, o.y, o.z)) continue; const g = new Grenade(player, o, V3(-Math.cos(a) * R(4, 14), R(0, 5), -Math.sin(a) * R(4, 14))); g.explode = () => { g.done = true; scene.remove(g.mesh); }; nades++;
    for (let i = 0; i < 150 && !g.done; i++) { g.update(1 / 60); if (by(g.pos.x, g.pos.z).some(q => depth(q, g.pos.x, g.pos.y, g.pos.z) > 0.03)) { sunk++; break; } } scene.remove(g.mesh); }
  return Object.assign(out, { nades, sunk });
};
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        rs = {}
        for i, m in enumerate(MAPS): await pg.goto(f'http://localhost:{PORT}/{PAGE}?{i}#map={m}'); await ready(pg); rs[m] = await pg.evaluate('window.__shapes()')
        await b.close()
    srv.terminate(); every = [not errs]
    for m, r in rs.items():
        print(m, r); C = [('rays match the outline', r['wrong'] == 0), ('surfaces face the shooter', r['badN'] == 0 and r['onCut'] > 200), ('nobody ends up inside a block', r['inside'] == 0), ('every open cell is still open', r['blockedCells'] == 0), ('bodies slide round every cut corner', r['stuck'] == 0 and r['corners'] > 40), ('grenades stay out of the blocks', r['sunk'] == 0 and r['nades'] > 100)]
        every += [ok for _, ok in C]
        for n, ok in C: print('PASS' if ok else 'FAIL', m + ':', n)
    print('no page errors' if not errs else errs[:3]); print('SHAPES TEST:', 'ALL PASS' if all(every) else 'FAILED'); sys.exit(not all(every))
asyncio.run(main())

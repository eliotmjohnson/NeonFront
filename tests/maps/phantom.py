"""Invisible walls round cover: shots that stop at a piece of cover where nothing is drawn (the crystals on Asteroid, Eliot, 2026-12-26). Shoots at every piece from all round, standing and crouched,
and looks along the same line for anything visible in the block. Usage: tests/maps/phantom.py [maps] [--all: list every kind] [--demo: the machines of Demolition instead, whole and as wrecks; also shots that go through something you can see]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS, few
from playwright.async_api import async_playwright
LIMIT = 6   # per cent of the shots that hit a kind of cover
HOOK = r"""
window.__phantom = () => { const R = seeded(5), M = [], rc = new THREE.Raycaster(), box = new THREE.Box3(), hit = V3(), kinds = {}; world.mapRoot.updateMatrixWorld(true);
  /* triangles of everything solid-looking, sorted into the cells of the cover */
  const cover = BLOCKS.filter(b => 'mcP'.includes(b.kind) || b.pod), at = new Map(); for (const b of cover) { b._t = []; for (let y = Math.floor(MAP.gy(b.minz) + 0.01) - 1; y <= Math.floor(MAP.gy(b.maxz) - 0.01) + 1; y++) for (let x = Math.floor(MAP.gx(b.minx) + 0.01) - 1; x <= Math.floor(MAP.gx(b.maxx) - 0.01) + 1; x++) { const k = y * MAP.w + x; if (!at.has(k)) at.set(k, []); at.get(k).push(b); } }
  const A = V3(), B = V3(), C = V3(), m = new THREE.Matrix4(), t = new THREE.Matrix4();
  world.mapRoot.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh || o.material.depthWrite === false && !o.material.transparent) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count; for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) { m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, t); m.multiply(t); }
    for (let i = 0; i < n; i += 3) { A.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m); B.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(m); C.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(m); if (Math.min(A.y, B.y, C.y) > 7) continue; box.makeEmpty().expandByPoint(A).expandByPoint(B).expandByPoint(C);
      const x0 = Math.floor(MAP.gx(box.min.x)), x1 = Math.floor(MAP.gx(box.max.x)), y0 = Math.floor(MAP.gy(box.min.z)), y1 = Math.floor(MAP.gy(box.max.z)); if (x1 < 0 || y1 < 0 || x0 >= MAP.w || y0 >= MAP.h) continue; const T = [A.clone(), B.clone(), C.clone()], had = new Set(); for (let y = Math.max(0, y0); y <= Math.min(MAP.h, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(MAP.w, x1); x++) for (const b of at.get(y * MAP.w + x) || []) if (!had.has(b) && box.max.x > b.minx - 0.06 && box.min.x < b.maxx + 0.06 && box.max.z > b.minz - 0.06 && box.min.z < b.maxz + 0.06 && box.max.y > b.miny - 0.02 && box.min.y < b.maxy + 0.1) { had.add(b); b._t.push(T); } } } });
  const ray = new THREE.Ray(); for (const b of cover) { const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, k = [b.kind, b.cover || b.look || '', b.cover === 'tank' && typeof astZone === 'function' && MAP_ID === 'asteroid' ? astZone(b.cx, b.cy) : ''].filter(Boolean).join(' '), e = kinds[k] ||= { n: 0, bad: 0, deep: 0, at: null, blocks: 0 }; e.blocks++; let worst = 0;
    for (let i = 0; i < 150; i++) { const a = R() * 6.283, r = 6, o = V3(cx + Math.cos(a) * r, b.miny + [1.65, 1.1, 1.65][i % 3], cz + Math.sin(a) * r), q = V3(lerp(b.minx, b.maxx, R()), lerp(b.miny + 0.1, b.maxy, R()), lerp(b.minz, b.maxz, R())), d = q.sub(o).normalize();
      /* where the line goes into this block */
      let t0 = 0, t1 = 30; for (const s of [[1, 0, 0, b.maxx], [-1, 0, 0, -b.minx], [0, 1, 0, b.maxy], [0, -1, 0, -b.miny], [0, 0, 1, b.maxz], [0, 0, -1, -b.minz], ...(b.cut || [])]) { const c = s[0] * d.x + s[1] * d.y + s[2] * d.z, f = s[3] - s[0] * o.x - s[1] * o.y - s[2] * o.z; if (Math.abs(c) < 1e-9) { if (f < 0) t1 = -1; } else if (c < 0) t0 = Math.max(t0, f / c); else t1 = Math.min(t1, f / c); } const t = rayWorld(o, d, 40); if (t0 > t1 - 0.02 || t < t0 - 0.02 || t > t1 + 0.02) continue;   /* only where the shot really stops: not inside a row of joined blocks, not behind something else */
      e.n++; ray.set(o, d); let seen = false; for (const T of b._t) if (ray.intersectTriangle(T[0], T[1], T[2], false, hit)) { const u = hit.distanceTo(o); if (u > t - 0.12 && u < t1 + 0.12) { seen = true; break; } } if (!seen) { e.bad++; worst++; e.deep = Math.max(e.deep, t1 - t); if (worst === 1 && !e.at) e.at = [MAP.gx(cx).toFixed(1), MAP.gy(cz).toFixed(1)].join(','); } } b._t = null; }
  return Object.entries(kinds).map(([k, e]) => [k, e.blocks, e.n, +(e.bad / Math.max(1, e.n) * 100).toFixed(1), +e.deep.toFixed(2), e.at]); };
"""
SITES = r"""
window.__sites = () => { game.setup(); game.state = 'play'; game.phase = 'live'; game.start = gameTime; const R = seeded(5), A = V3(), B = V3(), C = V3(), hit = V3(), out = [];
  for (const dead of [false, true]) { const s = DEMO.sites[0], b = s.block; s.dead = dead; if (dead) { b.maxy = b.miny + SITE.wreck; b.parts = solidOf(MAP_ID, s.at, s.turn, true); } siteState(s); demoVisuals(gameTime); s.model.grp.updateMatrixWorld(true); const T = [];
    s.model.grp.traverseVisible(o => { if (!o.isMesh || o.geometry.type === 'PlaneGeometry' && !(o.material === SITE_M.glass)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) T.push([0, 1, 2].map(k => V3().fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld))); });
    let n = 0, air = 0, ghost = 0, seenN = 0, far = 0; const ray = new THREE.Ray(), keep = BLOCKS.splice(0, BLOCKS.length, b);
    for (let i = 0; i < 900; i++) { const a = R() * 6.283, o = V3(s.at.x + Math.cos(a) * 6, b.miny + [1.65, 1.1, 1.65][i % 3], s.at.z + Math.sin(a) * 6), d = V3(lerp(b.minx, b.maxx, R()), lerp(b.miny + 0.1, b.maxy, R()), lerp(b.minz, b.maxz, R())).sub(o).normalize(), t = rayWorld(o, d, 9), end = Math.min(9, d.y < 0 ? (o.y - s.at.y - 0.02) / -d.y : 9), stop = t < end; ray.set(o, d); let near = 99; for (const q of T) if (ray.intersectTriangle(q[0], q[1], q[2], false, hit)) near = Math.min(near, hit.distanceTo(o));
      if (stop) { n++; if (near > 90) air++; else if (Math.abs(near - t) > 0.25) far++; } if (near < 90) { seenN++; if (!stop) ghost++; } }
    let cost = performance.now(); { const o = V3(s.at.x + 6, s.at.y + 1.65, s.at.z), d = V3(-6, -1.2, 0.1).normalize(); for (let i = 0; i < 2000; i++) rayWorld(o, d, 9); } cost = (performance.now() - cost) / 2; BLOCKS.splice(0, 1, ...keep); out.push([dead ? 'wreck' : 'whole', +(air / n * 100).toFixed(1), +(ghost / seenN * 100).toFixed(1), +(far / n * 100).toFixed(1), b.parts.reduce((a, P) => a + (P.in?.length || 1), 0), +cost.toFixed(1)]); }
  return out; };
"""
async def sites(maps):
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(SITES)); srv = serve(); bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(); pg.on('pageerror', lambda e: bad.append(f'{m}: {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=demo'); await ready(pg)
            # wrecks 8%: their bent bars are thinner than the 7.5 cm cubes that stand for them
            for state, air, ghost, off, parts, us in await pg.evaluate('__sites()'): no = air > (8 if state == 'wreck' else LIMIT) or ghost > 8; no and bad.append(m); print('FAIL' if no else 'PASS', m, state, f'{air}% of shots stopped by nothing, {ghost}% go through something you can see, {off}% stop more than 25 cm off ({parts} pieces, {us} us a shot)')
            await pg.close()
        await few([one(m) for m in maps], 3); await b.close()
    srv.terminate(); print('PHANTOM: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
async def main():
    if '--demo' in sys.argv: return await sites([x for x in sys.argv[1:] if x[0] != '-'] or MAPS)
    maps = [x for x in sys.argv[1:] if x[0] != '-'] or MAPS; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(); pg.on('pageerror', lambda e: bad.append(f'{m}: {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = await pg.evaluate('__phantom()'); await pg.close(); w = [e for e in r if e[3] > LIMIT]; w and bad.append(m)
            print('FAIL' if w else 'PASS', m, 'shots stopped by nothing you can see, % by kind of cover'); [print(f'    {e[3]:5.1f}% of {e[2]} at {e[1]} x {e[0]}, up to {e[4]} m through it, e.g. {e[5]}') for e in sorted(r, key=lambda e: -e[3]) if e in w or '--all' in sys.argv]
        await few([one(m) for m in maps], 3); await b.close()
    srv.terminate(); print('PHANTOM: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
asyncio.run(main())

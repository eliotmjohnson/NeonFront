# On top of walls and towers you stand on what you see (rounded roofs, pipes, domes), never sunk into it (--off: without the heights, must fail). Thin masts and open lattice may slip through (2% of spots allowed; without the heights it was 44-79%). Drops the player on hundreds of spots and walks about.
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, sys
from clips import page_html, ROOT
from _harness import *
from playwright.async_api import async_playwright
HOOK = r'''
window.__caps = off => { const t0 = performance.now(); roofTops(); const ms = performance.now() - t0; if (off) TOPS.on = false; else if (!TOPS.on) return { map: MAP_ID, none: 1 }; const R = seeded(3), rc = new THREE.Raycaster(), M = []; world.mapRoot.updateMatrixWorld(true); world.mapRoot.traverse(o => { if (o.isMesh && o.userData.model === 'base') { o.computeBoundingBox?.(); o.computeBoundingSphere?.(); M.push(o); } });
  const walls = BLOCKS.filter(b => (b.kind === '#' || b.kind === 'H') && b.maxy >= 4 && !(MAP.T && MAP.T.roof[b.cy * MAP.w + b.cx] < 1e3)); let n = 0, sunk = 0, deep = 0, walked = 0, stuck = 0, jump = 0; const worst = [];
  const look = (e, b) => { if (!e.onGround || e.pos.y < b.maxy - 0.1) return; rc.set(V3(e.pos.x, e.pos.y + 1.7, e.pos.z), V3(0, -1, 0)); rc.far = 3; const h = rc.intersectObjects(M, false)[0]; n++; if (h) { const d = h.point.y - e.pos.y; if (d > 0.12) { sunk++; worst.push([d.toFixed(2), MAP.gx(e.pos.x).toFixed(2), MAP.gy(e.pos.z).toFixed(2)].join(' ')); } deep = Math.max(deep, d); } };
  for (let k = 0; k < 160; k++) { const b = walls[Math.floor(R() * walls.length)], e = { pos: V3(b.minx + 0.2 + R() * (b.maxx - b.minx - 0.4), b.maxy + 2.4, b.minz + 0.2 + R() * (b.maxz - b.minz - 0.4)), vel: V3(), radius: 0.4, height: 1.8, onGround: false }, a = R() * 6.28, from = V3(); if (!off) e.pos.y = Math.max(e.pos.y, topAt(e.pos.x, e.pos.z) + 0.5);
    for (let i = 0; i < 150; i++) { if (i === 70) from.copy(e.pos); if (i > 70) { e.vel.x = Math.cos(a) * 5; e.vel.z = Math.sin(a) * 5; } const y = e.pos.y; moveBody(e, 1 / 60); if (e.onGround && i > 70) jump = Math.max(jump, e.pos.y - y); if (e.pos.y < b.maxy - 1) break; if (i > 60 && i % 8 === 0) look(e, b); }
    walked += Math.hypot(e.pos.x - from.x, e.pos.z - from.z) > 1; }
  return { map: MAP_ID, ms: Math.round(ms), n, sunk, deep: +deep.toFixed(2), walked, jump: +jump.toFixed(2), worst: worst.slice(0, 5) }; };
'''
async def main():
    bad = 0; html = page_html(HOOK); open(f'{ROOT}/tests/{PAGE}', 'w').write(html); serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(); pg.set_default_timeout(280000); pg.on('pageerror', lambda e: print('ERR', e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=tdm'); await ready(pg); r = await pg.evaluate('o=>__caps(o)', '--off' in sys.argv); await pg.close(); return r
        for m in ([a for a in sys.argv[1:] if a[0] != '-'] or ['skydock', 'zenith']):
            r = await one(m); ok = r.get('none') or (r['sunk'] <= r['n'] * 0.02 and r['walked'] > 60); bad += not ok; print('PASS' if ok else 'FAIL', r)
        await b.close()
    print('caps: ALL PASS' if not bad else 'caps: FAIL'); sys.exit(bool(bad))
asyncio.run(main())

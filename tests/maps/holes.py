"""Places where you can see through a floor, a ledge or the side of a ramp (Eliot, 2026-12-23): from many spots on a map, how far away is what's drawn against what's solid
there for a shot. Walls and cover are left out: windows and rough rock differ on purpose. Drawn more than 0.6 m behind it = a hole. Usage: tests/maps/holes.py [maps] [--save] (--save: pictures of the worst ones in tests/out/holes_*.jpg)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, collections, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from _maps import MAPS
from playwright.async_api import async_playwright
HOOK = r"""
window.__holes = n => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); vmPass.enabled = false; ENTITIES.forEach(e => { if (e.model) e.model.group.visible = false; });
  const W = 200, H = 120, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Float32Array(W * H * 4), cam = new THREE.PerspectiveCamera(70, W / H, 0.05, 4000);
  const mk = side => new THREE.ShaderMaterial({ side, vertexShader: 'varying vec3 vP; void main() { vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying vec3 vP; void main() { gl_FragColor = vec4(distance(vP, cameraPosition), 0.0, 0.0, 1.0); }' }), M = [mk(THREE.FrontSide), mk(THREE.BackSide), mk(THREE.DoubleSide)];
  const was = []; scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!o.isMesh || o.isSkinnedMesh || m.transparent || m.isShaderMaterial || m.colorWrite === false) { was.push([o, o.visible, null]); o.visible = false; } else { was.push([o, o.visible, o.material]); o.material = M[m.side]; } });
  const rnd = seeded(77), cells = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) cells.push([x, y]); const bad = new Map(), d = V3(), sceneFog = scene.fog, bg = scene.background; scene.fog = null; scene.background = null; let rays = 0;
  for (let k = 0; k < n; k++) { const [x, y] = cells[Math.floor((k + rnd()) / n * cells.length)], p = MAP.toWorld(x, y); p.x += (rnd() - 0.5) * 2; p.z += (rnd() - 0.5) * 2; p.y = MAP.floorAt(p.x, p.z) + 1.65; if (BLOCKS.some(b => p.x > b.minx - 0.35 && p.x < b.maxx + 0.35 && p.z > b.minz - 0.35 && p.z < b.maxz + 0.35 && b.maxy > p.y - 1)) continue;
    cam.position.copy(p); cam.rotation.set(-0.35, rnd() * 6.283, 0, 'YXZ'); cam.updateMatrixWorld(true); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
    for (let j = 1; j < H; j += 2) for (let i = (j >> 1) % 2; i < W; i += 2) { d.set((i + 0.5) / W * 2 - 1, (j + 0.5) / H * 2 - 1, 0.5).unproject(cam).sub(p).normalize(); const t = rayWorld(p, d, 26); if (t >= 25) continue; rays++; const s = px[(j * W + i) * 4] || 1e4; if (s < t + 0.6) continue;
      const q = p.clone().addScaledVector(d, t), inn = q.clone().addScaledVector(d, 0.05), c = MAP.cellOf(inn); if (!MAP.walkable(...c) || q.y > MAP.floorAt(inn.x, inn.z) + 0.05) continue; const key = c.join(); let b = bad.get(key); if (!b) bad.set(key, b = { n: 0, eg: null }); b.n++; b.eg ||= { p: p.toArray(), q: q.toArray(), t: +t.toFixed(1), seen: +s.toFixed(1) }; } }
  for (const [o, v, m] of was) { o.visible = v; if (m) o.material = m; } scene.fog = sceneFog; scene.background = bg; const L = [...bad].sort((a, b) => b[1].n - a[1].n); window.__H = L; return { rays, holes: L.reduce((a, l) => a + l[1].n, 0), cells: L.length, worst: L.slice(0, 8).map(([k, b]) => [k, b.n, b.eg.q.map(v => +v.toFixed(2)), b.eg.t, b.eg.seen]) }; };
window.__look = i => { const b = __H[i]; if (!b) return null; const e = b[1].eg, q = V3(...e.q), p = V3(...e.p); camera.position.copy(p); camera.lookAt(q); camera.fov = 45; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); composer.render(); return renderer.domElement.toDataURL('image/jpeg', 0.9); };
"""
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or MAPS; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = 0; sem = asyncio.Semaphore(3)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            nonlocal bad
            async with sem:
                pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: print('ERR', m, e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = await pg.evaluate('__holes(130)'); share = r['holes'] / r['rays'] * 1e4
                ok = share < (5 if m == 'asteroid' else 1);   # rough rock stands back up to 20 cm, which a shallow look sees; open slits measured 10
                bad += not ok; print('PASS' if ok else 'FAIL', f"{m}: {r['holes']} of {r['rays']} looks go through a floor, ledge or ramp ({share:.2f} per 10,000), in {r['cells']} cells", r['worst'])
                if '--save' in sys.argv:
                    for i in range(4):
                        u = await pg.evaluate(f'__look({i})')
                        if u: open(f'{ROOT}/tests/out/holes_{m}_{i}.jpg', 'wb').write(base64.b64decode(u.split(',')[1]))
                await pg.close()
        await asyncio.gather(*(one(m) for m in a)); await b.close()
    print('HOLES TEST:', 'ALL PASS' if not bad else f'{bad} FAILED'); srv.terminate()
asyncio.run(main())

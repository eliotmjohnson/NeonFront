"""Walls you can see through (Eliot, 2026-12-24): what's drawn far behind what's solid. Default: patches of missing wall. --narrow: gaps with wall on both sides, like a doorway nobody fits through.
A measurement, not in the suite: windows, thin silhouettes and worn rock count too, so look at the pictures (--save: tests/out/walls_*.jpg). Usage: tests/maps/seethrough.py [maps] [--narrow] [--save]"""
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
    cam.position.copy(p); cam.rotation.set(0.05, rnd() * 6.283, 0, 'YXZ'); cam.updateMatrixWorld(true); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
    
    if (window.__narrow) { const S = (i, j) => { d.set((i + 0.5) / W * 2 - 1, (j + 0.5) / H * 2 - 1, 0.5).unproject(cam).sub(p).normalize(); const t = rayWorld(p, d, 26); return [t, px[(j * W + i) * 4] || 1e4, d.clone()]; };
      for (let j = 50; j < 70; j += 6) { const L = []; for (let i = 0; i < W; i++) L.push(S(i, j)); for (let i = 1; i < W; i++) { if (!(L[i][0] < 14 && L[i][1] > L[i][0] + 2.2) || L[i - 1][1] > L[i - 1][0] + 1.3) continue; let e = i; while (e < W && L[e][0] < 14 && L[e][1] > L[e][0] + 2.2) e++; if (e >= W || L[e][1] > L[e][0] + 1.3) { i = e; continue; }
        const t = L[i][0], a = L[i - 1], b = L[e], w = a[2].angleTo(b[2]) * t; if (e - i >= 2 && a[0] < 15 && b[0] < 15 && Math.abs(a[0] - t) < 3 && Math.abs(b[0] - t) < 3 && w > 0.12) { const m = L[(i + e) >> 1], q = p.clone().addScaledVector(m[2], m[0]), inn = q.clone().addScaledVector(m[2], 0.05), h = q.y - MAP.floorAt(inn.x - m[2].x * 0.1, inn.z - m[2].z * 0.1), key = MAP.cellOf(inn).join(); let r = bad.get(key); if (!r) bad.set(key, r = { n: 0, w: 0, eg: null }); r.n++; if (w > r.w) { r.w = w; r.eg = { p: p.toArray(), q: q.toArray(), t: +m[0].toFixed(1), seen: +m[1].toFixed(1), w: +w.toFixed(2) }; } } i = e; } } continue; }
    for (let j = 1; j < H; j += 2) for (let i = (j >> 1) % 2; i < W; i += 2) { d.set((i + 0.5) / W * 2 - 1, (j + 0.5) / H * 2 - 1, 0.5).unproject(cam).sub(p).normalize(); const t = rayWorld(p, d, 26); if (t >= 25) continue; rays++; const s = px[(j * W + i) * 4] || 1e4; if (s < t + 0.6) continue; { let all = true; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= W || J >= H) { all = false; break; } const e = V3((I + 0.5) / W * 2 - 1, (J + 0.5) / H * 2 - 1, 0.5).unproject(cam).sub(p).normalize(), u = rayWorld(p, e, 26); if (u >= 25 || (px[(J * W + I) * 4] || 1e4) < u + 0.6) { all = false; break; } } if (!all) continue; }
      const q = p.clone().addScaledVector(d, t), inn = q.clone().addScaledVector(d, 0.05), c = MAP.cellOf(inn); if (MAP.at(...c) === 'W' || (MAP.walkable(...c) && q.y <= MAP.floorAt(inn.x, inn.z) + 0.05)) continue; if (s < t + 0.9) continue; const key = c.join(); let b = bad.get(key); if (!b) bad.set(key, b = { n: 0, eg: null }); b.n++; b.eg ||= { p: p.toArray(), q: q.toArray(), t: +t.toFixed(1), seen: +s.toFixed(1) }; } }
  for (const [o, v, m] of was) { o.visible = v; if (m) o.material = m; } scene.fog = sceneFog; scene.background = bg; const L = [...bad].sort((a, b) => b[1].n - a[1].n); window.__H = L; return { rays, holes: L.reduce((a, l) => a + l[1].n, 0), cells: L.length, worst: L.slice(0, 40).map(([k, b]) => [k, b.n, b.eg.q.map(v => +v.toFixed(2)), b.eg.t, b.eg.seen, b.eg.w]) }; };
window.__look = i => { const b = __H[i]; if (!b) return null; const e = b[1].eg, q = V3(...e.q), p = V3(...e.p); camera.position.copy(p); camera.lookAt(q); camera.fov = 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); composer.render(); { const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0); g.strokeStyle = '#ff0'; g.lineWidth = 2; g.beginPath(); g.arc(c.width / 2, c.height / 2, 30, 0, 7); g.stroke(); return c.toDataURL('image/jpeg', 0.85); } return renderer.domElement.toDataURL('image/jpeg', 0.9); };
"""
async def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')] or MAPS; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = 0; sem = asyncio.Semaphore(4)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            nonlocal bad
            async with sem:
                pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: print('ERR', m, e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = (await pg.evaluate('window.__narrow='+('true' if '--narrow' in sys.argv else 'false')), await pg.evaluate('__holes(1500)' if '--narrow' in sys.argv else '__holes(500)'))[1]; share = r['holes'] / max(1, r['rays']) * 1e4
                ok = share < (5 if m == 'asteroid' else 1);   # rough rock stands back up to 20 cm, which a shallow look sees; open slits measured 10
                bad += not ok; print('  ', f"{m}: {r['holes']} of {r['rays']} looks go through a wall, in {r['cells']} cells", r['worst'])
                if '--save' in sys.argv:
                    for i in range(12):
                        u = await pg.evaluate(f'__look({i})')
                        if u: open(f'{ROOT}/tests/out/walls_{m}_{i}.jpg', 'wb').write(base64.b64decode(u.split(',')[1]))
                await pg.close()
        await asyncio.gather(*(one(m) for m in a)); await b.close()
    srv.terminate()
asyncio.run(main())

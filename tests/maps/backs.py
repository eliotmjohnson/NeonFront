"""Walls you can see through from behind: a face is drawn on its front only, so where you can see a back, something is open. Stands on every spot of a map
(standing, and at the top of a double jump), looks all round and up, and lists every place where a back shows. (Eliot, 2026-12-26: walls sticking out of Foundry's
round roof, seen from the yard; the checks that look straight at a wall from close by can't see that.)
    .venv/bin/python tests/maps/backs.py [foundry ...]      --plant leaves a bit of wall open above the yard: must fail"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
IDS = [a for a in sys.argv[1:] if not a.startswith('-')] or ['foundry']
HOOK = r'''
window.__backs = (part, parts) => { const W = 192, H = 120, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Float32Array(W * H * 4), cam = new THREE.PerspectiveCamera(75, W / H, 0.12, 400);
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying vec3 vP; void main() { vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
 p = instanceMatrix * p;
#endif
 p = modelMatrix * p; vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'varying vec3 vP; void main() { gl_FragColor = vec4(vP, gl_FrontFacing ? 0.0 : 1.0); }' });
  scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return; const m = [].concat(o.material)[0]; if (!o.isMesh || o.isSkinnedMesh || m.transparent || m.colorWrite === false || m.side === THREE.BackSide) o.visible = false; else if (m.side !== THREE.DoubleSide) o.material = mat; else o.visible = false; });
  scene.fog = null; scene.background = null; const spots = new Map(); let n = 0, i = 0;
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { if (!MAP.walkable(x, y) || (x + y) % 2 || i++ % parts !== part) continue;
    for (const h of [1.65, 4.2]) { const p = MAP.toWorld(x, y, h); if (MAP.T && p.y > MAP.T.roof[y * MAP.w + x] - 0.3) continue; cam.position.copy(p);
      for (let k = 0; k < 5; k++) for (const t of [-0.1, 0.45]) { cam.rotation.set(t, k * Math.PI * 0.4, 0, 'YXZ'); cam.updateMatrixWorld(true); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); n++;
        for (let j = 3; j < px.length; j += 4) if (px[j] === 1 && px[j + 4] === 1 && px[j + W * 4] === 1 && px[j - 4] === 1 && px[j - W * 4] === 1) { const a = px[j - 3], b = px[j - 2], c = px[j - 1]; if (Math.hypot(a, c) > MAP.w * 2.4) continue; const key = [a, b, c].map(v => Math.round(v / 3) * 3).join(','), s = spots.get(key) || { n: 0, from: [p.x, p.y, p.z].map(v => +v.toFixed(1)), at: [a, b, c].map(v => +v.toFixed(2)) }; s.n++; spots.set(key, s); } } } }
  renderer.setRenderTarget(null); return [n, [...spots].map(([k, s]) => [k, s.n, s.at, s.from])]; };
'''
async def main():
    html = page_html(HOOK)
    if '--plant' in sys.argv: was = html; html = html.replace('R <= low + 0.05', 'R > 0'); assert html != was
    open(f'{ROOT}/tests/{PAGE}', 'w').write(html); srv = serve(); bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); sem = asyncio.Semaphore(int(os.environ.get('NF_PAGES', 4)))
        async def one(m, k):
            async with sem:
                pg = await b.new_page(viewport={'width': 320, 'height': 200}); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); r = await pg.evaluate(f'__backs({k}, 4)'); await pg.close(); return r
        for m in IDS:
            R = await asyncio.gather(*(one(m, k) for k in range(4))); S = {}
            for _, L in R:
                for key, n, at, fr in L: S[key] = [S.get(key, [0])[0] + n, at, fr]
            # fewer than 50 pixels over all 11,000 looks together: rounding along edges; real gaps gave thousands
            S = sorted((s for s in S.values() if s[0] >= 50), key=lambda s: -s[0]); bad += len(S); print('PASS' if not S else 'FAIL', m, sum(r[0] for r in R), 'looks,', len(S), 'places where a back shows')
            for s in S[:30]: print('   ', s[0], 'pixels at', s[1], 'seen from', s[2])
        await b.close()
    srv.terminate(); print('BACKS: ALL PASS' if not bad else 'BACKS: FAILED'); sys.exit(bool(bad))
asyncio.run(main())

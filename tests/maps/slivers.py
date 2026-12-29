"""Foundry's round hall and its ring are made of pieces that cover each other's sides only in part. Every open bit of every side must be drawn, or a slit stays you can see through (Eliot, 2026-12-26).
    .venv/bin/python tests/maps/slivers.py            looks straight at each open bit from 40 cm away: something solid must be drawn right there
    .venv/bin/python tests/maps/slivers.py --plant    leaves half-covered sides out again, as before; must fail
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r"""
window.__slivers = () => { const W = 9, H = 9, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), px = new Float32Array(W * H * 4), cam = new THREE.PerspectiveCamera(1, 1, 0.02, 60);
  const mat = new THREE.ShaderMaterial({ side: THREE.FrontSide, vertexShader: 'varying vec3 vP; void main() { vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying vec3 vP; void main() { gl_FragColor = vec4(distance(vP, cameraPosition), 0.0, 0.0, 1.0); }' });
  scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isSprite && !o.isLine) return; const m = [].concat(o.material)[0]; if (!o.isMesh || o.isSkinnedMesh || m.transparent || m.isShaderMaterial || m.colorWrite === false) o.visible = false; else o.material = mat; }); scene.fog = null; scene.background = null;
  const inside = (c, X, Z) => X > c.minx && X < c.maxx && Z > c.minz && Z < c.maxz && !(c.cut || []).some(q => q[0] * X + q[2] * Z > q[3]), bad = []; let n = 0;
  for (const b of BLOCKS) { if (!b.ring && !b.round) continue; for (const s of blockSegs(b)) { let run = null; const N = Math.max(8, Math.ceil(s.l / 0.01)), close = to => { if (run === null) return; const w = (to - run) * s.l / N; if (w > 0.025) look(b, s, (run + to) / 2 / N * s.l, w); run = null; };
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * s.l, X = s.o[0] + s.r[0] * t + s.n[0] * 0.02, Z = s.o[2] + s.r[2] * t + s.n[2] * 0.02, c = MAP.cellOf(V3(X, 0, Z)), out = MAP.hasFloor(...c) && !BLOCKS.some(k => k !== b && k.maxy > b.miny + 3 && inside(k, X, Z)); if (out) run ??= i; else close(i); } close(N); } }
  function look(b, s, t, w) { const X = s.o[0] + s.r[0] * t, Z = s.o[2] + s.r[2] * t; for (const h of [0.6, 1.9, 2.62, 3.2, 5]) { const y = MAP.floorAt(X + s.n[0] * 0.02, Z + s.n[2] * 0.02) + h; if (y > b.maxy - 0.4) continue; n++;
      /* from as far as there is room, at most 40 cm; the drawn wall may lie a little back (channels 5 cm, windows are judged by their own depth) */
      let d = 0.4; while (d > 0.05 && BLOCKS.some(k => inside(k, X + s.n[0] * d, Z + s.n[2] * d) && k.maxy > y && k.miny < y)) d -= 0.05; if (d <= 0.05) d = 0.04;
      cam.position.set(X + s.n[0] * d, y, Z + s.n[2] * d); cam.lookAt(X, y, Z); cam.updateMatrixWorld(true); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
      const seen = px[((H >> 1) * W + (W >> 1)) * 4] || 1e4; if (seen > d + (w > 1.4 ? 1.2 : 0.14)) bad.push([b.cx + ',' + b.cy, b.ring ? 'ring' : 'hall', 'width ' + w.toFixed(2), 'height ' + h, 'sees ' + (seen - d).toFixed(1) + ' m deep']); } }
  return { n, bad }; };
"""
async def main():
    html = page_html(HOOK)
    if '--plant' in sys.argv: was = html; html = html.replace('function fdOpen(b, s) {', 'function fdOpen(b, s) { { const X = s.o[0] + s.r[0] * s.l / 2 + s.n[0] * 0.1, Z = s.o[2] + s.r[2] * s.l / 2 + s.n[2] * 0.1; return BLOCKS.some(c => c !== b && (c.ring || c.round) && X > c.minx && X < c.maxx && Z > c.minz && Z < c.maxz && !(c.cut || []).some(q => q[0] * X + q[2] * Z > q[3])) ? [] : [s]; }'); assert html != was
    open(f'{ROOT}/tests/{PAGE}', 'w').write(html); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 320, 'height': 200}); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=foundry'); await ready(pg); r = await pg.evaluate('__slivers()'); await b.close()
    srv.terminate(); ok = r['n'] > 200 and not r['bad'] and not err
    print(f"slivers: {r['n']} looks at open wall, {len(r['bad'])} see through it", *r['bad'][:12], *err[:3], sep='\n   '); print('ALL PASS' if ok else 'FAIL slivers'); sys.exit(not ok)
asyncio.run(main())

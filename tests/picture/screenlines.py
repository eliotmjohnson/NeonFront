"""Are there lines that stick to the screen? Looks at one flat wall at many window sizes and reads the corner shading back: on a flat
wall it must be nothing anywhere. (Eliot, 2026-12-26: a faint dark T over the picture, on every map. The picture's size wasn't a whole
number of pixels, so the shading drifted half a pixel out in one column and one row.)
    .venv/bin/python tests/picture/screenlines.py
    .venv/bin/python tests/picture/screenlines.py --plant     sizes with a fraction again, as it was: must fail"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
PLANT = '--plant' in sys.argv
SIZES = [(1728, 1082), (1728, 1117), (1440, 900), (1512, 982), (1470, 956), (1920, 1080), (1365, 767), (1281, 721), (1111, 699), (2560, 1440)]
HOOK = r'''
window.__lines = (quality, scale, plant) => {
  settings.quality = quality; applyQuality(); perf.scale = scale; resize();
  if (plant) { const pr = renderer.getPixelRatio(); composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); }
  if (!window.__wall) { window.__wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x808080, side: THREE.DoubleSide })); scene.add(__wall); vmPass.enabled = false; }
  camera.position.set(0, 300, 0); camera.rotation.set(0, 0, 0); camera.updateMatrixWorld(true); __wall.position.set(0, 300, -6); __wall.rotation.set(0.35, 0.3, 0); __wall.updateMatrixWorld(true);
  composer.render();
  const t = aoPass.b, w = Math.floor(t.width), h = Math.floor(t.height), gl = renderer.getContext(), px = new Float32Array(w * h * 4);
  renderer.setRenderTarget(t); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, px); const err = gl.getError(); renderer.setRenderTarget(null);
  /* a line = a whole column or row whose middle value is darker: single specks don't count */
  const mid = (n, at) => { const v = []; for (let i = 4; i < n - 4; i += 3) v.push(at(i)); v.sort((a, b) => a - b); return v[v.length >> 1]; };
  let dark = 1, lines = 0; const where = [], look = (v, at) => { if (!(v > 0.98)) { lines++; if (where.length < 24) where.push(at); } dark = Math.min(dark, Number.isFinite(v) ? v : 0); };
  for (let x = 4; x < w - 4; x++) look(mid(h, y => px[(y * w + x) * 4]), 'x' + x); for (let y = 4; y < h - 4; y++) look(mid(w, x => px[(y * w + x) * 4]), 'y' + y);
  return { size: [composer.renderTarget1.width, composer.renderTarget1.height], err, lines, dark: +dark.toFixed(3), of: [w, h], where: where.join(' ') };
};
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); fails = []; n = lined = 0; low = 1
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2)
        pg.on('pageerror', lambda e: fails.append(f'page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=skydock'); await ready(pg)
        for w, h in SIZES:
            await pg.set_viewport_size({'width': w, 'height': h})
            for q in ('ultra', 'high', 'medium'):
                for scale in (1, 0.9, 0.7):
                    r = await pg.evaluate('a => __lines(...a)', [q, scale, PLANT]); n += 1; low = min(low, r['dark']); lined += r['lines'] > 0
                    whole = all(float(v).is_integer() for v in r['size'])
                    if r['err'] or r['lines'] or not whole: fails.append(f'{w}x{h} {q} {scale}: {r}')
        await b.close()
    srv.terminate()
    for f in fails[:8]: print('FAIL', f)
    print(f'screenlines: {n} sizes, {lined} with lines, darkest {low}'); print('ALL PASS' if not fails else 'FAILED'); sys.exit(bool(fails))
asyncio.run(main())

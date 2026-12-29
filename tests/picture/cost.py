"""What each part of a frame costs, switched on and off in turn inside one page (so other GPU load hits all alike)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = r'''
window.__prep = (q) => {
  if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); settings.quality = q; applyQuality(); perf.scale = 1; resize();
  const p = gridToWorld(3.5, 24.5); camera.position.set(p.x, 1.65, p.z); camera.rotation.set(-0.05, 0, 0); camera.fov = 75; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  window.__m = ENTITIES.filter(e => !e.isPlayer && e.model).map(e => e.model.group);
  __m.forEach((g, i) => { g.visible = true; g.position.set(p.x - 3 + (i % 4) * 2, 0, p.z - 4 - Math.floor(i / 4) * 7); g.updateMatrixWorld(true); });
  return __m.length;
};
window.__time = (n) => { const gl = renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < n + 6; i++) { const a = performance.now(); composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 6) t.push(performance.now() - a); } t.sort((a, b) => a - b); return t[t.length >> 1]; };
window.__ab = (rounds) => {
  const all = () => __m.forEach(g => { g.visible = true; }), cast = v => __m.forEach(g => g.traverse(o => { if (o.isMesh) { if (o.userData.c0 === undefined) o.userData.c0 = o.castShadow; o.castShadow = v ? o.userData.c0 : false; } }));
  const cases = { full: () => {}, noSoldiers: () => __m.forEach(g => { g.visible = false; }), noSoldierShadows: () => cast(false), noShadowPass: () => { renderer.shadowMap.autoUpdate = false; }, noAO: () => { aoPass.enabled = false; }, noBloom: () => { bloom.enabled = false; } };
  const out = {}; for (const k in cases) out[k] = [];
  const ao0 = aoPass.enabled, bl0 = bloom.enabled;
  for (let r = 0; r < rounds; r++) for (const k in cases) { all(); cast(true); renderer.shadowMap.autoUpdate = true; aoPass.enabled = ao0; bloom.enabled = bl0; cases[k](); out[k].push(__time(14)); }
  all(); cast(true); renderer.shadowMap.autoUpdate = true; aoPass.enabled = ao0; bloom.enabled = bl0;
  for (const k in out) { out[k].sort((a, b) => a - b); out[k] = +out[k][out[k].length >> 1].toFixed(1); } return out;
};
'''
async def main():
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for q in ('high', 'ultra'):
            pg = await br.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=skydock'); await ready(pg)
            n = await pg.evaluate(f"window.__prep('{q}')"); print(q, 'soldiers', n, await pg.evaluate('window.__ab(5)'), *errs[:3])
            await pg.locator('#stage canvas').screenshot(path=f'{root}/tests/out/cost_{q}.png', scale='css'); await pg.close()
        await br.close()
    srv.terminate()
asyncio.run(main())

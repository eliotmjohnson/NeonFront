"""Graphics check: the same views on every map plus GPU frame cost, to compare before and after a visual change.
    .venv/bin/python tests/picture/gfx.py --tag before      saves tests/out/gfx_<map>_<view>_<tag>.png and prints ms per frame
Frame cost: a fixed 1440x900 at pixel ratio 2 capped by the quality setting, waiting for the GPU each frame.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__view = (cx, cy, yawDeg, pitchDeg, h, gun) => {
  if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); gameTime += 0.02;
  for (const q of ['menu', 'hud', 'spec']) { const el = $(q); if (el) el.style.display = 'none'; }
  const p = gridToWorld(cx, cy); camera.position.set(p.x, h, p.z); camera.rotation.set(pitchDeg / 57.3, yawDeg / 57.3, 0); camera.fov = 75; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  vmPass.enabled = !!gun; if (typeof updateSpace === 'function') updateSpace(0.016); composer.render();
};
window.__cost = (n) => { perf.scale = 1; resize(); const gl = renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < n + 10; i++) { camera.rotation.y += 0.05; const a = performance.now(); composer.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 10) t.push(performance.now() - a); } t.sort((a, b) => a - b); return [t[t.length >> 1], t[Math.floor(t.length * 0.9)]].map(x => +x.toFixed(1)); };
window.__gi = () => Math.round(GI.ms);
window.__q = v => { settings.quality = v; applyQuality(); };
'''
VIEWS = {   # map: view: cell x, y, yaw, pitch, height
    'skydock': {'lane': (2.5, 21.5, -25, -4, 1.65), 'mid': (14, 21, 25, -6, 1.65)},
    'spire': {'hall': (3, 22, -8, -4, 1.65), 'mid': (13, 18, 40, -5, 1.65)},
    'zenith': {'dock': (10.5, 34.6, 0, -4, 1.65), 'core': (16.5, 21.5, 20, -6, 1.65), 'spine': (3.5, 30, 0, -4, 1.65), 'habitat': (9.5, 12.2, 15, -6, 1.65)},
}

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--tag', default='now'); ap.add_argument('--frames', type=int, default=120); ap.add_argument('--quality', default='ultra,high,medium,low', help='levels to time; pictures use the first'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for m, views in VIEWS.items():   # one at a time: they'd slow each other's GPU timing
            pg = await br.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda c: errs.append(c.text) if c.type in ('error', 'warning') and 'Failed to load' not in c.text and 'GPU stall' not in c.text else None)
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); load = await pg.evaluate('Math.round(performance.now())')
            await pg.evaluate(f"window.__q('{a.quality.split(',')[0]}')"); print('bake ms', await pg.evaluate('window.__gi()'))
            for n, v in views.items():
                await pg.evaluate(f"window.__view({','.join(map(str, v))}, false)"); await pg.locator('#stage canvas').screenshot(path=f'{root}/tests/out/gfx_{m}_{n}_{a.tag}.png', scale='css')
            cost = {}
            for q in a.quality.split(','): await pg.evaluate(f"window.__q('{q}')"); cost[q] = await pg.evaluate(f'window.__cost({a.frames})')
            print(m, 'started in', load, 'ms; frame ms [median, 90th]', cost, *errs[:4]); await pg.close()
        await br.close()
    srv.terminate()

asyncio.run(main())

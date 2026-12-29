"""Pictures of the effects: bullet holes, an explosion moment by moment, sky, dust, lens. A look, not a check.
    .venv/bin/python tests/picture/fxshots.py [map ...] [--quality high]        -> tests/out/fx_<map>_*.jpg"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS
from PIL import Image
from playwright.async_api import async_playwright
HOOK = r'''
window.__setup = q => { settings.quality = q; applyQuality(); if (!game.roster.length) game.setup(); game.state = 'x'; game.phase = 'live'; intro.hide(); for (const k of ['menu', 'hud', 'spec']) { const el = $(k); if (el) el.style.display = 'none'; } for (const e of ENTITIES) if (e.model) e.model.group.visible = false; vmPass.enabled = false; perf.scale = 1; };
window.__cam = (x, y, z, yaw, pitch, fov) => { camera.position.set(x, y, z); camera.rotation.set(pitch, yaw, 0); camera.fov = fov || 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); };
/* the wall nearest to the middle that can be looked at squarely from 3 m */
window.__wall = () => { let best = null; for (let i = 0; i < 4000; i++) { const [cx, cy] = randomWalkable(), p = gridToWorld(cx + 0.5, cy + 0.5); p.y = MAP.floorAt(p.x, p.z) + 1.6; const yaw = Math.floor(Math.random() * 4) * Math.PI / 2, d = dirFrom(yaw, 0), t = rayWorld(p, d, 12); if (t > 3 && t < 6) { best = [p.x + d.x * (t - 2.6), p.y, p.z + d.z * (t - 2.6), yaw]; break; } } __cam(best[0], best[1], best[2], best[3], -0.05); return best; };
window.__shoot = n => { const o = camera.position.clone(), f = dirFrom(camera.rotation.y, camera.rotation.x); for (let i = 0; i < n; i++) { const d = randomCone(f, 0.3), t = rayWorld(o, d, 60); if (t === Infinity) continue; const e = o.clone().addScaledVector(d, t); addMark(e, hitNormal(o, d, t), 0.055 + 0.09 * Math.random() ** 3); if (i > n - 4) burst(e, HOT, 6, 4.5, 0.24, hitNormal(o, d, t)); } };
window.__open = () => { let best = null, bt = 0; for (let i = 0; i < 1500; i++) { const [cx, cy] = randomWalkable(), p = gridToWorld(cx + 0.5, cy + 0.5); p.y = MAP.floorAt(p.x, p.z) + 1.6; const yaw = Math.random() * 6.28, t = Math.min(rayWorld(p, dirFrom(yaw, 0), 30), rayWorld(p, dirFrom(yaw + 0.4, 0), 30), rayWorld(p, dirFrom(yaw - 0.4, 0), 30), 30); if (t > bt) { bt = t; best = [p, yaw]; } } const [p, yaw] = best; __cam(p.x, p.y, p.z, yaw, -0.12, 70); const d = dirFrom(yaw, 0); window.__at = V3(p.x + d.x * 7, 0, p.z + d.z * 7); __at.y = MAP.floorAt(__at.x, __at.z) + 0.4; };
window.__sun = turn => { const S = sun.position, c = camera.position; __cam(c.x, c.y, c.z, Math.atan2(-S.x, -S.z) + turn, 0.22, 75); };
window.__boom = () => explosionFx(__at, new THREE.Color(1, 0.45, 0.1), 1.4);
window.__go = s => { for (let i = 0; i < Math.round(s * 60); i++) { gameTime += 1 / 60; updateFx(1 / 60); } composer.render(); };
'''
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('maps', nargs='*', default=['skydock']); ap.add_argument('--quality', default='high'); a = ap.parse_args()
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):   # all maps at once: these are pictures, nothing is timed
            pg = await b.new_page(viewport={'width': 960, 'height': 600}, device_scale_factor=1.5); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda c: errs.append(c.text) if c.type in ('error', 'warning') and 'Failed to load' not in c.text and 'GPU stall' not in c.text else None)
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}'); await ready(pg); await pg.evaluate(f"__setup('{a.quality}')")
            shots = []
            async def snap(js): await pg.evaluate(js); shots.append(Image.open(io.BytesIO(await pg.locator('#stage canvas').screenshot(scale='css'))).convert('RGB'))
            await snap("__wall(); __shoot(40); __go(0.05)"); await snap("__go(4)")
            await snap("__open(); __boom(); __go(0.05)"); await snap("__go(0.1)"); await snap("__go(0.25)"); await snap("__go(3)")
            await snap("__sun(0.25); __go(1)"); await snap("__sun(2.45); __go(0.1)")
            W, H = shots[0].size; S = Image.new('RGB', (W * 2, H * 4)); [S.paste(s, (i % 2 * W, i // 2 * H)) for i, s in enumerate(shots)]; S.save(f'{OUT}/fx_{m}_{a.quality}.jpg', quality=90); print(m, 'saved', *errs[:4]); await pg.close()
        await asyncio.gather(*(one(m) for m in a.maps or ['skydock'])); await b.close()
    srv.terminate()
asyncio.run(main())

"""Stills from live bot matches, first and third person, on each map; third person is caught while bots fight."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, io, sys
from PIL import Image
from playwright.async_api import async_playwright
from clips import page_html, HOOK, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
H2 = HOOK + r'''
window.__close = () => {   /* a camera a few metres from the liveliest group */
  const L = specBots().filter(b => !b.dead); let best = null, bs = -1; for (const b of L) { const n = L.filter(o => o !== b && o.pos.distanceTo(b.pos) < 9).length + FALLEN.filter(f => f.m.group.position.distanceTo(b.pos) < 7).length + (gameTime - b.flashT < 0.6 ? 2 : 0); if (n > bs) { bs = n; best = b; } }
  const b = best; let pick = null, pd = -1; for (let a = 0; a < 24; a++) { const t = a / 24 * 6.283, d = V3(Math.sin(t), 0.12, Math.cos(t)).normalize(), o = V3(b.pos.x, b.pos.y + 1.2, b.pos.z), r = Math.min(4.2, rayWorld(o, d, 6) - 0.4), f = -Math.sin(b.yaw) * d.x - Math.cos(b.yaw) * d.z; if (r > 2 && r + f > pd) { pd = r + f; pick = o.clone().addScaledVector(d, r); } }
  if (!pick) return 0; const v = vmPass.enabled; vmPass.enabled = false; for (const q of specBots()) if (q.model) { q.model.group.visible = !q.dead; } camera.position.copy(pick); camera.up.set(0, 1, 0); camera.lookAt(b.pos.x, b.pos.y + 1.05, b.pos.z); camera.fov = 58; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); for (const q of specBots()) if (q.model) modelDetail(q.model); $('hud').style.display = 'none'; composer.render(); $('hud').style.display = ''; vmPass.enabled = v; return bs; };
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(H2)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m, mode):
            pg = await b.new_page(viewport={'width': 1200, 'height': 700}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={mode}'); await ready(pg); ims = []
            await pg.evaluate("window.__rec.start('Varied')"); await pg.evaluate("window.__rec.pick([], false, false)")
            for k in range(2):
                await pg.evaluate(f"window.__rec.ff({14 + 9 * k})")
                for _ in range(40):
                    s = await pg.evaluate("window.__rec.step()")
                    if s['state'] == 'fight' and not s['dead']: break
                    await pg.evaluate("window.__rec.ff(0.6)")
                for _ in range(5): await pg.evaluate("window.__rec.step()")
                ims.append(Image.open(io.BytesIO(await pg.screenshot(path=f'_{m}.png'))).convert('RGB'))
                for _ in range(25):
                    if await pg.evaluate("window.__close()") >= 4: break
                    await pg.evaluate("window.__rec.ff(0.5)")
                ims.append(Image.open(io.BytesIO(await pg.screenshot(path=f'_{m}.png'))).convert('RGB'))
            o = Image.new('RGB', (2400, 1400)); [o.paste(x, (1200 * (i % 2), 700 * (i // 2))) for i, x in enumerate(ims)]; o.resize((1800, 1050), Image.LANCZOS).save(f'{ROOT}/tests/out/match_{m}.jpg', quality=88); print(m, errs[:3] or 'ok')
        await asyncio.gather(*(one(m, x) for m, x in (('skydock', 'tdm'), ('spire', 'tdm'), ('zenith', 'hp'))))
        await b.close()
    srv.terminate()
asyncio.run(main())

"""Moments from real bot matches with a lot of shooting, seen in first-person Spectate, maps side by side -> tests/out/fight_<map>.jpg. A look, not a check."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT, HOOK
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS
from PIL import Image
from playwright.async_api import async_playwright
async def main():
    maps = sys.argv[1:] or ['skydock', 'spire', 'asteroid', 'undercity']; open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 960, 'height': 540}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda c: errs.append(c.text[:200]) if c.type == 'error' and 'Failed to load' not in c.text else None)
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=hp'); await ready(pg); await pg.evaluate("__rec.start('varied')"); await pg.evaluate('__rec.pick([], false, false)'); await pg.evaluate('__rec.ff(14)'); S = Image.new('RGB', (1920, 1620)); n = 0
            for i in range(700):
                r = await pg.evaluate('__rec.step()')
                if n < 6 and i > n * 60 and not r['dead'] and (r['state'] in ('fight', 'combat', 'engage') or i > n * 60 + 50):
                    im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); S.paste(im, (n % 2 * 960, n // 2 * 540)); n += 1
                if n == 6: break
            S.save(f'{OUT}/fight_{m}.jpg', quality=88); print(m, n, 'pictures', *errs[:3]); await pg.close()
        await asyncio.gather(*map(one, maps)); await b.close()
    srv.terminate()
asyncio.run(main())

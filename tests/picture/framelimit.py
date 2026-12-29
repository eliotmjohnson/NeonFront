"""The desktop frame limit: how many pictures are drawn on screens of different speeds, evenly spaced, 15 a second behind the pause screen, and a controller press there still counts at once."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = r"""
let __ts = 1e5; const __draw = composer.render; let __n = 0, __at = []; composer.render = () => { __n++; __at.push(__ts); };
const __B = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })); navigator.getGamepads = () => [{ connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: __B, timestamp: __ts }];
/* secs of a screen with hz beats a second (jitter: ms the browser's clock wobbles) */
window.__run = (hz, secs, jitter = 0) => { const go = n => { for (let i = 0; i < n; i++) { __ts += 1000 / hz; frame(__ts + (Math.random() - 0.5) * jitter); } }; go(hz * 3); __n = 0; __at = []; go(hz * secs); const g = __at.slice(1).map((t, i) => t - __at[i]); return { fps: +(__n / secs).toFixed(1), min: +Math.min(...g).toFixed(1), max: +Math.max(...g).toFixed(1) }; };
window.__set = (cap, state) => { settings.fpsCap = cap; if (!game.roster.length) game.setup(); game.state = state; };
/* paused: press + for one beat of a 120 Hz screen, right after a picture was drawn */
window.__press = () => { game.state = 'play'; enterPlay(); pause(); const beat = () => frame(__ts += 1000 / 120); for (let i = 0; i < 60; i++) beat(); const n = __n; while (__n === n) beat(); beat(); __B[9] = { pressed: true, value: 1 }; beat(); __B[9] = { pressed: false, value: 0 }; beat(); return game.state; };
"""
bad = []
def check(ok, what): print('PASS' if ok else 'FAIL', what); ok or bad.append(what)
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: bad.append(str(e))); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire'); await ready(pg)
        check(await pg.evaluate("settings_cap = document.querySelector('[data-setting=fpsCap]').value") == '60', 'the limit is 60 unless changed')
        await pg.evaluate("__set('60', 'menu')")
        for hz, want in ((60, 60), (75, 75), (100, 100), (120, 60), (144, 72), (165, 82.5), (240, 60)):
            r = await pg.evaluate(f'__run({hz}, 4, 0.6)'); check(abs(r['fps'] - want) < 1.5 and r['max'] - r['min'] < 0.5, f'{hz} Hz screen, limit 60: {r} (want {want}, evenly spaced)')
        await pg.evaluate("__set('off', 'menu')"); r = await pg.evaluate('__run(120, 4, 0.6)'); check(abs(r['fps'] - 120) < 1, f'120 Hz screen, unlimited: {r}')
        for cap in ('60', 'off'):
            await pg.evaluate(f"__set('{cap}', 'paused')"); r = await pg.evaluate('__run(120, 4, 0.6)'); check(abs(r['fps'] - 15) < 1, f'paused, limit {cap}: {r}')
        await pg.evaluate("__set('60', 'paused')"); check(await pg.evaluate('__press()') == 'play', 'a one-beat press on the controller between two pictures ends the pause')
        await b.close()
    srv.terminate(); print('FRAME LIMIT: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
asyncio.run(main())

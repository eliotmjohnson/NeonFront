"""Settings on a phone, with real touches: a tap that closes a list presses nothing else, and only the box switches a setting (the frame rate kept switching by accident). On a computer the whole row still works."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import few, PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__fps = () => { const o = game.state; game.state = 'play'; const f = phoneFps(); game.state = o; return f; }; window.__s = () => settings.battery + ' ' + settings.quality + ' ' + settings.infAmmo; window.__state = () => document.querySelectorAll('.dd.open').length;
window.__open = () => { settings.battery = false; settings.quality = 'medium'; settings.infAmmo = true; closeDropdowns(); syncSettingsUI(); if (game.state !== 'settings') openMenuSettings(); };
window.__box = (k, what) => { const l = document.querySelector(`[data-setting=${k}]`).closest('label'); const e = what === 'list' ? l.querySelector('.ddbtn') : what === 'box' ? l.querySelector('input') : l; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
window.__show = k => document.querySelector(`[data-setting=${k}]`).closest('label').scrollIntoView({ block: 'center' });
window.__opt = t => { const r = [...document.querySelectorAll('.dd.open [data-i]')].find(e => e.textContent.trim() === t).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def phone(w, h):
            c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2); pg = await c.new_page(); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); n = f'{w}x{h}: '
            async def start(k='battery'): await pg.evaluate('__open()'); await pg.evaluate('k => __show(k)', k); await pg.wait_for_timeout(120)
            async def at(k, what, fx=0.5, dx=0): r = await pg.evaluate('([k, w]) => __box(k, w)', [k, what]); return r[0] + r[2] * fx + dx, r[1] + r[3] / 2
            async def tap(q): await pg.touchscreen.tap(*q); await pg.wait_for_timeout(120)
            state = lambda: pg.evaluate('__s()')
            await start(); await tap(await at('quality', 'list')); must(await pg.evaluate('__state()') == 1, n + 'Graphics opens'); await tap(await at('battery', 'row', 0, 40)); must(await state() == 'false medium true' and await pg.evaluate('__state()') == 0, n + 'a tap beside the list only closes it (' + await state() + ')')
            await tap(await at('quality', 'list')); await tap(await at('battery', 'box')); must((await state()).startswith('false'), n + 'also right on the box below (' + await state() + ')')
            await start(); await tap(await at('quality', 'list')); r = await pg.evaluate("__opt('Low')"); await tap((r[0] + r[2] / 2, r[1] + r[3] / 2)); must(await state() == 'false low true', n + 'picking from the list works (' + await state() + ')'); must(await pg.evaluate('__fps()') == 60, n + 'Low does 60 without Battery saver')
            await tap(await at('battery', 'box')); must(await state() == 'true low true' and await pg.evaluate('__fps()') == 30, n + 'and 30 with it'); await tap(await at('quality', 'list')); r = await pg.evaluate("__opt('High')"); await tap((r[0] + r[2] / 2, r[1] + r[3] / 2)); must(await state() == 'true medium true' and await pg.evaluate('__fps()') == 30, n + 'changing the quality leaves it alone (' + await state() + ')')
            await tap(await at('battery', 'box')); await tap(await at('quality', 'list')); r = await pg.evaluate("__opt('Low')"); await tap((r[0] + r[2] / 2, r[1] + r[3] / 2)); must(await state() == 'false low true', n + 'also when it is off (' + await state() + ')')
            await start(); await tap(await at('quality', 'list')); await tap(await at('quality', 'list')); must(await pg.evaluate('__state()') == 0, n + 'the same button closes it'); await tap(await at('quality', 'list')); must(await pg.evaluate('__state()') == 1, n + 'and opens it again')
            await start(); await tap(await at('battery', 'row', 0, 40)); must((await state()).startswith('false'), n + 'a tap on the words does nothing'); await tap(await at('battery', 'box')); must((await state()).startswith('true'), n + 'a tap on the box switches it on'); await tap(await at('battery', 'box', 0, -20)); must((await state()).startswith('false'), n + 'a tap just beside the box switches it off')
            await start('infAmmo'); await tap(await at('infAmmo', 'box')); must((await state()).endswith('false'), n + 'other settings too'); await pg.evaluate("document.querySelector('[data-setting=infAmmo]').closest('label').click()"); must((await state()).endswith('true'), n + 'a controller press on the row still works')
            await pg.screenshot(path=f'taps_{w}.png'); await c.close()
        async def desk():
            pg = await b.new_page(viewport={'width': 1280, 'height': 720}); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('__open()'); await pg.evaluate("__show('infAmmo')"); r = await pg.evaluate("__box('infAmmo', 'row')")
            await pg.mouse.click(r[0] + 40, r[1] + r[3] / 2); must((await pg.evaluate('__s()')).endswith('false') and await pg.evaluate("document.querySelectorAll('.ddback').length") == 0, 'computer: the whole row still switches, nothing added')
        await few(phone(951, 669), phone(852, 393), phone(430, 932), desk()); await b.close()
    srv.terminate(); bad = [x for x in out if x.startswith('FAIL')]; print('\n'.join(out)); print('TAPS: ' + ('FAILED' if bad else 'ALL PASS')); return bool(bad)
sys.exit(asyncio.run(main()))

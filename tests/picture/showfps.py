"""Show FPS: hidden by default, right number at every limit, clear of the rest of the display. Uses the game's own loop in real time."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r"""window.__go = spec => { document.getElementById(spec ? 'spectate' : 'play').click(); intro.end(); game.phase = 'live'; composer.render = () => { window.__drawn = (window.__drawn || 0) + 1; }; let n0 = 0, t0 = 0; const set0 = hud.set; hud.set = function (id, v, ...a) { if (id === 'fps') { const t = performance.now(); if (t0 && t - t0 < 900) window.__seen.push([v, (window.__drawn - n0) * 1000 / (t - t0)]); n0 = window.__drawn; t0 = t; } return set0.call(this, id, v, ...a); }; window.__seen = []; const raf = window.requestAnimationFrame.bind(window), tick = ts => { frame(ts); raf(tick); }; window.requestAnimationFrame = f => f === frame ? 0 : raf(f); raf(tick); };
window.__opt = o => { Object.assign(settings, o); player.health = player.maxHealth = 1e7; }; window.__txt = () => { const e = document.getElementById('fps'); return e.classList.contains('hidden') ? '' : e.textContent; };
window.__hits = () => { const a = document.getElementById('fps').getBoundingClientRect(), out = []; for (const id of ['vitals', 'ammo', 'spec', 'hpbar', 'minimap', 'feed']) { const e = document.getElementById(id); if (!e || !e.offsetWidth) continue; const b = e.getBoundingClientRect(); if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(id); } return [out, a.left >= 0 && a.bottom <= innerHeight && a.width > 20]; };"""
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for name, o, tries in (('phone', dict(viewport={'width': 951, 'height': 669}, is_mobile=True, has_touch=True), (('battery saver', {'battery': True}), ('without it', {'battery': False}))), ('computer', dict(viewport={'width': 1280, 'height': 720}), (('60', {'fpsCap': '60'}),))):
            for spec in (False, True):
                cx = await b.new_context(**o); pg = await cx.new_page(); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); n = f"{name}{' spectating' if spec else ''}: "
                await pg.evaluate('s => __go(s)', spec); await pg.wait_for_timeout(700); must(await pg.evaluate('__txt()') == '', n + 'hidden unless switched on')
                for t, s in tries:
                    await pg.evaluate('s => __opt(s)', {**s, 'showFps': True}); await pg.wait_for_timeout(1200); await pg.evaluate('void (__seen.length = 0)'); await pg.wait_for_timeout(1700); seen = await pg.evaluate('__seen'); x = await pg.evaluate('__txt()')
                    # each number shown against the pictures drawn in that same half second: a busy computer may be slow, but the counter must say so
                    must(len(seen) >= 1 and re.fullmatch(r'\d+ FPS', x) and all(abs(int(v.split()[0]) - q) <= 3 for v, q in seen), f'{n}{t}: shows {[v for v, _ in seen]}, really {[round(q) for _, q in seen]}')
                hit, inside = await pg.evaluate('__hits()'); must(not hit and inside, n + f'clear of the rest of the display {hit}'); await pg.screenshot(path=f"showfps_{name}{'_spec' if spec else ''}.png"); await cx.close()
        await b.close()
    srv.terminate(); print('\n'.join(out)); print('SHOW FPS:', 'FAILED' if any(x.startswith('FAIL') for x in out) else 'ALL PASS')
asyncio.run(main())

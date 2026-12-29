"""The opening music stays in step with the opening: from the start, after a pause, after skipping, into the match, and stops in the menu."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, few  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r"""
{ const loop = ts => { frame(ts); requestAnimationFrame(loop); }; requestAnimationFrame(loop); /* page_html takes the game's own loop out */
  window.__open = () => { document.getElementById('spectate').click(); };
  window.__m = () => ({ on: !!introM.s, off: introM.s ? +(audio.ctx.currentTime - introM.t0 - (game.phase === 'intro' ? game.phaseT : game.phase === 'countdown' ? INTRO_LEN + game.phaseT : INTRO_LEN + COUNT_LEN + game.phaseT)).toFixed(3) : null, phase: game.phase, t: +game.phaseT.toFixed(2), state: game.state, loaded: !!audio.smp.intro, voices: audio.voices.length });
  window.__pause = () => pause(); window.__play = () => enterPlay(); window.__skip = () => game.skipIntro(); window.__menu = () => { game.state = 'menu'; intro.hide(); }; }
"""
bad = []
def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required'])
        async def page():
            pg = await b.new_page(); pg.on('pageerror', lambda e: check(False, f'page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('window.__open()'); return pg
        async def until(pg, js, ms=30000): await pg.wait_for_function(js, timeout=ms, polling=50); return await pg.evaluate('window.__m()')
        async def full():
            pg = await page(); m = await until(pg, "(m => m.on && m.phase === 'intro' && m.t > 2.5)(window.__m())"); check(abs(m['off']) < .35, f"in step at {m['t']} s of the intro (off by {m['off']} s)")
            m = await until(pg, "(m => m.phase === 'countdown' && m.t > 3.5)(window.__m())"); check(m['on'] and abs(m['off']) < .35, f"in step in the countdown (off by {m['off']} s)"); check(m['voices'] == 0, 'no other sounds in the opening')
            m = await until(pg, "(m => m.phase === 'live' && m.t > 0.5)(window.__m())"); check(m['on'], 'the last hit rings on into the match'); await until(pg, "!window.__m().on", 12000); check(True, 'and ends by itself'); await pg.close()
        async def skip():
            pg = await page(); await until(pg, "(m => m.on && m.t > 0.8)(window.__m())"); await pg.evaluate('window.__skip()')
            m = await until(pg, "(m => m.on && m.phase === 'countdown' && m.t > 0.5)(window.__m())"); check(abs(m['off']) < .35, f"skipping jumps the music to the countdown (off by {m['off']} s)")
            await pg.evaluate('window.__menu()'); m = await pg.evaluate('window.__m()'); check(not m['on'], 'silent back in the menu'); await pg.close()
        async def paused():
            pg = await page(); await until(pg, "(m => m.on && m.t > 0.8)(window.__m())"); await pg.evaluate('window.__pause()'); await until(pg, "(m => m.state === 'paused' && !m.on)(window.__m())", 5000); check(True, 'pausing stops it')
            await pg.wait_for_timeout(700); await pg.evaluate('window.__play()'); m = await until(pg, "(m => m.on && m.state === 'play')(window.__m())", 8000); check(abs(m['off']) < .35, f"and it picks up in step (off by {m['off']} s)"); await pg.close()
        r = await few(full(), skip(), paused(), return_exceptions=True)
        for e in r: isinstance(e, BaseException) and check(False, f'{type(e).__name__}: {str(e)[:200]}')
        await b.close()
    srv.terminate(); print('OPENING TEST: ' + ('ALL PASS' if not bad else f'{len(bad)} FAILED')); return bool(bad)
sys.exit(asyncio.run(main()))

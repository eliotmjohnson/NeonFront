"""Volume by kind (music, combat, map sounds) and in the settings and the pause menu only the menu's music goes on. Listens at the very end of the mixer.
    .venv/bin/python tests/sound/sliders.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const loop = ts => { frame(ts); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  let an, b = new Float32Array(8192); const wait = ms => new Promise(r => setTimeout(r, ms));
window.__hear = async (ms = 500) => { if (!an || an.context !== audio.ctx) { an = audio.ctx.createAnalyser(); an.fftSize = 8192; audio.vol.connect(an); await wait(200); } let s = 0, n = 0; for (const end = performance.now() + ms; performance.now() < end; await wait(60)) { an.getFloatTimeDomainData(b); for (const v of b) s += v * v; n += b.length; } return +(10 * Math.log10(s / n + 1e-12)).toFixed(1); };
window.__set = (k, v) => { const el = document.querySelector(`[data-setting=${k}]`); el.value = v; el.dispatchEvent(new Event('input')); return settings[k]; };
window.__get = k => settings[k];
window.__fight = on => { clearInterval(window.__f); if (on) window.__f = setInterval(() => gunSound(player, 'rifle', player.pos, true), 90); };
window.__st = () => [game.state, game.phase, health.fixes, !!amb.on.length]; window.__pause = () => pause(); window.__play = () => { game.state = 'paused'; enterPlay(); }; window.__live = () => { game.phase = 'live'; intro.hide(); stopIntroMusic(0.1); }; }
'''
async def main():
    bad = []
    def say(ok, s): print('PASS' if ok else 'FAIL', s); ok or bad.append(s)
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 900, 'height': 600}); pg.on('pageerror', lambda e: say(False, f'page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=undercity&mode=tdm&roam'); await ready(pg); E = pg.evaluate; H = lambda ms=500: E(f'window.__hear({ms})'); await pg.mouse.click(5, 5); await pg.wait_for_timeout(3000)
        a = await H(800); say(a > -70, f'menu: music plays ({a} dB)'); await pg.click('#msettings'); await pg.wait_for_timeout(500); q = await H(800); say(abs(q - a) < 6, f'settings: the music plays on ({q})'); await E("window.__set('music', 0)"); await E('window.__fight(true)'); await pg.wait_for_timeout(700); q = await H(); await E('window.__fight(false)'); say(q < -100, f'settings: no combat sounds ({q})'); await pg.wait_for_timeout(4000);   # the gun's echo dies away
        await pg.click('#quit'); await pg.wait_for_timeout(700); z = await H(); say(z < -100, f'music at 0: the menu is silent ({z})'); await E("window.__set('music', 1)")
        await pg.click('#play'); await pg.wait_for_timeout(400); await E('window.__live()'); await pg.wait_for_function('() => window.__st()[3]', timeout=30000); await pg.wait_for_timeout(3500); m = await H(1000); say(-75 < m < -35, f'match: the map is heard ({m})')
        await E('window.__pause()'); await pg.wait_for_timeout(600); q = await H(); say(q < -100, f'paused: silence ({q})'); await E("window.__set('ambience', 0)"); await E('window.__play()'); await pg.wait_for_timeout(4500); z = await H(); say(z < -90, f'map sounds at 0: silence ({z})')
        await E('window.__fight(true)'); await pg.wait_for_timeout(500); f = await H(900); say(f > -40, f'a gun is heard with them off ({f})'); await E("window.__set('combat', 0)"); await pg.wait_for_timeout(1500); z = await H(); say(z < -80, f'combat at 0: no gun ({z})'); await E("window.__set('ambience', 0.5)"); await pg.wait_for_timeout(4000); n = await H(1000); say(n > -85, f'and the map is still there ({n})')
        pg2 = await b.new_page(); await pg2.goto(f'http://localhost:{PORT}/{PAGE}'); await pg2.evaluate("localStorage.setItem('neonfront.settings', JSON.stringify({ volume: 0.4 }))"); await pg2.reload(); await ready(pg2); o = await pg2.evaluate("['music', 'combat', 'ambience'].map(k => window.__get(k))"); say(o[0] == o[1] == .5 and .3 < o[2] < .35, f'an old volume of 40% is carried over {o}'); await pg2.close()
        s = await E('window.__st()'); say(s[2] == 0, f'the silence was never taken for a fault {s}'); await b.close()
    srv.terminate(); print('SLIDERS TEST:', 'ALL PASS' if not bad else f'{len(bad)} FAILED'); return bool(bad)
sys.exit(asyncio.run(main()))

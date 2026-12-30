"""The sound board (tools/dev.py, /sounds) still works with the game's own audio code: every sound, yours and somebody else's, plays without an error.
    .venv/bin/python tests/sound/soundboard.py"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re
from _harness import PAGE, PORT, serve, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
T = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, f'{T}/../tools/sound')
import sounds  # noqa: E402
HOOK = r"""
window.__board = () => { audio.ctx || initAudio(); const bad = []; let n = 0; for (const own of [true, false]) for (const k of Object.keys(SFX_DATA)) { try { play(k, own); n++; } catch (e) { bad.push(`${k} (${own ? 'yours' : 'theirs'}): ${e.message}`); } } return { n, bad }; };
"""
async def main():
    h = re.sub(r'https://cdn\.jsdelivr\.net/npm/three@[\d.]+/', '/node_modules/three/', sounds.build()); i = h.rindex('\n}\n</script>')
    open(f'{T}/{PAGE}', 'w').write(h[:i] + HOOK + h[i:]); srv = serve(); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=[*CHROME_ARGS, '--autoplay-policy=no-user-gesture-required', '--mute-audio']); pg = await b.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await pg.wait_for_function('window.__board', timeout=30000); r = await pg.evaluate('window.__board()'); await pg.wait_for_timeout(1500); await b.close()
    srv.terminate(); ok = r['n'] > 60 and not r['bad'] and not errs
    print('PASS' if ok else 'FAIL', f"sound board: {r['n']} sounds played", *r['bad'][:8], *errs[:5]); print('SOUND BOARD:', 'ALL PASS' if ok else 'FAILED'); sys.exit(not ok)
asyncio.run(main())

"""Your hands on every gun: each gun has a grip of its own (tools/poses/grips.py) and no finger or palm goes into it. A new gun without one fails here.

    .venv/bin/python tests/player/grips.py [--plain]     --plain: the hands without their grips, must FAIL
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
from playwright.async_api import async_playwright
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from gunshots import page_html, ROOT

DEEP = 4   # mm: a glove gives that much

async def main():
    html = page_html(open(f'{ROOT}/tests/_grip.js').read() + '\nwindow.__guns = Object.values(WEAPONS).filter(w => GUN_BUILD[w.id] || VM.guns[w.id]).map(w => w.id);\n')
    if '--plain' in sys.argv: assert html.count('const GRIPS = {') == 1; html = html.replace('const GRIPS = {', 'const GRIPS = {}, _off = {')
    open(f'{ROOT}/tests/{PAGE}', 'w').write(html); srv = serve(); bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 640, 'height': 360}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); guns = await pg.evaluate('window.__guns')
        for r in await pg.evaluate('window.__gripCheck(window.__guns)'):
            for k in 'rlmh':
                if k not in r: continue
                h = r[k]; ok = h['fitted'] and h['fingers'] <= DEEP and h['palm'] <= DEEP; bad += not ok
                print('PASS' if ok else 'FAIL', f"{r['id']:9} {dict(r='right', l='left', m='magazine', h='handle')[k]:8} deepest finger {h['fingers']:4} mm {h['who']}, palm {h['palm']} mm" + ('' if h['fitted'] else '   no grip yet: run tools/poses/grips.py'))
        await b.close()
    srv.terminate(); bad += len(errs) + (len(guns) < 14)
    for e in errs: print('Error', e)
    print('ALL PASS' if not bad else f'FAIL: {bad}'); sys.exit(bool(bad))

asyncio.run(main())

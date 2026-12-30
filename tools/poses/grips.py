"""Works out how your hands hold each gun: on the gun (every finger closed until it touches, thumbs pointing forward), round its
magazine, on its handle or slide, and with a shell. Writes src/assets/04f_grips.js.

    .venv/bin/python tools/poses/grips.py            only guns that have no grip yet (a new gun)
    .venv/bin/python tools/poses/grips.py wasp       these again (after changing a gun's shape or its resting hand)
    .venv/bin/python tools/poses/grips.py --all      every gun

How it does it: tests/_grip.js. tests/player/grips.py checks the result.
"""
import asyncio, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, f'{ROOT}/tests'); import _paths  # noqa: E402
os.environ.setdefault('NF_NODRAW', '1')
from playwright.async_api import async_playwright
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from gunshots import page_html

FILE = f'{ROOT}/src/assets/04f_grips.js'

async def main():
    text = open(FILE).read(); head, body = text.split('const GRIPS = ', 1); have = json.loads(body.strip().rstrip(';'))
    html = page_html(open(f'{ROOT}/tests/_grip.js').read() + '\nwindow.__guns = Object.values(WEAPONS).filter(w => GUN_BUILD[w.id] || VM.guns[w.id]).map(w => [w.id, !!w.dual]);\n')
    assert html.count('const GRIPS = ' + body.strip()) == 1; html = html.replace('const GRIPS = ' + body.strip(), 'const GRIPS = {};')   # always worked out from the plain hand
    open(f'{ROOT}/tests/{PAGE}', 'w').write(html); srv = serve(); names = [a for a in sys.argv[1:] if not a.startswith('-')]
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def page():
            pg = await b.new_page(viewport={'width': 640, 'height': 360}); pg.on('pageerror', lambda e: (print('Error', e, flush=True), os._exit(1))); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); return pg
        pages = await asyncio.gather(page(), page()); guns = await pages[0].evaluate('window.__guns')
        todo = [i for i, dual in guns if (i in names if names else '--all' in sys.argv or i not in have)]; fresh = {}
        async def work(pg):
            while todo:
                i = todo.pop(0); ks = await pg.evaluate('i => window.__holds(i)', i); done = None
                for k in ks:
                    if ((i, k) in KEEP or ONLY and k not in ONLY) and k in have.get(i, {}):
                        fresh.setdefault(i, {})[k] = have[i][k]; done = done or have[i][k]; print(f'{i:9} {k}  kept as it is', flush=True); continue
                    r = await pg.evaluate('a => window.__gripSolve(...a)', [i, k, done]); fresh.setdefault(i, {})[k] = r['grip']; done = done or r['grip']
                    print(f"{i:9} {k}  deepest finger {r['before']['fingers']:5} -> {r['now']['fingers']:4} mm  palm {r['before']['palm']:5} -> {r['now']['palm']:4} mm  {r['now']['who']}  cost {r['cost']}  wrist {r['bend']}", flush=True)
        await asyncio.gather(*[work(pg) for pg in pages]); r = await pages[0].evaluate('window.__shellSolve()'); have['shell'] = r['grip']; print('shell', r['now']); await b.close()
    srv.terminate(); have.update(fresh); order = [i for i, _ in guns if i in have] + ['shell']
    open(FILE, 'w').write(head + 'const GRIPS = {\n' + ',\n'.join(f'  "{i}": ' + json.dumps(have[i], separators=(', ', ': ')) for i in order) + '\n};\n')

# Approved by eye: never worked out again. The Ember's left hand is the model for every gun's thumb (Eliot, 2026-12-28).
KEEP = {('ember', 'l')}
ONLY = next((a[7:] for a in sys.argv if a.startswith('--only=')), '')   # --only=l: work out just the left hand, keep the rest

asyncio.run(main())

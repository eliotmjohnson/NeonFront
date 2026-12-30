"""Works out how the menu android's elbows, gun and free hand must be shifted in each gesture so that no arm goes through its chest armour,
and writes it into src/game/06x_gestures.js (G_FIT). Run it after changing a pose: .venv/bin/python tools/poses/gestures.py   (~1 min)"""
import sys, os, re, asyncio; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); T = ROOT + '/tests'; sys.path.insert(0, T); import _paths
from _harness import PAGE,PORT,serve,ready,CHROME_ARGS
from clips import page_html
from playwright.async_api import async_playwright
H = open(T + '/_clip.js').read()
import json
async def main():
    open(f'{T}/{PAGE}','w').write(page_html(H)); s=serve()
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS); R={}
        async def one(n):
            pg=await b.new_page(viewport={'width':1000,'height':640}); pg.on('pageerror',lambda e:print('ERR',e)); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire&mode=tdm'); await ready(pg); R.update(await pg.evaluate('n=>__opt(n)',n)); await pg.close()
        await asyncio.gather(*[one(n) for n in (['inspect', 'dust'], ['hall', 'stretch', 'wave'], ['guitar', 'neck'], ['doze', 'groove'])]); await b.close()
    s.terminate(); p = ROOT + '/src/game/06x_gestures.js'; src = open(p, encoding='utf-8').read(); i = src.index('const G_FIT = {'); j = src.index('/* G_FIT end */')
    rows = [f"  {k}: {json.dumps(v, separators=(',', ':'))}," for k, v in sorted(R.items())]; open(p, 'w', encoding='utf-8').write(src[:i] + 'const G_FIT = {\n' + '\n'.join(rows) + '\n};\n' + src[j:]); print('fitted', *sorted(R))
asyncio.run(main())

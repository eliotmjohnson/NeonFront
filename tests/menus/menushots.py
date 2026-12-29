import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__ui = (cfg) => {
  if (cfg.mode === 'menu2') { switchMap('spire'); menuPage('watch'); $('loading').classList.add('hidden'); $('play').classList.remove('hidden'); $('fs').classList.remove('hidden'); attract = cfg.a; frame(performance.now()); return [camera.position.toArray().map(v => +v.toFixed(1))]; }
  if (cfg.mode === 'menu') { $('loading').classList.add('hidden'); $('play').classList.remove('hidden'); $('fs').classList.remove('hidden'); composer.render(); return 1; }
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  player.spawn(V3(-3, 0, 30), 0); player.dead = cfg.dead || false;
  if (cfg.mode === 'board') { input.down.add('Tab'); hud.update(); composer.render(); input.down.clear(); return [$('board').classList.contains('hidden'), getComputedStyle($('board')).zIndex]; }
  if (cfg.mode === 'controls') { pause(); $('pctrl').click(); composer.render(); return $('pctrl').textContent; }
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"t1":{"mode":"menu2","a":0.4},"t2":{"mode":"menu2","a":1.0},"t3":{"mode":"menu2","a":1.7},"t4":{"mode":"menu2","a":2.4}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(name, await pg.evaluate(f'window.__ui({json.dumps(cfg)})'))
            await pg.screenshot(path=f'/tmp/v_{name}.png')
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

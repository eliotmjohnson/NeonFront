import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => {
  const log = [];
  game.phase = 'live'; game.state = 'play'; intro.hide();
  for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  for (const fps of [120, 60, 55, 48, 30]) {
    player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); for (let i = 0; i < 60; i++) { gameTime += 1/60; player.update(1/60); }
    if (player.cur !== 0) { player.switchTo(0); for (let i = 0; i < 60; i++) { gameTime += 1/60; player.update(1/60); } }
    let shots = 0, t = 0; input.fire = true; input.pressed.add('Fire');
    while (t < 2) { const dt = 1 / fps * (0.9 + Math.random() * 0.2); gameTime += dt; t += dt; player.mag.mag = 30; player.reloading = false; player.ra = null; if (player.tryFire().fired) shots++; input.pressed.clear(); }
    input.fire = false;
    log.push(`${fps} fps: ${(shots / t * 60).toFixed(0)} RPM (target ${(60 / player.weapon.interval).toFixed(0)})`);
  }
  return log;
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"over":{}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print('\n'.join(await pg.evaluate('window.__pad()')))
            await pg.screenshot(path='padmenu.png')
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

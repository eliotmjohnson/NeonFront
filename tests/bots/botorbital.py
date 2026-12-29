import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__borb = () => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide(); game.start = gameTime;
  const bot = ENTITIES.find(e => e.team === 1); bot.pendingOrbital = true; bot.nextOrbitalTry = 0;
  const dt = 1/30; let called = -1, kills = 0;
  const k0 = game.feed.length;
  for (let i = 0; i < 12 / dt; i++) { gameTime += dt; for (const e of ENTITIES) if (!e.dead) e.update(dt); updateExplosives(dt); game.update(dt); if (called < 0 && STRIKES.length) called = +(i*dt).toFixed(2); }
  return { called, announce: game.announce, orbitalKills: game.feed.filter(f => f.weapon === 'ORBITAL STRIKE').length, pending: bot.pendingOrbital };
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"orb":{}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(name, await pg.evaluate('window.__borb()'))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/tmp/v_{name}.png')
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__over = () => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide();
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); player.shieldUntil = 0;
  game.finish(false, 0);
  const p0 = player.pos.clone(), m0 = player.mag.mag, y0 = player.yaw;
  const dt = 1/60;
  for (let i = 0; i < 60; i++) { gameTime += dt; input.down.add('KeyW'); input.down.add('ShiftLeft'); input.fire = true; input.ads = true; input.mdx = 30; if (i === 5) input.pressed.add('Space'); if (i === 8) input.pressed.add('KeyG'); player.update(dt); input.pressed.clear(); input.mdx = 0; }
  input.down.clear(); input.fire = input.ads = false;
  const moved = +player.pos.distanceTo(p0).toFixed(3), fired = m0 - player.mag.mag, turned = +(player.yaw - y0).toFixed(2), ads = player.ads;
  // FOV at two window shapes
  const fovs = [];
  for (const a of [16 / 9, 4 / 3, 21 / 9, 1]) { camera.aspect = a; player.updateCamera(0.016); fovs.push(+camera.fov.toFixed(2)); }
  return { moved, fired, turned, ads, grenades: GRENADES.length, fovs };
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
            print(name, await pg.evaluate('window.__over()'))
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

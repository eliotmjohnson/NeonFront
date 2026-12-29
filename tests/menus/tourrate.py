import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__tourRate = () => {
  switchMap('spire');
  game.state = 'menu'; attract = 0; let prev = null, maxRate = 0, maxSpeed = 0, prevPos = null; const dt = 1/60;
  for (let i = 0; i < 300 * 60; i++) {
    attract += dt * 0.05;
    if (!tourCurve || tourCurve.mapId !== MAP_ID) { tourCurve = new THREE.CatmullRomCurve3(MAP_DEF.tour.map(([gx, gy]) => gridToWorld(gx, gy).setY(2.3)), true, 'centripetal'); tourCurve.mapId = MAP_ID; tourYaw = null; }
    const u = (attract * 0.07) % 1, p = tourCurve.getPointAt(u), ahead = tourCurve.getPointAt((u + 0.035) % 1);
    const want = Math.atan2(ahead.x - p.x, ahead.z - p.z);
    if (tourYaw === null) tourYaw = want;
    tourYaw += clamp(wrapAngle(want - tourYaw) * Math.min(1, dt * 0.35), -0.22 * dt, 0.22 * dt);
    camera.position.copy(p);
    const yaw = tourYaw;
    if (prev !== null) maxRate = Math.max(maxRate, Math.abs(wrapAngle(yaw - prev)) / dt);
    if (prevPos) maxSpeed = Math.max(maxSpeed, camera.position.distanceTo(prevPos) / dt);
    prev = yaw; prevPos = camera.position.clone();
  }
  return { maxTurnDegPerSec: +(maxRate * 57.3).toFixed(1), maxSpeedMps: +maxSpeed.toFixed(2) };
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
            print(name, await pg.evaluate('window.__tourRate()'))
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__switch = () => {
  const out = [];
  const snap = () => ({ map: MAP_ID, w: MAP.w, h: MAP.h, blocks: BLOCKS.length, spawnCands: SPAWN_CANDIDATES.length, perches: PERCHES.length, mapRootKids: world.mapRoot.children.length, sceneKids: scene.children.length, ceiling: MAP.ceiling, hemi: +hemi.intensity.toFixed(2) });
  out.push(snap());
  switchMap('spire'); composer.render(); out.push(snap());
  switchMap('skydock'); composer.render(); out.push(snap());
  switchMap('spire'); composer.render(); out.push(snap());
  switchMap('zenith'); composer.render(); out.push(snap());
  switchMap('spire'); composer.render(); out.push(snap());
  for (const id in MAPS) { menuPage('maps'); document.querySelector('#mmaps [data-only=' + id + ']').click(); if (settings.map !== id) out.push('FAIL: Only this on ' + id + ' does nothing'); switchMap(id); composer.render(); out.push(snap()); if (MAP_ID !== id) out.push('FAIL: ' + id + ' is not built'); }
  // Play a few seconds of a match on the switched map
  game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide();
  const dt = 1/30; for (let i = 0; i < 300; i++) { gameTime += dt; for (const e of ENTITIES) if (!e.dead || e === player) e.update(dt); updateExplosives(dt); game.update(dt); }
  out.push({ afterPlay: game.scores.slice(), hash: location.hash, saved: settings.map });
  return out;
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
            for r in await pg.evaluate('window.__switch()'): print(r)
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

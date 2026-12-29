import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__boom = () => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide();
  const en = ENTITIES.filter(e => e.team === 1).slice(0, 4);
  player.spawn(V3(-37.5, 0, 28.5), 0);
  const out = {};
  // Grenade on open floor in the middle lane of Skydock (row 9 open lane is broken; use row 23 lane)
  const c = V3(-21, 0, 28.5), ds = [2, 4, 6, 7.2];
  en.forEach((e, i) => { e.spawn(V3(c.x + ds[i], 0, c.z), 0); e.shieldUntil = 0; e.health = 100; });
  const g = new Grenade(player, c.clone().setY(0.1), V3(0, 0, 0)); g.age = GREN_FUSE - 0.01; GRENADES.push(g);
  for (let i = 0; i < 10; i++) { gameTime += 1/60; updateExplosives(1/60); }
  out.grenade = en.map((e, i) => `${ds[i]}m:${e.dead ? 'dead' : Math.round(e.health) + 'hp'}`);
  // Orbital
  const tgt = V3(0, 0, -20), od = [3, 9, 14, 18];
  en.forEach((e, i) => { e.spawn(V3(tgt.x + od[i], 0, tgt.z), 0); e.shieldUntil = 0; e.health = 100; });
  STRIKES.push(new OrbitalStrike(player, tgt));
  for (let i = 0; i < 6 * 60; i++) { gameTime += 1/60; updateExplosives(1/60); }
  out.orbital = en.map((e, i) => `${od[i]}m:${e.dead ? 'dead' : Math.round(e.health) + 'hp'}`);
  player.spawn(V3(-37.5, 0, 28.5), 0); player.ammo[0].reserve = 5; player.update(1/60);
  out.infAmmoReserve = player.ammo[0].reserve;
  return out;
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
            print(name, await pg.evaluate('window.__boom()'))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/tmp/v_{name}.png')
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__tags = (cfg) => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); player.pitch = 0;
  const mate = ENTITIES.find(e => e.team === 0 && !e.isPlayer), foe = ENTITIES.find(e => e.team === 1), foe2 = ENTITIES.filter(e => e.team === 1)[1];
  for (const e of ENTITIES) if (!e.isPlayer && e.model) { e.model.group.visible = false; e.dead = true; }
  mate.spawn(V3(-27, 0, 26), 0); foe.spawn(V3(-20 + cfg.off, 0, 28.5), Math.PI / 2); foe2.spawn(V3(-12, 0, 33), Math.PI / 2);
  // Assist test: player hits foe2 for 60, mate kills it.
  foe2.shieldUntil = 0; foe2.dmgBy = new Map(); foe2.damage(60, player, false, V3(1, 0, 0)); foe2.damage(80, mate, false, V3(1, 0, 0));
  const me = game.roster[0], m = game.roster[mate.rosterIndex];
  player.updateCamera(0); hud.update(); composer.render();
  const pv = V3(mate.pos.x, mate.pos.y + mate.height + 0.38, mate.pos.z).project(camera); return { proj: [pv.x, pv.y, pv.z].map(v => +v.toFixed(2)), mateDead: mate.dead, camPos: camera.position.toArray().map(v => +v.toFixed(1)), camRot: [camera.rotation.x, camera.rotation.y].map(v=>+v.toFixed(2)), playerAssists: me.a, playerScore: me.s, mateKills: m.k, mateScore: m.s, killpop: [...$('killpop').children].map(c => c.textContent) };
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"tagOn":{"off":0},"tagOff":{"off":0}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(name, await pg.evaluate(f'window.__tags({json.dumps(cfg)})'))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/tmp/v_{name}.png')
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

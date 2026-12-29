import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => {
  const dt = 1/60, log = [];
  game.phase = 'live'; game.state = 'play'; intro.hide();
  for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  const run = (frames, fn) => { for (let i = 0; i < frames; i++) { gameTime += dt; fn && fn(i); player.update(dt); input.pressed.clear(); } };
  const reset = (w) => { player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); player.give([WEAPONS.rifle, WEAPONS.scatter]); player.onSwitch(); run(5); if (player.cur !== w) { player.switchTo(w); run(40); } };
  // 1. Rifle: hold trigger until empty and keep holding
  reset(0); let t0 = null, endT = null, cancelled = false;
  input.fire = true; input.pressed.add('Fire');
  run(600, () => { if (player.ra && t0 === null) t0 = gameTime; if (player.ra?.cancelT) cancelled = true; if (t0 !== null && endT === null && !player.ra) endT = gameTime; });
  input.fire = false;
  log.push(`rifle held-through: reload ran ${(endT - t0).toFixed(2)}s (full 2.35) cancelled=${cancelled}`);
  // 2. Rifle: tactical reload then fresh pull
  reset(0); run(10); player.mag.mag = 10; player.startReload(); run(30); input.fire = true; input.pressed.add('Fire'); run(2); log.push('rifle fresh pull mid-reload cancels: ' + !!player.ra?.cancelT); input.fire = false; run(60);
  // 3. Scatter: hold trigger until empty (semi auto: tap repeatedly, holding on the last)
  reset(1); run(60); player.mag.mag = 1; player.nextFire = 0; input.pressed.add('Fire');
  input.fire = true; let maxMag = 0; const ev=[]; let last=''; run(500, () => { maxMag = Math.max(maxMag, player.mag.mag); const st = `${player.mag.mag}/${player.mag.reserve} ra=${player.ra?(player.ra.loaded+'/'+player.ra.n+(player.ra.cancelT?' C':'')+(player.ra.trigUp?' U':'')):'-'} rel=${player.reloading}`; if (st!==last) { ev.push(gameTime.toFixed(2)+' '+st); last=st; } }); log.push(...ev.slice(0,25));
  log.push(`scatter held-through: loaded up to ${maxMag} / ${player.weapon.mag}, ra now ${!!player.ra}`); input.fire = false; run(10);
  // 4. Melee mid-reload
  reset(0); player.mag.mag = 5; player.startReload(); run(20); input.pressed.add('KeyV'); run(1); log.push('melee cancels reload anim: ' + !!player.ra?.cancelT + ' mag ' + player.mag.mag);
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

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => {
  const B = Array.from({length:18}, () => ({pressed:false, value:0})), AX = [0,0,0,0];
  const GP = { id:'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', index:0, connected:true, mapping:'standard', buttons:B, axes:AX };
  const dt = 1/60, log = [];
  log.push('kb mode: skip=' + $('cskip').textContent + ' | rows kb=' + $('kbrows').style.display + ' pad=' + $('padrows').style.display + ' | ' + KEY('streak'));
  navigator.getGamepads = () => [GP];
  const tap = (i) => { B[i] = {pressed:true, value:1}; pollPad(dt); B[i] = {pressed:false, value:0}; pollPad(dt); };
  tap(1); pollPad(dt);
  log.push('pad mode: skip=' + $('cskip').textContent + ' | rows kb=' + $('kbrows').style.display + ' pad=' + $('padrows').style.display + ' | ' + KEY('streak') + ' | fs: ' + $('fsnote').textContent);
  log.push('pad rows: ' + $('padrows').textContent.slice(0, 160));
  game.phase = 'live'; intro.hide();
  for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2);
  const run = (frames, fn) => { for (let i = 0; i < frames; i++) { gameTime += dt; fn && fn(i); pollPad(dt); player.update(dt); game.update(dt); input.pressed.clear(); } };
  AX[1] = -1; run(30);
  game.finish(false, 0); const p0 = player.pos.clone(); run(120);
  log.push('moved after end (stick held): ' + p0.distanceTo(player.pos).toFixed(3) + ' | result text: ' + $('rsub').textContent);
  AX[1] = 0; tap(1); run(2); log.push('A on result → over=' + game.over + ' phase=' + game.phase);
  // back to keyboard
  dispatchEvent(new KeyboardEvent('keydown', {code:'KeyW'})); dispatchEvent(new KeyboardEvent('keyup', {code:'KeyW'})); pollPad(dt);
  log.push('after key press: skip=' + $('cskip').textContent + ' streak key ' + KEY('streak'));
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

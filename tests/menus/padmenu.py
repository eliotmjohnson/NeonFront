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
  const GP = { id:'Pro Controller', index:0, connected:true, mapping:'standard', buttons:B, axes:AX };
  navigator.getGamepads = () => [GP];
  const dt = 1/60, out = {}, log = [];
  const tap = (i) => { B[i] = {pressed:true, value:1}; pollPad(dt); B[i] = {pressed:false, value:0}; pollPad(dt); };
  const name = () => { const e = NAV.el; if (!e) return null; return e.id || e.dataset.map || e.dataset.setting || e.tagName; };
  pollPad(dt); log.push('start:' + name());
  tap(12); log.push('up:' + name());
  tap(15); log.push('right:' + name());
  tap(5); log.push('bumper→' + MENU.page + ':' + name()); setNavFocus(document.querySelector('#mmaps [data-only=spire]')); tap(1); log.push('A→map ' + settings.map);
  tap(14); log.push('left:' + name());
  tap(1); log.push('A→map ' + settings.map);
  tap(13); log.push('down:' + name());
  tap(15); log.push('right:' + name());
  tap(14); log.push('left:' + name());
  tap(12); log.push('up:' + name()); tap(13); log.push('down:' + name()); tap(14); log.push('left:' + name());
  tap(0); log.push('B→' + MENU.page + ':' + name()); setNavFocus($('play'));
  tap(1); log.push('A→state ' + game.state);
  game.phase = 'live'; intro.hide();
  for (let i = 0; i < 5; i++) pollPad(dt);
  if (game.state === 'menu') { tap(9); log.push('+ on menu→' + game.state); game.phase = 'live'; }
  tap(9); log.push('+→' + game.state + ' focus:' + name());
  const visit = [];
  for (let i = 0; i < 16; i++) { tap(12); visit.push(name()); }
  log.push('up x14: ' + visit.join(','));
  // find sens slider
  for (let i = 0; i < 20 && name() !== 'padSens'; i++) tap(12);
  for (let i = 0; i < 20 && name() !== 'padSens'; i++) tap(13);
  const s0 = settings.padSens; tap(15); tap(15); log.push(`padSens ${s0} → ${settings.padSens}`);
  for (let i = 0; i < 20 && name() !== 'aimAssist'; i++) tap(13);
  tap(1); log.push('aimAssist after A: ' + settings.aimAssist + ' (on ' + name() + ')'); tap(1);
  for (let i = 0; i < 20 && name() !== 'difficulty'; i++) tap(12);
  const d0 = settings.difficulty; tap(15); log.push(`difficulty ${d0} → ${settings.difficulty}`); tap(14);
  for (let i = 0; i < 30 && name() !== 'resume'; i++) tap(13); tap(15); log.push('right of resume: ' + name());
  /* the loadout screen: open it, walk the cards, pick a gun, back out with B */
  const gun = () => NAV.el ? NAV.el.dataset.gun || NAV.el.id : null, walk = [];
  tap(1); log.push('A → ' + game.state + ' focus:' + gun()); for (const k of [15, 13, 14, 12, 15, 15]) { tap(k); walk.push(gun()); } const pick = gun(); tap(1);
  log.push('loadout walk: ' + walk.join(',') + ' | picked ' + pick + ' → ' + settings.primary + '+' + settings.pistol); tap(0); log.push('B → ' + game.state); for (let i = 0; i < 20 && name() !== 'pctrl'; i++) { if (i === 0) for (let k = 0; k < 30 && name() !== 'resume'; k++) tap(13); tap(15); }

  tap(1); log.push('controls shown: ' + ($('ctrls').style.display) + ' focus:' + name());
  tap(0); log.push('B→ controls: ' + $('ctrls').style.display + ' state ' + game.state);
  tap(0); log.push('B→ state ' + game.state);
  // bumpers in play
  game.phase = 'live'; for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2);
  const run = (frames, fn) => { for (let i = 0; i < frames; i++) { gameTime += dt; fn && fn(i); pollPad(dt); player.update(dt); input.pressed.clear(); } };
  B[4] = {pressed:true,value:1}; run(10); log.push('L: grenade ' + !!player.gn + ' melee ' + player.melee); B[4] = {pressed:false,value:0}; run(5);
  B[5] = {pressed:true,value:1}; run(10); log.push('R: grenade ' + !!player.gn); B[5] = {pressed:false,value:0}; run(60); log.push('after release grenades left ' + player.grenades);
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

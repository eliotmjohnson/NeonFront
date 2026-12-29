import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__cam = (cfg) => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide();
  for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; if (e.model) e.model.group.visible = false; }
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); player.shieldUntil = 1e9; if (cfg.stance) player.setStance(cfg.stance);
  const dt = 1/60, rec = { y: [], roll: [], pitch: [], x: [] };
  for (let i = 0; i < cfg.t / dt; i++) {
    gameTime += dt; const tt = i * dt;
    input.down.clear();
    if (cfg.keys) for (const k of cfg.keys) input.down.add(k); input.ads = !!cfg.ads;
    if (cfg.jumpAt && Math.abs(tt - cfg.jumpAt) < dt / 2) input.pressed.add('Space');
    if (cfg.hitAt && Math.abs(tt - cfg.hitAt) < dt / 2) player.onDamaged(40, null, V3(0, 0, 1));
    player.update(dt); input.pressed.clear();
    if (tt > (cfg.from || 0.5)) {
      rec.y.push(camera.position.y - player.pos.y - player.eyeCur); rec.roll.push(camera.rotation.z - player.roll);
      rec.pitch.push(camera.rotation.x - player.pitch);
      const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw); rec.x.push((camera.position.x - player.pos.x) * rx + (camera.position.z - player.pos.z) * rz);
    }
  }
  input.down.clear();
  const R = a => [Math.min(...a), Math.max(...a)];
  return { y_cm: R(rec.y).map(v => +(v * 100).toFixed(2)), x_cm: R(rec.x).map(v => +(v * 100).toFixed(2)), roll_deg: R(rec.roll).map(v => +(v * 57.3).toFixed(2)), pitch_deg: R(rec.pitch).map(v => +(v * 57.3).toFixed(2)), speed: +Math.hypot(player.vel.x, player.vel.z).toFixed(1) };
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"idle": {"t": 3}, "walk": {"t": 2.5, "keys": ["KeyW"]}, "crouchwalk": {"t": 2.5, "keys": ["KeyW"], "stance": "crouch"}, "prone": {"t": 3, "keys": ["KeyW"], "stance": "prone", "from": 1}, "sprint": {"t": 2.5, "keys": ["KeyW", "ShiftLeft"]}, "strafe": {"t": 2, "keys": ["KeyD"]}, "ads": {"t": 2.5, "keys": ["KeyW"], "ads": 1}, "jumpland": {"t": 2, "jumpAt": 0.6, "from": 0.55}, "hit": {"t": 1.2, "hitAt": 0.6, "from": 0.55}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(name, await pg.evaluate(f'window.__cam({json.dumps(cfg)})'))
            await pg.wait_for_timeout(300)
            pass
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

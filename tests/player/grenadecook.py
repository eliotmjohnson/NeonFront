import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__gr = (cfg) => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; game.phase = 'live'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; if (e.model) e.model.group.visible = false; }
  player.spawn(V3(-3, 0, 30), 0); player.shieldUntil = 0; player.nextThrow = 0;
  GRENADES.length = 0;
  const dt = 1/60; let thrownAt = -1, age = -1, out = {};
  const t0 = gameTime;
  for (let i = 0; i < cfg.t / dt; i++) {
    gameTime += dt;
    const tt = i * dt;
    if (i === 0) { input.pressed.add('KeyG'); input.down.add('KeyG'); }
    if (tt >= cfg.hold) input.down.delete('KeyG');
    const n = GRENADES.length;
    player.update(dt); updateExplosives(dt);
    if (GRENADES.length > n && thrownAt < 0) { thrownAt = +tt.toFixed(2); age = +GRENADES[GRENADES.length-1].age.toFixed(2); out.g = GRENADES[GRENADES.length-1]; }
    if (out.g && out.g.pos) out.maxDist = Math.max(out.maxDist || 0, Math.hypot(out.g.pos.x - player.pos.x, out.g.pos.z - player.pos.z));
    if (cfg.promptAt && Math.abs(tt - cfg.promptAt) < dt/2) { hud.update(); out['prompt@' + cfg.promptAt] = $('prompt').textContent || '(none)'; }
    if (cfg.shotAt && Math.abs(tt - cfg.shotAt) < dt/2) { hud.update(); composer.render(); out.prompt = $('prompt').textContent; }
    input.pressed.clear();
  }
  input.down.clear();
  delete out.g; if (out.maxDist) out.maxDist = +out.maxDist.toFixed(1);
  return Object.assign(out, { thrownAt, fuseUsedAtThrow: age, dead: player.dead, grenadesLeft: player.grenades });
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
VIEWS={"tap": {"t": 4.0, "hold": 0.05, "promptAt": 0.5}, "cook1": {"t": 4.0, "hold": 1.2, "shotAt": 1.0, "promptAt": 1.0}, "overcook": {"t": 3.5, "hold": 5}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(viewport={'width':1280,'height':720}); logs=[]
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(name, await pg.evaluate(f'window.__gr({json.dumps(cfg)})'))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/tmp/v_{name}.png')
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

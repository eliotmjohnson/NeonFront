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
  if (!game.roster.length) game.setup(); game.phase = 'live'; game.state = 'play'; intro.hide();
  for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  const st = () => player.prone ? 'prone' : player.crouch ? 'crouch' : 'stand';
  const run = (f) => { for (let i = 0; i < f; i++) { gameTime += dt; player.update(dt); input.pressed.clear(); } };
  const press = (frames) => { input.down.add('KeyC'); input.pressed.add('KeyC'); const seen = new Set(); for (let i = 0; i < frames; i++) { gameTime += dt; player.update(dt); input.pressed.clear(); seen.add(st()); } input.down.delete('KeyC'); run(2); return [...seen].join('>'); };
  const fresh = (s) => { player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 2); run(10); if (s) player.setStance(s); run(2); };
  fresh(); log.push(`stand, tap -> ${st()} (during: ${press(6)})`.replace(/\(during.*\)/, ''));
  fresh(); press(6); log.push('stand, tap -> ' + st());
  fresh('crouch'); const dur = press(6); log.push('crouch, tap -> ' + st());
  fresh(); press(6); run(5); press(6); log.push('stand, double-tap -> ' + st());
  fresh(); const h1 = press(40); log.push('stand, hold 0.66 s -> ' + st() + ' (went ' + h1 + ')');
  fresh('crouch'); const h2 = press(40); log.push('crouch, hold -> ' + st() + ' (went ' + h2 + ', no stand in between: ' + !h2.includes('stand') + ')');
  fresh('prone'); press(6); log.push('prone, tap -> ' + st());
  fresh('prone'); const h3 = press(40); log.push('prone, hold -> ' + st() + ' (went ' + h3 + ')');
  fresh('prone'); input.pressed.add('Space'); run(3); log.push('prone, jump -> ' + st());
  const hop = () => { let top = 0; input.pressed.add('Space'); for (let i = 0; i < 30; i++) { run(1); top = Math.max(top, player.pos.y); } return top; }, must = (ok, t) => log.push((ok ? 'PASS ' : 'FAIL ') + t);
  fresh('crouch'); const y1 = hop(), s1 = st(), y2 = hop(); must(s1 === 'stand' && y1 < 0.02, 'crouched, jump only stands you up (rose ' + y1.toFixed(2) + ' m, ' + s1 + ')'); must(y2 > 0.4, 'the next jump leaves the ground (' + y2.toFixed(2) + ' m)');
  fresh('crouch'); input.down.add('KeyC'); input.pressed.add('KeyC'); run(3); input.pressed.add('Space'); run(40); const s2 = st(); input.down.delete('KeyC'); run(3); must(s2 === 'stand' && st() === 'stand', 'crouch button still held: stays standing (' + s2 + ', ' + st() + ')');
  fresh(); input.down.add('ShiftLeft'); input.down.add('KeyW'); run(40); press(4); const sl = !!player.slide, y3 = hop(); input.down.clear(); run(40); must(sl && y3 > 0.4, 'a slide still jumps (' + y3.toFixed(2) + ' m)');
  fresh(); input.down.add('ShiftLeft'); input.down.add('KeyW'); run(40); press(4); log.push('sprinting, tap -> slide=' + !!player.slide); input.down.clear(); run(60);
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

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__aud = async () => { initAudio(); await new Promise(r => setTimeout(r, 2500)); return { ctx: !!audio.ctx, state: audio.ctx && audio.ctx.state, smp: Object.fromEntries(Object.entries(audio.smp).map(([k, v]) => [k, v.length + ':' + v[0].duration.toFixed(2)])) }; };
window.__sim = (frames, dt) => {
  if (!game.roster.length) game.setup();
  game.state = 'play'; let errs = 0, maxDt = 0; const log = [];
  const startPos = ENTITIES.map(e => e.name + '@' + e.pos.x.toFixed(1) + ',' + e.pos.z.toFixed(1) + ' yaw' + e.yaw.toFixed(2));
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    gameTime += dt;
    if (i === 30) input.pressed.add('KeyW'), input.down.add('KeyW');
    game.updatePhase(dt);
    if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt);
    if (i % 60 === 0 && i < 800) log.push(`${(i*dt).toFixed(1)} ${game.phase} ${game.phaseT.toFixed(2)} cnt=${document.getElementById('count').textContent} fade=${document.getElementById('fade').style.opacity} you=${player.pos.x.toFixed(1)},${player.pos.z.toFixed(1)} bar=${barriers[0].scale.y.toFixed(2)} cam=${camera.position.toArray().map(v=>v.toFixed(1))}`);
    if (i === 700) input.down.delete('KeyW');
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt);
    if (player.dead === false) player.health = 100; // keep the test player alive so the match keeps going
    input.pressed.clear();
  }
  return { log, startPos, ms: performance.now() - t0, scores: game.scores.slice(), over: game.over, feed: game.feed.map(f => `${f.killer}>${f.victim} [${f.weapon}]`),
    roster: game.roster.map(r => `${r.name}:${r.k}/${r.d}`), grenades: GRENADES.length, botPos: ENTITIES.filter(e=>!e.isPlayer).map(e => e.pos.toArray().map(v=>v.toFixed(1)).join(',')),
    states: ENTITIES.filter(e=>!e.isPlayer).map(e=>e.state), stuck: ENTITIES.filter(e=>!e.isPlayer).map(e=>e.path.length+':'+e.pathIdx) };
};'''
lines=js.split('\n'); imports=[l for l in lines if l.startswith('import ')]; body='\n'.join(l for l in lines if not l.startswith('import '))
body=body.replace('/*TEST_HOOK*/', hook)
body=body.replace('requestAnimationFrame(frame);\n', '')  # no render loop in the logic test
html=src.replace('<!--SCRIPT-->','<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n'+'\n'.join(imports)+'\n{\n'+body+'\nwindow.__ready = 1;\n}\n</script>')
html=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>','',html)
open(f'{ROOT}/tests/{PAGE}','w').write(html)
srv=serve()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome',headless=True,args=CHROME_ARGS)
        pg=await b.new_page(); logs=[]
        pg.on('console',lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') and 'GL Driver' not in m.text else None)
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire'); await ready(pg)
        
        for chunk in range(3):
            r=await pg.evaluate('window.__sim(3600, 1/60)')
            print(f"t={60*(chunk+1)}s  {r['ms']:.0f}ms  score {r['scores']} over={r['over']} grenadesLive={r['grenades']}")
            print('\n'.join(r['log'])); print(r['startPos'])
            print('   roster', ' '.join(r['roster']))
            print('   states', r['states'], ' feed:', r['feed'][-3:])
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()

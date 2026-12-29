import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__bunch = (seconds) => {
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play'; game.phase = 'live'; intro.hide(); game.start = gameTime;
  player.dead = true; game.roster[0].respawnAt = -1; // bots only, 3v4 -> make it fair: drop one enemy too
  const st = { samples: 0, nearSum: 0, nearN: 0, clumps3: 0, pairs3m: 0, kills: 0 };
  const dt = 1/30;
  for (let i = 0; i < seconds * 30; i++) {
    gameTime += dt;
    for (const e of ENTITIES) if (!e.dead) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); input.pressed.clear();
    game.roster[0].respawnAt = -1; player.dead = true;
    if (game.over) { game.reset(); game.phase = 'live'; game.start = gameTime; player.dead = true; game.roster[0].respawnAt = -1; }
    if (i % 15 === 0) {
      st.samples++;
      for (const team of [0, 1]) {
        const alive = ENTITIES.filter(e => !e.dead && e.team === team && !e.isPlayer);
        for (const a of alive) {
          let n = 1e9, close = 0;
          for (const b of alive) if (b !== a) { const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); n = Math.min(n, d); if (d < 6) close++; if (d < 3 && a.rosterIndex < b.rosterIndex) st.pairs3m++; }
          if (n < 1e9) { st.nearSum += n; st.nearN++; }
          if (close >= 2) st.clumps3++;
        }
      }
    }
  }
  return { avgNearestMate_m: +(st.nearSum / st.nearN).toFixed(1), botsIn3Clump_pct: +(100 * st.clumps3 / st.nearN).toFixed(1), pairsWithin3m_perSample: +(st.pairs3m / st.samples).toFixed(2), score: game.scores.slice() };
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
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        
        print('BUNCH', await pg.evaluate('window.__bunch(600)'))
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, sys, json
MAPH=('&map='+sys.argv[1]) if len(sys.argv)>1 and sys.argv[1]!='fair' else ''
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__hp = (secs, dt) => {
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play';
  const st = { owner0: 0, owner1: 0, contested: 0, empty: 0, onHill: [0, 0], states: {}, perHill: [], scoreLog: [] };
  let cur = null, curRec = null, errs = 0;
  for (let i = 0; i < secs / dt; i++) {
    gameTime += dt;
    game.updatePhase(dt);
    if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt);
    if (player.dead === false) { player.health = 100; player.pos.set(0, -50, 0); player.vel.set(0,0,0); }
    if (window.FAIR) { const k = game.roster[11].ent; if (k && !k.dead) { k.health = 100; k.pos.set(5, -50, 0); k.vel.set(0,0,0); k.nextThink = gameTime + 99; } }   // park the test player off-map
    input.pressed.clear();
    if (game.live && !game.over && activeHill()) {
      if (HP.contested) st.contested += dt; else if (HP.owner === 0) st.owner0 += dt; else if (HP.owner === 1) st.owner1 += dt; else st.empty += dt;
      st.onHill[0] += HP.counts[0] * dt; st.onHill[1] += HP.counts[1] * dt;
      for (const e of ENTITIES) if (!e.isPlayer && !e.dead) st.states[e.state] = (st.states[e.state] || 0) + dt;
      if (HP.idx !== cur) { cur = HP.idx; curRec = { hill: activeHill().name, firstIn: null, t0: gameTime }; st.perHill.push(curRec); }
      if (curRec.firstIn === null && (HP.counts[0] || HP.counts[1])) curRec.firstIn = +(gameTime - curRec.t0).toFixed(1);
    }
    if (i % Math.round(30 / dt) === 0) st.scoreLog.push(`${Math.round(gameTime - game.start)}s ${game.scores.join('-')}`);
    if (game.over) break;
  }
  const live = st.owner0 + st.owner1 + st.contested + st.empty;
  return { mode: game.mode, map: MAP_ID, limit: game.limit, final: game.scores.slice(), over: game.over, time: Math.round(gameTime - game.start),
    share: { blue: (st.owner0 / live * 100).toFixed(0) + '%', red: (st.owner1 / live * 100).toFixed(0) + '%', contested: (st.contested / live * 100).toFixed(0) + '%', empty: (st.empty / live * 100).toFixed(0) + '%' },
    avgOnHill: st.onHill.map(v => (v / live).toFixed(2)), states: Object.fromEntries(Object.entries(st.states).map(([k, v]) => [k, (v / live / 11 * 100).toFixed(0) + '%'])),
    perHill: st.perHill.map(h => `${h.hill}:first-in ${h.firstIn}s`), scoreLog: st.scoreLog, kills: game.roster.map(r => r.k).reduce((a, b) => a + b, 0),
    times: game.roster.map(r => `${r.name}:${r.ht||0}s`) };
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
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#mode=hp'+MAPH); await ready(pg)
        
        await pg.evaluate('window.FAIR = %s' % ('true' if 'fair' in sys.argv else 'false'))
        r=await pg.evaluate('window.__hp(600, 1/60)')
        print(json.dumps(r, indent=1))
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()

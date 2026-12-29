import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => {
  const log = []; if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live';
  for (const e of ENTITIES) if (!e.isPlayer) e.dead = true;
  const bot = game.roster[6].ent, foe = game.roster[1].ent;
  const open = MAP.toWorld(1, 1);   // open floor
  bot.spawn(V3(open.x, 0, open.z), 0); foe.spawn(V3(open.x, 0, open.z + 6), 0);   // foe 6 m directly behind (bot faces -z)
  TEAM_INTEL.forEach(m => m.clear());
  foe.vel.set(0, 0, 0); foe.lastFire = -100;
  log.push('canSee=' + bot.canSee(foe) + ' bot=' + bot.pos.toArray().map(v=>v.toFixed(1)) + ' foe=' + foe.pos.toArray().map(v=>v.toFixed(1)) + ' fwd=' + dirFrom(bot.yaw,0).toArray().map(v=>v.toFixed(2)));
  // Run the bot's own loop for a while (the foe stays put): does it hear, turn round and notice them?
  const live = (secs) => { for (let i = 0; i < secs * 60; i++) { gameTime += 1 / 60; foe.pos.set(open.x, 0, open.z + 6); if (foe.vel.z) foe.vel.set(0, 0, 3); bot.update(1 / 60); if (bot.target === foe) return true; } return false; };
  const fresh = () => { bot.spawn(V3(open.x, 0, open.z), 0); bot.heard = null; TEAM_INTEL.forEach(m => m.clear()); bot.notice.clear(); };
  foe.vel.set(0, 0, 0); foe.lastFire = -100; fresh();
  // 60 tries: a bot may turn round by itself and see them (about 1 in 12 does), but never notice someone who hasn't been on its screen.
  let blind = 0, saw = 0;
  for (let r = 0; r < 60; r++) {
    bot.aware = null; bot.lastKnown.set(0, 0, 0); bot.lastKnownT = -100; TEAM_INTEL.forEach(m => m.clear()); gameTime += 20; fresh(); foe.lastFire = -100; let inView = false;
    for (let i = 0; i < 120; i++) { gameTime += 1 / 60; foe.pos.set(open.x, 0, open.z + 6); bot.update(1 / 60);
      if (Math.abs(wrapAngle(Math.atan2(-(foe.pos.x - bot.pos.x), -(foe.pos.z - bot.pos.z)) - bot.yaw)) < 0.95) inView = true;
      if (bot.target === foe) { inView ? saw++ : blind++; break; } }
  }
  log.push('still enemy 6 m behind, silent -> noticed: ' + (blind > 0 || saw > 30) + ' (60 tries: ' + saw + ' turned round and saw them, ' + blind + ' without looking)');
  bot.aware = null; TEAM_INTEL.forEach(m => m.clear());
  fresh(); foe.vel.set(0, 0, 3); log.push('same enemy walking -> noticed: ' + live(2) + ' (heard: ' + TEAM_INTEL[bot.team].has(foe) + ')');
  fresh(); foe.vel.set(0, 0, 0); const fire = () => { foe.lastFire = gameTime; }; const lv = (secs) => { for (let i = 0; i < secs * 60; i++) { gameTime += 1 / 60; fire(); foe.pos.set(open.x, 0, open.z + 6); bot.update(1 / 60); if (bot.target === foe) return true; } return false; };
  log.push('same enemy firing -> noticed: ' + lv(2));
  // unseen attacker: put foe behind a wall far away
  const far = game.roster[2].ent; far.spawn(V3(-30, 0, 30), 0);
  bot.lastKnown.set(0,0,0); far.lastFire = -100;
  const seen = bot.canSee(far);
  bot.onDamaged(20, far); const err = bot.lastKnown.distanceTo(far.pos);
  log.push(`shot by unseen enemy ${far.pos.distanceTo(bot.pos).toFixed(0)} m away (visible=${seen}) -> guess off by ${err.toFixed(1)} m`);
  TEAM_INTEL.forEach(m => m.clear());
  log.push('known enemies before any contact: ' + knownEnemies(1).length + ', hill enemy guess: ' + enemyCentroid(1));
  far.lastFire = gameTime; teamPings(); log.push('after NYX fires (minimap ping): team knows ' + knownEnemies(1).length + ' enemy');
  /* an Ember venting behind the bot: heard, and only through the hearing rules */
  { const w0 = foe.weapons[0], a0 = foe.ammo[0]; foe.weapons[0] = botGun('ember'); foe.ammo[0] = { mag: 3, reserve: 1e9 }; foe.cur = 0; let n = 0; for (let r = 0; r < 20; r++) { gameTime += 20; foe.lastFire = -100; bot.aware = null; TEAM_INTEL.forEach(m => m.clear()); fresh(); foe.reloading = false; foe.ammo[0].mag = 0; foe.ammo[0].over = 0; foe.startReload(); foe.reloadEnd = gameTime + 9; for (let i = 0; i < 30; i++) { gameTime += 1 / 60; foe.pos.set(open.x, 0, open.z + 6); bot.update(1 / 60); } if (bot.heard && bot.heard.e === foe) n++; } log.push('same enemy venting an Ember -> heard: ' + (n === 20) + ' (' + n + ' of 20)'); foe.reloading = false; foe.weapons[0] = w0; foe.ammo[0] = a0; foe.lastFire = -100; TEAM_INTEL.forEach(m => m.clear()); bot.aware = null; fresh(); }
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

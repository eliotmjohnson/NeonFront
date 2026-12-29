import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__diff = (level, seconds) => {
  settings.difficulty = level;
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play'; game.phase = 'live'; intro.hide(); game.start = gameTime;
  for (const r of game.roster) if (!r.player) r.ent.spawn(r.ent.pos.clone(), r.ent.yaw);   // re-roll skills for this level
  player.dead = true; game.roster[0].respawnAt = -1;
  BOT_STATS.hop = BOT_STATS.slide = BOT_STATS.dbl = BOT_STATS.perch = BOT_STATS.perchFail = 0; let highTime = 0, botTime = 0, engT = 0, adsT = 0; let voidDeaths = 0, selfFrag = 0, kills = 0;
  const ok = game.notifyKilled.bind(game); game.notifyKilled = (k, v, h, w) => { kills++; if (!k) voidDeaths++; else if (k === v) selfFrag++; ok(k, v, h, w); };
  const dt = 1/30;
  for (let i = 0; i < seconds * 30; i++) {
    gameTime += dt;
    for (const e of ENTITIES) if (!e.dead) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); input.pressed.clear();
    for (const e of ENTITIES) if (!e.isPlayer && !e.dead) { botTime += dt; if (e.pos.y > 2.2) highTime += dt; if (e.target) { engT += dt; if (e.adsA > 0.6) adsT += dt; } }
    game.roster[0].respawnAt = -1; player.dead = true;
    if (game.over) { game.reset(); game.phase = 'live'; game.start = gameTime; player.dead = true; game.roster[0].respawnAt = -1; }
  }
  game.notifyKilled = ok;
  return { level, perMinute: { hops: +(BOT_STATS.hop / seconds * 60).toFixed(1), slides: +(BOT_STATS.slide / seconds * 60).toFixed(1), doubleJumps: +(BOT_STATS.dbl / seconds * 60).toFixed(1), kills: +(kills / seconds * 60).toFixed(1) }, voidDeaths, selfFrag, perchesTaken: BOT_STATS.perch, perchFails: BOT_STATS.perchFail, timeOnHighGround_pct: +(100 * highTime / botTime).toFixed(1), adsWhileFighting_pct: +(100 * adsT / engT).toFixed(1) };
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
        
        for lv in ['recruit','regular','veteran']:
            print('DIFF', await pg.evaluate(f"window.__diff('{lv}', 150)"))
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()

import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
import glob
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__spawnTest = (useOld, seconds) => {
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play'; game.phase = 'live'; game.phaseT = 5; intro.hide(); game.start = gameTime;
  const oldChoose = (r) => { const team = r.team; let best = SPAWNS[team][0], bestScore = -1e12;
    for (const p of SPAWNS[team]) { let near = 80, score = rand(0, 9);
      for (const o of ENTITIES) { if (o.dead) continue; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
        if (o.team !== team) { near = Math.min(near, d); if (d < 50 && lineClear(V3(o.pos.x, o.pos.y + 1.6, o.pos.z), V3(p.x, 1.2, p.z))) score -= 40; } else if (d < 2) score -= 30; }
      score += near; if (score > bestScore) { bestScore = score; best = p; } }
    return { p: best.clone() }; };
  const stats = { flips: 0, spawns: 0, seen: 0, nearSum: 0, close: 0, quickDeaths: 0, deaths: 0, ms: 0, msMax: 0, cells: new Set() };
  const origSpawn = game.spawn.bind(game);
  game.spawn = (r) => {
    const t0 = performance.now();
    const { p } = useOld ? oldChoose(r) : chooseRespawn(r);
    const dt = performance.now() - t0; stats.ms += dt; stats.msMax = Math.max(stats.msMax, dt);
    r.ent.spawn(p, useOld ? yawTo(p, V3()) : spawnFacing(p, r.team)); if (!useOld) r.ent.shieldUntil = gameTime + SPAWN.shield;
    r.ent.spawnedAt = gameTime; stats.spawns++; stats.cells.add(Math.round(p.x) + ',' + Math.round(p.z));
    let near = 1e9, seen = false;
    for (const e of ENTITIES) if (!e.dead && e.team !== r.team) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); near = Math.min(near, d);
      if (lineClear(V3(e.pos.x, e.pos.y + 1.6, e.pos.z), V3(p.x, 1.2, p.z))) seen = true; }
    stats.nearSum += near; if (seen) stats.seen++; if (near < 25) stats.close++; const side = p.z > 0 ? 1 : -1; stats.lastSide = stats.lastSide || [0, 0]; if (stats.lastSide[r.team] && stats.lastSide[r.team] !== side) stats.flips++; stats.lastSide[r.team] = side; stats.sides = stats.sides || [[0,0],[0,0]]; stats.sides[r.team][side > 0 ? 1 : 0]++;
  };
  const origKill = game.notifyKilled.bind(game);
  game.notifyKilled = (k, v, h, w) => { stats.deaths++; if (v.spawnedAt !== undefined && gameTime - v.spawnedAt < 4) stats.quickDeaths++; origKill(k, v, h, w); };
  const dt = 1/30;
  for (let i = 0; i < seconds * 30; i++) {
    gameTime += dt;
    for (const e of ENTITIES) if (!e.dead || e === player) e.update(dt);
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt); input.pressed.clear();
    if (game.over) { game.reset(); game.phase = 'live'; game.start = gameTime; }
  }
  game.spawn = origSpawn; game.notifyKilled = origKill;
  return { spawns: stats.spawns, seenAtSpawn: +(stats.seen / stats.spawns).toFixed(3), avgNearestEnemy: +(stats.nearSum / stats.spawns).toFixed(1),
    within25m: +(stats.close / stats.spawns).toFixed(3), sideFlips: stats.flips, teamSides_southNorth: stats.sides, diedWithin4s: +(stats.quickDeaths / Math.max(1, stats.spawns)).toFixed(3),
    distinctSpots: stats.cells.size, avgMs: +(stats.ms / stats.spawns).toFixed(2), maxMs: +stats.msMax.toFixed(1), kills: stats.deaths };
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
        
        print('NEW', await pg.evaluate('window.__spawnTest(false, 600)'))
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main()); srv.terminate()

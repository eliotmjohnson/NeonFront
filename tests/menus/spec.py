import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, re, subprocess, time, glob
from playwright.async_api import async_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # project folder
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
src=open(f'{ROOT}/src/shell.html').read()
js='\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
hook='''window.__pad = () => 'ok';
window.__spec = (sec) => {
  $('spectate').click();
  const dt = 1/30;
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + sec) / dt; i++) { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); input.pressed.clear(); }
  for (let i = 0; i < 4; i++) frame(performance.now() + i * 16);
  const t = specTarget(), act = game.roster.filter(r => !r.inactive);
  return `spectating ${game.roster.find(r => r.ent === t).name} state=${t.state} | active roster ${act.filter(r=>r.team===0).length}v${act.filter(r=>r.team===1).length} | player inactive=${player.inactive} dead=${player.dead} | scores ${game.scores} | kills ${game.roster.reduce((a,r)=>a+r.k,0)}`;
};
window.__next = (n, third) => { for (let i = 0; i < n; i++) specCycle(1); if (third !== undefined && third !== SPEC.third) specToggleView(); for (let i = 0; i < 4; i++) { gameTime += 1/30; for (const e of ENTITIES) if (!e.dead && game.live) e.update(1/30); game.update(1/30); frame(performance.now() + i * 16); } const t = specTarget(); return game.roster.find(r => r.ent === t).name + ' third=' + SPEC.third + ' :: ' + $('specinfo').textContent; };
window.__find = (what) => {
  for (let k = 0; k < 900; k++) {
    gameTime += 1/30; for (const e of ENTITIES) if (!e.inactive && !e.dead && game.live) e.update(1/30); updateExplosives(1/30); game.update(1/30);
    const t = specTarget();
    if (what === 'reload' && t.reloading && !t.dead && SV.ra && (gameTime - SV.ra.t0) > 0.5) break;
    if (what === 'ads' && t.adsA > 0.9 && !t.dead && t.target) break;
    if (what === 'fire' && gameTime - t.lastFire < 0.02 && !t.dead) break;
  }
  for (let i = 0; i < 3; i++) frame(performance.now() + i * 16);
  const t = specTarget(); return what + ': ' + game.roster.find(r => r.ent === t).name + ' ads=' + (t.adsA||0).toFixed(2) + ' reloading=' + t.reloading + ' vm=' + vmScene.visible + (() => { const v = new THREE.Box3().setFromObject(VM.gun.group), c = v.getCenter(V3()); const ok = Number.isFinite(c.x + c.y + c.z) && c.z < 0 && Math.abs(c.x) < 0.6 && Math.abs(c.y) < 0.6; return ok ? ' gun on screen' : ' FAIL: gun not on screen'; })() + ' ammo ' + $('mag').textContent;
};
window.__forceReload = () => {   /* renders only some frames: software GL rendering is the slow part */
  const t = specTarget(); t.mag.mag = 3; t.reloading = false; t.startReload();
  const log = [];
  for (let i = 0; i < 60; i++) { gameTime += 1/30; t.update(1/30); game.update(1/30); if (i % 10 === 0 || i === 20 || i === 59) frame(performance.now() + i * 16); if (i === 20) log.push('mid: bot reloading=' + t.reloading + ' anim=' + (SV.ra && SV.ra.kind) + ' reload bar shown=' + !$('reload').classList.contains('hidden')); if (i === 20) window.__shotNow = true; }
  log.push('after 2 s: bot mag=' + t.mag.mag + ' anim done=' + !SV.ra);
  return log.join(' | ');
};
window.__slowReload = () => {   /* a watched bot's reload takes as long as the bot's own, and plays once */
  const t = specTarget(), out = []; for (const id of ['bastion', 'wasp', 'kodiak']) { t.dead = false; t.health = 1e6; t.reloading = false; t.cur = 0; t.weapons[0] = botGun(id); t.ammo[0] = { mag: 5, reserve: 200 }; for (let i = 0; i < 360; i++) { driveSpecVM(t, 1 / 60); gameTime += 1 / 60; } /* longer than any reload: the one before must be over */ t.startReload(); let starts = 0, was = null, end = 0; const t0 = gameTime, own = t.reloadEnd - t0;
    for (let i = 0; i < 420; i++) { t.reloading = gameTime < t.reloadEnd; driveSpecVM(t, 1 / 60); if (SV.ra && SV.ra !== was) starts++; was = SV.ra; if (SV.ra) end = gameTime - t0; gameTime += 1 / 60; }
    out.push(`${starts === 1 && Math.abs(end - own) < 0.35 && !SV.reloading ? 'PASS' : 'FAIL'} watching ${id} reload: ${starts} time(s), ${end.toFixed(2)} s, the bot's own ${own.toFixed(2)} s`); }
  return out.join(String.fromCharCode(10));
};
window.__deploy = () => { $('play').click(); const a = game.roster.filter(r => !r.inactive); return `deploy: ${a.filter(r=>r.team===0).length}v${a.filter(r=>r.team===1).length}, player active=${!player.inactive}, ACE inactive=${game.roster.find(r=>r.spare).inactive}, spec panel hidden=${$('spec').classList.contains('hidden')}`; };'''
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
        pg=await b.new_page(viewport={'width':800,'height':450}); logs=[]   # software rendering: smaller frames, faster test
        pg.on('pageerror',lambda e: logs.append(f'PAGEERROR: {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#mode=hp'); await ready(pg)
        for name,cfg in VIEWS.items():
            import json
            print(await pg.evaluate("window.__spec(40)")); await pg.wait_for_timeout(300); await pg.screenshot(path='spec1.png')
            print(await pg.evaluate("window.__next(7)")); await pg.wait_for_timeout(300); await pg.screenshot(path='spec2.png')
            print(await pg.evaluate("window.__next(0, true)")); await pg.wait_for_timeout(300); await pg.screenshot(path='spec3.png')
            print(await pg.evaluate("window.__next(0, false)"))
            print(await pg.evaluate("window.__find('fire')")); await pg.wait_for_timeout(200); await pg.screenshot(path='spec4.png')
            print(await pg.evaluate("window.__find('reload')")); await pg.wait_for_timeout(200); await pg.screenshot(path='spec5.png')
            print(await pg.evaluate("window.__find('ads')")); await pg.wait_for_timeout(200); await pg.screenshot(path='spec6.png')
            print(await pg.evaluate("window.__forceReload()")); await pg.screenshot(path='spec7.png')
            print(await pg.evaluate("window.__slowReload()"))
            print(await pg.evaluate("window.__deploy()"))
            await pg.screenshot(path='padmenu.png')
            await pg.wait_for_timeout(300)
        print('\n'.join(logs) or 'no page errors')
        await b.close()
asyncio.run(main()); srv.terminate()

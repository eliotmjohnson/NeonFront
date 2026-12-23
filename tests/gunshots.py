"""Pictures of every gun, to judge the style: from the hip, aiming, and two moments of the reload, one contact sheet per
gun in tests/out/guns_<id>.png; --bots: soldiers holding each gun (tests/out/guns_bots.png); --menu: the loadout screen.

    .venv/bin/python tests/gunshots.py [ids ...] [--bots] [--menu]
"""
import asyncio, glob, os, re, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, OUT

HOOK = r'''
window.__init = () => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; if (e.model) e.model.group.visible = false; } };
window.__gun = (id, what) => {
  const dt = 1 / 60, w = WEAPONS[id], run = (n, fn) => { for (let i = 0; i < n; i++) { gameTime += dt; fn && fn(i); player.update(dt); updateFx(dt); input.pressed.clear(); } };
  input.ads = false; input.fire = false;
  player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 4); player.give([w, WEAPONS.sidearm]); player.onSwitch(); run(50);
  if (what === 'ads') { input.ads = true; run(70); }
  if (what === 'r1' || what === 'r2') { player.mag.mag = what === 'r1' ? 2 : w.mode === 'bolt' ? 0 : 0; player.startReload(); run(Math.round((w.shells ? 0.72 : what === 'r1' ? w.reload * 0.37 : w.empty * (w.mode === 'bolt' ? 0.4 : 0.62)) * 60)); }
  if (what === 'fire') { player.spin = 1; player.chargeT = -1; player.consumed = false; if (w.mode === 'charge') { player.startCharge(); player.chargeT = gameTime - 1; input.fire = true; run(2); } else if (w.mode === 'bolt') { player.tryFire(); run(34); } else { player.tryFire(); run(1); } }
  vmScene.visible = !scopeOn(player); vmPass.enabled = vmScene.visible; hud.update(); composer.render(); input.fire = false;
};
window.__tris = id => { let t = 0, n = 0; gunVM(id).group.traverse(o => { if (o.geometry) { t += o.geometry.attributes.position.count / 3; n++; } }); return [id, Math.round(t), n]; };
window.__bots = (ids, ads, stance) => { let i = 0; for (const r of game.roster) { if (r.player) continue; const b = r.ent, id = ids[i]; if (!id) { b.model.group.visible = false; continue; } b.dead = false; b.spawn(V3(-31.6 + (i % 3) * 1.5, 0, 26), -Math.PI / 2 + 0.25); b.nextThink = 1e9; b.weapons[0] = botGun(id); setModelGun(b.model, id); b.adsA = ads; b.stance = stance; b.pC = stance === 'crouch' ? 1 : 0; b.pP = stance === 'prone' ? 1 : 0; b.syncModel(0.001); i++; }
  $('hud').classList.add('hidden'); hud.g.clearRect(0, 0, 9999, 9999); vmPass.enabled = false; camera.position.set(-30.1, 1.5, 28.7); camera.lookAt(-30.1, 1.2, 26); camera.fov = 50; camera.updateProjectionMatrix(); composer.render(); };
'''

def page_html(hook):
    src = open(f'{ROOT}/src/shell.html').read(); js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/0*.js')))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    body = body.replace('/*TEST_HOOK*/', hook).replace('requestAnimationFrame(frame);\n', '')
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    return re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)

ALL = ['rifle', 'kodiak', 'wasp', 'hornet', 'scatter', 'rebound', 'bastion', 'cyclone', 'longbow', 'lancer', 'sidearm', 'judge']
async def main():
    ids = [a for a in sys.argv[1:] if not a.startswith('--')] or ALL
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 960, 'height': 600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
        import base64
        if '--menu' in sys.argv:
            await pg.set_viewport_size({'width': 1440, 'height': 860}); await pg.evaluate("document.getElementById('mload').click()"); await pg.wait_for_timeout(200); await pg.screenshot(path='loadout.png')
        elif '--bots' in sys.argv:
            await pg.set_viewport_size({'width': 1500, 'height': 620}); await pg.wait_for_timeout(250); await pg.evaluate('window.__init()')
            for n in range(4): await pg.evaluate(f'window.__bots({ALL[n * 3:n * 3 + 3]}, {n % 2}, "stand")'); await pg.screenshot(path=f'guns_bots{n}.png')
        else:
            async def some(mine):   # one page per group of guns, side by side
                pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('window.__init()')
                for i in mine:
                    ims = []
                    for v in ('hip', 'ads', 'r1', 'r2', 'fire'):
                        await pg.evaluate(f'window.__gun("{i}", "{v}")'); ims.append(base64.b64encode(await pg.screenshot()).decode())
                    s = await b.new_page(viewport={'width': 1440, 'height': 600})
                    await s.set_content('<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(3,480px)">' + ''.join(f'<img width=480 src="data:image/png;base64,{x}">' for x in ims)); await s.screenshot(path=f'guns_{i}.png'); await s.close()
                    print(await pg.evaluate(f'window.__tris("{i}")'))
            await asyncio.gather(*(some(ids[k::4]) for k in range(4) if ids[k::4]))
        print(errs[:6] or 'no page errors'); await b.close()
    srv.terminate()
if __name__ == "__main__": asyncio.run(main())

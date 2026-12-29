"""Pictures of the soldiers in every stance and movement, and falling when killed, to judge the look, plus a check that the head
sits in the head hit area in each of them.

    .venv/bin/python tests/player/soldiers.py        -> tests/out/soldiers_*.png
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os
from playwright.async_api import async_playwright
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, OUT
from gunshots import page_html, ROOT

HOOK = r'''
const POSES = { idle: {}, walk: { sp: 2, vz: 2 }, jog: { sp: 5.2, vz: 5.2 }, sprint: { sp: 8.2, vz: 8.2, run: 1 }, strafeR: { sp: 4, vx: 4, vz: 0.4 }, back: { sp: 4, vx: 1, vz: -4 }, ads: { ads: 1 }, adsUp: { ads: 1, pitch: 0.6 },
  adsDown: { ads: 1, pitch: -0.6 }, crouch: { crouch: 1 }, crouchAds: { crouch: 1, ads: 1 }, crouchWalk: { crouch: 1, sp: 2.4, vz: 2.4 }, prone: { prone: 1 }, slide: { slide: 1, sp: 9, vz: 9 }, jump: { air: 1 }, reload: { rl: 0.42 } };
const MODELS = []; const FLOOR = V3(-31, 0, 26);
window.__init = () => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); $('menu').classList.add('hidden'); $('hud').classList.add('hidden'); for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; if (e.model) e.model.group.visible = false; } vmPass.enabled = false; vmScene.visible = false; };
const cam = (x, y, z, tx, ty, tz, f) => { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.fov = f; camera.updateProjectionMatrix(); };
window.__one = (n, team, view, gun, near) => {
  for (const m of MODELS) scene.remove(m.group); MODELS.length = 0; const s = POSES[n], m = buildBotModel(team); setModelGun(m, gun); MODELS.push(m); m.group.position.set(-31.6, 0, 26); m.group.rotation.y = view; m.ph = 0.1; for (let k = 0; k < 40; k++) poseSoldier(m, s, 1 / 60);
  const h = V3(0, 0.1, -0.015).applyQuaternion(m.W[SKB.Head].clone().multiply(SK.bind[SKB.Head].clone().invert())).add(m.P[SKB.Head]), want = s.prone ? V3(0, 0.34, -0.68) : V3(0, (s.crouch ? 1.4 : s.slide ? 1.2 : 1.85) - 0.17, 0);
  if (near) cam(-31.6, 1.5, 27.75, -31.6, 1.3, 26, 40); else cam(-31.6, 1.4, 29.6, -31.6, s.prone ? 0.5 : 0.95, 26, 36); modelDetail(m); for (let k = 0; k < 2; k++) composer.render(); return +h.distanceTo(want).toFixed(3);
};
window.__fall = (front, gun) => { for (const m of MODELS) scene.remove(m.group); MODELS.length = 0; clearDebris(); for (let i = 0; i < 6; i++) { const m = buildBotModel(1); setModelGun(m, gun); m.group.position.set(-33.8 + i * 1.9, 0, 26); m.group.rotation.y = 1.9; poseSoldier(m, { sp: 3, vz: 3 }, 0.3); m.group.updateMatrixWorld(true); const d = V3(-Math.sin(1.9), 0, -Math.cos(1.9)).multiplyScalar(front ? -1 : 1); fallDown(m, d); const f = FALLEN[FALLEN.length - 1], T = [0.12, 0.3, 0.5, 0.75, 1.1, 2.4][i]; const all = FALLEN.splice(0); FALLEN.push(f); for (let k = 0; k < T * 60; k++) updateDebris(1 / 60); FALLEN.length = 0; FALLEN.push(...all.filter(x => x !== f), f); }
  cam(-29, 2.1, 31.4, -29, 0.6, 26, 40); for (let k = 0; k < 3; k++) composer.render(); };
'''
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); os.makedirs(OUT, exist_ok=True); bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1500, 'height': 640}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('window.__init()')
        import io; from PIL import Image
        async def sheet(name, shots, near=False):
            nonlocal bad; ims = []; await pg.set_viewport_size({'width': 480, 'height': 560}); await pg.wait_for_timeout(250)   # the canvas is emptied when its size changes
           
            for n, team, view, gun in shots:
                d = await pg.evaluate('a => window.__one(...a)', [n, team, view, gun, near]); ims.append(Image.open(io.BytesIO(await pg.screenshot(path='_s.png'))).convert('RGB'))
                if d > 0.12: bad += 1; print('head off its hit area:', n, d, 'm')
            o = Image.new('RGB', (480 * 4, 560 * ((len(ims) + 3) // 4)))
            for i, im in enumerate(ims): o.paste(im, (480 * (i % 4), 560 * (i // 4)))
            o.save(f'{OUT}/soldiers_{name}.jpg', quality=88)
        for _ in range(3): await pg.evaluate("window.__one('idle', 0, 2, 'rifle', false)"); await pg.wait_for_timeout(150)
        G = ['rifle', 'kodiak', 'wasp', 'hornet', 'scatter', 'bastion', 'longbow', 'lancer', 'sidearm', 'judge', 'cyclone', 'rebound', 'ember', 'gemini']
        await sheet('moves', [('idle', 0, 2.4, 'rifle'), ('walk', 1, 2.2, 'kodiak'), ('jog', 0, 2, 'hornet'), ('sprint', 1, 2, 'rifle'), ('strafeR', 0, 2.6, 'rifle'), ('back', 1, 2.2, 'bastion'), ('ads', 0, 2.2, 'rifle'), ('adsUp', 1, 2, 'longbow')])
        await sheet('stances', [('adsDown', 0, 2, 'rifle'), ('crouch', 1, 2.2, 'rifle'), ('crouchAds', 0, 2, 'lancer'), ('crouchWalk', 1, 2.2, 'wasp'), ('prone', 0, 2, 'longbow'), ('prone', 1, 0.8, 'rifle'), ('slide', 0, 2, 'scatter'), ('jump', 1, 2.2, 'rifle')])
        await sheet('close', [('idle', 0, 2.5, 'rifle'), ('idle', 1, 3.6, 'kodiak'), ('ads', 1, 2.3, 'sidearm'), ('reload', 0, 2.6, 'rifle')], True)
        await sheet('guns', [('idle', i % 2, 1.75, g) for i, g in enumerate(G)], True)
        await pg.set_viewport_size({'width': 1500, 'height': 640}); await pg.wait_for_timeout(250)
        for f in (1, 0): await pg.evaluate(f'window.__fall({f}, "rifle")'); await pg.screenshot(path=f'soldiers_fall{f}.png')
        print(errs[:4] or 'no page errors', '| soldiers:', 'ALL PASS' if not bad and not errs else 'FAIL'); await b.close()
    srv.terminate()
asyncio.run(main())

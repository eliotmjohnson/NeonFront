"""Did a change that shouldn't change anything really change nothing? With fixed random numbers, whole bot matches and fixed views
of the maps are recorded, then compared with a later build.
    .venv/bin/python tests/matches/same.py --save          records src/ as it is now into tests/out/same/
    .venv/bin/python tests/matches/same.py                 compares src/ with that recording
The same build gives exactly the same match twice; the first moment it differs is printed. Not in the suite (it needs a recording)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS
from _maps import MAPS
from playwright.async_api import async_playwright
SEED = "{ let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__seed = v => { s = v; }; }"
HOOK = r'''
window.__match = secs => { for (const id in WEAPONS) worldGun(id); for (const t of [0, 1]) for (const l of [0, 1, 2]) try { androidGeo(t, l); } catch (e) { /* no such level */ } /* three.js draws a random number for every new object: whether the menu already built a gun or soldier must not matter */ window.__seed(99); gameTime = 0; settings.difficulty = 'varied'; if (typeof ROTA !== 'undefined') ROTA.lobby = null; /* the menu draws the lobby beforehand: here it's drawn with the match, as in builds without that menu */ if (!game.roster.length) game.setup(); else game.reset(); game.state = 'play'; const log = [], dt = 1 / 60;
  for (let i = 0; i < secs * 60; i++) { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt);
    if (!player.dead) { player.health = 100; player.pos.set(0, -50, 0); player.vel.set(0, 0, 0); } input.pressed.clear();
    if (i % 60 === 0) log.push([i / 60, game.scores.join('-'), ...ENTITIES.map(e => [e.pos.x, e.pos.y, e.pos.z, e.yaw, e.health].map(v => +v.toFixed(4)).join(','))].join('|')); }
  return log; };
window.__view = (cx, cy, yaw, pitch, h) => { game.state = 'play'; game.phase = 'live'; intro.hide(); for (const q of ['menu', 'hud', 'spec']) { const el = $(q); if (el) el.style.display = 'none'; } for (const e of ENTITIES) if (e.model) e.model.group.visible = false;
  const p = gridToWorld(cx, cy); camera.position.set(p.x, h, p.z); camera.rotation.set(pitch / 57.3, yaw / 57.3, 0); camera.fov = 75; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); vmPass.enabled = false; composer.render(); };
'''
# The scenery (city, stars) is scattered with random numbers: start them afresh right before it, so that new code earlier on doesn't move the towers.
def SEEDED(h):
    for k in ('await inSteps(worldSteps());', '\nbuildSky();'): assert h.count(k) == 1; h = h.replace(k, ('\n' if k[0] == '\n' else '') + 'window.__seed(7); ' + k.lstrip())
    return h
VIEWS = {'skydock': [(2.5, 21.5, -25, -4, 1.65), (14, 21, 25, -6, 1.65), (14, 40, 0, -35, 40)], 'spire': [(3, 22, -8, -4, 1.65), (13, 18, 40, -5, 1.65), (2, 14, 90, -2, 1.65)], 'zenith': [(10.5, 34.6, 0, -4, 1.65), (16.5, 21.5, 20, -6, 1.65), (17, 55, 0, -35, 45)]}

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--save', action='store_true'); ap.add_argument('--secs', type=int, default=170); a = ap.parse_args(); d = f'{OUT}/same'; os.makedirs(d, exist_ok=True); bad = []
    open(f'{ROOT}/tests/{PAGE}', 'w').write(SEEDED(page_html(HOOK))); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        gate = asyncio.Semaphore(4)   # a page takes about 1 GB
        async def one(m, mode):
          async with gate:
              pg = await b.new_page(viewport={'width': 960, 'height': 600}); pg.on('pageerror', lambda e: bad.append(f'{m}: {e}')); await pg.add_init_script(SEED); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode={mode}'); await ready(pg); f = f'{d}/{m}_{mode}'
              if mode == 'tdm':
                  for i, v in enumerate(VIEWS.get(m, [])):
                      await pg.evaluate(f"window.__view({','.join(map(str, v))})"); await pg.locator('#stage canvas').screenshot(path=f'{f}_{i}{"" if a.save else "_now"}.png')
                      if not a.save:
                          from PIL import Image, ImageChops
                          A, B = (Image.open(q).convert('RGB') for q in (f'{f}_{i}.png', f'{f}_{i}_now.png')); D = ImageChops.difference(A, B).convert('L'); h = D.histogram(); n = sum(h[13:]) / (D.size[0] * D.size[1])
                          print('PASS' if n < 0.002 else 'FAIL', m, 'view', i, f'{n * 100:.3f}% of pixels differ'); n < 0.002 or bad.append(f'{m} view {i}')
              log = await pg.evaluate(f'window.__match({a.secs})')
              if a.save: json.dump(log, open(f + '.json', 'w'))
              else:
                  old = json.load(open(f + '.json')); k = next((i for i, (x, y) in enumerate(zip(old, log)) if x != y), None); print('PASS' if k is None else 'FAIL', m, mode, 'match is the same' if k is None else f'differs from second {k}'); k is None or bad.append(f'{m} {mode}')
              await pg.close()
        await asyncio.gather(*(one(m, q) for m in MAPS for q in ('tdm', 'hp'))); await b.close()
    srv.terminate(); print('saved' if a.save else 'SAME TEST: ' + ('ALL PASS' if not bad else 'FAILED'), *bad); sys.exit(bool(bad))
asyncio.run(main())

"""Double-jumping onto things from right in front of them: the view must glide up, not jump (it once rose 45 cm in one picture on maps with height). Also: the wet ground of Undercity mirrors its signs, and walkers leave rings in its canal.
--off: without the glide; must fail."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import few, PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__j = off => { composer.render = () => {}; document.getElementById('play').click(); intro.end(); game.phase = 'live'; const out = [], seen = {};
  for (const r of game.roster) if (!r.player) { r.ent.update = () => {}; r.ent.pos.set(0, -500, 0); r.ent.dead = true; r.respawnAt = -1; }
  for (const b of BLOCKS) { if (b.cut || b.poly || b.maxy > 3.4 || b.maxy < 0.9) continue; const k = b.kind + b.maxy.toFixed(1); if (seen[k]) continue; const z = b.maxz + 0.9, x = (b.minx + b.maxx) / 2, f = MAP.floorAt(x, z);
    if (!MAP.walkable(Math.floor(MAP.gx(x)), Math.floor(MAP.gy(z))) || blocksNear(x, z).some(c => x > c.minx - 0.4 && x < c.maxx + 0.4 && z > c.minz - 0.4 && z < c.maxz + 0.4)) continue; let worst = 0, up = 0;
    for (const wait of [12, 16, 20, 24, 28, 32, 36, 40]) { player.spawn(V3(x, f, z), 0); player.health = 1e6; player.pitch = 0; input.down.clear(); let was = null, d0 = 0, peak = 0, top = 0, own0 = 0;
      for (let i = 0; i < 90; i++) { gameTime += 1 / 60; input.down.add('KeyW'); if (i === 5 || i === 5 + wait) input.pressed.add('Space'); if (off) player.lift = 0; const v0 = player.vel.y; player.update(1 / 60); if (off) { player.lift = 0; player.updateCamera(0); } input.pressed.clear();
        const y = camera.position.y, own1 = Math.abs(player.vel.y - v0) / 60, own = Math.max(own1, own0); own0 = own1; if (was !== null) { const d = y - was; if (i > 8 && Math.abs(d - d0) - own > peak) { peak = Math.abs(d - d0) - own; window.__why = [i, wait, 'y ' + player.pos.y.toFixed(2), 'vy ' + v0.toFixed(1) + ' > ' + player.vel.y.toFixed(1), 'd ' + d0.toFixed(3) + ' > ' + d.toFixed(3), 'lift ' + (player.lift || 0).toFixed(2), 'cam ' + JSON.stringify(player.cam.dy)].join(', '); } d0 = d; } was = y; top = Math.max(top, player.pos.y); }   /* own: what the jump or landing itself changes, in this picture or the one before (you touch down partway through one) */
      if (top >= b.maxy - 0.05) { up++; if (peak > worst) { worst = peak; seen.why = window.__why; } } }
    if (up) { seen[k] = 1; out.push([k, +(worst * 100).toFixed(1), seen.why]); } } input.down.clear(); return out; };
window.__wake = () => { composer.render = () => {}; const go = (key, n) => { UC_WAKE.list.length = 0; UC_WAKE.who.clear(); player.spawn(V3(-4.5, MAP.floorAt(-4.5, -43.5), -43.5), Math.PI); player.health = 1e6; input.down.clear(); if (key) input.down.add(key); let most = 0; for (let i = 0; i < n; i++) { gameTime += 1 / 60; player.update(1 / 60); themeNow().update(1 / 60); most = Math.max(most, UC_WAKE.n.value); } input.down.clear(); return most; };
  const walk = go('KeyW', 60), stand = go('', 60); for (let i = 0; i < 120; i++) themeNow().update(1 / 60); return [walk, stand, UC_WAKE.n.value, player.pos.y]; };
window.__wet = () => { const M = world.mapRoot.children.filter(o => o.userData.ucMirror); game.state = 'x'; vmPass.enabled = false; camera.position.set(-4.5, 0.4, -43.5); camera.rotation.set(-0.3, 3.34, 0); camera.updateMatrixWorld(true); const gl = renderer.getContext(), pic = on => { M.forEach(o => (o.visible = on)); const t = performance.now; performance.now = () => 1000; composer.render(); performance.now = t; const w = renderer.domElement.width, h = Math.floor(renderer.domElement.height / 2), a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const a = pic(true), b = pic(false); let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] + a[i + 1] + a[i + 2] - b[i] - b[i + 1] - b[i + 2] > 60) n++; return n / (a.length / 4); };
'''
async def main():
    off = 'true' if '--off' in sys.argv else 'false'; open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 640, 'height': 360}); pg.on('pageerror', lambda e: out.append(f'FAIL {m}: page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=tdm'); await ready(pg)
            if m == 'undercity': w = await pg.evaluate('__wet()'); out.append(f"{'PASS' if w > 0.02 else 'FAIL'} the canal mirrors the signs and lines above it ({w:.1%} of the water)")
            r = await pg.evaluate(f'__j({off})')
            if m == 'undercity': k = await pg.evaluate('__wake()'); out.append(f"{'PASS' if k[0] >= 3 and k[1] == 0 and k[2] == 0 else 'FAIL'} walking through the canal leaves rings, standing none, and they fade (walking {k[0]}, standing {k[1]}, later {k[2]})")
            ok = r and max(q[1] for q in r) < 14; out.append(f"{'PASS' if ok else 'FAIL'} {m}: the view's biggest jump, cm, over " + ', '.join(f'{k} {v}' for k, v, _ in r)); [out.append('     ' + q[0] + ': ' + str(q[2])) for q in r or [] if q[1] >= 14]; await pg.close()
        await few(*[one(m) for m in ('skydock', 'undercity', 'tether', 'dreadnought')]); await b.close()
    srv.terminate(); bad = any(x.startswith('FAIL') for x in out); print('\n'.join(out)); print('LEDGE VIEW: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

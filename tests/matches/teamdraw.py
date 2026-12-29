"""You play for either team, from any of its six starting places, on every map: 6 v 6, everyone on the floor in their own pen, the opening camera clear of walls, and the HUD the same as ever:
your side on the left in cyan, enemies (name and diamond) in red, although Syndicate's armour and signs stay red. --shots: pictures of the opening as Syndicate."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS  # noqa: E402
from _maps import MAPS, few  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__go = () => { const bad = [], must = (ok, t) => ok || bad.push(t); game.spectate = false; let ref = null;
  const pens = [0, 1].map(t => [0, 1, 2, 3, 4, 5].map(i => startSlot(t, i).pos));
  for (const side of [0, 1]) for (let place = 0; place < 6; place++) { window.__teamDraw = [side, place]; if (!game.roster.length) game.setup(); else game.reset(); game.state = 'play'; const w = `side ${side} place ${place}: `, on = game.roster.filter(r => !r.inactive);
    must([0, 1].every(t => on.filter(r => r.team === t).length === 6), w + '6 v 6'); must(on.every(r => r.ent.team === r.team), w + 'teams agree'); must(HAND_PARTS.length >= 6 && HAND_PARTS.every(p => p.m.geometry === handGeo(p, side) && p.m.geometry !== handGeo(p, 1 - side)) && (!side || HAND_PARTS.some(p => handGeo(p, 0).attributes.color.array.some((v, i) => Math.abs(v - handGeo(p, 1).attributes.color.array[i]) > 0.1))), w + 'hands in team paint'); must(player.team === side && player.pos.distanceTo(pens[side][place]) < 0.1, w + 'you stand in the place drawn');
    for (const t of [0, 1]) { const left = [...pens[t]]; for (const r of on.filter(r => r.team === t)) { const k = left.findIndex(p => p.distanceTo(r.ent.pos) < 0.1); must(k >= 0, w + r.name + ' has a place of their own'); if (k >= 0) left.splice(k, 1); } }
    must(on.every(r => r.player || r.ent.pos.distanceTo(pens[r.team][r.home]) < 0.1), w + 'bots keep their own places'); { const out = game.roster.filter(r => r.inactive); must(out.length === 1 && out[0].team === side && out[0].home === place, w + 'the bot of your place sits out'); }
    must(on.every(r => MAP.walkable(Math.floor(MAP.gx(r.ent.pos.x)), Math.floor(MAP.gy(r.ent.pos.z)))), w + 'on the floor');
    for (let t = 0; t < INTRO_LEN; t += 0.1) { const [p, look] = intro.shot(t), d = look.clone().sub(p), L = d.length(); let inside = false; for (const b of blocksNear(p.x, p.z)) if (p.y > b.miny && p.y < b.maxy && p.x > b.minx && p.x < b.maxx && p.z > b.minz && p.z < b.maxz && !b.cut && !b.poly) inside = true;
      must(!inside, w + 'camera in a wall at ' + t.toFixed(1)); if (t > 4.6) must(rayWorld(p, d.normalize(), L) > L - 0.5, w + 'you are hidden at ' + t.toFixed(1)); if (t > 2.2) must(p.y < MAP.roofAt(p.x, p.z) - 0.1 || p.y > MAP.roofAt(p.x, p.z) + 0.7, w + 'camera in the roof at ' + t.toFixed(1)); }
    if (place) continue; intro.end(); game.phase = 'live'; game.scores = side ? [3, 9] : [9, 3]; const foe = game.roster.find(r => !r.inactive && r.team !== side).ent, pal = game.roster.find(r => !r.inactive && !r.player && r.team === side).ent; const used = [], g = hud.g, st = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'fillStyle'), ft = g.fillText.bind(g); g.fillText = (s, x, y) => { used.push([s, st.get.call(g)]); ft(s, x, y); };
    camera.position.set(player.pos.x, player.pos.y + 1.6, player.pos.z); const f = dirFrom(0, 0); camera.lookAt(camera.position.clone().add(f)); camera.updateMatrixWorld(true); for (const r of on) if (!r.player) r.ent.pos.y = -900; for (const [e, dx] of [[foe, 0], [pal, 1.4]]) e.pos.copy(player.pos).addScaledVector(f, 6).add(V3(dx, 0, 0)); foe.tagCheck = 1e9; foe.tagT = gameTime; hud.update(); delete g.fillText;
    const col = n => used.filter(u => u[0] === n).map(u => u[1]).pop(); must(col(pal.name) === '#22d3ff', w + 'teammate cyan: ' + col(pal.name)); must(col(foe.name) === '#ff3b4e', w + 'enemy red: ' + col(foe.name)); must($('sv').textContent === '9' && $('ss').textContent === '3', w + 'your score on the left');
    game.finish(false, side); game.update(0.016); hud.update(); must($('rtitle').textContent === 'Match won' && $('rsub').textContent.startsWith(TEAM_NAME[side] + ' 9'), w + 'won: ' + $('rsub').textContent); must($('bvh').textContent.startsWith(TEAM_NAME[side]) && $('bvt').textContent.includes('YOU'), w + 'your team on the left of the scoreboard'); game.over = false; }
  delete window.__teamDraw; const seen = new Set(); for (let i = 0; i < 400; i++) { const d = [dice(2), dice(6)]; seen.add(d.join()); } must(seen.size === 12, 'the draw reaches all 12');
  game.spectate = true; game.reset(); must(player.team === 0 && game.roster[12].inactive === false && game.roster.filter(r => !r.inactive).length === 12, 'Spectate: ACE in your spot'); game.spectate = false; return bad; };
window.__shot = (t, place) => { window.__teamDraw = [1, place]; if (!game.roster.length) game.setup(); game.reset(); game.state = 'play'; $('hud').classList.add('hidden'); $('menu').classList.add('hidden'); vmPass.enabled = false; for (let k = 0; k <= t; k += 0.05) intro.update(k); updateTraffic(1 / 60); composer.render(); return renderer.domElement.toDataURL('image/jpeg', 0.9); };
'''
async def main():
    ids = [a for a in sys.argv[1:] if not a.startswith('-')] or MAPS; open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(m):
            pg = await b.new_page(viewport={'width': 960, 'height': 540}); pg.on('pageerror', lambda e: out.append(f'FAIL {m}: page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=tdm'); await ready(pg)
            if '--shots' in sys.argv:
                for i, (t, k) in enumerate([(0.3, 0), (2.0, 0), (3.4, 0), (6.0, 0), (4.8, 5), (6.0, 5)]): open(f'{OUT}/draw_{m}_{i}.jpg', 'wb').write(base64.b64decode((await pg.evaluate(f'__shot({t}, {k})')).split(',')[1]))
            r = await pg.evaluate('__go()'); await pg.close(); out.append(f"{'FAIL' if r else 'PASS'} {m}: both teams, all six places" + ''.join('\n    ' + x for x in r[:12]))
        await few([one(m) for m in ids], 4); await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('TEAM DRAW: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

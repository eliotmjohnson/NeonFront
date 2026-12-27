"""After a match: Play again stays on the map; when the countdown runs out the next match is on the map announced, never the same, none twice until all were played."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ window.__end = () => { intro.end(); game.phase = 'live'; game.finish(false, 0); game.update(0.016); };
  window.game_step = () => game.update(0.016);
  window.__late = () => { gameTime = game.end + 12.1; game.update(0.016); };
  window.__s = () => ({ map: MAP_ID, set: settings.map, next: game.next, name: MAPS[game.next]?.short || MAPS[game.next]?.name, note: document.getElementById('enext').textContent, over: game.over, moving: !!game.moving, state: game.state, phase: game.phase, card: document.getElementById('nextmap').classList.contains('on'), title: document.querySelector('#nextmap b').textContent, full: MAP_DEF.name, bots: game.roster.filter(r => !r.inactive && MAP.walkable(Math.floor(MAP.gx(r.ent.pos.x)), Math.floor(MAP.gy(r.ent.pos.z)))).length, models: world.mapRoot.children.length });
  window.__bag = () => { const all = Object.keys(MAPS).length, was = MAP_ID, out = []; playedMaps.clear(); for (let i = 0; i < 40; i++) { const seen = [MAP_ID]; for (let k = 1; k < all; k++) { MAP_ID = pickNextMap(); seen.push(MAP_ID); } out.push(new Set(seen).size === all); const last = MAP_ID; MAP_ID = pickNextMap(); out.push(MAP_ID !== last); playedMaps.clear(); } MAP_ID = was; playedMaps.clear(); return out.every(Boolean); }; }
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire&mode=hp'); await ready(pg); s = lambda: pg.evaluate('__s()')
        must(await pg.evaluate('__bag()'), 'none twice until all were played, and never the same twice running')
        await pg.evaluate("document.getElementById('play').click()"); await pg.evaluate('__end()'); a = await s()
        must(a['next'] != 'spire' and a['name'] in a['note'], f"the end screen names the next map ({a['note']})"); await pg.screenshot(path='nextmap_end.png')
        await pg.evaluate("document.getElementById('again').click()"); a = await s(); must(a['map'] == 'spire' and not a['over'], 'Play again: same map')
        await pg.evaluate('__end()'); await pg.keyboard.press('Enter'); await pg.evaluate('game_step()'); a = await s(); must(a['map'] == 'spire' and not a['over'], 'Enter: same map')
        for n in range(2):
            await pg.evaluate('__end()'); a = await s(); await pg.evaluate('__late()'); m = await s(); must(m['moving'] and m['card'], f"countdown over: the card covers the change ({m['title']})")
            await pg.wait_for_timeout(400) if n else None
            if n: await pg.screenshot(path='nextmap_card.png')
            await pg.wait_for_function('!__s().moving', timeout=60000); await pg.wait_for_timeout(700); e = await s()
            must(e['map'] == a['next'] == e['set'] != a['map'] and e['full'] == m['title'], f"the match is on the map announced ({a['map']} -> {e['map']})"); must(not e['over'] and e['state'] == 'play' and e['phase'] == 'intro' and not e['card'] and e['bots'] == 12 and e['models'] > 20, f"it starts afresh: intro, 12 soldiers on the floor, card gone {e if e['bots'] != 12 else ''}")
        await pg.screenshot(path='nextmap_new.png')
        await pg.evaluate('__end()'); a = await s(); await pg.evaluate('__late()'); await pg.evaluate("document.getElementById('emenu').click()"); await pg.wait_for_timeout(1200); e = await s()
        must(e['state'] == 'menu' and e['map'] == a['map'] and not e['card'] and not e['moving'], 'Main menu during the card: no change')
        await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('NEXT MAP: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

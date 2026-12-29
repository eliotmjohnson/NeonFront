"""Every button on every menu screen can be reached with a controller: from the first item, up / down / left / right must get to all the others (Eliot couldn't get to Done
in the loadout, because it stood left of the guns above it). Checks several window sizes."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html, ROOT
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS
from playwright.async_api import async_playwright
HOOK = r"""
window.__reach = () => { const all = navItems(), seen = new Set([all[0]]), todo = [all[0]], name = e => (e.id || e.dataset.gun || e.dataset.map || e.textContent.trim().slice(0, 20) || e.type);
  while (todo.length) { const a = todo.pop(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { setNavFocus(a); navMove(x, y); const b = NAV.el; if (!seen.has(b)) { seen.add(b); todo.push(b); } } }
  return { n: all.length, lost: all.filter(e => !seen.has(e)).map(name) }; };
window.__down = () => { const last = [...document.querySelectorAll('.guncard')].pop(); setNavFocus(last); navMove(0, 1); const a = NAV.el.id; setNavFocus(document.querySelector('[data-gun=judge]') || last); navMove(0, 1); return [a, NAV.el.id]; };
window.__screen = s => { if (['play', 'maps', 'watch'].includes(s)) menuPage(s); if (s === 'vote') { toMenu(); setNext({ map: 'skydock', mode: 'tdm' }); $('play').click(); intro.end(); game.phase = 'live'; game.finish(false, 0); game.update(0.016); hud.show('endbar', true); } if (s === 'loadout') openLoadout(); if (s === 'pause') { if (!game.roster.length) game.setup(); game.state = 'pause'; $('menu').classList.add('hidden'); $('loadout').classList.add('hidden'); $('pause').classList.remove('hidden'); } };
"""
async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        for w, h in ((1440, 900), (1280, 720), (1920, 1080), (1024, 700)):
            pg = await b.new_page(viewport={'width': w, 'height': h}); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
            for s in ('play', 'maps', 'watch', 'loadout', 'pause', 'vote'):
                await pg.evaluate(f"__screen('{s}')"); await pg.wait_for_timeout(250); r = await pg.evaluate('__reach()'); ok = r['n'] > 2 and not r['lost']; bad += not ok; print('PASS' if ok else 'FAIL', f'{w}x{h} {s}: all {r["n"]} buttons can be reached', r['lost'] or '')
                if s == 'loadout': d = await pg.evaluate('__down()'); ok = d == ['lback', 'lback']; bad += not ok; print('PASS' if ok else 'FAIL', f'{w}x{h} loadout: down from the last row is Done', d)
            await pg.close()
        await b.close()
    print('PADREACH TEST:', 'ALL PASS' if not bad else f'{bad} FAILED'); srv.terminate()
asyncio.run(main())

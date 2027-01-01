"""Match over, on a controller: the buttons at the bottom can be reached and used; the button that was down as the match ended picks nothing."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const B = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })), AX = [0, 0, 0, 0], GP = { id: 'Pro Controller 057e', index: 0, connected: true, mapping: 'standard', buttons: B, axes: AX };
  navigator.getGamepads = () => [GP]; let ts = performance.now(); const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t);
  const run = n => { for (let i = 0; i < n; i++) frame(ts += 16.7); }, set = (i, v) => { B[i] = { pressed: v, value: +v }; }, tap = i => { set(i, true); run(2); set(i, false); run(2); }, at = () => NAV.el?.id || null;
  const end = spec => { settings.map = settings.specMap = MAP_ID; /* the map that stands: another one would load first, and all this happens within one instant */ document.getElementById(spec ? 'spectate' : 'play').click(); intro.end(); game.phase = 'live'; run(3); tap(8); game.finish(false, 0); };
  window.__go = () => {
    const cur = () => getComputedStyle(renderer.domElement).cursor, move = x => dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: 0 }));
    end(false); must(cur() === 'none' && !document.pointerLockElement, 'started with a controller: no mouse cursor over the game (' + cur() + ')'); move(9); run(2); must(cur() !== 'none', 'moving the mouse brings it back');
    game.over = false; Object.defineProperty(document, 'fullscreenElement', { value: document.body, configurable: true }); move(9); run(2); must(cur() === 'none', 'full-screen match: never a cursor'); pause(); move(9); run(2); must(cur() !== 'none' && getComputedStyle($('resume')).cursor === 'pointer', 'full screen, paused with the mouse: the cursor is there');
    delete document.fullscreenElement; mouseT = -1e9; enterPlay(); PAD.usingPad = false; run(8); must(cur() === 'none', 'in a match it goes once the mouse lies still'); toMenu(); run(2); must(cur() !== 'none', 'and is back in the menu');
    end(false); set(1, true); run(5); set(1, false); must(game.over, 'crouch pressed as the match ends does not start the next one'); run(45);
    must(at() === 'again', 'starts on Play again (' + at() + ')'); tap(15); must(at() === 'eload', 'right: Loadout (' + at() + ')'); tap(15); must(at() === 'emenu', 'right: Main menu (' + at() + ')'); tap(15); must(at() === 'again', 'right again: round to Play again (' + at() + ')'); tap(14); tap(14); must(at() === 'eload', 'left goes round the other way (' + at() + ')');
    tap(1); must(game.state === 'loadout', 'A opens the loadout (' + game.state + ')'); must(getComputedStyle($('result')).display === 'none', 'the match result is hidden behind the loadout'); tap(0); run(3); must(game.state === 'play' && game.over && at() === 'eload', 'B comes back to the same button (' + game.state + ', ' + at() + ')');
    AX[0] = 1; run(3); AX[0] = 0; run(2); must(at() === 'emenu', 'the stick works too (' + at() + ')'); tap(1); must(game.state === 'menu', 'A on Main menu leaves (' + game.state + ')');
    end(false); run(45); tap(1); must(game.state === 'play' && !game.over && !input.down.size && !document.querySelector('#endbar .padfocus'), 'A on Play again starts a match, nothing stuck');
    end(true); run(45); const who = specTarget(); tap(15); must(at() === 'eload' && specTarget() === who, 'after Spectate: moves the highlight, not the camera'); tap(3); must(game.state === 'menu', 'X still goes to the menu');
    end(false); run(45); PAD.usingPad = false; run(2); must(at() === null, 'no highlight with mouse and keyboard'); tap(15);
    game.state = 'play'; toMenu(); PAD.usingPad = true; document.getElementById('msettings').click(); run(3); const R = document.querySelector('#pause .right'), S = navItems(), n = S.filter(e => e.closest('.pset')).length; setNavFocus(S[0]);
    tap(12); must(NAV.el === S[n], 'settings: up from the top goes to the bottom buttons (' + at() + ')'); tap(12); must(NAV.el === S[n - 1] && R.scrollTop + R.clientHeight >= R.scrollHeight - 1, 'up again: the last setting, page at its very end');
    tap(13); tap(13); must(NAV.el === S[0] && R.scrollTop === 0, 'down past the buttons: back to the first setting'); set(12, true); const seen = []; for (let i = 0; i < 300; i++) { run(1); if (seen.at(-1) !== NAV.el) seen.push(NAV.el); } set(12, false); run(2); must(seen.filter(e => e === S[0]).length >= 2, 'holding up goes round too');
    tap(0); run(3); const M = navItems(), go = (i, n) => { const v = []; for (let k = 0; k < n; k++) { tap(i); v.push(NAV.el); } return v; }; setNavFocus(document.getElementById('play'));
    const dn = go(13, 14), up = go(12, 14), P = document.getElementById('play'); must(game.state === 'menu' && dn.includes(P) && up.includes(P), 'main menu: down and up both come back round to Deploy'); return out; };
}
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: errs.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); r = await pg.evaluate('window.__go()'); await pg.wait_for_timeout(300); await pg.screenshot(path='endpad.png'); await b.close()
    srv.terminate(); r += errs; print('\n'.join(r)); return any(x.startswith('FAIL') for x in r)
sys.exit(asyncio.run(main()))

"""Menus: walks every flow with the mouse, the keyboard and a controller; --shots DIR also saves every screen at two sizes."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, few  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const loop = ts => { frame(ts); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
navigator.getGamepads = () => [];   /* not the controller someone is playing with */
window.__g = () => ({ game, player, $ });
window.__s = () => ({ state: game.state, spec: game.spectate, over: game.over, phase: game.phase, map: MAP_ID, mode: modeId(), diff: settings.difficulty, prim: settings.primary, pistol: settings.pistol, sens: settings.sens, hash: location.hash,
  focus: NAV.el ? NAV.el.id || NAV.el.dataset.gun || NAV.el.dataset.map || NAV.el.dataset.setting || NAV.el.className : null, active: document.activeElement?.id || document.activeElement?.className, ctrls: $('ctrls').style.display !== 'none', dd: !!openDropdown(), show: SHOW.id, rootBack: !SHOW.root.visible && (!VM.gun || VM.gun.group.parent === VM.root), warn: $('quit').textContent, stage: !!camera.view?.enabled || !!STAGE.m?.group.visible });
window.__live = () => { game.phase = 'live'; game.phaseT = 5; game.start = gameTime; intro.hide(); $('cine').classList.add('hidden'); $('fade').style.opacity = 0; $('count').textContent = ''; player.shieldUntil = gameTime + 1e4; };
window.__off = id => { lookGun(id); SHOW.t = 0; SHOW.next = Infinity; const W = innerWidth, H = innerHeight, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H;
  vmScene.visible = vmPass.enabled = true; const pic = v => { showTick(0); SHOW.g.group.visible = v; composer.render(); x.drawImage(renderer.domElement, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; }; const was = scene.visible; scene.visible = false;   /* the city behind twinkles from picture to picture, and a few stray pixels in the sky moved the outline by 30 */
  const a = pic(true), b = pic(false); SHOW.g.group.visible = true; scene.visible = was;
  const X = new Uint16Array(W), Y = new Uint16Array(H); let n = 0, sx = 0, sy = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) { X[i / 4 % W]++; Y[i / 4 / W | 0]++; n++; sx += i / 4 % W; sy += i / 4 / W | 0; }
  const mid = q => (q.findIndex(n => n > 1) + q.findLastIndex(n => n > 1)) / 2, h = $('gunhead').getBoundingClientRect(), s = $('gunstat').getBoundingClientRect(); return [Math.round(mid(X) * 0.6 + sx / n * 0.4 - (h.left + h.right) / 2), Math.round(mid(Y) * 0.6 + sy / n * 0.4 - (h.bottom + s.top) / 2)]; };
window.__end = w => { game.finish(false, w); };
window.__die = () => { player.shieldUntil = 0; game.killerName = 'VEX'; player.health = 0; player.dead = true; player.onDeath?.(); game.roster[0].respawnAt = gameTime + 60; };
{ const B = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })); window.__padOn = () => { PAD.usingPad = true; navigator.getGamepads = () => [{ id: 'Pro Controller 057e', index: 0, connected: true, mapping: 'standard', buttons: B, axes: [0, 0, 0, 0] }]; };
  window.__tap = i => new Promise(ok => { B[i] = { pressed: true, value: 1 }; requestAnimationFrame(() => requestAnimationFrame(() => { B[i] = { pressed: false, value: 0 }; requestAnimationFrame(() => requestAnimationFrame(ok)); })); }); }
window.__at = (p, q) => { menuPage(p); setNavFocus(document.querySelector(q)); }; window.__isAt = (p, q) => game.state === 'menu' && MENU.page === p && NAV.el === document.querySelector(q);
window.__focus = id => setNavFocus($(id));
window.__lefts = () => { const bad = []; for (const p of ['play', 'maps', 'watch']) { menuPage(p); for (const e of navItems().filter(e => !e.closest('#rail'))) { setNavFocus(e); let n = 0; while (n++ < 12 && !NAV.el.closest('#rail')) navMove(-1, 0); if (NAV.el !== document.querySelector('#rail .tab.on')) bad.push(p + ':' + (e.id || e.textContent)); } } menuPage('play'); return bad; };
window.__lit = async () => { const r = $('rail'), t = $('tmaps'); let bad = 0; const look = () => { const out = r.querySelector('.rwide i').getBoundingClientRect().right, b = r.querySelector('.rwide b').getBoundingClientRect(), q = t.getBoundingClientRect(); if (b.right > out + 1 || parseFloat(getComputedStyle(t, '::before').width) > q.width + 1 || Math.abs(b.top - q.top - 4) > 2) bad++; };
  setNavFocus($('play')); await new Promise(ok => setTimeout(ok, 500)); setNavFocus(t); for (let i = 0; i < 30; i++) { look(); await new Promise(requestAnimationFrame); } return bad; };
window.__boardReady = () => gameTime - game.boardT > 0.7;   /* the end screen ignores presses for 0.6 s of game time, which lags behind the clock on a busy machine */
window.railTabs_ = () => railTabs().map(t => { const r = t.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
window.__over = () => [...document.querySelectorAll('.scr:not(.hidden) *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg') && !e.closest('.right,.side,#rail') && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline' && e.clientWidth); }).map(e => e.id || e.className || e.tagName).slice(0, 8);
'''
bad = []
def check(ok, what, got=''): print(('PASS ' if ok else 'FAIL ') + what + ('' if ok else f'  got {got}')); ok or bad.append(what)

async def settle(pg, want, js):   # until it's so, 3 s at most: a busy Mac draws the rail's movement late
    for _ in range(30):
        w = await pg.evaluate(js)
        if w == want: break
        await pg.wait_for_timeout(100)
    return w
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--shots'); ap.add_argument('--only', help='some parts, by number: on a slow machine 3,4 (they need pictures) apart from 1,2,5,6,7,8 with NF_NODRAW=2'); a = ap.parse_args()
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def page(size=(1280, 720), hash=''):
            c = await b.new_context(viewport={'width': size[0], 'height': size[1]}); pg = await c.new_page(); pg.on('pageerror', lambda e: check(False, f'page error {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}{hash}'); await ready(pg); return pg
        st = lambda pg: pg.evaluate('window.__s()')
        async def until(pg, what):   # waits for it, 8 s at most; the check after it then says what is wrong
            try: await pg.wait_for_function(what, timeout=8000)
            except Exception: pass
        async def press():   # the loadout changes once per press; the loading screen goes away, or says what is wrong
            pg = await page(); await pg.click('#mload'); card = pg.locator('[data-gun=bastion]'); bb = await card.bounding_box(); await pg.mouse.move(bb['x'] + 9, bb['y'] + 9); await pg.mouse.down(); s = await st(pg)
            check(s['prim'] == 'bastion' and s['show'] == 'bastion', 'loadout: the gun is yours as the mouse button goes down', s); await pg.mouse.up(); s = await st(pg); check(s['prim'] == 'bastion', 'and letting go changes nothing', s); await pg.context.close()
            c = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True); pg = await c.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.tap('#mload'); cdp = await c.new_cdp_session(pg)
            bb = await pg.locator('[data-gun=kodiak]').bounding_box(); await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': bb['x'] + 20, 'y': bb['y'] + 20}]}); await pg.wait_for_timeout(400); s = await st(pg)
            check(s['show'] == 'rifle' and s['prim'] == 'rifle', 'loadout: a finger held on a gun changes nothing yet', s); await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(200); s = await st(pg)
            check(s['show'] == 'kodiak' and s['prim'] == 'kodiak', 'and lifting it takes the gun and shows it', s); await c.close()
            c = await b.new_context(); pg = await c.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await pg.wait_for_function("document.getElementById('loading').classList.contains('hidden')", timeout=30000); check(True, 'the loading screen goes away by itself')
            await pg.route('**/three.module.js', lambda r: r.abort()); await pg.reload(); await pg.wait_for_selector('#lagain:visible', timeout=10000); check('internet' in await pg.inner_text('#lmsg'), 'without the engine it says so and offers another try'); await c.close()
        async def retina():
            r2 = await p.chromium.launch(channel='chrome', headless=True, args=[*CHROME_ARGS, '--force-device-scale-factor=2']); pg = await (await r2.new_context(no_viewport=True)).new_page()   # a real Retina scale: Playwright's own setting doesn't show this fault
            cdp = await r2.new_browser_cdp_session(); ev, done = [], asyncio.Event(); cdp.on('Tracing.dataCollected', lambda e: ev.extend(e['value'])); cdp.on('Tracing.tracingComplete', lambda e: done.set())
            await cdp.send('Tracing.start', {'traceConfig': {'includedCategories': ['devtools.timeline', 'blink.animations']}, 'transferMode': 'ReportEvents'}); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await pg.wait_for_selector('#loading.hidden', state='attached', timeout=30000); await cdp.send('Tracing.end'); await done.wait()
            an = [e.get('args', {}).get('data', {}) for e in ev if e.get('name') == 'Animation']; check(len(an) > 5 and not any(d.get('compositeFailed') for d in an), 'the loading screen moves on the graphics chip, so it keeps going while the page works', [d for d in an if d.get('compositeFailed')][:4] or len(an)); await r2.close()
        async def centred():   # by the pixels the gun really covers, not by the game's own sums
            pg = await page((951, 669)); await pg.click('#mload')
            for g in ('bastion', 'longbow', 'sidearm'):
                dx, dy = await pg.evaluate('g => __off(g)', g); check(abs(dx) < 14 and abs(dy) < 14, f'loadout: the {g} stands in the middle of its space', (dx, dy))
        async def mouse():
            pg = await page(); await pg.click('[data-level=master]'); await pg.click('#tmaps'); await pg.click('#mmaps [data-only=zenith]'); await pg.click('#mmodes [data-only=hp]'); s = await st(pg)
            check((s['mode'], s['diff']) == ('hp', 'master') and s['hash'] == '#map=zenith&mode=hp', 'mouse: place, rules and skill are set and in the link', s)
            await pg.reload(); await ready(pg); s = await st(pg); check((s['map'], s['mode'], s['diff']) == ('zenith', 'hp', 'master'), 'the choices survive a reload', s)
            await pg.click('#mload'); await pg.hover('[data-gun=longbow]'); s = await st(pg); check(s['show'] == 'longbow' and s['prim'] == 'rifle', 'mouse: pointing at a gun shows it without taking it', s)
            await pg.click('[data-gun=longbow]'); await pg.click('#lback'); s = await st(pg); check(s['state'] == 'menu' and s['prim'] == 'longbow' and s['rootBack'], 'mouse: click takes it, Done goes back, the gun is back in your hands', s)
            await pg.click('#msettings'); await pg.locator('[data-setting=quality] + .dd button').scroll_into_view_if_needed(); await pg.click('[data-setting=quality] + .dd button'); s = await st(pg); check(s['dd'], 'mouse: a list opens', s)
            await pg.keyboard.press('Escape'); await pg.click('#pctrl'); s = await st(pg); check(s['ctrls'], 'mouse: controls page', s); await pg.click('#pctrl'); await pg.click('#quit'); s = await st(pg); check(s['state'] == 'menu', 'mouse: back to the start', s)
            await pg.wait_for_timeout(300); s = await st(pg); check(s['stage'], 'your android stands in the menu', s); await pg.click('#play'); await pg.wait_for_timeout(300); await pg.evaluate('window.__live()'); s = await st(pg); check(s['state'] == 'play', 'mouse: one click to a match', s); check(not s['stage'], 'the match has its own view: no menu framing, no android left over', s)
            await pg.keyboard.press('p'); await pg.click('#quit'); s = await st(pg); check(s['state'] == 'paused' and 'again' in s['warn'], 'ending a match asks first', s); await pg.click('#quit'); s = await st(pg); check(s['state'] == 'menu', 'and the second press ends it', s)
            await pg.click('#twatch'); await pg.click('#spectate'); await pg.wait_for_timeout(200); await pg.evaluate('window.__live()'); s = await st(pg); check(s['state'] == 'play' and s['spec'], 'mouse: one click to Spectate', s)
            await pg.evaluate('window.__end(1)'); await pg.wait_for_timeout(200); await pg.click('#again'); s = await st(pg); check(not s['over'] and s['state'] == 'play', 'mouse: play again', s)
            await pg.evaluate('window.__live()'); await pg.evaluate('window.__end(0)'); await pg.wait_for_timeout(200); await pg.click('#eload'); s = await st(pg); check(s['state'] == 'loadout', 'mouse: loadout after a match', s)
            await pg.click('#lback'); await pg.click('#emenu'); s = await st(pg); check(s['state'] == 'menu', 'mouse: main menu after a match', s); await pg.context.close()
        async def roam():   # a map to yourself, picked on the Spectate page: the next match must not notice (Eliot, 2026-12-30)
            pg = await page(hash='#map=skydock&mode=hp'); g = lambda: pg.evaluate("({ bots: game.roster.filter(r => !r.player && !r.inactive).length, you: !player.dead, roam: game.roam, live: game.live, score: !$('score').classList.contains('hidden') })".replace('game.', 'window.__g().game.').replace('player.dead', 'window.__g().player.dead').replace('$(', 'window.__g().$('))
            await pg.click('#twatch'); await pg.click('[data-wmap=spire]'); await pg.click('#roam'); await pg.wait_for_function("() => !window.__g().game.loading && window.__g().game.state === 'play'", timeout=20000); await pg.wait_for_timeout(400); s, q = await st(pg), await g()
            check(s['state'] == 'play' and s['map'] == 'spire' and s['mode'] == 'tdm' and not s['spec'] and q == {'bots': 0, 'you': True, 'roam': True, 'live': True, 'score': False}, 'roam: straight onto the map, no bots, no score', (s, q)); check(s['hash'] == '#map=skydock&mode=hp', 'roam: the link keeps the next match', s)
            await pg.keyboard.press('p'); await pg.click('#quit'); s = await st(pg); check((s['state'], s['mode'], s['hash']) == ('menu', 'hp', '#map=skydock&mode=hp'), 'roam: one press leaves it, the next match is still the one it was', s)
            await pg.click('#tplay'); await pg.click('#play'); await pg.wait_for_function("() => !window.__g().game.loading && window.__g().game.state === 'play'", timeout=20000); await pg.wait_for_timeout(300); q = await g(); check(q['bots'] == 11 and not q['roam'] and q['score'], 'roam: the match after it has its bots again', q); await pg.context.close()
        async def keys():
            pg = await page(); K = pg.keyboard.press
            await K('ArrowDown'); s = await st(pg); check(s['focus'] == 'play' and s['active'] == 'play', 'keyboard: the first arrow lands on Deploy', s)
            await K('ArrowLeft'); await K('Enter'); s = await st(pg); check(s['state'] == 'loadout' and s['focus'] is not None, 'keyboard: Enter opens the loadout', s)
            await K('ArrowDown'); g0 = await st(pg); await K('ArrowDown'); g = await st(pg); check(g['show'] == g['focus'] and g['focus'] != g0['focus'], 'keyboard: arrows move through the guns and show them', g)
            await K('Enter'); s = await st(pg); check(s['state'] == 'loadout' and s['prim'] == g['focus'], 'keyboard: Enter takes the gun', s); await K('Escape'); s = await st(pg); check(s['state'] == 'menu', 'keyboard: Esc goes back', s)
            await pg.focus('#msettings'); await K('Enter'); await K('ArrowDown'); s = await st(pg); check(s['state'] == 'settings' and s['focus'] == 'ddbtn', 'keyboard: settings starts at the top', s)
            await K('Enter'); await K('ArrowDown'); await K('Enter'); s = await st(pg); check(not s['dd'] and s['diff'] == 'veteran', 'keyboard: pick from a list', s)
            await K('PageDown'); s = await st(pg); check(s['focus'] == 'sens', 'keyboard: Page Down jumps to the next group', s); await K('ArrowRight'); t = await st(pg); check(t['sens'] > s['sens'], 'keyboard: right raises a slider', t); await K('Backspace'); s = await st(pg); check(s['state'] == 'menu', 'keyboard: Backspace goes back', s)
            await pg.focus('#play'); await K('Enter'); await pg.wait_for_timeout(300); await pg.evaluate('window.__live()'); await K('p'); s = await st(pg); check(s['state'] == 'paused', 'keyboard: P pauses', s)
            await K('ArrowRight'); await K('ArrowRight'); s = await st(pg); await K('Enter'); t = await st(pg); check(s['focus'] == 'pload' and t['state'] == 'loadout', 'keyboard: Enter on the pause screen does what is highlighted', (s, t))
            await K('Escape'); s = await st(pg); check(s['state'] == 'paused' and s['rootBack'], 'keyboard: Esc returns to the pause screen', s); await K('p'); s = await st(pg); check(s['state'] == 'play', 'keyboard: P resumes', s)
            await pg.evaluate('window.__die()'); await pg.wait_for_timeout(100); await K('l'); s = await st(pg); check(s['state'] == 'loadout', 'keyboard: L while down', s); await K('l'); s = await st(pg); check(s['state'] == 'play', 'keyboard: L again returns to the match', s)
            await pg.evaluate('window.__end(0)'); await pg.wait_for_timeout(200); await pg.click('#eload'); await pg.evaluate("() => { window.__grab = 0; const f = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function (...a) { window.__grab++; return f.apply(this, a); }; }"); await pg.click('#lback'); await pg.wait_for_timeout(300); free = await pg.evaluate('window.__grab === 0'); check(free, 'and back from there the mouse stays free for the buttons', free)
            await until(pg, '() => window.__boardReady()'); await K('Enter'); await until(pg, '() => !window.__s().over'); s = await st(pg); check(not s['over'], 'keyboard: Enter plays again', s); await pg.evaluate('window.__live()'); await pg.evaluate('window.__end(0)'); await K('m'); s = await st(pg); check(s['state'] == 'menu', 'keyboard: M to the main menu', s); await pg.context.close()
        async def pad():
            pg = await page(); await pg.evaluate('window.__padOn()'); await until(pg, "() => window.__s().focus === 'play'"); T = lambda i: pg.evaluate(f'window.__tap({i})')
            s = await st(pg); check(s['focus'] == 'play', 'controller: starts on Deploy', s); await T(14); await T(1); s = await st(pg); check(s['state'] == 'loadout', 'controller: A opens the loadout', s); await T(13); await T(1); await T(0); s = await st(pg); check(s['state'] == 'menu' and s['focus'] == 'mload', 'controller: B goes back to where you were', s)
            await pg.click('#twatch'); r = await pg.evaluate("(() => { const r = document.querySelector('[data-wmap=dreadnought]').getBoundingClientRect(); return [r.left + 20, r.top + 20]; })()"); await pg.mouse.move(*r, steps=3); await pg.wait_for_timeout(150); bg = "getComputedStyle(document.querySelector('[data-wmap=dreadnought]')).backgroundColor + getComputedStyle(document.querySelector('[data-wmap=tether]')).backgroundColor"; q = (await pg.evaluate(bg)).split('rgb')[1:]; check(q[0] != q[1], 'mouse: the tile under it is shaded', q); ol = "(() => { const e = document.querySelector('.padfocus'); if (!e) return 'none'; const c = getComputedStyle(e), b = getComputedStyle(e, '::before').content; return c.outlineStyle !== 'none' && c.outlineColor !== 'rgba(0, 0, 0, 0)' || !['none', 'normal'].includes(b) ? 'seen' : 'hidden'; })()"; o = await pg.evaluate(ol); check(o != 'seen', 'mouse: no controller outline left on another tile', o); await T(13); await pg.wait_for_timeout(150); o = await pg.evaluate(ol); check(o == 'seen', 'controller: its outline is back at the first press', o); q = (await pg.evaluate(bg)).split('rgb')[1:]; check(q[0] == q[1], 'controller: a resting mouse shades nothing', q); await pg.click('#tplay'); await pg.mouse.move(700, 5); await pg.evaluate("window.__tap(13)")
            seen = set()
            for i in [14, 14, 14, 14, 14, 14, 14, 12, 12, 15, 15, 15, 13, 13, 13]: await T(i); seen.add((await st(pg))['focus'])
            check(len(seen) >= 6, 'controller: the start screen can be walked', seen)
            await T(9); s = await st(pg); check(s['state'] == 'settings', 'controller: + opens the settings, not a match', s); await T(9); s = await st(pg); check(s['state'] == 'menu', 'controller: + again closes them', s)
            await pg.evaluate("document.getElementById('play').click()"); await pg.wait_for_timeout(200); await pg.evaluate('window.__live()'); s = await st(pg); check(s['state'] == 'play', 'controller: into a match', s)
            await T(9); s = await st(pg); check(s['state'] == 'paused' and s['focus'] == 'resume', 'controller: + pauses', s); await T(12); await T(4); await T(4); a1 = await st(pg); await T(5); a2 = await st(pg); check(a1['focus'] != a2['focus'], 'controller: bumpers jump between groups', (a1, a2)); await T(0); s = await st(pg); check(s['state'] == 'play', 'controller: B resumes', s)
            await pg.evaluate('window.__end(0)'); await until(pg, '() => window.__boardReady()'); await T(15); await T(1); s = await st(pg); check(s['state'] == 'loadout', 'controller: loadout after a match', s); await T(0); await T(14); await T(1); await pg.wait_for_timeout(100); s = await st(pg); check(not s['over'] and s['state'] == 'play', 'controller: A plays again', s); await pg.evaluate('window.__live()'); await pg.evaluate('window.__end(0)'); await T(3); s = await st(pg); check(s['state'] == 'menu', 'controller: X to the main menu', s); await pg.context.close()
        async def rail():   # the rail with mouse and controller in turn (Eliot, 2026-12-29), at two window sizes
            for size in ((1280, 720), (1728, 1080)):
                tag = f'{size[0]}x{size[1]}'; pg = await page(size); op = "document.getElementById('rail').classList.contains('open')"; T = lambda i: pg.evaluate(f'window.__tap({i})'); X = 30
                Y = await pg.evaluate("Object.fromEntries([...document.querySelectorAll('#rail .tab')].filter(t => t.offsetParent).map(t => { const r = t.getBoundingClientRect(); return [t.id, (r.top + r.bottom) / 2]; }))")
                await pg.evaluate('window.__padOn()'); await T(12); left = await pg.evaluate('window.__lefts()'); check(not left, f'{tag}: left from every button of every page comes to the rail', left)
                for page_, id in (('maps', '[data-only=spire]'), ('watch', '#spectate'), ('play', '#mload')):   # + opens and closes the settings: back on the same page and button, the rail stays shut
                    for close in (9, 0):
                        await pg.evaluate(f"window.__at('{page_}', '{id}')"); await settle(pg, False, op); await T(9); a1 = (await st(pg))['state']; await T(close); await pg.wait_for_timeout(300); r = await pg.evaluate(f"window.__isAt('{page_}', '{id}')"); check(a1 == 'settings' and r and not await pg.evaluate(op), f'{tag}: + on {page_}, closed with {"+" if close else "B"}: back where you were, the rail stays shut', (a1, r))
                await pg.evaluate("window.__focus('tmaps')"); w = await settle(pg, True, op); check(w, f'{tag}: the highlight opens the rail')
                far = await pg.evaluate('window.__lit()'); check(not far, f'{tag}: the lit row never reaches past the part that is out', far)
                await pg.mouse.move(size[0] - 200, 300, steps=5); w = await settle(pg, False, op); check(not w, f'{tag}: from controller to mouse: it folds up away from it')
                await pg.mouse.move(X, Y['twatch'], steps=6); w = await settle(pg, True, op); await pg.wait_for_timeout(300); check(w and await pg.evaluate(op), f'{tag}: and opens under the mouse with the controller still plugged in')
                await pg.mouse.click(X, Y['twatch']); w = await settle(pg, False, op); await pg.mouse.move(X + 6, Y['twatch'] + 4, steps=4); await pg.wait_for_timeout(300); check(not w and not await pg.evaluate(op), f'{tag}: a click on a tab folds it up, and it stays so')
                await pg.mouse.move(size[0] - 200, 300, steps=5); await pg.mouse.move(X, Y['twatch'], steps=5); w = await settle(pg, True, op); check(w, f'{tag}: coming back opens it again'); await pg.context.close()
        async def shots(size):   # every screen: looks, and nothing outside the window
            tag = f'{size[0]}x{size[1]}'; pg = await page(size, '#map=skydock&mode=tdm')
            async def shot(n):
                await pg.wait_for_timeout(350); o = await pg.evaluate('window.__over()'); leak = await pg.evaluate("document.querySelector('#score .bar').getBoundingClientRect().height"); check(leak < 8, f'{tag} {n}: menu styles stay out of the HUD', leak); check(not o, f'{tag} {n}: nothing cut off', o)
                if a.shots: await pg.screenshot(path=os.path.join(os.path.abspath(a.shots), f'{n}_{tag}.png'))
            await shot('home'); await pg.hover('#tmaps'); w = await settle(pg, 6, "[...document.querySelectorAll('#rail .tab span')].filter(e => e.offsetParent && +getComputedStyle(e).opacity > 0.98).length"); check(w == 6, f'{tag}: pointing at the rail shows the names', w); await shot('rail')
            box = await pg.evaluate("railTabs_()"); X = box[0][0] + 30; op = "document.getElementById('rail').classList.contains('open')"; low = box[-1][3]; lost = 0
            for i in range(40): await pg.mouse.move(X + (i * 37) % 170, box[0][1] + 5 + (i * 53) % int(low - box[0][1] - 10)); await pg.wait_for_timeout(25); lost += not await pg.evaluate(op)
            check(not lost, f'{tag}: it stays out while the mouse wanders over it, between the names too', lost)
            for x, y, n in ((X, low + 80, 'below the icons'), (X, box[0][1] - 60, 'above them')): await pg.mouse.move(size[0] - 5, 5); await settle(pg, False, op); await pg.mouse.move(x, y, steps=4); await pg.wait_for_timeout(300); check(not await pg.evaluate(op), f'{tag}: the empty strip {n} does not open it')
            await pg.click('#tmaps'); await pg.mouse.move(size[0] - 5, 5); w = await settle(pg, 0, "[...document.querySelectorAll('#rail .tab span')].filter(e => +getComputedStyle(e).opacity > 0.02).length"); check(w == 0, f'{tag}: and it folds up again', w); await shot('maps'); await pg.click('#twatch'); await shot('watch'); await pg.click('#tplay')
            await pg.click('#mload'); await shot('loadout'); await pg.hover('[data-gun=longbow]'); await shot('loadout_compare'); await pg.hover('[data-gun=sidearm]'); await shot('loadout_pistol'); await pg.click('#lback')
            await pg.click('#msettings'); await shot('settings'); await pg.click('[data-setting=difficulty] + .dd button'); await shot('settings_list'); await pg.keyboard.press('Escape'); await pg.click('#pctrl'); await shot('controls'); await pg.click('#quit')
            await pg.click('#play'); await pg.wait_for_timeout(300); await pg.evaluate('window.__live()'); await pg.wait_for_timeout(600); await pg.keyboard.press('p'); await pg.keyboard.press('ArrowDown'); await shot('pause'); await pg.keyboard.press('p'); await pg.evaluate('window.__die()'); await shot('down'); await pg.evaluate('window.__end(0)'); await shot('end')
            await pg.click('#emenu'); await pg.evaluate('window.__padOn()'); await pg.evaluate('window.__tap(12)'); await pg.click('#msettings'); await pg.evaluate('window.__tap(13)'); await shot('pad_settings'); await pg.click('#pctrl'); await pg.evaluate('window.__tap(13)'); await shot('pad_controls'); await pg.context.close()
        parts = [mouse, press, retina, centred, keys, pad, lambda: shots((1280, 720)), lambda: shots((1728, 1117)), rail, roam]; r = await few(*[parts[i - 1]() for i in (map(int, a.only.split(',')) if a.only else range(1, 11))], return_exceptions=True)
        for e in r: isinstance(e, BaseException) and check(False, f'{type(e).__name__}: {str(e)[:400]}')
        await b.close()
    srv.terminate(); print('MENUS TEST: ' + ('ALL PASS' if not bad else f'{len(bad)} FAILED')); return bool(bad)
sys.exit(asyncio.run(main()))

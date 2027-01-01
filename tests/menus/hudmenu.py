"""Eliot's list of 2027-01-01 (menus, HUD, Spectate): texts under the crosshair each have their own place; menu sounds are heard in the settings and the pause menu; − (Select) is full screen; the lit row of the rail stays
in one piece when the window changes; "Select all" for the maps; the game waits in the staging area and a map is only built behind its loading screen; a watched bot's bolt, pump and gun change are heard; nobody comes back facing a wall."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402
import asyncio, time
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOOK = r'''
window.__e = c => eval(c);
{ const B = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })); window.__padOn = () => { PAD.usingPad = true; navigator.getGamepads = () => [{ id: 'Pro Controller 057e', index: 0, connected: true, mapping: 'standard', buttons: B, axes: [0, 0, 0, 0] }]; };
  window.__tap = i => { B[i] = { pressed: true, value: 1 }; pollPad(1 / 60); B[i] = { pressed: false, value: 0 }; pollPad(1 / 60); }; }
/* every line that can stand under the crosshair, all at once, measured by its letters */
window.__rows = () => { const fill = { prompt: 'RELOAD', medal: 'DOUBLE KILL', gain: '+1234 POWER' }, R = {}; for (const id of ['reload', 'prompt', 'medal', 'gain', 'killpop', 'use']) { const e = $(id); e.classList.remove('hidden'); e.style.opacity = 1; e.style.display = 'block'; if (fill[id]) e.textContent = fill[id]; }
  $('prompt').style.top = ''; $('killpop').querySelectorAll('*').forEach(e => { if (!e.children.length && !e.textContent) e.textContent = 'KRAIT +100'; });
  for (const id of ['prompt', 'medal', 'gain', 'killpop', 'use', 'reload']) { const q = document.createRange(); q.selectNodeContents($(id)); const r = id === 'reload' ? $(id).getBoundingClientRect() : q.getBoundingClientRect(); R[id] = [r.left, r.top, r.right, r.bottom]; }
  const bad = [], ids = Object.keys(R); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const [a, b] = [R[ids[i]], R[ids[j]]]; if ([ids[i], ids[j]].sort().join() === 'prompt,reload') continue; if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1) bad.push(ids[i] + '/' + ids[j]); } return { bad, R, h: innerHeight }; };
window.__watch = () => { const heard = [], P = play2D; play2D = (k, ...a) => { heard.push(k); return P(k, ...a); }; const t = specTarget(), out = {}; for (const id of ['longbow', 'scatter']) { if (!WEAPONS[id]) { out[id] = 'no such gun'; continue; } t.dead = false; t.health = 1e6; t.reloading = false; t.cur = 0; t.weapons[0] = botGun(id); t.ammo[0] = { mag: 5, reserve: 50 }; for (let i = 0; i < 90; i++) { driveSpecVM(t, 1 / 60); gameTime += 1 / 60; }
    heard.length = 0; t.lastFire = gameTime; t.shotN = (t.shotN || 0) + 1; for (let i = 0; i < 120; i++) { driveSpecVM(t, 1 / 60); gameTime += 1 / 60; } out[id] = [...heard]; }
  heard.length = 0; t.cur = 1; for (let i = 0; i < 60; i++) { driveSpecVM(t, 1 / 60); gameTime += 1 / 60; } out.swap = heard.filter(k => k === 'swap').length; play2D = P; return out; };
window.__face = id => { settings.mode = 'tdm'; if (id !== MAP_ID) switchMap(id); game.roster.length ? game.reset() : game.setup(); let bad = 0; const N = 150; for (let i = 0; i < N; i++) { for (const r of game.roster) { const c = SPAWN_CANDIDATES[Math.floor(Math.random() * SPAWN_CANDIDATES.length)]; r.ent.pos.copy(c.p); r.ent.dead = false; r.ent.yaw = Math.random() * 6.28; } const r = game.roster[0]; r.ent.dead = true; const { p, yaw } = chooseRespawn(r), y = yaw ?? spawnFacing(p, r.ent.clan), o = V3(p.x, MAP.floorAt(p.x, p.z) + 1.6, p.z); let near = 0; for (let a = -0.35; a < 0.36; a += 0.07) if (rayWorld(o, dirFrom(y + a, 0), 30) < 4) near++; if (near >= 8) bad++; } return [bad, N]; };
'''
async def main():
    open(os.path.join(HERE, PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t, got='': out.append(('PASS ' if ok else 'FAIL ') + t + ('' if ok else f'  got {got}'))
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def page(size=(1280, 720), hash='#map=skydock&mode=tdm', start='', **k):
            c = await b.new_context(viewport={'width': size[0], 'height': size[1]}, **k); pg = await c.new_page(); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}{start}{hash}'); await ready(pg); return pg
        async def menus():
            pg = await page(); ev = lambda c: pg.evaluate('c => __e(c)', c); await ev('__padOn()')
            # full screen from the controller, in the menu, settings and pause menu; not in the loadout's place of a match
            await ev('window.__fs = 0; toggleFullscreen = () => { __fs++; }'); await ev('__tap(8)'); a = await ev('__fs'); await ev("$('msettings').click()"); await ev('__tap(8)'); c = await ev('__fs'); must((a, c) == (1, 2), '− is full screen in the menu and in the settings', (a, c))
            # the menus' sounds, really audible: measured behind the last mixer
            await ev('initAudio(); audio.ctx.resume()'); r = await ev("(async () => { const an = audio.ctx.createAnalyser(); an.fftSize = 2048; audio.master.connect(an); const d = new Float32Array(2048); const peak = async f => { await new Promise(r => setTimeout(r, 400)); f(); let m = 0; for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 10)); an.getFloatTimeDomainData(d); for (const x of d) m = Math.max(m, Math.abs(x)); } return m; }; if (audio.songs) audio.songs.gain.value = 0; setMusic(false); await new Promise(r => setTimeout(r, 1500)); const still = await peak(() => {}), on = await peak(() => uiBlip('move')); return [game.state, still, on, audio.quiet.gain.value]; })()")
            must(r[0] == 'settings' and r[2] > 0.002 and r[2] > r[1] * 3, 'moving through the settings is heard', r); 
            try: await pg.wait_for_function("() => { __e('updateAudio(1 / 60)'); return __e('audio.quiet.gain.value') < 0.05; }", timeout=10000); q = True   # this page has no picture loop of its own
            except Exception: q = await ev('[audio.quiet.gain.value, audio.ctx.state, game.state]')
            must(q is True, 'while the game itself stays silent there', q)
            await ev("$('quit').click()")
            # the lit row of the rail after the window grew and shrank (full screen on and off)
            await ev("setNavFocus($('tmaps'))"); gap = "(() => { const b = document.querySelector('#rail .rwide b').getBoundingClientRect(), q = $('tmaps').getBoundingClientRect(); return Math.abs(b.top - q.top - 4) + Math.abs(b.height - q.height + 8); })()"; gs = []
            for s in ((1728, 1117), (1280, 720), (1728, 1000)): await pg.set_viewport_size({'width': s[0], 'height': s[1]}); await pg.wait_for_timeout(700); gs.append(round(await ev(gap), 1))
            must(max(gs) < 3, 'the lit row stays in one piece when the window changes', gs)
            # every map back in
            await ev("menuPage('maps'); $('mmaps').querySelector('[data-only=zenith]').click()"); n1 = await ev('rotaMaps().length'); n2 = await ev("(() => { pollPad(1 / 60); setNavFocus($('mall')); __tap(1); return [rotaMaps().length, Object.keys(MAPS).length, $('mall').textContent]; })()"); must(n1 == 1 and n2[0] == n2[1] and n2[2] == 'All on', 'Select all puts every map back in, with the controller too', (n1, n2)); await pg.context.close()
        async def card():   # as the real game starts: in the staging area, no map built
            pg = await page(start='?bay'); ev = lambda c: pg.evaluate('c => __e(c)', c); 
            S = "({ on: $('nextmap').classList.contains('on'), txt: $('nextmap').innerText, pic: !!document.querySelector('#nmpic img')?.naturalWidth, map: MAP_ID, next: settings.map, link: location.hash, load: !!game.loading, state: game.state, roam: !!game.roam, spec: !!game.spectate })"
            ready_ = lambda: pg.wait_for_function("() => !__e('game.loading')", timeout=20000)
            a = await ev(S); must(a['map'] == 'bay' and a['next'] == 'skydock' and not a['on'], 'the game starts in the staging area, with no map built', a); must(await ev("!MAPS.bay && !document.querySelector('[data-only=bay],[data-wmap=bay]')"), 'which is no map to pick')
            await ev("menuPage('maps')"); await pg.click('#mmaps [data-only=zenith]'); await pg.wait_for_timeout(150); a = await ev(S); must((a['map'], a['next'], a['on'], a['link']) == ('bay', 'zenith', False, '#map=zenith&mode=tdm'), 'picking a map is instant: nothing is built, the link knows it', a)
            await ev("window.__heard = [], (() => { const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { const k = Object.keys(audio.smp).find(k => audio.smp[k].includes(this.buffer)); if (game.loading && k) __heard.push(k); /* the menu music's own swell doesn't count */ return f.apply(this, a); }; })()"); t0 = time.time()
            await ev("menuPage('play')"); m0 = await ev('music.on'); await pg.click('#play'); await pg.wait_for_timeout(300); a = await ev(S); await pg.keyboard.press('Escape'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900); m1 = await ev('[music.on, music.bus.out.gain.value, !!game.loading]'); must(m0 and not m1[0] and m1[1] < 0.02 and m1[2], "the menu's music ends as the loading screen comes up, and a key press doesn't bring it back", [m0, m1]); must(a['on'] and a['load'] and a['map'] == 'bay' and a['pic'] and 'Zenith' in a['txt'] and 'Team Deathmatch' in a['txt'], 'Deploy: the loading screen, with picture, map and mode, before the page is busy', a)
            moving = await ev("['#nmpic'].map(q => { const a = document.querySelector(q).getAnimations(); return [a.length, !!a[0] && a[0].effect.getKeyframes().every(k => Object.keys(k).every(q => ['transform', 'offset', 'easing', 'composite', 'computedOffset'].includes(q)))]; })"); must(moving == [[1, True]], 'the picture moves, by transform alone, so it goes on while the page is busy', moving)
            await ready_(); t0 = time.time() - t0; await pg.wait_for_timeout(600); a = await ev(S); must((a['map'], a['state'], a['on'], a['roam'], a['spec']) == ('zenith', 'play', False, False, False), 'then the match, on that map', a); q = await ev("[Object.keys(audio.smp).length, Object.keys(SFX_DATA).length, amb.map, !!amb.buf, !AMB_MAPS.zenith]"); must(q[0] == q[1] and q[2] == 'zenith' and (q[3] or q[4]), 'its sounds were loaded behind that screen: guns, steps, hits and the background', q)
            must(4.9 <= t0 < 9, 'the loading screen stays 5 s at least', t0); await ev('LOAD_MIN = 1500')   # the others needn't take as long
            await ev('toMenu()'); await pg.wait_for_timeout(100); a = await ev("[...document.querySelectorAll('#nextmap>*')].some(e => e.offsetParent || e.getClientRects().length)"); must(not a, 'going back shows no loading screen, only a short fade through black'); must(await ev("game.state !== 'menu' && $('menu').classList.contains('hidden')"), 'the match itself fades to black first, the menu comes up behind it'); await ready_(); await pg.wait_for_timeout(600); a = await ev(S); must((a['map'], a['next'], a['state'], a['on']) == ('bay', 'zenith', 'menu', False), 'leaving it: back in the staging area', a)
            await ev("menuPage('watch')"); await pg.click('[data-wmap=spire]'); await pg.click('#roam'); await ready_(); a = await ev(S); must((a['map'], a['next'], a['state'], a['roam']) == ('spire', 'zenith', 'play', True), 'Roam loads its own map and leaves the next match alone', a); await ev('toMenu()'); await pg.wait_for_timeout(100); await ready_(); a = await ev(S); must((a['map'], a['next'], a['roam'], a['link']) == ('bay', 'zenith', False, '#map=zenith&mode=tdm'), 'and so does coming back', a)
            await ev("goMap('spire'); goMap('tether', () => { window.__then = MAP_ID; })"); await pg.wait_for_function('() => window.__then', timeout=20000); t = await ev('[window.__then, MAP_ID]'); must(t == ['tether', 'tether'], 'asked for twice: the last one counts', t)
            # a second time: the sounds are unpacked by now, so one that goes off is really heard
            await ev("goMap('zenith')"); await ready_(); h = await ev('__heard'); must(h == [], 'nothing goes off behind the loading screen', h)
            pics = await ev("Promise.all(Object.keys(MAPS).map(async m => [m, await mapPicture(m).ok]))"); must(len(pics) == 9 and all(k for _, k in pics), 'every map has its picture', pics)
            t = await ev("(async () => { MAPS.nopic = MAPS.spire; const t0 = performance.now(); await mapCard('', 'nopic', '', 'tdm'); delete MAPS.nopic; $('nextmap').classList.remove('on'); return performance.now() - t0; })()"); must(t < 2500, 'a picture that is missing holds nobody up', t)
            await ev('toMenu()'); await pg.wait_for_timeout(100); await ready_(); await ev("menuPage('watch')"); await pg.click('[data-wmap=spire]'); await pg.click('#spectate'); await ready_(); s = await ev('[MAP_ID, game.state, game.spectate]'); must(s == ['spire', 'play', True], 'Spectate starts after its loading screen', s)
            for other in (False, True):
                q = await ev("(async o => { LOAD_MIN = 3000; game.spectate = false; game.phase = 'live'; game.finish(true, 0); const at = MAP_ID, t0 = performance.now(), on = []; const p = nextMatch({ map: o ? 'tether' : at, mode: 'hp' }); await p; const t = performance.now() - t0; return [MAP_ID === (o ? 'tether' : at), game.mode, game.over, game.phase, Math.round(t)]; })(%s)" % str(other).lower()); must(q[:4] == [True, 'hp', False, 'intro'] and q[4] >= 2950, f"the next match on {'another' if other else 'the same'} map: the loading screen stays its full time", q)
            await ev('LOAD_MIN = 1500')
            await ev("game.phase = 'countdown', game.phaseT = 1, game.again = false, game.updatePhase(0.1)"); c0 = await ev("$('countsub').style.opacity + $('count').textContent"); await ev('game.reset()'); c1 = await ev("[getComputedStyle($('countsub')).opacity, $('count').textContent]"); must(c0.startswith('1') and len(c0) > 1 and c1 == ['0', ''], 'a match left in its countdown leaves nothing of it on the next intro', [c0, c1])
            await ev("intro.end(); game.phase = 'live'"); w = await ev('__watch()'); must(len(w['longbow']) > 0 and len(w['scatter']) > 0, "watching: the bolt and the pump are heard after a shot", w); must(w['swap'] == 1, 'and so is changing guns, once', w); await pg.context.close()
            # the bare address draws from what is ticked; one that names a match starts with that, also on a reload
            pg = await page(start='?bay'); ev = lambda c: pg.evaluate('c => __e(c)', c); await ev("settings.mapsOff = Object.keys(MAPS).filter(m => !['eden', 'spire', 'zenith'].includes(m)), settings.modesOn = ['hp', 'gun'], saveSettings(), saveLink()"); got = []
            for _ in range(3): await pg.goto('about:blank'); await pg.goto(f'http://localhost:{PORT}/{PAGE}?bay'); await ready(pg); got.append(tuple(await ev('[settings.map, settings.mode, location.hash]')))
            must(all(m in ('eden', 'spire', 'zenith') and d in ('hp', 'gun') and h == f'#map={m}&mode={d}' for m, d, h in got) and all(x[0] != y[0] for x, y in zip(got, got[1:])), 'the bare address draws another match from the ticked maps and modes', got)
            await pg.reload(); await ready(pg); q = tuple(await ev('[settings.map, settings.mode, location.hash]')); must(q == got[-1], 'a reload keeps the match in the address', [got[-1], q])
            await pg.goto('about:blank'); await pg.goto(f'http://localhost:{PORT}/{PAGE}?bay#map=foundry&mode=dom'); await ready(pg); q = await ev('[settings.map, settings.mode]'); must(q == ['foundry', 'dom'], 'an address that names a match starts with it, ticked or not', q); await pg.context.close()
        async def rows():
            for size, k in (((1280, 720), {}), ((1728, 1117), {}), ((1000, 560), {}), ((844, 390), dict(is_mobile=True, has_touch=True))):
                pg = await page(size, **k); ev = lambda c: pg.evaluate('c => __e(c)', c); await ev("$('play').click(); intro.end(); game.phase = 'live'; hud.update = () => {}"); await pg.wait_for_timeout(200); r = await ev('__rows()'); must(not r['bad'], f'{size[0]}x{size[1]}: no text under the crosshair covers another', r); must(all(q[3] < r['h'] for q in r['R'].values()), f'{size[0]}x{size[1]}: and all of it is on the screen', r); await pg.context.close()
        async def face():
            pg = await page(); maps = await pg.evaluate("__e('Object.keys(MAPS)')")
            for m in maps: q = await pg.evaluate('m => __face(m)', m); must(q[0] == 0, f'{m}: nobody comes back facing a wall', q)
            await pg.context.close()
        parts = dict(menus=menus, card=card, rows=rows, face=face); pick = [a for a in sys.argv[1:] if a in parts] or list(parts); lane = asyncio.Semaphore(2)
        async def run(k):
            async with lane:
                try: await parts[k]()
                except Exception as e: out.append(f'FAIL {k}: {type(e).__name__} {str(e)[:300]}')
        await asyncio.gather(*[run(k) for k in pick]); await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(o.startswith('FAIL') for o in out); print('HUDMENU: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

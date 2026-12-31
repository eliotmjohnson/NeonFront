"""The rotation, the vote after a match and the lobby (06w_menu.js): no map twice until all chosen ones were played, no mode twice running, what is switched off never comes up; the bots' votes come at uneven
moments and differ from bot to bot; you can win and lose a vote; the match with the most votes is the one that comes; the lobby you saw is the lobby you get; Spectate leaves all of it alone."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ /* two more modes that exist only here, so that the rules have something to choose from */
  for (const id of ['xa', 'xb']) if (!MODES[id]) addMode(id, { name: id, title: id, goal: id, how: [id], icon: '' });
  window.__e = c => eval(c); const step = () => game.update(0.016); window.game_step = step;
  window.__end = () => { intro.end(); game.phase = 'live'; game.finish(false, 0); step(); };
  window.__late = () => { gameTime = game.boardT + 12.1; step(); };
  window.__only = (maps, modes) => { settings.mapsOff = Object.keys(MAPS).filter(m => !maps.includes(m)); settings.modesOn = modes; };
  window.__s = () => ({ map: MAP_ID, mode: game.mode, set: settings.map + ' ' + settings.mode, opts: (game.vote?.opts || []).map(o => o.map + ' ' + o.mode), next: game.next && game.next.map + ' ' + game.next.mode, note: $('enext').textContent, over: game.over, moving: !!game.moving, state: game.state, phase: game.phase, spec: game.spectate, card: $('nextmap').classList.contains('on'), title: $('nextmap').innerText, full: MAPS[MAP_ID].name, light: !!envShot && scene.environment === envShot.texture, bots: game.roster.filter(r => !r.inactive).length, cards: document.querySelectorAll('#vote:not(.hidden) .vopt').length });
  /* 300 matches of nothing but the drawing */
  window.__rota = (maps, modes) => { __only(maps, modes); ROTA.done.clear(); ROTA.modes = []; let m = { map: maps[0], mode: modes[0] }, bad = { map: 0, mode: 0, off: 0, twin: 0, few: 0 }, seen = new Set(), used = {};
    for (let i = 0; i < 300; i++) { rotaPlayed(m); seen.add(m.map); used[m.mode] = (used[m.mode] || 0) + 1; if (seen.size === maps.length) { seen.clear(); seen.add(m.map); } const L = rotaAfter(m);
      if (!L.length) bad.few++; if (new Set(L.map(o => o.map + o.mode)).size !== L.length) bad.twin++;
      for (const o of L) { if (maps.length > 1 && seen.has(o.map)) bad.map++; if (modes.length > 1 && o.mode === m.mode) bad.mode++; if (!maps.includes(o.map) || !modes.includes(o.mode)) bad.off++; } m = L[dice(L.length)]; }
    const n = Object.values(used); return { bad, even: Math.min(...n) / Math.max(...n), modes: n.length }; };
  /* many votes of the same lobby, only the bots */
  window.__votes = n => { __only(Object.keys(MAPS), ['tdm', 'hp', 'xa', 'xb']); const out = { cast: 0, gaps: [], first: [], last: [], changed: 0, close: 0, tot: 0, win: {}, same: 0, split: 0, who: {} };
    for (let i = 0; i < n; i++) { game.mode = 'tdm'; game.next = null; ROTA.done.clear(); ROTA.then = []; const V = startVote(), T = V.plan.map(p => p.t), who = new Set(V.plan.map(p => p.r.name)); out.cast += who.size; out.tot += game.roster.filter(r => !r.player && !r.inactive).length; out.changed += T.length - who.size; out.first.push(T[0]); out.last.push(T[T.length - 1]); for (let k = 1; k < T.length; k++) { out.gaps.push(T[k] - T[k - 1]); if (T[k] - T[k - 1] < 0.08) out.close++; } voteTick(V, 99); const c = voteCount(V); if (Math.max(...c) === who.size) out.same++; else out.split++; }
    /* the same bot asked the same question many times */
    const r = game.roster.filter(r => !r.player && !r.inactive), a = { map: 'undercity', mode: 'hp' }, b = { map: 'tether', mode: 'tdm' }; out.likes = r.map(q => voteLiking(q, a) > voteLiking(q, b)); const g = out.gaps, m = g.reduce((x, y) => x + y) / g.length; out.gap = m; out.spread = Math.sqrt(g.reduce((x, y) => x + (y - m) ** 2, 0) / g.length) / m; out.longest = Math.max(...out.last); delete out.gaps; out.first = out.first.reduce((x, y) => x + y) / n; out.last = out.last.reduce((x, y) => x + y) / n; return out; };
  /* a vote of yours that decides, one that doesn't, and a tie */
  window.__count = () => { const V = { opts: [{ map: 'spire', mode: 'hp' }, { map: 'zenith', mode: 'hp' }, { map: 'tether', mode: 'hp' }], by: new Map([[1, 0], [2, 0], [3, 1], [4, 1]]), mine: 1, plan: [], done: null }; const won = voteResult(V).map; V.done = null; V.mine = 2; const lost = new Set(); for (let i = 0; i < 60; i++) { V.done = null; lost.add(voteResult(V).map); } return { won, lost: [...lost].sort().join() }; };
  window.__lobby = () => { const L = ROTA.lobby, want = L.R.map(r => [r.name, r.team, r.player ? 0 : r.ent.P.rank, r.ent?.P?.style, r.ent?.P?.gun].join()).sort(); const keep = window.__teamDraw; window.__teamDraw = null; $('play').click(); const have = game.roster.filter(r => !r.inactive).map(r => [r.name, r.team, r.player ? 0 : r.ent.P.rank, r.player ? undefined : r.ent.P.style, r.player ? undefined : r.ent.P.gun].join()).sort(); const ok = want.join(';') === have.join(';'); toMenu(); const other = ROTA.lobby !== L; window.__teamDraw = keep; return { ok, other, n: have.length, want: want[1], have: have[1] }; };
  window.__lvl = async () => { menuPage('play'); document.querySelector('[data-level=master]').click(); const a = ROTA.lobby.R.filter(r => !r.player).reduce((s, r) => s + r.ent.P.rank, 0) / 11; document.querySelector('[data-level=recruit]').click(); const b = ROTA.lobby.R.filter(r => !r.player).reduce((s, r) => s + r.ent.P.rank, 0) / 11; document.querySelector('[data-level=regular]').click(); return [a, b]; };
}
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS); pg = await b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=spire&mode=hp'); await ready(pg); s = lambda: pg.evaluate('__s()'); ev = pg.evaluate
        first = await ev("[...document.querySelectorAll('#mmodes .modebtn.on')].map(b => b.dataset.mode).join()"); must(set(first.split(',')) <= {'tdm', 'hp', 'dom'} and 'tdm' in first and 'hp' in first, f'only the classics are on to begin with ({first})'); must(await ev("document.querySelectorAll('#mmaps .mapbtn:not(.on)').length") == 0, 'and every map')
        for maps, modes in ((['skydock', 'spire', 'zenith', 'asteroid', 'dreadnought', 'tether', 'undercity', 'foundry'], ['tdm', 'hp', 'xa', 'xb']), (['skydock', 'spire', 'zenith'], ['tdm', 'hp']), (['skydock', 'spire'], ['tdm']), (['tether'], ['tdm', 'hp', 'xa']), (['foundry'], ['hp'])):
            r = await ev('([a, b]) => __rota(a, b)', [maps, modes]); must(not any(r['bad'].values()) and r['modes'] == len(modes) and r['even'] > 0.5, f"{len(maps)} maps, {len(modes)} modes, 300 matches: every rule kept, modes evenly ({r['bad']}, {r['even']:.2f})")
        r = await ev('__lobby()'); must(r['ok'] and r['n'] == 12 and r['other'], f"the lobby in the menu is the one you play in, and the next one is new ({r})"); a = await ev('__lvl()'); must(a[0] > 0.75 and a[1] < 0.3, f'bot skill draws the lobby again (average {a[0]:.2f}, {a[1]:.2f})')
        await ev("document.getElementById('play').click()"); v = await ev('__votes(300)')
        must(0.75 < v['cast'] / v['tot'] < 0.96, f"some bots never vote ({v['cast'] / v['tot']:.0%} do)"); must(0.02 < v['changed'] / v['cast'] < 0.25, f"a few change their mind ({v['changed'] / v['cast']:.0%})"); must(v['close'] == 0 and v['spread'] > 0.7 and v['longest'] < 12 and v['last'] - v['first'] > 3, f"votes come one by one at uneven moments (first after {v['first']:.1f} s, last {v['last']:.1f} s, a gap of {v['gap']:.2f} s varies by {v['spread']:.0%})")
        must(v['same'] < 15 and True in v['likes'] and False in v['likes'], f"bots differ in what they like ({v['same']} of 300 votes were unanimous)"); c = await ev('__count()'); must(c['won'] == 'zenith' and c['lost'] == 'spire,zenith', f"your vote can decide, you can be outvoted, a tie is drawn ({c})")
        await ev('c => __e(c)', "toMenu(); __only(['skydock', 'spire', 'zenith', 'tether'], ['tdm', 'hp']); setNext({ map: 'spire', mode: 'hp' }); document.getElementById('play').click()"); await ev('__end()'); a = await s()
        must(a['cards'] == 3 and len(set(a['opts'])) == 3 and not any('spire' in o or ' hp' in o for o in a['opts']) and 'Voting ends in 12' in a['note'], f"the end screen offers three other matches ({a['opts']}, {a['note']})"); await pg.screenshot(path='rotation_end.png')
        await pg.keyboard.press('2'); must(await ev('game_step(), document.querySelectorAll(".vopt")[1].classList.contains("on")'), 'key 2 votes for the second')
        await ev("document.getElementById('again').click()"); a = await s(); must(a['map'] == 'spire' and a['mode'] == 'hp' and not a['over'], 'Play again: same map and mode')
        await ev('__end()'); await pg.keyboard.press('Enter'); await ev('game_step()'); a = await s(); must(a['map'] == 'spire' and not a['over'], 'Enter: the same')
        for n in range(2):
            await ev('__end()'); a = await s(); await ev('__late()'); m = await s(); must(m['moving'] and m['card'] and m['next'] in a['opts'], f"voting over: the card covers the change ({m['next']})")
            await pg.wait_for_function('!__s().moving', timeout=60000); await pg.wait_for_timeout(700); e = await s()
            must(f"{e['map']} {e['mode']}" == m['next'] == e['set'] and e['full'] in m['title'], f"the match with the most votes comes ({a['map']} {a['mode']} -> {e['map']} {e['mode']})"); must(not e['over'] and e['state'] == 'play' and e['phase'] == 'intro' and not e['card'] and e['bots'] == 12, 'it starts with its intro and everyone in place'); must(e['light'], 'and the floor mirrors that map itself, not the stand-in surroundings (far too bright, 2026-12-29)')
        await ev('__end()'); a = await s(); await ev('__late()'); await ev("document.getElementById('emenu').click()"); await pg.wait_for_timeout(1200); e = await s(); must(e['state'] == 'menu' and not e['card'] and not e['moving'] and e['set'] in a['opts'], f"Main menu during the card: no match starts, the menu shows the next one ({e['set']})")
        await ev('c => __e(c)', "menuPage('watch'); document.querySelector('[data-wmap=tether]').click(); document.querySelector('[data-wmode=tdm]').click(); document.querySelector('[data-wlevel=master]').click()"); q = await s(); await ev("document.getElementById('spectate').click()"); w = await s()
        must(w['map'] == 'tether' and w['mode'] == 'tdm' and w['spec'] and w['set'] == q['set'], f"Spectate plays its own pick ({w['map']} {w['mode']}), the next match stays {q['set']}"); await ev('__end()'); a = await s(); must(a['cards'] == 0 and 'same again' in a['note'], f"no vote there ({a['note']})")
        await ev("document.getElementById('emenu').click()"); e = await s(); must(e['map'] == q['set'].split()[0] and e['set'] == q['set'] and not e['spec'], 'back in the menu everything is as it was')
        r = await ev('c => __e(c)', "(() => { menuPage('maps'); document.querySelector('#mmaps [data-only=zenith]').click(); document.querySelector('#mmodes [data-only=hp]').click(); const a = __s().set; document.querySelector('#mmaps [data-map=zenith]').click(); const n = document.getElementById('mnote').textContent; document.querySelector('#mmaps [data-map=spire]').click(); document.querySelector('#mmaps [data-map=zenith]').click(); return [a, n, __s().set, settings.mapsOff.length, JSON.parse(localStorage.getItem('neonfront.settings')).modesOn.join()]; })()")
        must(r[0] == 'zenith hp', f'"Only this" twice sets one exact match ({r[0]})'); must('stays on' in r[1], f'the last one can not be switched off ({r[1]})'); must(r[2] == 'spire hp' and r[3] == len(MAPS) - 1 and r[4] == 'hp', f'switching the next match\'s map off draws another; choices are kept ({r[2:]})')
        await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('ROTATION: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

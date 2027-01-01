"""Small slips found in the review of 2026-12-25, each played through the real game loop: resuming, scrolling, the Judge, Enter, leaving a match, low floors, slow screens."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, few  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ let ts = performance.now(), drew = false; const raf = window.requestAnimationFrame.bind(window), draw = composer.render.bind(composer); window.requestAnimationFrame = f => f === frame ? 0 : raf(f);
  const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t), run = (n, ms = 1000 / 60) => { for (let i = 0; i < n; i++) frame(ts += ms); };
  const key = c => { for (const k of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(k, { code: c, bubbles: true })); }, live = () => { document.getElementById('play').click(); intro.end(); game.phase = 'live'; run(10); };
  const wheel = (at, y, x = 0) => { const e = new WheelEvent('wheel', { deltaY: y, deltaX: x }); Object.defineProperty(e, 'timeStamp', { value: at }); window.dispatchEvent(e); };
  const rings = () => { let n = 0; scene.traverse(o => { if (o.geometry?.type === 'RingGeometry' && o.geometry.parameters.outerRadius === 15) n++; }); return n; };
  /* a screen with a beat of `beat` ms and a graphics chip that needs `cost(scale)` ms a picture */
  const screen = (beat, cost, secs) => { const now = performance.now; let t = now.call(performance), end = t + secs * 1000; performance.now = () => t; ts = t; player.health = 100;
    while (t < end) { drew = false; frame(t); const need = drew ? cost(perf.scale) : 0; t += Math.max(1, Math.ceil(need / beat - 0.01)) * beat; player.health = 100; player.dead = false; } delete performance.now; ts = t; return +perf.scale.toFixed(2); };
  const fresh = q => { settings.quality = q; perf.scale = perf.ceiling = 1; perf.slow = perf.fast = perf.frames = perf.time = perf.cooldownUntil = perf.lastDrop = perf.beats = perf.quick = perf.want = 0; perf.worst.length = 0; if ('hz' in perf) { perf.hz = Infinity; perf.checked = -1e9; perf.probe = null; } resize(); };
  window.__go = () => {
    live(); run(60); pause(); run(120); enterPlay(); let top = 0, g = gameTime; for (let i = 0; i < 60; i++) { const a = gameTime; run(1); top = Math.max(top, gameTime - a); } must(top < 0.02 && Math.abs(gameTime - g - 1) < 0.05, `resuming runs at normal speed (longest step ${(top * 1000).toFixed(1)} ms, ${(gameTime - g).toFixed(2)} s in a second)`);
    let n = 0, t = 1e6; const flick = (y, x) => { n = 0; for (let i = 0; i < 40; i++) { const c = player.cur; wheel(t += 16.7, y, x); run(1); n += player.cur !== c; } return n; };
    must(flick(30) === 1, `one flick on a trackpad is one swap (${n})`); t += 400; must(flick(-30) === 1, `and the next flick another (${n})`); t += 400; must(flick(0, 30) === 0, `sideways is none (${n})`); t += 400; const c0 = player.cur; wheel(t, 100); run(1); must(player.cur !== c0, 'one click of a mouse wheel swaps');
    for (const how of ['pause', 'mouse lost']) { settings.pistol = 'judge'; live(); player.health = 1e6; /* else a bot kills you before you can fire, about 1 time in 40 */ run(60); player.switchTo(player.weapons.findIndex(w => w.id === 'judge')); run(90); const m = player.mag.mag, hold = () => window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); hold(); run(50); const was = player.chargeT >= 0;
      if (how === 'pause') { pause(); run(30); enterPlay(); } else { document.exitPointerLock(); document.dispatchEvent(new Event('pointerlockchange')); } run(5); must(was && player.mag.mag === m, `Judge, ${how} while charging: no shot (${m} -> ${player.mag.mag})`); hold(); run(50); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); run(3); must(player.mag.mag === m - 2, `then it charges and fires as usual (${player.mag.mag})`); }
    live(); game.finish(false, 0); run(90); key('KeyL'); run(5); key('Enter'); run(3); must(game.over && game.state === 'play', 'Enter closes the loadout and leaves the final score up'); key('Enter'); run(2); must(!game.over, 'the next Enter starts a new match');
    game.phase = 'intro'; run(60); pause(); run(5); key('Enter'); run(3); must(game.state === 'play' && game.skipT < 0, 'Enter ends the pause without skipping the intro'); run(5); key('Enter'); run(2); must(game.skipT >= 0, 'the next one skips it');
    live(); STRIKES.push(new OrbitalStrike(player, atFloor(0, 0, 0))); run(60); must(rings() === 1, 'an orbital has its ring'); toMenu(); run(3); must(rings() === 0 && !STRIKES.length, 'gone after leaving the match');
    must(!game.roster.some(r => r.ent.model?.group.visible) && !FALLEN.length, 'nobody left in the menu'); live(); run(5); must(game.roster.filter(r => r.ent.model?.group.visible).length === 11, 'all 11 back in the next match');
    composer.render = () => { drew = true; }; const HZ = 1000 / 60;
    for (const [hz, q] of [[30, 'medium'], [48, 'high'], [50, 'high'], [50, 'ultra']]) { fresh(q); const s = screen(1000 / hz, () => 5, 60); must(s === 1, `a ${hz} Hz screen, ${q}: full resolution (${s})`); }
    fresh('high'); let s = screen(HZ, k => 25 * k * k, 60); must(s < 0.9 && s > 0.5, `a slow graphics chip: still drops (${s})`); s = screen(HZ, k => 5 * k * k, 200); must(s > 0.7, `and climbs back when it's quick again (${s})`);
    fresh('medium'); screen(1000 / 30, () => 5, 30); pause(); enterPlay(); s = screen(HZ, k => 25 * k * k, 90); must(s < 0.9, `Low Power Mode off, then a slow chip: drops (${s})`); fresh('high'); composer.render = draw; return out; };
  window.__phone = () => { live(); composer.render = () => { drew = true; }; out.length = 0; const HZ = 1000 / 60; must(PHONE, 'this is a phone'); settings.battery = false; fresh('medium'); let s = screen(HZ, () => 30, 90); must(Math.abs(s - 0.8) < 0.001, `a hot phone at 30 a second keeps 80% of its sharpness (${s})`);
    settings.battery = true; fresh('medium'); s = screen(HZ, () => 30, 60); must(s === 1, `at the standard 30 it keeps all of it (${s})`); composer.render = draw; return out; };
  window.__pit = () => { live(); const c = HP.hills[0].center, f = MAP.floorAt(c.x, c.z), P = V3(c.x + 4, f + 0.4, c.z + 4); out.length = 0; let bad = 0, hit = 0; explosionFx(P, new THREE.Color(1, 0.5, 0.1), 1.4);
    const up = SMOKE.filter(q => q.s.visible && Math.abs(q.plane.w - (0.06 - MAP.floorAt(P.x, P.z))) < 1e-6).length; must(up >= 6, `smoke rises from the floor at ${f} m (${up} puffs)`);
    for (let i = 0; i < 60; i++) { const v = sparks.map(q => q.v.y); updateFx(1 / 60); sparks.forEach((q, k) => { if (q.t < q.life && v[k] < 0 && q.v.y > 0) { hit++; if (Math.abs(q.p.y - MAP.floorAt(q.p.x, q.p.z)) > 0.35) bad++; } }); } must(hit > 0 && !bad, `sparks bounce on the floor (${hit}, ${bad} in mid-air)`);
    const p0 = THREE.Vector3.prototype.project; let y = null; THREE.Vector3.prototype.project = function (c2) { if (this === _tagV && y === null) y = this.y; return p0.call(this, c2); }; for (const e of ENTITIES) e.pos.x += 0; HP.idx = 0; hud.markers(hud.g || document.createElement('canvas').getContext('2d'), gameTime, { ...player, dead: true, pos: player.pos }); THREE.Vector3.prototype.project = p0; must(y !== null && Math.abs(y - f - 2.4) < 0.01, `hill marker 2.4 m above the floor (${y})`); return out; };
}
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); r = []
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(link, js, **o):
            pg = await b.new_page(**(o or dict(viewport={'width': 960, 'height': 540}))); pg.set_default_timeout(120000); pg.on('pageerror', lambda e: r.append(f'FAIL page error {e}'))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#{link}'); await ready(pg); got = await pg.evaluate(js); await pg.close(); return got
        for got in await few(one('map=skydock&mode=tdm', 'window.__go()'), one('map=asteroid&mode=hp', 'window.__pit()'), one('map=skydock&mode=tdm', 'window.__phone()', viewport={'width': 951, 'height': 669}, is_mobile=True, has_touch=True)): r += got
        await b.close()
    srv.terminate(); bad = [x for x in r if x.startswith('FAIL')]; print('\n'.join(r)); print('SLIPS: ' + ('FAILED' if bad else 'ALL PASS')); return bool(bad)
sys.exit(asyncio.run(main()))

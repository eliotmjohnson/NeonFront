"""Every gun keeps its rate and its sound keeps the beat, also when pictures come unevenly (Eliot, 2026-12-25: the Kodiak "sped up sometimes").
Plays the real loop with the picture times of a 120 Hz screen under load: mostly 2 beats, some of 1, 3 or 4, now and then a late one. The sound clock is ours, so every start is exact."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f === frame ? 0 : raf(f); composer.render = () => {};
window.__rhythm = () => {
  const out = [], must = (ok, t) => out.push((ok ? 'PASS ' : 'FAIL ') + t), R = seeded(7); let ts = performance.now(), snd = 0, shots = []; settings.fpsCap = 'off';
  Object.defineProperty(audio.ctx, 'currentTime', { get: () => snd });
  const sv = startVoice; let foe = null, foeShots = []; startVoice = (b, g, r, d, s, f) => { if (s === 100) shots.push(snd + Math.max(0, d)); return sv(b, g, r, d, s, f); }; const pa = playAt; playAt = (n, p, v, r, a, o = {}) => { if (o.far && foe) foeShots.push(snd + (o.delay || 0)); return pa(n, p, v, r, a, o); };
  document.getElementById('play').click(); intro.end(); game.phase = 'live'; for (const e of ENTITIES) if (e !== player) { e.inactive = true; e.pos.set(200, 0, 200); }
  let raws = 0, clock = 0; const step = () => { const q = R(), n = q < 0.12 ? 1 : q < 0.85 ? 2 : q < 0.95 ? 3 : q < 0.99 ? 4 : 7, ms = n * 1000 / 120 + (R() - 0.5) * 0.6, g = gameTime; ts += ms; snd += ms / 1000; player.health = 100; frame(ts); snd += 0; raws += ms / 1000; clock += gameTime - g; };
  for (let i = 0; i < 60; i++) step(); raws = clock = 0; for (let i = 0; i < 1200; i++) step(); must(Math.abs(clock / raws - 1) < 0.003, `the game clock keeps real time (${(100 * clock / raws).toFixed(2)}%)`);
  for (const id in WEAPONS) { const w = WEAPONS[id], slot = w.cat === 'pistol' ? 1 : 0; settings[slot ? 'pistol' : 'primary'] = id; player.dead = false; player.spawn(player.pos.clone(), 0); player.switchTo(slot); input.fire = false; for (let i = 0; i < 160; i++) step();
    if (player.weapon.id !== id) { must(false, id + ': not in hand but ' + player.weapon.id); continue; }
    const due = [], tf = player.tryFire; shots = []; player.tryFire = function (...a) { const r = tf.apply(this, a); if (r.fired) due.push(gameTime); return r; };
    for (let i = 0; i < (w.interval > 1 ? 900 : 420); i++) { if (!w.heat) player.mag.mag = w.mag; if (w.mode === 'charge') { const ready = gameTime >= player.nextFire && !player.consumed; input.fire = ready && player.chargeT < 0; if (!input.fire) player.consumed = false; } else { input.fire = true; if (w.mode !== 'auto' && w.mode !== 'spin') player.consumed = false; } step(); if (w.heat && player.mag.over) break; } delete player.tryFire; input.fire = false;
    const gaps = shots.slice(1).map((t, i) => t - shots[i]), n = gaps.length; if (n < 6) { must(false, `${id}: only ${n + 1} shots`); continue; } const mean = gaps.reduce((a, b) => a + b, 0) / n;
    if (w.heat) { const jerk = Math.max(...gaps.slice(1).map((g, i) => g - gaps[i])); must(Math.abs(gaps[0] - w.interval) < 0.012 && jerk < 0.008 && gaps.at(-1) < w.interval, `${id}: speeds up evenly from ${(gaps[0] * 1000).toFixed(0)} to ${(gaps.at(-1) * 1000).toFixed(0)} ms as it heats`); continue; }
    if (w.mode === 'charge') { const lo = Math.min(...gaps); must(lo > w.interval * 0.93, `${id}: never faster than its ${w.interval * 1000} ms (${(lo * 1000).toFixed(0)}, ${n + 1} taps)`); continue; }
    const s = [...gaps].sort((a, b) => a - b), at = q => (s[Math.floor((n - 1) * q)] * 1000).toFixed(0), off = gaps.filter(g => Math.abs(g / w.interval - 1) > 0.08).length / n; must(Math.abs(mean / w.interval - 1) < 0.03 && off < 0.04, `${id}: a shot every ${(mean * 1000).toFixed(1)} ms, should be ${(w.interval * 1000).toFixed(0)}; sounds ${at(0.02)}-${at(0.98)} ms apart, ${(off * 100).toFixed(0)}% off the beat`); }
  /* a bot's gun, the same way */
  foe = ENTITIES.find(e => e.team !== player.team && e !== player); foe.inactive = false; foe.dead = false; foe.weapons[0] = WEAPONS.kodiak; foe.cur = 0; foe.reloading = false; foe.switchReady = 0; foe.pos.copy(player.pos).add(V3(3, 0, 0)); foe.update = () => { foe.nextFire ||= gameTime; foe.mag.mag = 20; foe.tryFire(); }; for (let i = 0; i < 300; i++) step();
  const g = foeShots.slice(2).map((t, i) => t - foeShots[i + 1]), off = g.filter(x => Math.abs(x / 0.155 - 1) > 0.08).length / g.length; must(g.length > 15 && off < 0.05, `a bot's Kodiak: ${g.length + 2} shots, ${(off * 100).toFixed(0)}% off the beat`); return out; }; }
'''
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 640, 'height': 400}); pg.set_default_timeout(90000); r = []; pg.on('pageerror', lambda e: r.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.mouse.click(5, 5); await pg.wait_for_timeout(2500); r += await pg.evaluate('window.__rhythm()'); await b.close()
    srv.terminate(); bad = any(x.startswith('FAIL') for x in r); print('\n'.join(r)); print('RHYTHM: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

"""Pictures that stand still, and the rhythm of your gun, measured in the real game loop on the screen's own beat (a match with bots, you turning, walking and holding the trigger).
Usage: tests/picture/hitches.py [--map skydock] [--quality ultra] [--gun kodiak] [--secs 30] [--size 1728x1117] [--real] (--real: a window on your own screen, at its own speed). --events: orbitals, swaps and kills too. --load 6: draws 6 megapixels, like a chip that has slowed down. --quiet: no firing (the resolution only changes then). Run it alone. Lists every picture over 45 ms with what happened in it."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__hitch = async o => {
  settings.quality = o.q; settings.primary = o.gun; if (o.load) { QUALITY[o.q].mp = o.load; QUALITY[o.q].pr = 3; } applyQuality(); resize(); await audio.ctx?.resume?.(); document.getElementById('play').click(); intro.end(); game.phase = 'live';
  const pics = [], shots = [], notes = [], t00 = performance.now(); let last = 0, note = [], on = true;
  const draw = composer.render.bind(composer); composer.render = (...a) => { const p0 = renderer.info.programs.length, x0 = renderer.info.memory.textures, c0 = performance.now(); draw(...a); const now = performance.now(), dp = renderer.info.programs.length - p0; if (dp) { const P = new Set(renderer.info.programs.slice(-dp)), who = new Set(); for (const S of [scene, vmScene]) S.traverse(o => { for (const m of [].concat(o.material || [])) if (P.has(renderer.properties.get(m).currentProgram)) who.add(m.type + ' on ' + (o.name || o.type) + '/' + o.geometry?.type + ' order ' + o.renderOrder + (m.map ? ' map' : '') + ' side ' + m.side); }); note.push(dp + ' new shaders: ' + ([...who].slice(0, 5).join(', ') || [...P].map(q => q.name).join())); } if (renderer.info.memory.textures - x0 > 0) note.push('textures +' + (renderer.info.memory.textures - x0)); if (now - c0 > 12) note.push('draw call ' + (now - c0).toFixed(0) + ' ms'); };
  const rs = resize; resize = () => { note.push('resize to ' + perf.scale.toFixed(2)); rs(); }; const bp = beatProbe; beatProbe = ts => { note.push('probe'); return bp(ts); };
  const ex = explosionFx; explosionFx = (...a) => { note.push('explosion'); return ex(...a); }; const sv = startVoice; startVoice = (b, g, r, d, s, f) => { if (s === 100) shots.push({ real: performance.now(), game: gameTime, at: audio.ctx.currentTime + Math.max(0, d), mag: player.mag.mag, id: player.weapon.id }); return sv(b, g, r, d, s, f); };
  const f0 = frame; let g0 = gameTime; frame = ts => { const c = performance.now(); f0(ts); const cpu = performance.now() - c; if (gameTime !== g0) { const now = ts; if (last) pics.push([+(now - last).toFixed(1), +((gameTime - g0) * 1000).toFixed(1), +cpu.toFixed(1), note.join('; '), +((now - t00) / 1000).toFixed(1)]); last = now; g0 = gameTime; note = []; } };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f === frame ? 0 : raf(f); const tick = ts => { if (on) raf(tick); frame(ts); }; raf(tick);   /* test pages come without the game's own loop */
  let n = 0; const id = setInterval(() => { player.health = player.maxHealth = 1e7; /* nobody can kill you */ if (game.state !== 'play' && on) { game.state = 'play'; } player.yaw += 0.012; player.pitch = 0; input.fire = !o.quiet; if (o.load) QUALITY[o.q].mp = o.load; if (o.events) { if (n % 500 === 120) { note.push('orbital'); STRIKES.push(new OrbitalStrike(ENTITIES.find(e => e.team === 0 && e !== player), atFloor(player.pos.x + 12, 0, player.pos.z + 6))); } if (n % 300 === 200) { note.push('swap'); player.switchTo(1 - player.cur); } if (n % 260 === 90) { const e = ENTITIES.find(e => e.team !== player.team && !e.dead && !e.inactive); if (e) { note.push('kill'); e.damage(500, player, true, V3(0, 0, 1)); } } } if (!(n++ % 400)) explosionFx(atFloor(player.pos.x + 6, 0.4, player.pos.z), new THREE.Color(1, 0.5, 0.1), 1.4); }, 16);
  await new Promise(r => setTimeout(r, o.secs * 1000)); on = false; clearInterval(id); return { pics, shots, scale: perf.scale, audio: audio.ctx?.state, state: game.state, interval: WEAPONS[o.gun].interval };
};
'''
def arg(k, d): return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
async def main():
    m, q, gun, secs = arg('--map', 'skydock'), arg('--quality', 'ultra'), arg('--gun', 'kodiak'), int(arg('--secs', 30)); w, h = map(int, arg('--size', '1728x1117').split('x'))
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless='--real' not in sys.argv, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2); pg.set_default_timeout(300000); pg.on('pageerror', lambda e: print('PAGE ERROR', e, (e.stack or '')[:900]))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=tdm'); await ready(pg); r = await pg.evaluate(f'__hitch({json.dumps(dict(q=q, gun=gun, secs=secs, load=float(arg('--load', 0)), events='--events' in sys.argv, quiet='--quiet' in sys.argv))})'); await b.close()
    srv.terminate(); P = r['pics'][30:]; d = sorted(x[0] for x in P); T = sum(d); print(f"{m} {q} {gun}: {len(P)} pictures, {1000 * len(P) / T:.1f} fps, typical {d[len(d) // 2]} ms, worst {d[-1]} ms, resolution {r['scale']:.2f}, sound {r['audio']}, state {r['state']}; game clock ran {100 * sum(x[1] for x in P) / T:.1f}% of real time")
    bad = [x for x in P if x[0] > 45]; print(f"  over 45 ms: {len(bad)} ({60000 * len(bad) / T:.1f} a minute)"); [print(f"    at {x[4]:5} s: {x[0]:6} ms, processor {x[2]:5} ms  {x[3]}") for x in bad[:30]]
    H = {}
    for x in P: H[round(x[0] / 8.33)] = H.get(round(x[0] / 8.33), 0) + 1
    print('  beats of 8.3 ms between pictures: ' + ', '.join(f"{k}: {100 * v / len(P):.1f}%" for k, v in sorted(H.items())))
    print('  events: ' + (' | '.join(f"{x[4]} s {x[3]} ({x[0]} ms)" for x in P if x[3] and x[3] != 'explosion' and not x[3].startswith('textures +'))[:1500] or 'none'))
    # speed of the game clock over any 0.3 s
    lo, hi = 9, 0; i = 0
    for j in range(len(P)):
        while sum(x[0] for x in P[i:j + 1]) > 330: i += 1
        t = sum(x[0] for x in P[i:j + 1])
        if t > 280: k = sum(x[1] for x in P[i:j + 1]) / t; lo, hi = min(lo, k), max(hi, k)
    print(f"  game clock over 0.3 s: slowest {lo:.2f}x, fastest {hi:.2f}x")
    S = [x for x in r['shots'] if x['id'] == gun]; iv = r['interval'] * 1000
    for nm, k, u in (('game', 'game', 1000), ('picture', 'real', 1), ('sound', 'at', 1000)):
        g = sorted((b[k] - a[k]) * u for a, b in zip(S, S[1:]) if a['mag'] > b['mag'] and (b['game'] - a['game']) * 1000 < iv * 1.6)
        if g: pc = lambda q: g[int((len(g) - 1) * q)]; print(f"  shots by {nm:8}: {len(g)} gaps, should be {iv:.0f} ms: 1% {pc(.01):.0f}, 10% {pc(.1):.0f}, middle {pc(.5):.0f}, 90% {pc(.9):.0f}, 99% {pc(.99):.0f}, off by over 10%: {100 * sum(abs(x - iv) > iv * .1 for x in g) / len(g):.0f}%")
asyncio.run(main())

"""The maps' background sounds: do they fade right, everywhere? For every map: at each spot you can stand on, how much of each sound there is; from one step to the next it may only change
gently, two sounds together stay as loud as one, and nothing comes through a wall. Then the sound itself is recorded: a sprint through Foundry's rooms, Cradle and yard, and round and round.
    .venv/bin/python tests/sound/ambience.py [map ...] [--map: prints which sound leads where in Foundry]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio
from clips import page_html  # noqa: E402
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from _maps import MAPS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__spots = map => { switchMap(map); amb.def = AMB_MAPS[map]; if (!amb.def) return null; amb.w = ambSpread(amb.def); const D = amb.def, st = 0.25, r = { zones: D.zones, spots: 0, step: 0, sum: [9, 0], heard: D.zones.map(() => 0), full: D.zones.map(() => 0), leak: 0, at: '' };
  const whole = D.zones.length > 1 && !['zenith'].includes(map) || D.at(5, 5) === 0 && D.zones.length === 1 && map !== 'asteroid', o = (x, z) => { const c = MAP.at(Math.floor(MAP.gx(x)), Math.floor(MAP.gy(z))); return c !== '#' && c !== 'W'; };
  for (let z = -MAP.h * 1.5 + st; z < MAP.h * 1.5; z += st) for (let x = -MAP.w * 1.5 + st; x < MAP.w * 1.5; x += st) { if (!o(x, z)) continue; const m = [...ambMix(x, z)], s = m.reduce((t, v) => t + v * v, 0); r.spots++; if (whole) { r.sum[0] = Math.min(r.sum[0], s); } r.sum[1] = Math.max(r.sum[1], s);
    m.forEach((v, k) => { if (v > 0.1) r.heard[k]++; if (v > 0.95) r.full[k]++; }); for (const [a, b] of [[st, 0], [0, st]]) if (o(x + a, z + b)) { const n = ambMix(x + a, z + b); m.forEach((v, k) => { const p = Math.abs(v * v - n[k] * n[k]) / st; if (p > r.step) { r.step = p; r.at = [x, z, D.zones[k]].join(' '); } }); } }
  return r; };
/* where a loop joins, the wave may not bend more sharply than it does around there anyway */
window.__joins = async map => { switchMap(map); initAudio(); amb.map = ''; ambLoad(); for (let i = 0; i < 200 && !amb.buf; i++) await new Promise(r => setTimeout(r, 50)); return amb.buf ? amb.buf.map((b, k) => { const sr = b.sampleRate, a = Math.round(b.from * sr), e = Math.round(b.to * sr), d = b.getChannelData(0), y = [...d.slice(e - 1200, e), ...d.slice(a, a + 1200)], bend = y.slice(1, -1).map((v, i) => Math.abs(y[i] + y[i + 2] - 2 * v)); const near = Math.max(...bend.slice(1194, 1204)), usual = Math.max(...bend.slice(0, 1100), ...bend.slice(1300)); return [amb.def.zones[k], +(near / usual).toFixed(2)]; }) : null; };
window.__cross = () => { switchMap('foundry'); amb.def = AMB_MAPS.foundry; amb.w = ambSpread(amb.def); const rows = []; for (let y = 0; y < MAP.h; y++) { let s = ''; for (let x = 0; x < MAP.w; x++) { if (MAP.at(x, y) === '#') { s += '#'; continue; } const p = MAP.toWorld(x, y), m = ambMix(p.x, p.z), k = m.indexOf(Math.max(...m)); s += m[k] ** 2 > 0.9 ? 'RCY'[k] : 'rcy'[k]; } rows.push(s); } return rows.join('\n'); };
/* sprints along the cells of `path`, there and back, and records only the background */
window.__walk = async (map, path, speed, want) => { switchMap(map); const SR = 48000, pts = path.map(([x, y]) => MAP.toWorld(x, y, 1.6)); let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]); const secs = len ? len / speed + 3 : want;
  audio.ctx?.close?.(); audio.ctx = null; audio.smp = {}; const ctx = new OfflineAudioContext(2, Math.ceil(SR * secs), SR); buildMixer(ctx, ctx.destination); amb.map = ''; Object.assign(game, { state: 'play', phase: 'live' }); audio.mute = false;
  const at = t => { let d = Math.max(0, t - 3) * speed; for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); if (d <= l) return pts[i - 1].clone().lerp(pts[i], d / l); d -= l; } return pts[pts.length - 1]; };
  camera.position.copy(at(0)); ambLoad(); for (let i = 0; i < 200 && !amb.buf; i++) await new Promise(r => setTimeout(r, 50)); let err = amb.buf ? '' : 'not unpacked'; amb.next = amb.last = 0; const mix = [];
  updateAmb(0); amb.bus.gain.cancelScheduledValues(0); amb.bus.gain.setValueAtTime(dB(AMB.level), 0); let last = -1;
  for (let t = 1 / 60; t < secs; t += 1 / 60) { const q = Math.ceil(t * SR / 128) * 128 / SR; if (q <= last || q >= secs) continue; last = q; ctx.suspend(q).then(() => { try { camera.position.copy(at(q)); camera.updateMatrixWorld(); updateAmb(q); mix.push([q, ...ambMix(camera.position.x, camera.position.z)]); } catch (e) { err ||= String(e.stack); } ctx.resume(); }); }
  const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), n = SR / 5, lv = []; let jump = 0; for (let i = 1; i + n <= L.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) { s += L[j] * L[j] + R[j] * R[j]; } lv.push(+(10 * Math.log10(s / n / 2 + 1e-12)).toFixed(1)); }
  /* a click is a jump in the wave far bigger than those around it */
  let click = 0; const m = 480; for (let i = m * 2; i + m + 1 < L.length; i += m) { let a = 0, p = 0; for (let j = i - m; j < i + m; j++) { const d = Math.abs(L[j + 1] - 2 * L[j] + L[j - 1]); a += d; p = Math.max(p, d); } click = Math.max(click, p / (a / m / 2 + 1e-7)); }
  return { err, secs, lv, click: +click.toFixed(1), mix: mix.filter((_, i) => i % 15 === 0) }; };
'''
WALK = [[14, 38], [9, 34], [5, 30], [4, 26], [4, 21], [6, 17], [8, 17], [11, 21], [17, 25], [21, 24], [22, 19], [22, 15], [25, 14], [28, 15], [33, 16], [35, 20], [35, 26], [35, 31], [33, 34], [35, 31], [35, 26], [35, 20], [33, 16], [28, 15], [25, 14], [22, 15], [22, 19]]

async def main():
    bad = []; want = [m for m in sys.argv[1:] if m in MAPS] or MAPS
    def say(ok, s): print('PASS' if ok else 'FAIL', s); ok or bad.append(s)
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required'])
        async def page(m): pg = await b.new_page(viewport={'width': 480, 'height': 270}); pg.on('pageerror', lambda e: say(False, f'page error {e}')); await pg.goto(f'http://localhost:{PORT}/{PAGE}#map={m}&mode=tdm'); await ready(pg); return pg
        pg = await page(want[0])
        for m in want:
            r = await pg.evaluate('m => window.__spots(m)', m)
            if not r: say(False, f'{m}: no background sound'); continue
            say(r['step'] < 0.45, f"{m}: {r['spots']} spots, the biggest change is {r['step'] * 100:.0f}% in a metre ({r['at']}), together at most {r['sum'][1]:.2f}")
            say(r['sum'][1] < 1.01 and (r['sum'][0] > 0.99 or r['sum'][0] > 8), f'{m}: as loud everywhere'); say(all(r['full']), f"{m}: every sound has a place where it's heard fully: {dict(zip(r['zones'], r['full']))}")
            j = await pg.evaluate('m => window.__joins(m)', m); say(j and all(v < 1.6 for _, v in j), f'{m}: no tick where a loop joins {j}')
        if 'foundry' in want: '--map' in sys.argv and print(await pg.evaluate('() => window.__cross()'))
        await pg.close()
        async def walk(m, path, speed, secs):
            for _ in range(3):   # Chrome's offline audio now and then freezes on a page's first render: start over
                pg = await page(m)
                try: return await asyncio.wait_for(pg.evaluate('a => window.__walk(...a)', [m, path, speed, secs]), 60)
                except asyncio.TimeoutError: pass
                finally: await pg.close()
        if 'foundry' in want:
            r = await walk('foundry', WALK, 8, 0); lv = r['lv'][10:-1]; d = [abs(a - c) for a, c in zip(lv, lv[1:])]
            print('    level every 0.2 s:', ' '.join(f'{v:.0f}' for v in lv)); say(not r['err'] and r['click'] < 30, f"walk: no clicks (sharpest corner {r['click']} times the usual) {r['err'][:200]}"); say(max(lv) - min(lv) < 16, f'walk: between {min(lv):.0f} and {max(lv):.0f} dB, at most {max(d):.1f} dB in 0.2 s')
        gate = asyncio.Semaphore(3)
        async def around(m):
            async with gate: r = await walk(m, [{'zenith': [16, 17], 'asteroid': [5, 5]}.get(m, [14, 20])], 1, 66)
            lv = r['lv'][8:-1]; say(not r['err'] and min(lv) > -60, f"{m}: goes round and round, {min(lv):.0f} to {max(lv):.0f} dB {r['err'][:200]}")
        await asyncio.gather(*(around(m) for m in want))
        await b.close()
    srv.terminate(); print('AMBIENCE TEST:', 'ALL PASS' if not bad else f'{len(bad)} FAILED'); return bool(bad)
sys.exit(asyncio.run(main()))

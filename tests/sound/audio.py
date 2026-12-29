"""What does the game really sound like, in numbers? Runs the game's own mixer offline (faster than real time) and checks it.
  match   a bot match heard through one bot's ears on each map: loudness, peaks, how often the safety clipper is touched, voices
  mix     the sounds you must not miss (hit, kill, enemy steps, grenade) against a firefight: how far each stands out, in its best band
  room    the same shot in different places: direct vs reverb, near / far / behind a wall, left / right
Saves everything as WAV in tests/out/audio/ to listen to.
    .venv/bin/python tests/sound/audio.py [--secs 12]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, base64, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np, soundfile as sf
from scipy import signal as sg
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, OUT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
{
  const SRT = 44100, seedRandom = s => { const o = Math.random; window.__reseed = v => { s = v; for (const k in audio.smp) audio.smp[k].last = undefined; }; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; return () => { Math.random = o; }; };
  const b64 = buf => { const n = buf.length, c = buf.numberOfChannels, o = new Float32Array(n * c); for (let k = 0; k < c; k++) { const d = buf.getChannelData(k); for (let i = 0; i < n; i++) o[i * c + k] = d[i]; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  /* 4 channels out: what you hear (L R) and what goes into the soft clipper (L R) */
  const offline = async (secs, step, each) => {
    const ctx = new OfflineAudioContext(4, Math.ceil(SRT * secs), SRT), m = ctx.createChannelMerger(4), a = ctx.createChannelSplitter(2), b = ctx.createChannelSplitter(2); m.connect(ctx.destination); ctx.destination.channelInterpretation = 'discrete';
    a.connect(m, 0, 0); a.connect(m, 1, 1); b.connect(m, 0, 2); b.connect(m, 1, 3);
    const vol = settings.volume; settings.volume = 1; buildMixer(ctx, a); settings.volume = vol; const tap = ctx.createGain(); tap.gain.value = 0.92; audio.limiter.connect(tap).connect(b); if (window.__noroom) audio.bus.room.disconnect();
    if (!window.__bufs) { await Promise.all(Object.entries(SFX_DATA).map(([k, l]) => loadSample(ctx, k, l))); window.__bufs = Object.keys(audio.smp).length; }
    const q = 128 / SRT, N = Math.floor(secs / step); let last = -1;
    for (let i = 0; i < N; i++) { const t = Math.ceil(i * step / q) * q; if (t === last || t >= secs) continue; last = t; ctx.suspend(t).then(() => { try { each(i, t); } catch (e) { window.__err = String(e.stack); } ctx.resume(); }); }
    const r = await ctx.startRendering(); audio.ctx = null; return b64(r);
  };
  window.__match = async (map, secs) => {
    switchMap(map); settings.difficulty = 'veteran'; document.getElementById('spectate').click(); audio.ctx?.close?.(); audio.ctx = null;
    const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
    for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 7) * 60; i++) logic(1 / 60);
    let vmax = 0, vsum = 0, n = 0; const names = {}, ms = [];
    const out = await offline(secs, 1 / 60, () => { const a = performance.now(); logic(1 / 60); spectateCamera(1 / 60); const c = performance.now(); updateAudio(1 / 60, 0); ms.push(performance.now() - c); vmax = Math.max(vmax, audio.voices.length); vsum += audio.voices.length; n++; if (specTarget()?.dead) specCycle(1); });
    ms.sort((a, b) => a - b); return { out, vmax, vavg: +(vsum / n).toFixed(1), ms: +ms[Math.floor(ms.length * 0.95)].toFixed(3), err: window.__err || '' };
  };
  /* scenes: a list of [time, function] */
  const scene = (secs, seed, evs, at) => { const undo = seedRandom(seed); gameTime = 1000; nextWhiz = nextImpact = 0; camera.position.set(...at.pos); camera.rotation.set(0, at.yaw || 0, 0); camera.updateMatrixWorld(true);
    const L = [...evs].sort((a, b) => a[0] - b[0]); let k = 0; return offline(secs, 0.01, (i, t) => { gameTime = 1000 + t; if (!i) for (let j = 0; j < 4; j++) senseRoom(12, t, true); updateAudio(0.01, 0); while (k < L.length && L[k][0] <= t) L[k++][1](); }).then(r => { undo(); return r; }); };
  window.__scene = (name, arg = {}) => {
    const foe = { team: 1, rosterIndex: 8 }, you = { team: 0, rosterIndex: 0 }, C = arg.pos || [0, 1.65, 0], P = (x, z, y = 1.4) => V3(C[0] + x, y, C[2] + z), ev = [];
    const auto = (id, t0, n, own, p) => { for (let i = 0; i < n; i++) ev.push([t0 + i * WEAPONS[id].interval, () => gunSound(own ? you : foe, WEAPONS[id].sound, p || P(0, 0), own)]); };
    if (arg.battle !== 0) { auto('kodiak', 0.2, 14, false, P(22, -12)); auto('hornet', 0.5, 24, false, P(-26, 8)); auto('bastion', 0.9, 20, false, P(9, 34)); if (arg.own) auto('rifle', 0.3, 28, true); }
    if (name !== 'none') { const T = 1.6, f = { hit: () => play2D('hit', 1, 1, 0.045), headhit: () => play2D('headhit', 1, 1, 0.045), frag: () => play2D('frag', 1, 1, 0.04), step: () => playAt('step', P(5, 3, 0), 1.35, 0.85, STEP_RANGE, { threat: true }), beep: () => playAt('beep', P(-4, 3, 0.1), 1, 1, 40, { threat: true }), hurt: () => play2D('hurt'), explode: () => boomSound('explode', P(3, -4, 0.3)), gun: () => gunSound(arg.own ? you : foe, arg.gun || 'rifle', P(...(arg.at || [0, -6])), !!arg.own) }[name]; ev.push([arg.t ?? T, () => { __reseed(7); f(); }]); }
    return scene(arg.secs || 3, 5, ev, { pos: C, yaw: arg.yaw });
  };
  window.__lv = (k, v, o) => { if (v != null) MIX[k] = v; if (o != null) TRIM.own = o; };
  window.__dry = v => { window.__noroom = v; };
  window.__map = id => { switchMap(id); return [MAP.ceiling, MAP.w, MAP.h]; };
  /* from p: the nearest place fully behind a wall, and the furthest one in plain sight */
  window.__spots = p => { camera.position.set(...p); let w = [1e9], f = [0]; const near = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [3 * Math.sin(i * Math.PI / 4), 3 * Math.cos(i * Math.PI / 4)]).find(([x, z]) => !occlusion(V3(p[0] + x, 1.4, p[2] + z))); for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) if (MAP.walkable(x, y)) { const q = MAP.toWorld(x, y, 1.4), d = q.distanceTo(camera.position), o = occlusion(q); if (o > 0.4 && d > 5 && d < w[0]) w = [d, q.x - p[0], q.z - p[2]]; if (!o && d > f[0] && d < 60) f = [d, q.x - p[0], q.z - p[2]]; } return [w.slice(1), f.slice(1), near]; };
  window.__free = (minD, maxD) => { let best = null, s = 0; for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) if (MAP.walkable(x, y)) { const p = MAP.toWorld(x, y, 1.65); let m = 0; for (let i = 0; i < 12; i++) { const t = rayWorld(p, V3(Math.sin(i * Math.PI / 6), 0, Math.cos(i * Math.PI / 6)), 60); m += Math.min(30, t) / 12; } if (!best || (minD ? m < s : m > s)) { best = p; s = m; } } return [[best.x, best.y, best.z], s]; };
}
'''
def dec(s): return np.frombuffer(base64.b64decode(s), np.float32).reshape(-1, 4).astype(float)
def db(v): return 10 * np.log10(v + 1e-12)
def loud(x, win):
    y = sg.sosfilt(sg.butter(2, 60 / 22050, 'high', output='sos'), x, axis=0); y = y + .58 * sg.sosfilt(sg.butter(2, 1500 / 22050, 'high', output='sos'), y, axis=0)
    p = (y ** 2).mean(1); w = int(win * 44100); c = np.cumsum(np.r_[0, p]); return db((c[w:] - c[:-w]) / w)
fails = []
def check(ok, what): print(('  ok    ' if ok else '  FAIL  ') + what); ok or fails.append(what)

async def main(a):
    os.makedirs(f'{OUT}/audio', exist_ok=True); open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required'])
        async def page():
            # Chrome's offline audio sometimes freezes on a page's first render (about 1 page in 10-20, whatever plays; not in the game, which never renders offline): warm up, and start over if it does.
            for _ in range(4):
                pg = await b.new_page(); pg.on('pageerror', lambda e: (print('PAGEERROR', e), fails.append('page error'))); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg)
                try: await asyncio.wait_for(pg.evaluate("window.__scene('gun', { battle: 0, t: 0.05, secs: 0.3 })"), 20); return pg
                except asyncio.TimeoutError: print('(offline audio froze on warm-up, new page)'); asyncio.ensure_future(pg.close())
            raise SystemExit('FAIL: offline audio froze four times in a row')
        async def match(m):
            for k in range(3):                                      # the bot we listen through may be nowhere near a fight for all of it: then try another match (always quiet still fails)
                pg = await page(); r = await pg.evaluate('a => window.__match(...a)', [m, a.secs]); await pg.close()
                if np.percentile(loud(dec(r['out'])[:, :2], .4), 90) > -30: break
                print(f'({m}: nothing happened near the listener, match {k + 1})')
            return m, r
        for m, r in await few([match(m) for m in MAPS], 3) if a.part != 'mix' else []:
            x = dec(r['out']); sf.write(f'{OUT}/audio/match_{m}.wav', x[:, :2], 44100); st = loud(x[:, :2], .4)
            pk, pre = np.abs(x[:, :2]).max(), np.abs(x[:, 2:]); over = 100 * (pre.max(1) > .8).mean()
            print(f"{m}: peak {pk:.2f}  into the clipper {pre.max():.2f}, over 0.8 for {over:.3f}% of the time  loudness: typical {np.median(st):.0f} dB, busy {np.percentile(st, 90):.0f} dB, loudest {st.max():.0f} dB  voices avg {r['vavg']} max {r['vmax']}  listener cost {r['ms']} ms {r['err']}")
            check(pk < .98 and over < .3 and not r['err'], f'{m}: no clipping'); check(-30 < np.percentile(st, 90) < -11, f'{m}: sensible level when things happen')   # the median is mostly how quiet the match happened to be
        async def firefight(own):
            pg = await page(); S = lambda n: pg.evaluate('a => window.__scene(...a)', [n, {'own': own}]); o = []
            for n in ('hit', 'headhit', 'frag', 'step', 'beep', 'hurt', 'explode'):
                x = dec(await S(n))[:, :2]; solo = dec(await pg.evaluate('a => window.__scene(...a)', [n, {'battle': 0}]))[:, :2]; sf.write(f'{OUT}/audio/mix_{n}{"_firing" if own else ""}.wav', x, 44100); best = (-99, 0); i = int(1.6 * 44100); w = int(.12 * 44100)
                for lo, hi in ((60, 150), (150, 400), (400, 1000), (1000, 2000), (2000, 3500), (3500, 6000), (6000, 11000)):
                    f = sg.butter(3, [lo / 22050, hi / 22050], 'band', output='sos'); u, v = sg.sosfilt(f, solo, axis=0), sg.sosfilt(f, x - solo, axis=0)   # the sound itself, and everything still on top of it once it has ducked them
                    best = max(best, (max(db((u[i + k:i + k + w // 3] ** 2).mean()) - db((v[i + k:i + k + w // 3] ** 2).mean()) for k in range(0, w, w // 6)), lo))
                o.append((n, *best))
            await pg.close(); return own, o
        async def rooms(mp, small):
            pg = await page(); await pg.evaluate('m => window.__map(m)', mp); pos, mean = await pg.evaluate('s => window.__free(s, 0)', small); wall, far, near = await pg.evaluate('p => window.__spots(p)', pos); o = {}
            for nm, at in (('own', None), ('3 m', near), ('right', near), ('wall', wall), ('far', far)):
                arg = ['gun', dict(battle=0, t=.1, secs=2.6, pos=pos, own=int(at is None), at=at or [0, -1], yaw=float(np.arctan2(-near[1], near[0])) if nm == 'right' else float(np.arctan2(-near[0], -near[1])))]; x = dec(await pg.evaluate('a => window.__scene(...a)', arg))[:, :2]; sf.write(f'{OUT}/audio/room_{mp}_{"tight" if small else "open"}_{nm.replace(" ", "")}.wav', x, 44100)
                await pg.evaluate('window.__dry(1)'); y = dec(await pg.evaluate('a => window.__scene(...a)', arg))[:, :2]; await pg.evaluate('window.__dry(0)'); room = x - y; share = db((room ** 2).sum()) - db((y ** 2).sum()); er = np.cumsum((room ** 2).mean(1)[::-1])[::-1]; dec60 = (np.argmax(er < er[0] * 10 ** -2.5) - np.argmax(er < er[0] * 10 ** -.5)) / 44100 * 3
                e = (x ** 2).mean(1); i = np.argmax(e > e.max() * .05); d = sg.sosfilt(sg.butter(2, 700 / 22050, 'high', output='sos'), x, axis=0)[i:i + 3500]; sp = (np.abs(np.fft.rfft(x[i:i + 17640], axis=0)) ** 2).sum(1); fr = np.fft.rfftfreq(17640, 1 / 44100)
                o[nm] = (loud(x, .125).max(), db(e[i + 11025:i + 44100].mean()) - db(e[i:i + 4410].mean()), db((d[:, 0] ** 2).sum()) - db((d[:, 1] ** 2).sum()), 100 * sp[fr > 2000].sum() / sp.sum(), share, dec60)
            await pg.close(); return mp, small, mean, wall, far, o
        if a.part == 'match': await b.close(); srv.terminate(); print('FAILED: ' + '; '.join(fails) if fails else 'audio: all checks passed'); return bool(fails)
        jobs = [firefight(0), firefight(1)] + [rooms(m, s) for m in ('skydock', 'spire', 'zenith') for s in (0, 1)]; res = await few(jobs, int(os.environ.get('NF_PAGES') or 8))
        for own, o in res[:2]:
            print('against a firefight' + (' while you fire' if own else '') + ':')
            for n, v, lo in o:
                need = {'step': None, 'beep': None, 'hurt': None}.get(n, 3) if own else 5   # under your own gunfire: nobody hears footsteps, and Eliot set the beep and 'you are hit' this low (2026-12-22)
                print(f'    {n:8s} stands out {v:5.1f} dB, best from {lo} Hz'); need is None or check(v > need, f'{n} can be heard')
        for mp, small, mean, wall, far, o in res[2:]:
            print(f'one VX-9, {mp}, {"tight" if small else "open"} spot (walls {mean:.0f} m away on average; wall at {np.hypot(*wall):.0f} m, far = {np.hypot(*far):.0f} m)')
            for k, v in o.items(): print(f'    {k:7s} {v[0]:4.0f} dB  tail {v[1]:4.0f} dB  left-right {v[2]:+5.1f} dB (over 700 Hz)  above 2 kHz {v[3]:3.0f}%  room vs direct {v[4]:+5.1f} dB, dies in {v[5]:.1f} s')
            check(o['own'][4] < -5, f'your gun is mostly dry ({o["own"][4]:.1f} dB)'); deep = np.hypot(*far) > 30; not deep or check(o['far'][4] > o['3 m'][4] + 8, 'the room grows with distance'); check(o['right'][2] < -6, 'right sounds right'); check(o['wall'][3] < o['3 m'][3] * .55, 'walls muffle'); not deep or check(o['far'][0] < o['3 m'][0] - 5 and o['far'][3] < o['3 m'][3] * .6, 'far is quieter and duller')
        T = {(m, s): o['own'][5] for m, s, *_, o in res[2:]}; check(T['spire', 0] < T['skydock', 0] < T['zenith', 0] and T['zenith', 0] > 2 * T['spire', 0], 'each map has its own reverb: ' + ', '.join(f'{m} {T[m, 0]:.1f} s' for m in ('spire', 'skydock', 'zenith')))
        await b.close()
    srv.terminate(); print('FAILED: ' + '; '.join(fails) if fails else 'audio: all checks passed'); return bool(fails)
ap = argparse.ArgumentParser(); ap.add_argument('part', nargs='?', help='match: only the matches (one per map); mix: only the firefights and rooms'); ap.add_argument('--secs', type=float, default=12); sys.exit(asyncio.run(main(ap.parse_args())))

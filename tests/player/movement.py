"""How the soldiers move, as film strips to look at and as numbers that can fail: runs, strafes, crouching, going prone and back, crawling. Drives a real bot's syncModel.

    .venv/bin/python tests/player/movement.py [--tag old]      -> tests/out/move_*_<tag>.jpg      --quick: numbers only
Checks: planted feet don't slide, the hips don't bounce, knees stay below the hips, nothing goes through the floor, no bone jumps (also when a stance change is
interrupted), and the head keeps up with its hit area, which changes at once."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, io, json, os, sys
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, OUT
from gunshots import page_html, ROOT
HOOK = r'''
const B0 = () => game.roster[6].ent; const FL = [-31, 26];
window.__init = () => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); for (const q of ['menu', 'hud']) $(q).classList.add('hidden'); for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; if (e.model) e.model.group.visible = false; } vmPass.enabled = false; vmScene.visible = false; B0().spawn(V3(-31, 0, 26), 0); };
/* v: [right, forward] speed; st: stance; from time 0: [[t, change], ...] */
const start = (gun) => { const b = B0(); gameTime = 100; b.model && scene.remove(b.model.group); b.model = buildBotModel(1); setModelGun(b.model, gun || 'rifle'); Object.assign(b, { stance: 'stand', onGround: true, slideUntil: -1, adsA: 0, reloading: false, sprinting: false, pC: 0, pP: 0, airA: 0, slA: 0, runA: 0, pitch: 0, yaw: 0, flashT: -9, hurtAt: -9 }); b.model.ph = 0; b.model.t = 0; b.pos.set(FL[0], 0, FL[1]); return b; };
const tick = (b, s, dt) => { Object.assign(b, s.set || {}); if (s.v) { b.vel.set(s.v[0], 0, -s.v[1]); } gameTime += dt; b.syncModel(dt); };
const grab = b => ({ P: b.model.P.map(p => p.clone()), W: b.model.W.map(q => q.clone()), hc: V3(0, 0.1, -0.015).applyQuaternion(b.model.W[SKB.Head].clone().multiply(SK.bind[SKB.Head].clone().invert())).add(b.model.P[SKB.Head]), gun: b.model.gun.position.clone() });
const want = b => b.stance === 'prone' ? V3(0, 0.34, -0.68) : V3(0, (b.stance === 'crouch' ? 1.4 : 1.85) - 0.17, 0);
window.__cycle = (s) => {   /* steady movement: 3 s to settle, then 2 s measured at 120 a second */
  const b = start(); const dt = 1 / 120, sp = Math.hypot(...s.v); for (let i = 0; i < 360; i++) tick(b, s, dt);
  const r = { hip: [9, -9], head: [9, -9], kneeOver: -9, slide: 0, low: 9, cross: 9, steps: 0, knee: 9, over: 0 }; let on = [null, null], sum = 0, cnt = 0;
  for (let i = 0; i < 240; i++) { tick(b, s, dt); const g = grab(b), P = g.P, off = V3(s.v[0], 0, -s.v[1]).multiplyScalar(i * dt); r.hip = [Math.min(r.hip[0], P[0].y), Math.max(r.hip[1], P[0].y)]; r.head = [Math.min(r.head[0], g.hc.y), Math.max(r.head[1], g.hc.y)];
    LEGS.forEach((L, k) => { r.kneeOver = Math.max(r.kneeOver, P[L.l].y - P[0].y); r.low = Math.min(r.low, P[L.t].y - SK.bindPos[L.t].y, P[L.f].y - SK.bindPos[L.f].y); r.knee = Math.min(r.knee, P[L.l].y); const t = P[L.t].clone().add(off); if (P[L.t].y < SK.bindPos[L.t].y + 0.012) { if (!on[k]) { on[k] = { a: t }; r.steps++; } else { const d = Math.hypot(t.x - on[k].a.x, t.z - on[k].a.z); if (i > 30) r.slide = Math.max(r.slide, d); } } else on[k] = null; });
    r.cross = Math.min(r.cross, Math.hypot(P[LEGS[0].f].x - P[LEGS[1].f].x, P[LEGS[0].f].z - P[LEGS[1].f].z)); const h = want(b).distanceTo(g.hc); r.over = Math.max(r.over, h); }
  return r; };
window.__change = (seq, v) => {   /* stance changes at given times; the furthest any bone moves or turns between two frames at 60 */
  const b = start(), dt = 1 / 60, r = { jump: 0, jumpB: '', turn: 0, turnB: '', low: 9, lowB: '', lag: 0, end: 0, gunLow: 9 }; let k = 0, old = null; const s = { v: v || [0, 0], set: {} }; for (let i = 0; i < 90; i++) tick(b, s, dt);
  const T = seq[seq.length - 1][0] + 1.2; for (let t = 0; t < T; t += dt) { while (k < seq.length && t >= seq[k][0]) { b.stance = seq[k++][1]; } tick(b, s, dt); const g = grab(b), P = g.P; if (old) for (let i = 0; i < SK.n; i++) { const d = P[i].distanceTo(old.P[i]), a = 2 * Math.acos(Math.min(1, Math.abs(g.W[i].dot(old.W[i])))) * 57.3; if (d > r.jump) { r.jump = d; r.jumpB = SK.bones[i] + '@' + t.toFixed(2); } if (a > r.turn) { r.turn = a; r.turnB = SK.bones[i] + '@' + t.toFixed(2); } }
    for (let i = 0; i < SK.n; i++) if (/Leg|Foot|Toe|Hand|Fore|Hips/.test(SK.bones[i])) { const m = P[i].y - (/Toe|Hand/.test(SK.bones[i]) ? 0.03 : 0.05); if (m < r.low) { r.low = m; r.lowB = SK.bones[i] + '@' + t.toFixed(2); } } r.gunLow = Math.min(r.gunLow, g.gun.y); r.end = want(b).distanceTo(g.hc); r.lag += r.end * dt; old = g; }
  return r; };
const cam = (x, y, z, tx, ty, tz, f) => { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.fov = f; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); };
window.__frame = (s, seq, t, yaw, gun) => { const b = start(gun), dt = 1 / 60; let k = 0; for (let i = 0; i < 120; i++) tick(b, s, dt); if (s.v[0] || s.v[1]) { let g = 0; while (g++ < 200) { const p = b.model.ph; tick(b, s, 1 / 240); if (Math.abs(b.model.ph - p) > 0.5) break; } } for (let x = 0; x < t - 1e-6; x += dt) { while (k < seq.length && x >= seq[k][0] - 1e-6) b.stance = seq[k++][1]; tick(b, s, Math.min(dt, t - x)); }
  b.model.group.rotation.y = yaw; b.model.group.position.set(FL[0], 0, FL[1]); cam(FL[0], 1.05, FL[1] + 4.6, FL[0], 0.86, FL[1], 30); modelDetail(b.model); for (let q = 0; q < 2; q++) composer.render(); return b.model.ph; };
window.__per = s => { const b = start(), dt = 1 / 240; for (let i = 0; i < 480; i++) tick(b, s, dt); let a = b.model.ph, sum = 0; for (let i = 0; i < 240; i++) { tick(b, s, dt); let d = Math.abs(b.model.ph - a); if (d > 0.5) d = 1 - d; sum += d; a = b.model.ph; } return 1 / sum; };
window.__turns = () => {   /* strafing left and right, stopping, turning back: nothing may jump or sink */
  const b = start(), dt = 1 / 60, r = { jump: 0, at: '', low: 9, cross: 9 }, V = [[5, 0], [-5, 0], [5, 0], [0, 0], [0, 5.2], [0, -5.2], [3.7, 3.7], [-3.7, -3.7], [0, 8.2], [-5, 0.5], [-5, -0.5], [5, -0.5], [0, 0]]; let old = null, v = [0, 0];
  for (let i = 0; i < V.length * 24; i++) { const w = V[i / 24 | 0]; for (const k of [0, 1]) v[k] += clamp(w[k] - v[k], -0.92, 0.92); tick(b, { v }, dt); const g = grab(b); if (old) for (let j = 0; j < SK.n; j++) { const d = g.P[j].distanceTo(old.P[j]); if (d > r.jump) { r.jump = d; r.at = SK.bones[j] + ' at change ' + (i / 24 | 0); } } for (const L of LEGS) r.low = Math.min(r.low, g.P[L.t].y - 0.03, g.P[L.l].y - 0.05); r.cross = Math.min(r.cross, g.P[LEGS[0].f].distanceTo(g.P[LEGS[1].f])); old = g; }
  return r; };
window.__cost = () => { const b = start(); const S = [{ v: [0, 5.2] }, { v: [0, 0] }, { v: [3, 0] }]; let t = 0; for (let r = 0; r < 6; r++) { const t0 = performance.now(); for (let i = 0; i < 6000; i++) tick(b, S[i % 3], 1 / 60); t = r ? Math.min(t || 1e9, performance.now() - t0) : 0; } return t / 6000 * 1000; };
'''
RUNS = {'aim3.2': dict(v=[0, 3.2], set=dict(adsA=1)), 'run5.2': dict(v=[0, 5.2]), 'sprint8.2': dict(v=[0, 8.2], set=dict(sprinting=True)), 'strafeR5.2': dict(v=[5.2, 0]), 'strafeL3.2': dict(v=[-3.2, 0], set=dict(adsA=1)), 'diag5.2': dict(v=[3.7, 3.7]),
  'back5.2': dict(v=[0, -5.2]), 'backdiag': dict(v=[-3.7, -3.7]), 'walk1.6': dict(v=[0, 1.6]), 'crouch2.6': dict(v=[0, 2.6], set=dict(stance='crouch')), 'crouchR2.6': dict(v=[2.6, 0], set=dict(stance='crouch'))}
CHANGES = {'crouch': [[0, 'crouch']], 'crouchUp': [[0, 'crouch'], [1, 'stand']], 'prone': [[0, 'prone']], 'proneUp': [[0, 'prone'], [1.2, 'stand']], 'crouchProne': [[0, 'crouch'], [0.6, 'prone']], 'proneCrouch': [[0, 'prone'], [1.2, 'crouch']],
  'broken off': [[0, 'prone'], [0.2, 'stand'], [0.4, 'crouch'], [0.5, 'prone'], [0.85, 'stand'], [1.1, 'prone'], [1.2, 'crouch'], [1.3, 'stand']]}
STILL = dict(v=[0, 0])
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--tag', default='now'); ap.add_argument('--quick', action='store_true'); ap.add_argument('--only', default=''); a = ap.parse_args()
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); os.makedirs(OUT, exist_ok=True); bad = []; errs = []
    def check(ok, t): print('PASS' if ok else 'FAIL', t); ok or bad.append(t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def page(w, h):
            pg = await b.new_page(viewport={'width': w, 'height': h}); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); await pg.evaluate('window.__init()'); return pg
        strips = []
        if not a.quick:
            for n, s in RUNS.items(): strips += [(n, s, [], None, y) for y in (1.571, 2.75)]
            strips += [('crouch', STILL, CHANGES['crouch'], [0, .05, .1, .15, .2, .25, .32, .5], y) for y in (1.571, 2.6)] + [('crouchUp', STILL, CHANGES['crouchUp'], [1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.32, 1.5], 1.571)]
            strips += [('prone', STILL, CHANGES['prone'], [.03, .1, .17, .24, .31, .38, .46, .7], y) for y in (1.571, 2.4)] + [('proneUp', STILL, CHANGES['proneUp'], [1.2, 1.28, 1.36, 1.44, 1.52, 1.6, 1.7, 1.9], y) for y in (1.571, 2.4)]
            strips += [('crouchProne', STILL, CHANGES['crouchProne'], [.6, .68, .75, .82, .89, .97, 1.05, 1.3], 1.571), ('crawl', dict(v=[0, 1.25], set=dict(stance='prone')), [], None, 1.571), ('crawl', dict(v=[0, 1.25], set=dict(stance='prone')), [], None, 2.6)]
            if a.only: strips = [x for x in strips if any(x[0].startswith(o) for o in a.only.split(','))]
        rows = {}
        async def film(part):
            pg = await page(300, 330)
            for _ in range(3): await pg.evaluate('a => window.__frame(...a)', [STILL, [], 0, 1.5, 'rifle']); await pg.wait_for_timeout(120)
            for i in part:
                n, s, seq, times, yaw = strips[i]; per = await pg.evaluate('s => window.__per(s)', s) if times is None else 0; ts = times or [per * k / 8 for k in range(8)]; im = Image.new('RGB', (300 * 8, 330))
                for k, t in enumerate(ts): await pg.evaluate('a => window.__frame(...a)', [s, seq, t, yaw, 'rifle']); im.paste(Image.open(io.BytesIO(await pg.screenshot(path='_mv%d.png' % i))).convert('RGB'), (300 * k, 0)); ImageDraw.Draw(im).text((300 * k + 6, 4), f'{n} {t:.2f}s', fill=(255, 255, 255))
                rows[i] = im; os.path.exists(f'{OUT}/_mv{i}.png') and os.remove(f'{OUT}/_mv{i}.png')
        async def numbers():
            pg = await page(300, 200)
            for n, s in RUNS.items():
                r = await pg.evaluate('s => window.__cycle(s)', s); hb = r['hip'][1] - r['hip'][0]
                print(f"  {n:11} hips {r['hip'][0]:.2f}-{r['hip'][1]:.2f}  planted foot slides {r['slide']*100:.1f} cm  knee over hips {r['kneeOver']:.2f}  lowest foot {r['low']*100:.1f} cm  feet at least {r['cross']*100:.0f} cm apart  head off {r['over']*100:.0f} cm")
                check(r['steps'] > 3 and r['slide'] < 0.03, f'{n}: planted feet stay put'); check(hb < 0.08, f'{n}: hips move {hb*100:.0f} cm up and down (under 8)'); check(r['low'] > -0.03 and r['knee'] > 0.04, f'{n}: feet and knees above the floor'); check(r['over'] < 0.12, f'{n}: head in its hit area'); check(r['cross'] > 0.09, f'{n}: feet clear of each other')
                if 'crouch' not in n: check(r['kneeOver'] < -0.03, f'{n}: knees below the hips')
            for n, seq in CHANGES.items():
                for v in ([0, 0], [0, 1.2]):
                    r = await pg.evaluate('a => window.__change(...a)', [seq, v]); t = n + (' moving' if v[1] else '')
                    print(f"  {t:18} fastest bone {r['jump']*100:.0f} cm/frame ({r['jumpB']}), turn {r['turn']:.0f} deg ({r['turnB']}), lowest {r['low']*100:.1f} cm ({r['lowB']}), gun {r['gunLow']*100:.0f} cm, head lag {r['lag']:.3f} m s")
                    check(r['jump'] < 0.2 and r['turn'] < 40, f'{t}: no bone jumps'); check(r['low'] > -0.03, f'{t}: nothing through the floor'); check(r['end'] < 0.12, f'{t}: head ends in its hit area')
                    lim = LAG.get(t); lim and check(r['lag'] <= lim * 1.05, f"{t}: head keeps up with its hit area ({r['lag']:.3f}, was {lim:.3f})")
            r = await pg.evaluate('window.__turns()'); print(f"  turning back and forth: fastest bone {r['jump']*100:.0f} cm/frame ({r['at']}), lowest {r['low']*100:.1f} cm, feet at least {r['cross']*100:.0f} cm apart"); check(r['jump'] < 0.32 and r['low'] > -0.03 and r['cross'] > 0.04, 'turning back and forth: no jumps, feet clear')
            print(f"  cost {await pg.evaluate('window.__cost()'):.1f} us a soldier")
        await asyncio.gather(*([] if a.only else [numbers()]), *(film(range(k, len(strips), 4)) for k in range(4) if strips))
        names = {}; [names.setdefault('runs' if strips[i][0] in RUNS else 'stances', []).append(rows[i]) for i in sorted(rows)]
        for g, ims in names.items():
            for q in range(0, len(ims), 6): part = ims[q:q + 6]; o = Image.new('RGB', (2400, 330 * len(part))); [o.paste(im, (0, 330 * j)) for j, im in enumerate(part)]; o.resize((1800, int(247.5 * len(part)))).save(f'{OUT}/move_{g}{q // 6}_{a.tag}.jpg', quality=86)
        await b.close()
    check(not errs, f'no page errors {errs[:2]}'); srv.terminate(); print('MOVEMENT TEST:', 'FAILED' if bad else 'ALL PASS')
# How far the head trailed its hit area (metres times seconds) before the new stance changes of 2026-12-25: never more than that.
LAG = {'crouch': 0.032, 'crouch moving': 0.033, 'crouchUp': 0.089, 'crouchUp moving': 0.08, 'prone': 0.178, 'prone moving': 0.179, 'proneUp': 0.424, 'proneUp moving': 0.416, 'crouchProne': 0.193, 'crouchProne moving': 0.194, 'proneCrouch': 0.328, 'proneCrouch moving': 0.328, 'broken off': 0.878, 'broken off moving': 0.871}
asyncio.run(main())

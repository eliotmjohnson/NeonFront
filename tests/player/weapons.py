"""Every gun does what its card says: hits and time to kill by distance, hit zones in every stance, reloads, swapping,
ricochets, spin-up, charging, the loadout screen (saved, used on spawn) and which guns bots roll.

    .venv/bin/python tests/player/weapons.py
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, glob, os, re, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS, SLOT

HOOK = r'''
{
const dt = 1 / 60, begin = () => { if (!game.roster.length) game.setup(); game.state = 'play'; game.phase = 'live'; intro.hide(); for (const e of ENTITIES) if (!e.isPlayer) { e.dead = true; e.health = 0; } input.fire = input.ads = false; input.down.clear(); input.pressed.clear(); };
const run = (n, fn) => { for (let i = 0; i < n; i++) { gameTime += dt; fn && fn(i); player.update(dt); input.pressed.clear(); } };
const hold = (id, second = 'sidearm') => { player.spawn(V3(-37.5, 0, 28.5), -Math.PI / 4); player.give([WEAPONS[id], WEAPONS[second]]); player.onSwitch(); run(60); player.shieldUntil = 0; };
/* A dummy d metres in front, both far above the map so nothing is in the way. */
const dummy = (d, stance = 'stand', yaw = 0) => { const b = game.roster[6].ent; b.spawn(V3(0, 300, -d), yaw); b.shieldUntil = 0; b.stance = stance; if (stance === 'prone') b.height = 0.6; else if (stance === 'crouch') b.height = 1.25; b.pos.set(0, 300, -d); return b; };
const shootAt = p => { player.eyePos = () => V3(0, 301.6, 0); player.aimDir = () => V3().subVectors(p, V3(0, 301.6, 0)).normalize(); };
const free = () => { delete player.eyePos; delete player.aimDir; delete player.spreadDeg; };
window.__ttk = () => { begin(); const out = {}; for (const id in WEAPONS) { out[id] = {}; for (const d of [5, 15, 30, 60, 90]) { hold(id); const w = WEAPONS[id], b = dummy(d); shootAt(V3(0, 300 + b.height * 0.55, -d)); if (w.pellets === 1) player.spreadDeg = () => 0; else player.spreadDeg = () => w.ads;
  player.spin = 1; player.nextFire = 0; let n = 0, t0 = gameTime, last = t0; while (!b.dead && n < 40 && gameTime - t0 < 12) { gameTime += 1 / 240; if (player.mag.mag < 1) player.mag.mag = w.mag; player.spin = 1; if (player.tryFire().fired) { n++; last = gameTime; if (n === 1) t0 = gameTime; } } out[id][d] = b.dead ? [n, +(last - t0).toFixed(2)] : null; free(); } } return out; };
window.__zones = () => { begin(); const out = []; const pts = { stand: { head: [0, 1.63], chest: [0, 1.3], torso: [0, 0.95], leg: [0.1, 0.4], arm: [0.31, 1.1] }, crouch: { chest: [0, 0.9], torso: [0, 0.65], leg: [0, 0.3] }, prone: { torso: [0, 0.2] } };
  for (const id of ['longbow', 'lancer', 'rifle']) for (const st in pts) for (const z in pts[st]) for (const yaw of [Math.PI, Math.PI / 2]) { if (z === 'arm' && yaw !== Math.PI) continue; if (st === 'prone' && yaw !== Math.PI) continue; hold(id); const b = dummy(12, st, st === 'prone' ? 0 : yaw), [x, y] = pts[st][z]; shootAt(V3(x, 300 + (z === 'head' ? b.height - 0.17 : y), -12)); player.spreadDeg = () => 0; player.nextFire = 0; const R = player.tryFire(); out.push([id, st, z, yaw === Math.PI ? 'front' : 'side', Math.round(R.dmg), R.head]); free(); } return out; };
window.__reloads = () => { begin(); const out = {}; for (const id in WEAPONS) { const w = WEAPONS[id], t = left => { hold(id); player.mag.mag = left; player.startReload(); const t0 = gameTime; let n = 0; while (player.reloading && n++ < 900) run(1); return [+(gameTime - t0).toFixed(2), player.mag.mag]; };
  const a = t(1), b = t(0); hold(id); player.mag.mag = 1; player.startReload(); run(10); input.pressed.add('KeyV'); run(2); const cancel = !player.reloading; run(60);
  hold(id); player.switchTo(1); const s0 = gameTime; let n = 0; while (gameTime < player.switchReady && n++ < 200) run(1); const swap = +(gameTime - s0).toFixed(2), into = player.weapon.id; player.switchTo(0); run(90); out[id] = { some: a, empty: b, cancel, swap, into, back: player.weapon.id, vm: VM.gun === gunVM(id) }; } return out; };
/* Someone round a corner: in front of a wall, target off to one side with a second wall between us. Try many angles from many spots. */
window.__bounce = id => { begin(); hold(id); let direct = 0, bank = 0, shots = 0; const b = game.roster[6].ent; for (let k = 0; k < 400; k++) { const p = startSlot(k % 2, k % 6).pos; const cells = []; for (let i = 0; i < 40; i++) { const c = [randInt(1, MAP.w - 2), randInt(1, MAP.h - 2)]; if (MAP.walkable(...c)) cells.push(MAP.toWorld(...c)); } if (cells.length < 2) continue; const a = cells[0], q = cells.find(c => c.distanceTo(a) > 3 && c.distanceTo(a) < 10); if (!q) continue;
  b.spawn(q, 0); b.health = 1e6; b.shieldUntil = 0; const eye = V3(a.x, 1.6, a.z); if ([-0.6, 0, 0.6].some(i => [-0.6, 0, 0.6].some(j => [0.2, 1, 1.75].some(y => lineClear(eye, V3(q.x + i, y, q.z + j)))))) continue; player.eyePos = () => eye.clone(); player.spreadDeg = () => 3; for (let j = 0; j < 24; j++) { const y = j / 24 * Math.PI * 2; player.aimDir = () => dirFrom(y, 0, V3()); player.mag.mag = 5; player.nextFire = 0; player.reloading = false; gameTime += 1; const R = player.tryFire(); shots++; if (R.hit) { if (R.bank) bank++; else direct++; } } } free(); b.health = 0; b.dead = true; return { shots, bank, direct }; };
window.__special = () => { begin(); const o = {}; hold('cyclone'); const m0 = player.mag.mag, t0 = gameTime; input.fire = true; input.pressed.add('Fire'); let first = null; run(120, () => { if (first === null && player.mag.mag < m0) first = gameTime - t0; }); o.spinFirst = +first.toFixed(2); input.fire = false; o.spreadHip = +player.spreadDeg().toFixed(2); input.ads = true; run(75); o.spinAds = +player.spin.toFixed(2); o.spreadAds = +player.spreadDeg().toFixed(2); o.zoom = +(player.weapon.adsFov / 90).toFixed(2); input.ads = false; run(120); o.spinIdle = +player.spin.toFixed(2);
  const judge = frames => { hold('judge'); const b = dummy(8); b.health = 1e4; shootAt(V3(0, 300.95, -8)); player.spreadDeg = () => 0; const h = b.health, m = player.mag.mag; input.fire = true; input.pressed.add('Fire'); run(frames); input.fire = false; run(4); const r = [Math.round(h - b.health), m - player.mag.mag]; free(); run(30); return r; };
  o.tap = judge(3); o.charged = judge(55);
  hold('longbow'); input.ads = true; run(60); o.scope = scopeOn(player); input.fire = true; input.pressed.add('Fire'); run(1); input.fire = false; run(20); o.scopeBolting = scopeOn(player); o.bolting = player.bolting(); run(130); o.scopeAgain = scopeOn(player); const y = []; run(120, () => y.push(camera.rotation.x)); o.sway = Math.max(...y) - Math.min(...y); input.down.add('ShiftLeft'); run(20); const s = []; run(60, () => s.push(camera.rotation.x)); o.swayHeld = Math.max(...s) - Math.min(...s); o.breath = +player.breath.toFixed(2); o.winded = false; run(500, () => { if (player.winded) o.winded = true; }); input.down.clear(); input.ads = false;
  const before = player.spin; hold('cyclone'); player.spin = 1; player.spawn(V3(-37.5, 0, 28.5), 0); o.cleared = player.spin === 0 && player.chargeT < 0; return o; };
/* The Ember: hold the trigger from cold until it locks, then keep holding. Then: no reload, cooling by itself and in the pocket. */
window.__heat = () => { begin(); const o = {}, w = WEAPONS.ember; hold('ember'); const shots = []; let last = player.lastFire, lock = null, back = null; input.fire = true; input.pressed.add('Fire');
  run(420, () => { if (player.lastFire !== last) { last = player.lastFire; if (lock === null) shots.push(last); else if (back === null) back = last - lock; } if (lock === null && player.mag.over) lock = gameTime; }); input.fire = false;
  o.shots = shots.length; o.first = +(shots[4] - shots[0]).toFixed(3); o.last = +(shots.at(-1) - shots.at(-5)).toFixed(3); o.locked = +back.toFixed(2);
  const heat = m => { hold('ember'); player.mag.mag = m; player.mag.coolAt = 0; }; heat(4); player.mag.coolAt = 1e9; let t; input.pressed.add('KeyR'); run(5); player.startReload(); o.noReload = !player.reloading && !player.ra && player.mag.mag === 4;
  heat(4); player.mag.coolAt = gameTime + w.cool; t = gameTime; while (player.mag.mag < w.mag) run(1); o.alone = +(gameTime - t).toFixed(2);
  heat(0); player.startReload(); run(20); input.pressed.add('KeyV'); run(50); const f0 = player.lastFire; input.fire = true; input.pressed.add('Fire'); run(20); o.meleeKeepsLock = player.lastFire === f0; input.fire = false;
  heat(0); player.startReload(); run(10); player.switchTo(1); run(170); o.pocket = player.ammo[0].mag; player.switchTo(0); run(40); input.fire = true; input.pressed.add('Fire'); const f1 = player.lastFire; run(12); o.pocketFires = player.lastFire !== f1; input.fire = false;
  hold('ember'); player.mag.mag = 7; player.mag.coolAt = 1e9; run(2); o.glow = VM.gun.hot.color.r > 0.8 && VM.gun.gauge.scale.x > 0.7; player.mag.mag = 28; run(2); o.cold = VM.gun.hot.color.r < 0.1; hud.update(); return o; };
/* The Gemini: left and right in turn, from their own barrels; aiming tightens the spread but doesn't zoom; both hands on their guns. */
window.__twins = () => { begin(); const o = {}; hold('gemini'); const side = [], x = []; let last = player.lastFire; const f0 = camera.fov; o.hip = +player.spreadDeg().toFixed(2); const own = player.onFired; player.onFired = R => { side.push(player.side); x.push(player.muzzlePos().sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()).x); own.call(player, R); }; input.fire = true; input.pressed.add('Fire'); run(30); input.fire = false; delete player.onFired; o.shots = side.length; o.turns = side.every((s, i) => !i || s !== side[i - 1]); o.apart = Math.min(...x.map((v, i) => (side[i] ? -v : v))) > 0.05;
  run(60); input.ads = true; run(40); o.ads = +player.spreadDeg().toFixed(2); o.zoom = Math.abs(camera.fov - f0) > 0.01; o.gap = VM.gun.pair[0].o.position.x; input.ads = false; run(40); o.gapHip = VM.gun.pair[0].o.position.x; VM.root.updateMatrixWorld(true); const near = (h, q) => { const R = VM.gun.rh; q.o.updateMatrix(); const d = h.position.distanceTo(V3(R[0], R[1], R[2]).applyMatrix4(q.o.matrix)); o.handAt = [...(o.handAt || []), +h.position.distanceTo(q.o.position.clone().add(V3(0, -0.11, 0.04))).toFixed(3)]; return d < 0.005 && o.handAt.at(-1) < 0.075; }; o.hands = VM.lg.visible && !VM.lh.visible && near(VM.lg, VM.gun.pair[1]) && near(VM.rh, VM.gun.pair[0]); o.arms = window.__arms();
  { const was = settings.adsSens; settings.adsSens = 0.5; const turn = () => { const y = player.yaw; input.mdx = 100; run(1); input.mdx = 0; return Math.abs(wrapAngle(player.yaw - y)); }; const h = turn(); input.ads = true; run(40); o.slow = +(turn() / h).toFixed(2); input.ads = false; run(40); settings.adsSens = was; } player.mag.mag = 0; player.startReload(); let out = [0, 0], r = 0; while (player.ra && r++ < 300) { run(1); VM.gun.pair.forEach((q, i) => { if (!q.mag.visible) out[i]++; }); } o.magsOut = out; o.full = player.mag.mag; player.switchTo(1); run(60); o.back = VM.lh.visible && !VM.lg.visible; return o; };
window.__mags = () => { const out = {}; for (const id in WEAPONS) { const g = gunVM(id); if (!g.mag) continue; g.group.updateMatrixWorld(true); const inv = g.group.matrixWorld.clone().invert(), box = o => { const b = new THREE.Box3(), v = V3(); o.traverse(m => { if (m.isMesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); } }); return b; }; const m = box(g.mag), b = new THREE.Box3(); for (const c of g.group.children) if (c.isMesh) b.union(box(c));   /* the fixed body: one mesh per material */
  out[id] = m.max.y < -0.01 && m.min.z > b.min.z && m.max.z < b.max.z && m.max.y > b.min.y && Math.abs(m.min.x + m.max.x) < 0.04; } return out; };
window.__arms = () => { const near = (arm, at) => { arm.updateMatrixWorld(true); const inv = arm.matrixWorld.clone().invert(), v = V3(); let d = 9, far = 0; arm.traverse(m => { if (m.isMesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); d = Math.min(d, Math.abs(v.z)); if (Math.hypot(v.x, v.y) > 0.045) far = Math.max(far, v.z < 0.3 ? v.z : 0); } } }); return d < 0.03 && far > 0.1; }; return { left: near(VM.larm), right: near(VM.rarm) }; };
window.__spawnGuns = () => { begin(); player.spawn(V3(-37.5, 0, 28.5), 0); return player.weapons.map(w => w.id); };
window.__deadLoadout = () => { begin(); player.dead = true; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' })); const a = game.state, vis = !$('loadout').classList.contains('hidden'); document.querySelector('[data-gun=bastion]').click(); $('lback').click(); return [a, vis, game.state, $('loadout').classList.contains('hidden'), settings.primary]; };
window.__rolls = () => { const bad = [], seen = {}, lb = []; for (let k = 0; k < 150; k++) { if (!game.roster.length) game.setup(); else game.reset(); for (const t of [0, 1]) lb.push(game.roster.filter(r => r.team === t && r.ent.P && r.ent.P.gun === 'longbow').length); for (const r of game.roster) if (r.ent.P) { const P = r.ent.P; seen[P.gun] = (seen[P.gun] || 0) + 1; if (!STYLE_GUNS[P.style].includes(P.gun) || WEAPONS[P.pistol].slot !== 'pistol') bad.push([P.style, P.gun]); } } return { bad, seen, longbowMax: Math.max(...lb) }; };
window.__draw = () => { begin(); for (const id in WEAPONS) { hold(id); input.ads = true; run(40); hud.update(); composer.render(); input.ads = false; } return true; };
}
'''


def page_html():
    src = open(f'{ROOT}/src/shell.html').read(); js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    body = body.replace('/*TEST_HOOK*/', HOOK).replace('requestAnimationFrame(frame);\n', '')
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    return re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)


# Shots needed at 5 m / 30 m (body hits); None = no fixed promise there.
SHOTS = {'rifle': (5, 5), 'kodiak': (3, 3), 'ember': (5, 5), 'wasp': (6, None), 'hornet': (4, 5), 'gemini': (6, None), 'scatter': (1, None), 'rebound': (2, None), 'bastion': (4, 4), 'cyclone': (5, 6), 'longbow': (1, 1), 'lancer': (2, 2), 'sidearm': (4, None), 'judge': (3, None)}


async def main():
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html()); srv = serve(); ok = True; errs = []
    def check(good, msg):
        nonlocal ok; ok = ok and bool(good); print('PASS' if good else 'FAIL', msg)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def on(js):
          async with SLOT:
            pg = await b.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}'); await ready(pg); r = await pg.evaluate(js); await pg.close(); return r
        T, Z, RL, B1, B0, S, G, _, M, A, H, TW = await asyncio.gather(on('__ttk()'), on('__zones()'), on('__reloads()'), on("__bounce('rebound')"), on("__bounce('scatter')"), on('__special()'), on('__rolls()'), on('__draw()'), on('__mags()'), on('__arms()'), on('__heat()'), on('__twins()'))
        print(f"{'gun':10}" + ''.join(f'{d + " m":>14}' for d in ('5', '15', '30', '60', '90')))
        for g, r in T.items(): print(f'{g:10}' + ''.join(f"{(str(r[d][0]) + ' / ' + format(r[d][1], '.2f') + ' s') if r[d] else '-':>14}" for d in ('5', '15', '30', '60', '90')))
        for g, (near, far) in SHOTS.items():
            check(T[g]['5'] and T[g]['5'][0] == near and (far is None or T[g]['30'] and T[g]['30'][0] == far), f'{g}: {near} hit(s) kill up close' + (f', {far} at 30 m' if far else ''))
        for g, st, z, side, dmg, head in Z:
            if g == 'rifle': good = dmg == (36 if head else 24)
            elif g == 'longbow': good = dmg >= 100 if z in ('head', 'chest', 'torso') else dmg < 100
            else: good = dmg >= 100 if z in ('head', 'chest') else dmg < 100
            if not good or (z == 'head') != head: check(False, f'{g} {st} {z} from the {side}: {dmg}')
        check(True, f'{len(Z)} zone shots looked at')
        for g, r in RL.items():
            print(g, r)
            if g == 'ember': continue   # no reload: __heat
            check(r['cancel'] and r['into'] == 'sidearm' and r['back'] == g and r['vm'] and r['some'][1] >= r['empty'][1] > 0 and r['some'][0] < 6.5, f'{g}: reload, melee cancel and swap')
        print(B1, B0); check(B1['bank'] > 0 and B1['direct'] == 0, 'the Rebound hits people round corners'); check(B0['bank'] == 0 and B0['direct'] == 0, 'the ARC-12 does not')
        print(S); check(0.85 <= S['spinFirst'] <= 1.0 and S['spinAds'] == 1 and S['spinIdle'] == 0, 'Cyclone spins up in 0.95 s, keeps spinning while aiming, then stops'); check(1.1 < S['spreadAds'] < 1.8 < S['spreadHip'] and 0.85 < S['zoom'] < 1, 'and aiming tightens its spread, with a slight zoom')
        check(A['left'] and A['right'], 'both forearms start at the wrist, armour and all')
        print(M); check(len(M) >= 8 and all(M.values()), 'every magazine sits in its gun, below the barrel')
        check(S['tap'] == [40, 1] and S['charged'] == [120, 2], 'Judge: tap 40, charged 120 for two rounds'); check(S['cleared'], 'spin and charge are cleared on spawn')
        check(S['scope'] and S['bolting'] and not S['scopeBolting'] and S['scopeAgain'], 'Longbow leaves the scope to work the bolt, then returns'); check(S['swayHeld'] < S['sway'] * 0.4 and S['breath'] < 1 and S['winded'], 'the scope sways, holding your breath steadies it until you run out')
        print(H); check(H['shots'] == 28 and H['last'] < H['first'] * 0.72, 'Ember: 28 shots from cold to locked, faster and faster'); check(2.6 <= H['locked'] <= 2.95 and H['meleeKeepsLock'], 'it stays locked 2.7 s, whatever you do')
        check(H['noReload'], 'it has no reload: the button does nothing'); check(2.2 < H['alone'] < 2.6 and H['pocket'] == 28 and H['pocketFires'], 'it cools by itself, and while put away'); check(H['glow'] and H['cold'], 'the barrel and the bar on the gun show the heat')
        print(TW); check(TW['shots'] >= 10 and TW['turns'] and TW['apart'], 'Gemini: left and right fire in turn, each from its own barrel'); check(TW['ads'] < TW['hip'] * 0.7 and not TW['zoom'] and TW['gap'] < TW['gapHip'] * 0.6, 'aiming pulls them together: tighter spread, no zoom'); check(abs(TW['slow'] - 0.5) < 0.03, 'and turns at the aiming sensitivity, like other guns'); check(TW['hands'] and TW['arms']['left'] and TW['arms']['right'] and TW['back'], 'a hand and a forearm on each gun, and the usual hands back afterwards'); check(min(TW['magsOut']) > 10 and TW['full'] == 48, 'the reload changes both magazines')
        print(G); check(not G['bad'] and len(G['seen']) == 12 and G['longbowMax'] <= 1, 'bots roll guns that fit their playstyle, one Longbow per team')
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e))); url = f'http://localhost:{PORT}/{PAGE}'
        await pg.goto(url); await ready(pg); await pg.click('#mload'); await pg.click('[data-gun=longbow]'); await pg.click('[data-gun=judge]'); await pg.click('#lback'); check(await pg.is_visible('#menu'), 'loadout opens from the menu and goes back')
        await pg.reload(); await ready(pg); got = await pg.evaluate('__spawnGuns()'); check(got == ['longbow', 'judge'], f'the loadout is saved and used on spawn: {got}')
        D = await pg.evaluate('__deadLoadout()'); print(D); check(D[0] == 'loadout' and D[1] and D[3] and D[4] == 'bastion', 'L while down opens the loadout')
        await b.close()
    check(not errs, 'no page errors'); print('\n'.join(errs[:8])); print('WEAPONS TEST:', 'ALL PASS' if ok else 'FAILURES'); srv.terminate()

asyncio.run(main())

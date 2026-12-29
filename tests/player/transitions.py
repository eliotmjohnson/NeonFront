"""How the gun, the arm and the grenade get from one pose to the next, picture by picture (Eliot, 2026-12-28), and what is still heard after a match.
 - sprint into a slide: as calm as sprint into a walk;  - reloads: the forearm is home when the hands are, for every gun and also when cancelled;
 - grenade: pin, colour and pose never snap;  - a new match or map: nothing of the last battle is heard, nobody calls a strike once it's over.
--shots: film strips tests/out/trans_*.jpg."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, base64, io, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _harness import OUT, PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
{ const DT = 1 / 60, q0 = new THREE.Quaternion(), v = new THREE.Vector3(); let film = null;
  const begin = () => { game.state = 'play'; intro.end(); game.phase = 'live'; for (const r of game.roster) if (!r.player) { r.ent.update = () => {}; r.ent.pos.set(0, -500, 0); r.ent.dead = true; r.respawnAt = -1; } };
  let home = null; const fresh = () => { home ??= player.pos.clone(); player.spawn(home.clone(), openYaw()); player.health = 1e6; input.down.clear(); for (let i = 0; i < 60; i++) step(); };
  const openYaw = () => { let best = 0, d = -1; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, t = Math.min(99, rayWorld(new THREE.Vector3(home.x, home.y + 1, home.z), new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), 99)); if (t > d) { d = t; best = a; } } return best; };
  const step = () => { gameTime += DT; player.update(DT); input.pressed.clear(); if (film) { film.n++; if (film.n >= 0 && film.n % film.every === 0) { vmScene.visible = vmPass.enabled = true; composer.render(); film.out.push(renderer.domElement.toDataURL('image/jpeg', 0.8)); } } };
  const pose = () => { VM.root.updateMatrixWorld(true); const m = VM.gun.group.localToWorld(v.copy(VM.gun.muzzle)).project(vmCamera); return { x: m.x / 2, y: m.y / 2, q: VM.root.quaternion.clone() }; };
  const watch = n => { let a = pose(), out = []; const s = [a]; for (let i = 0; i < n; i++) { step(); const b = pose(); out.push([Math.hypot((b.x - a.x) * vmCamera.aspect, b.y - a.y) * 100, a.q.angleTo(b.q) * 57.3]); s.push(b); a = b; } const e = a, far = s.map(p => p.q.angleTo(e.q) * 57.3);
    let t = 0; far.forEach((f, i) => { if (f > far[0] * 0.1) t = i; }); return { move: Math.max(...out.map(o => o[0])), turn: Math.max(...out.map(o => o[1])), jolt: Math.max(...out.slice(1).map((o, i) => Math.abs(o[1] - out[i][1]))), settle: +(t * DT).toFixed(2) }; };
  const sprint = k => { fresh(); input.down.add('KeyW'); input.down.add('ShiftLeft'); for (let i = 0; i < k; i++) step(); return player.sprint; };
  window.__slide = (gun, how, k) => { begin(); settings.primary = gun; const ok = sprint(k); if (how === 'slide') { player.toggleCrouch(); } else input.down.delete('ShiftLeft'), player.sprintLatch = false; const r = watch(how === 'slide' ? 45 : 45); return { ok, slid: how !== 'slide' || player.slide || player.crouch, ...r }; };
  /* the forearm's direction and the wrist, seen from the eye: how far from where they end, counted from the moment the hand is home */
  window.__reload = (gun, empty, cut) => { begin(); const slot = WEAPONS[gun].slot === 'pistol' ? 'pistol' : 'primary'; settings[slot] = gun; fresh(); if (slot === 'pistol') { player.switchTo?.(1); if (player.weapon.id !== gun) { input.pressed.add('Digit2'); step(); } for (let i = 0; i < 60; i++) step(); }
    if (player.weapon.id !== gun) return { err: player.weapon.id }; player.mag.mag = empty ? 0 : Math.max(1, player.mag.mag - 3); player.mag.reserve = 99; player.startReload(); if (!player.ra) return { err: 'no reload' };
    const kind = player.ra.kind, S = []; for (let i = 0; i < 420; i++) { step(); if (cut && i === cut) cancelPlayerReload(player); VM.root.updateMatrixWorld(true); S.push({ ra: !!player.ra, arm: VM.larm.getWorldQuaternion(new THREE.Quaternion()), hand: VM.lh.position.distanceTo(new THREE.Vector3(...VM.gun.rest)), root: VM.root.quaternion.clone() }); }
    const end = S.at(-1), off = S.map(s => s.arm.angleTo(end.arm) * 57.3); let handHome = 0, armHome = 0, gone = S.findIndex(s => !s.ra), jump = 0; S.forEach((s, i) => { if (s.hand > 0.004) handHome = i; if (off[i] > 1.5) armHome = i; if (i && i > gone - 24 && !cut) jump = Math.max(jump, s.arm.angleTo(S[i - 1].arm) * 57.3); });
    return { kind, hand: +(handHome * DT).toFixed(2), arm: +(armHome * DT).toFixed(2), over: +(gone * DT).toFixed(2), atEnd: +off[gone].toFixed(1), jump: +jump.toFixed(1) }; };
  const lum = c => c.r + c.g + c.b, G = () => VM.gren;
  window.__nade = (hold, extra) => { begin(); fresh(); player.grenades = 2; player.nextThrow = 0; if (extra === 'sprint') { input.down.add('KeyW'); input.down.add('ShiftLeft'); for (let i = 0; i < 60; i++) step(); } input.down.add('KeyG'); player.startGrenade(); let a = null, worst = { move: 0, turn: 0, toss: 0, hue: 0, jolt: 0 }, at = {}, last = 0, pin = [], gone = null;
    /* the pin as you see it, share of the screen: it goes the same way whether you throw at once or hold, and is below the picture before it disappears */
    const pinFall = () => { const m = VM.grenPin; let on = m.visible; for (let o = m.parent; o; o = o.parent) on = on && o.visible; if (!on) { if (pin.length && gone === null) gone = pin.at(-1)[1]; return; } m.updateWorldMatrix(true, false); const s = m.getWorldPosition(new THREE.Vector3()).project(vmCamera); pin.push([+(s.x / 2).toFixed(3), +(s.y / 2).toFixed(3)]); };
    for (let i = 0; i < 100 + hold * 60; i++) { if (i === Math.round(hold * 60)) input.down.delete('KeyG'); step(); pinFall(); const g = G(); if (!g.visible) { if (a && a.y > -0.27) { worst.cut = +a.y.toFixed(3); } a = null; continue; }
      const c = VM.grenBand.material.color, s = lum(c), b = { p: g.position.clone(), y: g.position.y, q: g.quaternion.clone(), hue: c.r / s };
      if (a) { const mv = b.p.distanceTo(a.p) * 100, tn = b.q.angleTo(a.q) * 57.3, thrown = player.fragGone || player.gn?.throwAt >= 0, W = { move: mv, turn: thrown ? 0 : tn, toss: thrown ? tn : 0, hue: Math.abs(b.hue - a.hue), jolt: Math.abs(mv - last) }; last = mv; for (const k in W) if (W[k] > worst[k]) { worst[k] = +W[k].toFixed(2); at[k] = +(i * DT).toFixed(2); } } a = b; }
    input.down.clear(); return { ...worst, at, gone, path: pin.filter((q, i) => i % 6 === 0) }; };
  window.__pull = () => { begin(); settings.primary = 'ember'; fresh(); player.mag.mag = 0; player.startReload(); let side = 0, up = 0; while (player.ra) { const t = (gameTime - player.ra.t0) * player.ra.rate; step(); if (t > 0.85 && t < 1.85) continue; VM.root.updateMatrixWorld(true);
    const H = new THREE.Matrix4().makeRotationFromQuaternion(VM.lh.getWorldQuaternion(new THREE.Quaternion())).multiply(handBasis(LH_PALM, LH_FING)).invert(), d = new THREE.Vector3(0, 0, 1).applyQuaternion(VM.larm.getWorldQuaternion(new THREE.Quaternion())).transformDirection(H); side = Math.max(side, Math.abs(Math.atan2(d.x, d.z)) * 57.3); up = Math.max(up, Math.abs(Math.asin(d.y)) * 57.3); } return { side: Math.round(side), up: Math.round(up) }; };
  window.__film = (what, every) => { film = { n: -1e9, every, out: [] }; const o = film; const go = f => { f(); film = null; return o.out; };
    if (what === 'nade') return go(() => { begin(); fresh(); player.grenades = 2; o.n = -1; input.down.add('KeyG'); player.startGrenade(); for (let i = 0; i < 84; i++) { if (i === 60) input.down.delete('KeyG'); step(); } input.down.clear(); });
    if (what === 'toss') return go(() => { begin(); fresh(); player.grenades = 2; input.down.add('KeyG'); player.startGrenade(); for (let i = 0; i < 64; i++) { if (i === 3) input.down.delete('KeyG'); if (i === 20) o.n = -1; step(); } });
    if (what === 'nadereload') return go(() => { begin(); fresh(); player.grenades = 2; player.mag.mag = 5; player.mag.reserve = 99; player.startReload(); for (let i = 0; i < 40; i++) step(); o.n = -1; input.down.add('KeyG'); player.startGrenade(); for (let i = 0; i < 24; i++) step(); input.down.clear(); });
    if (what === 'slide') return go(() => { begin(); sprint(110); o.n = -1; player.toggleCrouch(); for (let i = 0; i < 36; i++) step(); input.down.clear(); });
    return go(() => { begin(); fresh(); player.mag.mag = 0; player.mag.reserve = 99; player.startReload(); while (player.ra && (gameTime - player.ra.t0) * player.ra.rate < player.ra.dur - 0.5) step(); o.n = -1; for (let i = 0; i < 48; i++) step(); }); };
  /* what is still sounding */
  const ringing = () => { const now = audio.ctx.currentTime; return audio.voices.filter(x => x.end > now + 0.3).length + audio.loops.size; };
  window.__sound = async how => { begin(); game.over = false; initAudio?.(); await audio.ctx.resume(); for (let i = 0; i < 100 && !audio.smp.orbital; i++) await new Promise(r => setTimeout(r, 100)); if (!audio.smp.orbital) return { err: 'no samples' };
    game.finish(false, 0); STRIKES.push(new OrbitalStrike(player, player.pos.clone())); for (let i = 0; i < 8; i++) boomSound('lance', player.pos, 1, 0.5); const before = ringing(), t = audio.ctx.currentTime; let late = 0;
    if (how === 'again') game.reset(); else if (how === 'menu') toMenu(); else { nextMatch({ map: Object.keys(MAPS).find(m => m !== MAP_ID), mode: 'tdm' }); const sv = AudioContext.prototype.createBufferSource; AudioContext.prototype.createBufferSource = function () { late++; return sv.call(this); }; for (let i = 0; i < 6; i++) { gameTime += 0.3; updateExplosives(0.3); } AudioContext.prototype.createBufferSource = sv; }
    const after = ringing(), strikes = STRIKES.length; const until = performance.now() + 60000; while (game.moving && performance.now() < until) await new Promise(r => setTimeout(r, 50)); play2D('swap'); const back = audio.voices.length > 0; return { before, after, late, strikes, back }; };
  window.__lateCall = () => { begin(); const b = game.roster[7].ent, k = b.myKnown, m = b.mates; b.myKnown = () => [{ p: new THREE.Vector3(0, 0, 0) }]; b.mates = () => []; const n = STRIKES.length; game.over = false; const during = b.callOrbital(); clearExplosives(); game.over = true; const after = b.callOrbital(); clearExplosives(); b.myKnown = k; b.mates = m; game.over = false; return { during, after: !!after }; };
}
'''
GUNS = ['rifle', 'ember', 'wasp', 'scatter', 'sidearm', 'judge', 'longbow', 'cyclone']
async def main():
    open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), PAGE), 'w').write(page_html(HOOK)); srv = serve(); out = []
    must = lambda ok, t: out.append(('PASS ' if ok else 'FAIL ') + t)
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS + ['--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 960, 'height': 540}); pg.on('pageerror', lambda e: out.append(f'FAIL page error {e}'))
        await pg.goto(f'http://localhost:{PORT}/{PAGE}#map=skydock&mode=tdm'); await ready(pg); await pg.evaluate("document.getElementById('play').click()")
        if '--shots' in sys.argv:
            from PIL import Image
            for what, every in (('nade', 4), ('toss', 2), ('slide', 2), ('reload', 4), ('nadereload', 3)):
                fr = [Image.open(io.BytesIO(base64.b64decode(x.split(',')[1]))).resize((480, 270)) for x in await pg.evaluate(f"__film('{what}', {every})")]
                s = Image.new('RGB', (480 * 4, 270 * ((len(fr) + 3) // 4))); [s.paste(f, (480 * (i % 4), 270 * (i // 4))) for i, f in enumerate(fr)]; s.save(f"{OUT}/trans_{what}{os.environ.get('TAG', '')}.jpg", quality=85)
        for k in (30, 110):
            w = await pg.evaluate(f"__slide('rifle', 'walk', {k})"); s = await pg.evaluate(f"__slide('rifle', 'slide', {k})")
            must(w['ok'] and s['ok'] and s['slid'] and s['turn'] < w['turn'] * 1.35 and s['jolt'] < w['jolt'] * 1.5 and s['settle'] < 0.45, f'sprint of {k / 60:.1f} s into a slide as calm as into a walk\n     walk  {w}\n     slide {s}')
        for g in GUNS:
            for args in ('false', 'true', 'false, 25'):
                r = await pg.evaluate(f"__reload('{g}', {args})")
                if r.get('err'): out.append(f'  -- {g} {args}: {r}'); continue
                must(r['arm'] <= r['over'] and r['atEnd'] < 0.5 and r['jump'] < 8, f'{g} ({args}): the arm is home when the reload ends, and gets there evenly {r}')
        r = await pg.evaluate('__pull()'); must(r['side'] < 40 and r['up'] < 60, f'overheated Ember: the left wrist never bends further than a wrist can {r}'); falls = []
        for a in ('1.0', '0.05', '1.6', "1.0, 'sprint'"):
            r = await pg.evaluate(f'__nade({a})'); must(r['turn'] < 9 and r['toss'] < 14 and r['move'] < 4 and r['hue'] < 0.2 and 'cut' not in r, f'grenade held {a}: nothing snaps {r}'); must(r['gone'] is not None and r['gone'] < -0.5, f'grenade held {a}: the pin falls out of view before it disappears ({r["gone"]})'); falls.append(r['path'])
        must(all(abs(p - q) < 0.02 for f in falls[1:3] for u, v in zip(falls[0], f) for p, q in zip(u, v)) and len({len(f) for f in falls[:3]}) == 1, f'the pin falls the same way however long you hold {falls[:3]}')
        r = await pg.evaluate('__lateCall()'); must(r['during'] and not r['after'], f'bots call no strike once the match is over {r}')
        for how in ('again', 'menu', 'next'):
            r = await pg.evaluate(f"__sound('{how}')"); must(r.get('before', 0) > 0 and r['after'] == 0 and r['late'] == 0 and r['strikes'] == 0 and r['back'], f'{how}: the last battle falls silent {r}')
            await pg.evaluate("document.getElementById('play').click()")
        await b.close()
    srv.terminate(); print('\n'.join(out)); bad = any(x.startswith('FAIL') for x in out); print('TRANSITIONS: ' + ('FAILED' if bad else 'ALL PASS')); return bad
sys.exit(asyncio.run(main()))

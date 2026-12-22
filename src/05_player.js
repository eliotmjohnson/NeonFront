
// =====================================================================  input
const input = { down: new Set(), pressed: new Set(), mdx: 0, mdy: 0, fire: false, ads: false, locked: false };
addEventListener('keydown', e => {
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'AltLeft', 'AltRight'].includes(e.code) && game.state === 'play') e.preventDefault();
  if (!e.repeat) input.pressed.add(e.code);
  input.down.add(e.code);
});
addEventListener('keyup', e => input.down.delete(e.code));
addEventListener('blur', () => { input.down.clear(); input.fire = input.ads = false; });
addEventListener('mousemove', e => {
  if (game.state !== 'play') return;
  if (input.locked || document.pointerLockElement) { input.mdx += e.movementX || 0; input.mdy += e.movementY || 0; }
  else if (e.buttons) { input.mdx += (e.movementX || 0) * 1.5; input.mdy += (e.movementY || 0) * 1.5; }
});
addEventListener('mousedown', e => {
  if (game.state !== 'play') return;
  if (e.button === 0) { input.fire = true; input.pressed.add('Fire'); }
  if (e.button === 2) input.ads = true;
  if (e.button === 3 || e.button === 4) input.pressed.add('KeyV');
});
addEventListener('mouseup', e => { if (e.button === 0) input.fire = false; if (e.button === 2) input.ads = false; });
addEventListener('wheel', e => { if (game.state === 'play') input.pressed.add('Swap'); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());

// =====================================================================  first-person weapon models
const VM = { root: new THREE.Group(), rifle: new THREE.Group(), scatter: new THREE.Group(), muzzle: [V3(0, -0.05, -0.41), V3(0, -0.046, -0.39)] };
{
  const gun = new THREE.MeshStandardMaterial({ color: 0x15171d, metalness: 0.85, roughness: 0.32, envMapIntensity: 0.35 });
  const poly = new THREE.MeshStandardMaterial({ color: 0x23262e, metalness: 0.2, roughness: 0.65, envMapIntensity: 0.25 });
  const neon = c => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.15) });
  const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 18);
  // Part positions are written in centimetres as (forward, right, up), like the Unreal version.
  const part = (grp, geo, mat, [fx, ry, uz], [sf, sr, su], rotPitchDeg = 0, along = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ry / 100, uz / 100, -fx / 100);
    if (along) { m.scale.set(sr / 100, sf / 100, su / 100); m.rotation.x = Math.PI / 2; }
    else { m.scale.set(sr / 100, su / 100, sf / 100); m.rotation.x = THREE.MathUtils.degToRad(rotPitchDeg); }
    grp.add(m); return m;
  };
  const R = VM.rifle, S = VM.scatter, cyan = NEON.cyan, orange = new THREE.Color(1, 0.4, 0.05);
  part(R, unitBox, gun, [0, 0, -6.5], [30, 5, 7.5]);
  part(R, unitBox, poly, [20, 0, -6], [13, 5.8, 6]);
  part(R, cyl, gun, [31, 0, -5], [14, 1.8, 1.8], 0, true);
  part(R, cyl, neon(cyan), [38.5, 0, -5], [3, 3, 3], 0, true);
  // Detachable energy magazine, its in-hand double and the charging handle (animated by the reloads).
  const buildMag = () => {
    const m = new THREE.Group();
    part(m, unitBox, poly, [0, 0, 0], [4.5, 3, 10]);
    part(m, unitBox, gun, [0, 0, 4.6], [4.8, 3.3, 1]);
    part(m, unitBox, neon(cyan), [-2.3, 0, -1], [0.3, 1.6, 6.5]);
    return m;
  };
  VM.mag = buildMag(); VM.mag.position.set(0, -0.135, -0.05); VM.mag.rotation.x = THREE.MathUtils.degToRad(12); R.add(VM.mag);
  VM.magRest = { p: VM.mag.position.clone(), r: VM.mag.rotation.x };
  VM.dropMag = buildMag(); VM.dropMag.visible = false;
  VM.charge = new THREE.Group(); VM.charge.position.set(-0.026, -0.05, 0.07); R.add(VM.charge);
  part(VM.charge, unitBox, gun, [0, -0.6, 0], [3.2, 1.4, 1.6]); part(VM.charge, unitBox, gun, [-1, -1.6, 0], [1.2, 1.2, 1.6]);
  part(VM.charge, unitBox, neon(cyan), [-1, -2.25, 0], [1, 0.2, 1]);
  part(R, unitBox, poly, [-13, 0, -7.5], [7, 4, 6]);
  part(R, unitBox, poly, [-5, 0, -12.5], [3.2, 2.8, 7], -14);
  part(R, unitBox, gun, [2, 0, -2.2], [8, 4, 1.2]);
  part(R, unitBox, gun, [2, -2.3, 0], [6, 0.5, 3.6]);
  part(R, unitBox, gun, [2, 2.3, 0], [6, 0.5, 3.6]);
  part(R, unitBox, gun, [2, 0, 2], [6, 5.1, 0.5]);
  part(R, unitBox, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.15) }), [4, 0, 0], [0.18, 0.18, 0.18]);
  part(R, unitBox, neon(cyan), [1, -2.6, -5], [24, 0.3, 0.6]);
  part(R, unitBox, neon(cyan), [1, 2.6, -5], [24, 0.3, 0.6]);
  part(R, unitBox, neon(cyan), [-6, 0, -2.6], [7, 2.4, 0.6]);

  part(S, unitBox, gun, [1, 0, -7], [34, 6.5, 9]);
  part(S, cyl, gun, [28, -1.7, -4.6], [20, 2.6, 2.6], 0, true);
  part(S, cyl, gun, [28, 1.7, -4.6], [20, 2.6, 2.6], 0, true);
  VM.fore = part(S, unitBox, poly, [22, 0, -9.5], [11, 7.2, 4.5]); VM.foreRest = VM.fore.position.z;
  part(S, unitBox, neon(orange), [6, -3.4, -6.5], [6, 0.3, 2]);   // shell port on the left side
  part(S, unitBox, poly, [4, 0, -13], [7, 4.6, 5]);
  part(S, unitBox, poly, [-13, 0, -8], [7, 4.6, 6.5]);
  part(S, unitBox, poly, [-5, 0, -13.5], [3.2, 2.8, 7], -14);
  part(S, unitBox, gun, [-3, -1.4, -1.6], [1.2, 0.8, 2.2]);
  part(S, unitBox, gun, [-3, 1.4, -1.6], [1.2, 0.8, 2.2]);
  part(S, unitBox, neon(orange), [34, 0, -1.8], [0.8, 0.5, 1.4]);
  part(S, unitBox, neon(orange), [2, -3.35, -6], [28, 0.3, 0.9]);
  part(S, unitBox, neon(orange), [2, 3.35, -6], [28, 0.3, 0.9]);

  VM.root.add(VM.rifle, VM.scatter, VM.dropMag);
  // Armoured gloves and forearms. Forearms run from each hand to a fixed elbow point just off screen.
  const glove = new THREE.MeshStandardMaterial({ color: 0x2a2e38, metalness: 0.45, roughness: 0.5, envMapIntensity: 0.3 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x1a1d25, metalness: 0.6, roughness: 0.42, envMapIntensity: 0.3 });
  const mkHand = (side) => {
    const h = new THREE.Group();
    part(h, unitBox, glove, [0, 0, 0], [7, 3.4, 4.2]);
    part(h, unitBox, glove, [3.6, 0.6 * side, -1.6], [3, 3.6, 3]);
    part(h, unitBox, sleeve, [-2.6, 0, 1.6], [3, 3.2, 1.2]);
    part(h, unitBox, neon(cyan), [-2.6, 0, 2.3], [2, 0.4 * 3, 0.3]);
    const arm = new THREE.Group(), a = new THREE.Mesh(unitBox, sleeve); a.scale.set(0.046, 0.042, 1); a.position.z = 0.5; arm.add(a);
    const t = new THREE.Mesh(unitBox, neon(cyan)); t.scale.set(0.004, 0.012, 0.7); t.position.set(0.028 * side, 0.008, 0.45); arm.add(t);
    VM.root.add(h, arm);
    return { h, arm };
  };
  const L = mkHand(-1), Rh = mkHand(1);
  VM.lh = L.h; VM.larm = L.arm; VM.rh = Rh.h; VM.rarm = Rh.arm;
  VM.lElbow = V3(-0.2, -0.36, 0.1); VM.rElbow = V3(0.14, -0.42, 0.14);
  VM.rh.position.set(0.004, -0.122, 0.045); VM.rh.rotation.set(0.25, 0, 0.1);
  // An energy shell for the scatter gun, carried by the left hand.
  VM.shell = new THREE.Group(); VM.lh.add(VM.shell);
  part(VM.shell, cyl, neon(orange), [4, 0, 0], [5, 1.8, 1.8], 0, true);
  part(VM.shell, cyl, gun, [1.2, 0, 0], [1.2, 2, 2], 0, true);
  VM.shell.visible = false;
  // Frag held in the left hand while the pin is pulled / cooking (camera space, not attached to the gun).
  VM.gren = new THREE.Group();
  const gb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshStandardMaterial({ color: 0x15171d, metalness: 0.85, roughness: 0.3 }));
  VM.grenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.01, 18), new THREE.MeshBasicMaterial({ color: NEON.cyan.clone().multiplyScalar(2) }));
  VM.grenPin = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 8, 16), new THREE.MeshStandardMaterial({ color: 0xb8bcc6, metalness: 1, roughness: 0.25 }));
  VM.grenPin.position.set(0.018, 0.03, 0); VM.grenPin.rotation.y = Math.PI / 2;
  const glove2 = new THREE.Mesh(unitBox, glove); glove2.scale.set(0.05, 0.03, 0.06); glove2.position.set(0, -0.03, 0.012);
  VM.gren.add(gb, VM.grenBand, VM.grenPin, glove2); VM.gren.visible = false; vmScene.add(VM.gren);
  VM.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  VM.flash.scale.setScalar(0.06); VM.root.add(VM.flash);
  VM.light = new THREE.PointLight(0x66ddff, 0, 2, 2); VM.root.add(VM.light);
  vmScene.add(VM.root, new THREE.HemisphereLight(0x8a7cff, 0x101018, 0.4));
  const key = new THREE.DirectionalLight(0xffb48a, 1.3); key.position.set(-1, 1.2, 0.6); vmScene.add(key);
  const fill = new THREE.DirectionalLight(0x5fd4ff, 0.5); fill.position.set(1, 0.2, -0.4); vmScene.add(fill);
}
const HIP = V3(0.12, -0.092, -0.3), ADS = V3(0, 0, -0.27);

// =====================================================================  the player
class Player extends Combatant {
  constructor() {
    super(TEAM.V, 'YOU');
    this.isPlayer = true;
    this.shake = 0;
  }
  spawn(pos, yaw) {
    Object.assign(this, { dead: false, health: 100, lastDamage: -100, reloading: false, grenades: 2, nextFire: 0, nextMelee: 0, nextThrow: 0, switchReady: 0 });
    this.give([WEAPONS.rifle, WEAPONS.scatter]);
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.onGround = true;
    Object.assign(this, { crouch: false, slide: false, slideEnd: 0, sprint: false, boostUsed: false, padCd: 0, sprintBlock: 0,
      ads: 0, sprintA: 0, kick: 0, bloom: 0, swap: 1, bob: 0, bobPos: true, melee: 0, throwA: 0, gn: null, holdA: 0, sway: { x: 0, y: 0 },
      eyeCur: 1.65, prone: false, proneA: 0, lastCTap: -9, cHoldFrom: undefined, roll: 0, flashT: -1, hitT: -100, hitKill: false, hitHead: false, dmgInd: [], hurtT: -100, consumed: false, shake: 0 });
    this.height = 1.85; this.eye = 1.65;
    this.onSwitch(); VM.root.visible = true;
  }
  spreadDeg() {
    const w = this.weapon;
    let s = lerp(w.hip, w.ads, this.ads);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    s *= 1 + clamp(sp / 8.2, 0, 1.5) * 0.8 * (1 - this.ads);
    if (!this.onGround) s *= 1.8;
    if (this.crouch) s *= 0.8;
    if (this.prone) s *= 0.55;
    if (w.pellets <= 1) s += this.bloom * (1 - this.ads * 0.75);
    return s;
  }
  tracerColor() { return this.weapon.tracer; }
  eyePos(out = V3()) { return out.copy(camera.position); }
  aimDir(out = V3()) { return camera.getWorldDirection(out); }
  muzzlePos(out = V3()) {
    VM.root.updateMatrixWorld(true);
    const local = (this.cur === 0 ? VM.rifle : VM.scatter).localToWorld(VM.muzzle[this.cur].clone());
    return out.copy(local).applyQuaternion(camera.quaternion).add(camera.position);
  }
  onSwitch() { VM.rifle.visible = this.cur === 0; VM.scatter.visible = this.cur === 1; this.swap = 1; this.bloom = 0; this.ra = null; VM.dropMag.visible = false; }
  startReload() { startPlayerReload(this); }
  onLanded() { play2D('land', 0.15); this.boostUsed = false; camLand(this, -this.airVy); }
  onFired(R) {
    const w = this.weapon, k = lerp(1, 0.6, this.ads);
    const ky = THREE.MathUtils.degToRad(rand(-1, 1) * w.kickY * k);
    this.pitch = clamp(this.pitch + THREE.MathUtils.degToRad(w.kickP * k * rand(0.8, 1.2)), -1.5, 1.5);
    this.yaw += ky;
    this.kick = Math.min(this.kick + (w.pellets > 1 ? 1.6 : 0.7), 2); this.bloom = Math.min(this.bloom + 0.35, 3);
    this.flashT = gameTime; this.sprintBlock = gameTime + 0.25;
    if (R.hit) { this.hitT = gameTime; this.hitKill = R.kill; this.hitHead = R.head; play2D(R.kill ? 'kill' : R.head ? 'headhit' : 'hit', R.kill ? 0.9 : 0.8); }
    if (this.mag.mag <= 0) this.startReload();
  }
  onDamaged(amount, source, dir) {
    if (source && source.team !== this.team) noteEnemy(this.team, source);
    this.hitFlash = Math.min(1, (this.hitFlash || 0) + 0.35 + amount / 60);
    this.dmgInd.push({ from: source ? source.pos.clone() : V3().copy(this.pos).addScaledVector(dir, -5), t: gameTime });
    if (this.dmgInd.length > 6) this.dmgInd.shift();
    addTrauma(this, amount / 60);
    if (gameTime - this.hurtT > 0.3) { this.hurtT = gameTime; play2D('hurt', 0.8, rand(0.9, 1.1)); }
  }
  onDeath() { input.fire = false; VM.root.visible = false; play2D('explode', 0.5, 1.4); }

  update(dt) {
    super.update(dt);
    const T = gameTime;
    this.dmgInd = this.dmgInd.filter(d => T - d.t < 1.5);
    if (this.dead) { this.updateCamera(dt); return; }

    // Look
    const sens = 0.0022 * settings.sens * lerp(1, settings.adsSens, this.ads);
    this.yaw -= input.mdx * sens;
    this.pitch = clamp(this.pitch - input.mdy * sens * (settings.invert ? -1 : 1), -1.5, 1.5);
    this.sway.x = clamp(this.sway.x + input.mdx * 0.002, -3, 3); this.sway.y = clamp(this.sway.y + input.mdy * 0.002, -3, 3);
    applyPadLook(this, dt);   // controller right stick + aim assist

    // Infinite reserve ammo (setting, on by default): the reserve is kept topped up; you still reload mags.
    if (settings.infAmmo) for (let i = 0; i < this.ammo.length; i++) this.ammo[i].reserve = this.weapons[i].reserve;
    // Before GO you can look around, aim, reload and swap, but not move, shoot or throw.
    const held = !game.live || game.over;   // countdown and post-match: look only
    // Countdown: you can still aim, reload and swap. Match over: looking around only.
    const P = game.over ? new Set() : held ? new Set([...input.pressed].filter(k => /^(Digit|KeyQ|KeyR|Swap|Bracket)/.test(k))) : input.pressed;
    const D = held ? new Set() : input.down;
    if (held) { this.vel.x = this.vel.z = 0; this.consumed = true; }
    if (P.has('Space')) this.jump();
    // Stance (C / Ctrl, controller crouch button): tap toggles stand <-> crouch (or slides out of a sprint); HOLD it to
    // go prone. Tapping while prone gets you up to a crouch; jump stands you straight up. Crouched, the stand-up waits
    // for the release so holding to go prone doesn't flicker up to standing first.
    const cPress = P.has('KeyC') || P.has('ControlLeft'), cHeld = D.has('KeyC') || D.has('ControlLeft');
    const HOLD = 0.38;
    if (cPress) {
      this.cHoldFrom = T; this.cStandOnRelease = false; this.cHoldUsed = false;
      if (this.prone) { this.setStance('crouch'); this.cHoldUsed = true; }
      else if (this.crouch && !this.slide) this.cStandOnRelease = true;
      else this.toggleCrouch();
    }
    if (cHeld && this.cHoldFrom !== undefined && !this.cHoldUsed && !this.prone && !this.slide && this.onGround && T - this.cHoldFrom > HOLD) { this.setStance('prone'); this.cHoldUsed = true; this.cStandOnRelease = false; }
    if (!cHeld && this.cHoldFrom !== undefined) {
      if (this.cStandOnRelease && !this.cHoldUsed && T - this.cHoldFrom <= HOLD) this.toggleCrouch();
      this.cHoldFrom = undefined; this.cStandOnRelease = false;
    }
    if (P.has('KeyR')) this.startReload();
    if (P.has('Digit1')) this.switchTo(0);
    if (P.has('Digit2')) this.switchTo(1);
    if (P.has('KeyQ') || P.has('Swap')) this.switchTo((this.cur + 1) % this.weapons.length);
    if (P.has('KeyG') && !this.gn && this.grenades > 0 && T >= this.nextThrow) this.startGrenade();
    this.updateGrenade(T, D);
    if (P.has('KeyV')) { const R = this.tryMelee(); if (R.fired) { if (this.ra && !this.ra.cancelT) cancelPlayerReload(this); this.melee = 1; this.sprint = false; this.sprintBlock = T + 0.4; if (R.hit) { this.hitT = T; this.hitKill = R.kill; this.hitHead = false; play2D(R.kill ? 'kill' : 'hit', 0.8); } } }
    if (P.has('KeyF')) this.useStreak();
    if (P.has('BracketRight')) { settings.sens = clamp(settings.sens * 1.15, 0.1, 6); saveSettings(); hud.toast(`Mouse sensitivity ${settings.sens.toFixed(2)}`); }
    if (P.has('BracketLeft')) { settings.sens = clamp(settings.sens / 1.15, 0.1, 6); saveSettings(); hud.toast(`Mouse sensitivity ${settings.sens.toFixed(2)}`); }
    // Right-click aims. Sprint: hold Shift (or Option/Alt), or double-tap W and keep holding it.
    const aimHeld = input.ads && !game.over;
    if (P.has('KeyW')) { if (T - (this.lastWTap || -1) < 0.3) this.sprintLatch = true; this.lastWTap = T; }
    if (!D.has('KeyW')) this.sprintLatch = false;
    const [fwd, str] = held ? [0, 0] : padMove(D);
    const sprintHeld = this.sprintLatch || D.has('PadSprint') || D.has('ShiftLeft') || D.has('ShiftRight') || D.has('AltLeft') || D.has('AltRight');
    if (sprintHeld && (this.crouch || this.prone) && !this.slide && fwd > 0.3) this.setStance('stand');

    // Move
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wish = V3(-sy * fwd + cy * str, 0, -cy * fwd - sy * str); if (wish.lengthSq() > 1) wish.normalize();
    this.sprint = sprintHeld && fwd > 0 && !aimHeld && !this.crouch && !this.prone && this.onGround && T >= this.sprintBlock && !this.slide;
    const speed = this.sprint ? 8.2 : this.prone ? 1.25 : this.crouch ? 2.6 : lerp(5.2, 3.2, this.ads);
    const hv = V3(this.vel.x, 0, this.vel.z);
    if (this.slide) {
      const s = Math.max(0, hv.length() - 4.2 * dt);
      hv.setLength(s);
      if (T > this.slideEnd || s < 3 || !this.onGround) this.slide = false;
    } else if (this.onGround) {
      const target = wish.clone().multiplyScalar(speed), dv = target.sub(hv), len = dv.length();
      if (len > 0) hv.addScaledVector(dv, Math.min(1, 55 * dt / len));
    } else {
      const before = hv.length();
      hv.addScaledVector(wish, 14 * dt);
      const cap = Math.max(before, speed); if (hv.length() > cap) hv.setLength(cap);
    }
    this.vel.x = hv.x; this.vel.z = hv.z;
    this.airVy = this.vel.y; const vBefore = Math.hypot(this.vel.x, this.vel.z);
    moveBody(this, dt);
    camAccel(this, vBefore, dt);

    // Jump pads
    if (this.onGround && T > this.padCd) for (const p of PADS) {
      if (Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < 1.2 && this.pos.y < 0.3) {
        this.vel.x *= 0.6; this.vel.z *= 0.6; this.vel.y = 11.5; this.onGround = false; this.boostUsed = false; this.padCd = T + 0.5;
        play2D('pad', 0.8); burst(V3(p.x, 0.1, p.z), NEON.green, 24, 5, 0.6); break;
      }
    }

    // Shoot
    const wantAds = aimHeld && !this.sprint && !this.slide && !this.gn;
    this.ads = approach(this.ads, wantAds ? 1 : 0, dt / 0.17);
    if (P.has('Fire') && !held) this.consumed = false;
    // Firing during a reload cancels it: you keep what you had, the gun snaps back up quickly.
    // Firing cancels a reload only with a NEW trigger pull made during it. If you were still holding the trigger when
    // the mag ran dry (auto-reload), the reload plays out in full instead of cutting off the moment a round is in.
    if (this.ra && !input.fire) this.ra.trigUp = true;
    if (input.fire && !held && this.ra && this.ra.trigUp && !this.ra.cancelT && this.mag.mag > 0 && !this.sprint) cancelPlayerReload(this);
    tickPlayerReload(this, T);
    if (input.fire && !held && !(this.ra && !this.ra.cancelT) && (this.weapon.auto || !this.consumed)) {
      if (this.sprint) { this.sprintBlock = T + 0.35; this.sprint = false; this.nextFire = Math.max(this.nextFire, T + 0.12); }
      else if (this.tryFire().fired) { this.consumed = true; padRumble(this.cur === 0 ? 0.05 : 0.12, this.cur === 0 ? 0.15 : 0.75, this.cur === 0 ? 0.45 : 0.6); }
    }
    this.updateViewModel(dt);
    this.updateCamera(dt);
  }

  setStance(s) {
    if (s === 'prone') { if (this.prone) return; this.prone = true; this.crouch = false; this.height = 0.62; this.eye = 0.42; this.sprint = false; this.sprintLatch = false; play2D('land', 0.45, 0.75); camKick(this, -0.6, -0.25, 0.15); return; }
    const wasProne = this.prone; this.prone = false;
    if (s === 'crouch') { this.crouch = false; this.setCrouch(true); }
    else { this.crouch = true; this.setCrouch(false); }
    if (wasProne) { play2D('swap', 0.3, 0.7); this.sprintBlock = gameTime + 0.35; }
  }
  setCrouch(on) {
    if (on === this.crouch && !this.prone) return;
    this.prone = false;
    this.crouch = on; this.height = on ? 1.2 : 1.85; this.eye = on ? 1.05 : 1.65;
  }
  toggleCrouch() {
    if (this.slide) return;
    if (this.sprint && this.onGround) {
      this.setCrouch(true); this.slide = true; this.sprint = false; this.slideEnd = gameTime + 0.85;
      const d = V3(this.vel.x, 0, this.vel.z); if (d.lengthSq() < 0.01) dirFrom(this.yaw, 0, d);
      d.setY(0).setLength(11.5); this.vel.x = d.x; this.vel.z = d.z;
      play2D('boost', 0.45, 0.7);
    } else this.setCrouch(!this.crouch);
  }
  jump() {
    if (this.prone) { this.setStance('stand'); return; }
    if (this.slide || this.crouch) {
      const wasSlide = this.slide; this.slide = false; this.setCrouch(false);
      if (this.onGround) { this.vel.y = 5.4 * (wasSlide ? 1.05 : 1); this.onGround = false; }
      return;
    }
    if (this.onGround) { this.vel.y = 5.4; this.onGround = false; camKick(this, 0.25, 0.25, 0); }
    else if (!this.boostUsed) {
      this.boostUsed = true;
      const D = input.down, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const [f, s] = padMove(D);
      const wish = V3(-sy * f + cy * s, 0, -cy * f - sy * s); if (wish.lengthSq() > 1) wish.normalize();
      this.vel.x = this.vel.x * 0.8 + wish.x * 3.2; this.vel.z = this.vel.z * 0.8 + wish.z * 3.2; this.vel.y = 6.4;
      play2D('boost', 0.7); burst(V3(this.pos.x, this.pos.y + 0.2, this.pos.z), NEON.cyan, 16, 3, 0.4);
    }
  }
  // Frag: press G to pull the pin (0.38 s). Keep holding to cook: the fuse runs from the pin pull, so let go
  // early for a long fuse or late for an airburst. Hold too long and it goes off in your hand.
  // A tap still pulls the pin and winds up before it leaves your hand.
  startGrenade() {
    this.gn = { t0: gameTime, pinned: false, releaseAt: -1, throwAt: -1 };
    this.ra = null; this.reloading = false; this.sprint = false; this.sprintLatch = false;
    play2D('swap', 0.35, 1.5);
  }
  updateGrenade(T, D) {
    const g = this.gn; if (!g) return;
    if (game.over) { this.gn = null; return; }   // match ended with the pin pulled: put it away
    const PIN = 0.38, WIND = 0.22, held = D.has('KeyG') && !this.dead;
    g.held = held && g.releaseAt < 0;   // the COOKING readout only shows while you're actually holding the button
    this.nextFire = Math.max(this.nextFire, T + 0.1); this.sprintBlock = T + 0.2;
    if (!g.pinned && T - g.t0 >= PIN) { g.pinned = true; g.lastTick = T; play2D('empty', 0.9, 1.5); play2D('magout', 0.45, 1.6); }
    if (g.pinned) {
      g.cookT = T - g.t0 - PIN;
      if (T - g.lastTick >= 0.5 && g.throwAt < 0) { g.lastTick = T; play2D('beep', 0.25, g.cookT > GREN_FUSE - 0.8 ? 1.5 : 1.15); }
      if (g.cookT >= GREN_FUSE) {          // cooked off in your hand
        const at = this.eyePos().add(V3(0, -0.3, 0));
        this.nextThrow = 0; if (this.throwGrenade(at, V3(0, 0, 0), GREN_FUSE)) GRENADES[GRENADES.length - 1].inHand = true; this.gn = null; return;
      }
    }
    if (!held && g.releaseAt < 0) g.releaseAt = T;
    if (g.releaseAt >= 0 && g.throwAt < 0 && g.pinned) { g.throwAt = T + WIND; play2D('throw', 0.5, 0.9); }
    if (g.throwAt >= 0 && T >= g.throwAt) {
      const f = this.aimDir(), right = V3(1, 0, 0).applyQuaternion(camera.quaternion), up = V3(0, 1, 0).applyQuaternion(camera.quaternion);
      const start = this.eyePos().addScaledVector(f, 0.4).addScaledVector(right, -0.1).addScaledVector(up, -0.05);
      const vel = f.clone().multiplyScalar(18).add(V3(0, 3.1, 0)).addScaledVector(this.vel, 0.5);   // ~25% further than before
      if (this.throwGrenade(start, vel, g.cookT || 0)) { this.throwA = 1; this.sprintBlock = T + 0.4; }
      this.gn = null;
    }
  }
  useStreak() {
    const o = this.eyePos(), d = this.aimDir(), t = rayWorld(o, d, 200);
    const aim = t === Infinity ? o.clone().addScaledVector(d, 40).setY(0) : o.clone().addScaledVector(d, t);
    if (!game.useReward(this, aim)) play2D('empty', 0.6);
  }

  updateViewModel(dt) {
    const T = gameTime;
    this.sprintA = damp(this.sprintA, this.sprint ? 1 : 0, 10, dt);
    this.kick = damp(this.kick, 0, 14, dt); this.bloom = damp(this.bloom, 0, 4, dt);
    this.swap = approach(this.swap, 0, dt / 0.35); this.melee = approach(this.melee, 0, dt / 0.35); this.throwA = approach(this.throwA, 0, dt / 0.5); this.holdA = approach(this.holdA, this.gn ? 1 : 0, dt / 0.18); this.proneA = approach(this.proneA || 0, this.prone ? 1 : 0, dt / 0.35);
    this.sway.x = damp(this.sway.x, 0, 8, dt); this.sway.y = damp(this.sway.y, 0, 8, dt);
    const sp = Math.hypot(this.vel.x, this.vel.z), grounded = this.onGround && !this.slide;
    // Step rhythm per stance: crouch-walk is a slower, heavier step; prone is a slow crawl.
    if (grounded) this.bob += dt * (this.prone ? (sp / 1.25) * 4.2 : this.crouch ? (sp / 2.6) * 6.5 : (sp / 5.2) * 9);
    const pos = Math.sin(this.bob) >= 0;
    if (pos !== this.bobPos && grounded && sp > 1.5) play2D('step', this.sprint ? 0.045 : 0.025, rand(0.9, 1.1));   // your own steps: barely there
    this.bobPos = pos;
    const bobAmt = (grounded ? clamp(sp / 5.2, 0, 1.6) : 0) * (1 - this.ads * 0.85);
    const RA = reloadPose(this, T), nonAds = 1 - this.ads * 0.75;
    const mel = Math.sin(this.melee * Math.PI), thr = Math.sin(this.throwA * Math.PI);
    const p = V3().lerpVectors(HIP, ADS, this.ads);
    p.x += Math.sin(this.bob) * 0.009 * bobAmt - this.sway.x * 0.006 * nonAds - 0.04 * this.sprintA - 0.08 * mel;
    p.y += -Math.abs(Math.cos(this.bob)) * 0.007 * bobAmt + this.kick * 0.004 * (1 - this.ads) + this.sway.y * 0.006 * nonAds
      - 0.03 * this.sprintA - 0.14 * this.swap - 0.18 * thr - 0.2 * this.holdA - (this.slide ? 0.02 : 0);
    p.z += this.kick * 0.025 - 0.12 * mel + 0.02 * this.sprintA;
    // Aiming down sights: keep the reload subtle so the sights stay roughly on target.
    if (this.ads > 0) { const k = 1 - 0.75 * this.ads; RA.g = RA.g.map((v, i) => v * (i === 5 ? k * 0.8 : k)); }
    p.x += RA.g[0]; p.y += RA.g[1]; p.z += RA.g[2];
    VM.root.position.copy(p);
    VM.root.rotation.set(
      THREE.MathUtils.degToRad(this.kick * 1.6 - 12 * this.sprintA - 25 * this.swap - 20 * thr - 28 * this.holdA + RA.g[3]),
      THREE.MathUtils.degToRad(28 * this.sprintA - this.sway.x * 1.5 * nonAds + 30 * mel + RA.g[4]),
      THREE.MathUtils.degToRad(18 * this.sprintA + (this.slide ? 12 : 0) - 40 * mel + RA.g[5]), 'YXZ');
    applyReloadPose(this, RA, dt);
    // Held frag: rises into view on the left; pin pops off when pulled, band flashes faster as the fuse runs down.
    const g = this.gn, ha = this.holdA;
    VM.gren.visible = ha > 0.02;
    if (VM.gren.visible) {
      const winding = g && g.throwAt >= 0 ? clamp(1 - (g.throwAt - T) / 0.22, 0, 1) : 0;
      VM.gren.position.set(-0.15 + 0.06 * winding, lerp(-0.3, -0.135, ha) + 0.06 * winding, -0.36 + 0.08 * winding);
      VM.gren.rotation.set(0.3 + winding * 1.2, T * 0.0, 0.2);
      VM.grenPin.visible = !g || !g.pinned;
      const left = g && g.cookT !== undefined ? GREN_FUSE - g.cookT : GREN_FUSE, rate = left < 0.8 ? 14 : left < 1.5 ? 8 : 4;
      VM.grenBand.material.color.copy(g && g.pinned ? NEON.red : NEON.cyan).multiplyScalar(g && g.pinned ? 1.2 + 1.6 * (0.5 + 0.5 * Math.sin(T * rate * Math.PI)) : 2);
    }
    const on = T - this.flashT < 0.035;
    const mz = VM.muzzle[this.cur], grp = this.cur === 0 ? VM.rifle : VM.scatter;
    VM.flash.visible = on; VM.flash.position.copy(mz).add(grp.position);
    VM.flash.material.color.copy(this.weapon.tracer).multiplyScalar(2.2);
    VM.flash.material.rotation = rand(0, 6);
    VM.light.position.copy(VM.flash.position); VM.light.color.copy(this.weapon.tracer); VM.light.intensity = on ? 0.8 : 0;
    if (on) flash(this.muzzlePos(), this.weapon.tracer, 6, 0.05, 6);
  }

  updateCamera(dt) {
    const T = gameTime;
    if (this.dead) {
      const a = clamp((T - this.deathTime) / 0.9, 0, 1), e = 1 - (1 - a) * (1 - a);
      camera.position.set(this.pos.x, this.pos.y + lerp(this.eyeCur, 0.35, e), this.pos.z);
      camera.rotation.set(lerp(this.pitch, -0.2, e), this.yaw, lerp(0, 1.2, e));
      return;
    }
    this.eyeCur = damp(this.eyeCur, this.eye, 12, dt);
    const C = cameraRig(this, dt);
    const ry = this.yaw, rx = Math.cos(ry), rz = -Math.sin(ry);            // camera right vector on the ground
    camera.position.set(this.pos.x + rx * C.x, this.pos.y + this.eyeCur + C.y, this.pos.z + rz * C.x);
    this.roll = damp(this.roll, this.slide ? -0.06 : 0, 8, dt);
    camera.rotation.set(this.pitch + C.pitch, this.yaw + C.yaw, this.roll + C.roll);
    const fov = settings.fov || baseHFov, hf = lerp(fov + 8 * this.sprintA, fov * this.weapon.adsFov / 90, this.ads);
    const f = vfov(hf);
    if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
}

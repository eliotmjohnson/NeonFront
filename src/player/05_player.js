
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
// One swap per scroll: a trackpad or Magic Mouse sends events for a second after the flick, so a new scroll starts only after a short silence.
let wheelT = -1e9;
addEventListener('wheel', e => {
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;   // sideways
  const fresh = e.timeStamp - wheelT > 200; wheelT = e.timeStamp;
  if (fresh && game.state === 'play') input.pressed.add('Swap');
}, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());

const HIP = V3(0.12, -0.092, -0.3), ADS = V3(0, 0, -0.27);
// Looking through a full-screen scope? (v: the player, or a watched bot.) Working the bolt takes your eye off it.
// The gun you see in the hands: while switching that's still the old one, until it's out of view.
const heldGun = p => p.heldW || p.weapon;
function scopeOn(v) { return !!v && v.weapon && heldGun(v).scope === 'full' && v.ads > 0.93 && !v.dead; }
// Zoomed sights slow the view down to match, so the crosshair crosses the screen at the same speed.
const zoomSlow = p => lerp(1, Math.min(1, heldGun(p).adsFov / 62), p.ads);

const steadyHeld = D => D.has('PadSteady') || D.has('ShiftLeft') || D.has('ShiftRight') || D.has('AltLeft') || D.has('AltRight');

// =====================================================================  the player
// The gun has weight: shots, landings, turns in direction and stops push it, and a slightly loose spring brings it back to rest
// (always exactly back, so the sights stay true). x, v: right, up, back (m), then pitch, yaw, roll (radians).
const GSP = { x: [0, 0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0, 0], shot: -9, air: true, vy: 0, who: null };
function gunSpring(p, at, dt) {
  const { x, v } = GSP, loose = 1 - 0.8 * p.ads, w = p.weapon, k = w.move < 0.96 ? 150 : 210, c = 2 * 0.5 * Math.sqrt(k), sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), vx = p.vel.x * cs - p.vel.z * sn, vz = -p.vel.x * sn - p.vel.z * cs;
  if (GSP.who !== p) { GSP.who = p; GSP.s1 = GSP.s2 = GSP.sa = 0; x.fill(0); v.fill(0); GSP.shot = p.flashT ?? -9; }
  if ((p.flashT ?? -9) > GSP.shot) { const q = Math.min(2.2, w.punch) * loose; v[2] += 0.34 * q; v[3] += 0.75 * q; v[4] += rand(-0.35, 0.35) * q; v[5] += rand(-0.7, 0.7) * q; v[1] += 0.06 * q; } GSP.shot = p.flashT ?? -9;
  if (p.onGround && GSP.air) { const h = clamp(-GSP.vy / 8, 0, 1.2) * (1 - 0.6 * p.ads); v[1] -= 0.42 * h; v[3] -= 0.7 * h; } GSP.air = !p.onGround; GSP.vy = p.vel.y;
  GSP.s1 = damp(GSP.s1 || 0, vx, 9, dt); GSP.s2 = damp(GSP.s2 || 0, GSP.s1, 9, dt); GSP.sa = damp(GSP.sa || 0, Math.min(1, Math.abs(vx) / 5.2), 4, dt); const sx = GSP.s2 * (1 - p.ads);   // sideways: eased in and out, so the gun drifts and never swings past
  const want = [-sx * 0.0008, p.onGround ? 0 : clamp(-p.vel.y * 0.0022, -0.012, 0.016) * loose, vz * 0.0011 * loose, p.onGround ? 0 : clamp(p.vel.y * 0.006, -0.05, 0.04) * loose, 0, -sx * 0.0045], n = Math.max(1, Math.ceil(dt / 0.008)), h = Math.min(dt, 0.1) / n;
  for (let s = 0; s < n; s++) for (let i = 0; i < 6; i++) { v[i] += ((want[i] - x[i]) * k - v[i] * c) * h; x[i] += v[i] * h; }
  at.x += x[0]; at.y += x[1]; at.z += x[2];
}
// The path of the gun on the screen, measured frame by frame from a video Eliot chose (60 fps; where the muzzle is, in shares of the screen):
//  - Sights up: the gun rises first and slides in from the right after it, with a soft tail; sights down: it goes right first, then drops.
//    ax and ay are how far the sights are up, across and in height, each following p.ads (and so each gun's own aiming time) at its own pace.
//  - Sprint (a second video, 60 fps, his "better" one): the gun swings across the screen and then runs round a loop (LOOP: across, down) every
//    0.53 s, with one sharp dip and one small one (dip: 60% of what was measured, the full one was too much for Eliot). As the sprint goes on
//    the gun shifts (GP.late, `from` -> `to` seconds): first low, flat and to the left with a small swing, then higher, muzzle up, further right.
//  - Walking: a small figure of eight every 0.57 s. Neither goes with the footsteps' own beat (p.bob); GP.ph is the gun's.
const PATH = { inX: 24, inY: 48, outX: 45, outY: 15, cant: 24, at: [0.37, 0.69], turn: [12, 58, 30], wind: 0.05, run: 0.835, walk: 1.22, settle: 0.4, dip: 0.6, from: 0.4, to: 1.4, flat: -17, low: 0.11, left: 0.03, mid: -0.08, sway: 0.9, bob: 0.5, tip: 25, stop: 14 };
//  - Crawling (Eliot, 2026-12-28; not in the videos): the gun lies on its side and is dragged along, one elbow at a time (cx, cy: across and down).
//    It comes up as soon as you aim, fire, reload, throw or lie still.
const CRAWL = { at: [0.35, 0.76], turn: [2, 46, 48], in: 9, out: 22, rest: 7 };
const LOOP = [[-0.048, 0.078], [0.005, 0.036], [0.043, -0.012], [0.06, -0.037], [0.04, -0.01], [0.003, -0.021], [-0.04, -0.032], [-0.062, -0.002]];
function loopAt(ph, i) {   // smooth all the way round
  const u = (ph / (2 * Math.PI) % 1 + 1) % 1 * 8, k = Math.floor(u), t = u - k, [a, b, c, d] = [7, 0, 1, 2].map(q => LOOP[(k + q) % 8][i]);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
const GP = { who: null, on: 1, ax: 0, ay: 0, s1: 0, s: 0, u: 0, v: 0, nod: 0, ph: 0, bob: 0, off: 0, was: false, mx: 0, my: 0, t: 9, late: 1, gone: 9, c1: 0, c: 0, cx: 0, cy: 0, cz: 0, cr: 0 }, _pv = V3(), _pe = new THREE.Euler(), _pf = new THREE.Euler();
// Switching: `swap` goes to 1 (gone from view), the guns change places, and back to 0. It takes as long as the new gun's own switching time.
function takeGun(p) { const g = showGun(p.weapon.id); if (g.drop) g.drop.visible = false; p.heldW = p.weapon; p.swapId = null; p.swapAt = gameTime; }
function tickSwap(p, dt) {
  const d = Math.max(0.32, p.weapon.swap || 0.35);
  if (!p.swapId) p.swap = approach(p.swap, 0, dt / (p.swapUp || d * 0.6));
  else if (p.swapId === p.heldW.id) { p.swapId = null; p.heldW = p.weapon; }   // changed your mind on the way down
  else { p.swap = approach(p.swap, 1, dt / (d * 0.4)); if (p.swap >= 1) { p.ra = null; takeGun(p); } }
}
function gunPath(p, dt) {
  if (GP.who !== p) { GP.who = p; GP.ax = GP.ay = p.ads; GP.s1 = GP.s = p.sprint ? 1 : 0; GP.mx = GP.my = GP.u = GP.v = GP.nod = GP.off = 0; GP.t = 9; GP.c1 = GP.c = 0; GP.bob = p.bob; GP.was = p.sprint; }
  const a = p.ads, run = p.sprint ? 1 : 0;
  GP.ax = damp(GP.ax, a, a > GP.ax ? PATH.inX : PATH.outX, dt); GP.ay = damp(GP.ay, a, a > GP.ay ? PATH.inY : PATH.outY, dt);
  if (Math.abs(a - GP.ax) < 0.002) GP.ax = a; if (Math.abs(a - GP.ay) < 0.002) GP.ay = a;   // at rest exactly on the sights
  const quick = a > 0.01 || p.reloading || p.gn || p.swap > 0 || p.melee > 0 || p.throwA > 0 || gameTime - p.lastFire < 0.3;   // the hands are needed at once; just stopping, or going into a slide, the gun settles in its own time (Eliot, 2026-12-27/28)
  GP.s1 = damp(GP.s1, run, run ? 20 : quick ? 40 : PATH.stop, dt); GP.s = damp(GP.s, GP.s1, run ? 20 : quick ? 24 : PATH.stop, dt);
  GP.ph += Math.max(0, p.bob - GP.bob) * (run ? PATH.run * (VM.gun?.pair ? 0.98 : 1) : PATH.walk); GP.bob = p.bob;
  if (run && !GP.was) { if (GP.s < 0.05) { GP.ph = 0.34 * 2 * Math.PI; GP.off = 1; } if (GP.gone > 0.08) GP.t = 0; } GP.was = !!run; GP.gone = run ? 0 : GP.gone + dt;   // setting off: the first dip comes 0.35 s later; every new sprint starts low, also before the gun has settled
  GP.off = damp(GP.off, 0, 1 / PATH.settle, dt);
  if (run) GP.t += dt; const late = THREE.MathUtils.smoothstep(GP.t, PATH.from, PATH.to), L = GP.late = GP.s < 0.05 || late > GP.late ? late : damp(GP.late, late, 14, dt), M = 1 - L;
  const on = GP.on = damp(GP.on, p.onGround && !p.slide ? 1 : 0, p.slide ? PATH.stop : 60, dt), y = loopAt(GP.ph, 1), x = loopAt(GP.ph, 0);   // into a slide the swing dies away with the pose: cut off at once, the gun jumped
  GP.u = damp(GP.u, on * x * (1 - 0.5 * M) - PATH.left * M, 60, dt); GP.v = damp(GP.v, on * (y * PATH.dip * (1 + 0.5 * GP.off) + 0.03 * GP.off) + PATH.low * M, 60, dt);
  GP.nod = damp(GP.nod, on * x * lerp(37, PATH.tip, L) + PATH.flat * M, 60, dt); GP.mx = damp(GP.mx, on * x * PATH.sway, 60, dt); GP.my = damp(GP.my, on * y * PATH.bob, 60, dt);   // steeper when it's out to the right, flat when it's low (degrees)
  // Crawling: a quick reach (gun forward and up), then a slow pull that drags it back and presses it down, the off elbow a smaller one.
  const busy = a > 0.01 || p.reloading || p.gn || p.swap > 0 || p.melee > 0 || p.throwA > 0 || gameTime - p.lastFire < 0.7;
  const cr = p.prone && p.onGround && !busy && Math.hypot(p.vel.x, p.vel.z) > 0.35 ? 1 : 0, k = cr ? CRAWL.in : busy ? CRAWL.out * 1.6 : CRAWL.rest;
  GP.c1 = damp(GP.c1, cr, k, dt); GP.c = damp(GP.c, GP.c1, k * 1.5, dt); if (!cr && GP.c < 0.002) GP.c = 0;
  const q = GP.ph - 0.1, pull = Math.sin(q + 0.55 * Math.sin(q)), elbow = Math.sin(2 * q + 0.9 * Math.sin(2 * q)), grit = Math.sin(q * 7) * Math.max(0, -Math.cos(q)) * 0.5;
  GP.cx = pull * 0.05 + elbow * 0.012; GP.cy = -elbow * 0.028 + pull * 0.014 + grit * 0.006; GP.cz = -elbow * 0.02; GP.cr = pull * 9 + grit * 1.2;
  return GP;
}
// Where the gun has to be held so that its muzzle is at (u, v) of the screen, turned by e.
// Later in a sprint the loop belongs to the middle of the gun (`mid`, about where the sight sits), as in the video: moved by its muzzle, the body near your
// eyes swung twice as far, and was lowest where it should be highest. Root position for rotation `e`; `e0` is the gun at rest in the middle of the loop.
const _pm = V3(), _pn = V3();
function swungAt(G, u, v, e0, dx, dy, e, z, out) {
  heldAt(G, u, v, e0, z, _pn); _pm.set(0, 0, PATH.mid).add(G.group.position); _pn.add(out.copy(_pm).applyEuler(e0));
  const H = Math.tan(vmCamera.fov * Math.PI / 360) * -_pn.z; _pn.x += 2 * dx * H * vmCamera.aspect; _pn.y -= 2 * dy * H;
  return out.copy(_pn).sub(_pm.applyEuler(e));
}
// The blur of the gun while aiming: how much (0..1), and how far away the sight is (it moves with the recoil).
function sightFocus() {
  const F = VM.gun?.focus; if (!F) return 0; const a = clamp((GP.ax + GP.ay) / 2, 0, 1);
  dofPass.focus = Math.max(0.12, -_pm.copy(F).add(VM.gun.group.position).applyEuler(VM.root.rotation).add(VM.root.position).z); return a * a * (3 - 2 * a);
}
function heldAt(G, u, v, e, z, out) {
  out.copy(G.muzzle).add(G.group.position).applyEuler(e); const H = Math.tan(vmCamera.fov * Math.PI / 360) * -(z + out.z);
  return out.set((2 * u - 1) * H * vmCamera.aspect - out.x, (1 - 2 * v) * H - out.y, z);
}
// The throwing hand from the hold on, thrown overhand like a ball (Eliot, 2026-12-28): [seconds since the wind-up began, where the grenade is, which way the palm faces, which way
// the fingers point], seen from your eyes; without a turn of its own a key lies on the way (62%) to the next. The palm turns forward as the hand goes up and back, it whips forward, the grenade leaves at WIND_T in mid-swing (just where it appears in
// the world), then the palm comes down and the arm sinks away before the gun is back up.
const TOSS = [[0, -0.15, -0.135, -0.36, 0.98, 0.117, 0.298, 0.221, 0.455, -0.906], [0.12, -0.18, -0.07, -0.31], [0.22, -0.12, -0.03, -0.42, 0.15, -0.3, -1, 0.1, 1, -0.3], [0.33, -0.07, -0.14, -0.5, 0.15, -1, -0.25, 0.1, 0.05, -1], [0.52, -0.05, -0.47, -0.44, 0.1, -0.9, 0.4, 0.1, -0.5, -0.9]];
const TOSS_ELBOW = V3(-0.34, -0.44, -0.1), _tq1 = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _tv1 = V3(), _tv2 = V3(), _tq0 = new THREE.Quaternion();
let TOSS_K = null;   // the same with each turn as a quaternion, so the wrist turns evenly from one to the next
const tossKeys = () => {
  const turn = k => new THREE.Quaternion().setFromRotationMatrix(handBasis(V3(k[4], k[5], k[6]), V3(k[7], k[8], k[9])).multiply(VM.fragBase)); let p = null;
  return TOSS.map((k, i) => { const q = k.length > 4 ? turn(k) : p.clone().slerp(turn(TOSS[i + 1]), 0.62); if (p && p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); p = q; return [...k.slice(0, 4), ...q.toArray()]; });
};
// Smooth through every key (no stop at each one), standing still at the first.
function tossAt(s) {
  const K = TOSS_K ??= tossKeys(), n = K.length - 1; if (s <= 0) return K[0].slice(1); if (s >= K[n][0]) return K[n].slice(1);
  let i = 0; while (s > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], u = (s - a[0]) / h, slope = (k, j) => (k === 0 ? 0 : k === n ? (K[n][j] - K[n - 1][j]) / (K[n][0] - K[n - 1][0]) : (K[k + 1][j] - K[k - 1][j]) / (K[k + 1][0] - K[k - 1][0]));
  return a.slice(1).map((v, q) => { const j = q + 1, d = b[j] - v, m = slope(i, j) * h, w = slope(i + 1, j) * h; return v + u * (m + u * (3 * d - 2 * m - w + u * (m + w - 2 * d))); });
}
const PIN_T = 0.38, WIND_T = 0.22;   // grenade: seconds until the pin is out, and from letting go until it leaves the hand
const PRESS_KEEP = 0.25;   // seconds a press of the trigger is kept while the gun isn't ready (single-shot guns)
class Player extends Combatant {
  constructor() {
    super(TEAM.V, 'YOU');
    this.isPlayer = true;
    this.shake = 0;
  }
  spawn(pos, yaw) {
    this.lift = 0;
    Object.assign(this, { dead: false, health: 100, lastDamage: -100, reloading: false, grenades: 2, nextFire: 0, nextMelee: 0, nextThrow: 0, switchReady: 0 });
    this.give(rules().guns?.(this) || loadoutGuns()); if (rules().fixed) this.grenades = 0;
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.onGround = true;
    Object.assign(this, { crouch: false, slide: false, slideEnd: 0, sprint: false, boostUsed: false, padCd: 0, sprintBlock: 0,
      ads: 0, sprintA: 0, kick: 0, bloom: 0, swap: 1, bob: 0, bobPos: true, melee: 0, throwA: 0, gn: null, holdA: 0, sway: { x: 0, y: 0 },
      eyeCur: 1.65, prone: false, proneA: 0, lastCTap: -9, cHoldFrom: undefined, roll: 0, breath: 1, steady: false, swayA: 0, flashT: -1, hitT: -100, hitKill: false, hitHead: false, dmgInd: [], hurtT: -100, consumed: false, shake: 0 });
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
    const G = VM.gun, local = (G.pair ? G.pair[this.side || 0].o : G.group).localToWorld(G.muzzle.clone());
    // Your gun is drawn with its own lens: without this the spot in the world lies beside the muzzle you see.
    const k = Math.tan(camera.fov * Math.PI / 360) / Math.tan(vmCamera.fov * Math.PI / 360); local.x *= k; local.y *= k;
    return out.copy(local).applyQuaternion(camera.quaternion).add(camera.position);
  }
  // soft: a switch during play. The old gun goes down first, out of view the new one takes its place and comes up (Eliot, 2026-12-27; tickSwap).
  onSwitch(soft) {
    this.bloom = 0;
    if (!soft || !this.heldW) { this.swapId = null; this.ra = null; this.swap = 1; this.swapUp = 0.35; takeGun(this); this.aimFov = this.weapon.adsFov; return; }
    const ra = this.ra; if (ra && !ra.swapped) { ra.swapped = true; ra.cancelT = gameTime; ra.snap = ra.last; if (VM.gun.drop) VM.gun.drop.visible = false; }   // hands back on the gun while it goes down
    this.swapId = this.weapon.id; this.swapUp = 0;
  }
  startReload() { startPlayerReload(this); }
  onLanded() { play2D('land', clamp(-this.airVy / 9, 0.25, 1)); this.boostUsed = false; camLand(this, -this.airVy); }
  onFired(R) {
    const w = this.weapon, k = lerp(1, 0.6, this.ads) * (R.charged ? 2.2 : 1);
    const ky = THREE.MathUtils.degToRad(rand(-1, 1) * w.kickY * k);
    this.pitch = clamp(this.pitch + THREE.MathUtils.degToRad(w.kickP * k * rand(0.8, 1.2)), -1.5, 1.5);
    this.yaw += ky;
    this.kick = Math.min(this.kick + w.punch * (R.charged ? 1.6 : 1), 2.4); this.bloom = Math.min(this.bloom + 0.35, 3);
    this.flashT = gameTime; this.sprintBlock = gameTime + 0.25;
    if (R.hit) { this.hitT = gameTime; this.hitKill = R.kill; this.hitHead = R.head; if (!R.kill) play2D(R.head ? 'headhit' : 'hit', 1, rand(0.98, 1.03), this.weapon.dual ? 0.022 : 0.045); }   // a moment after the bang, in the gap between shots, or your own gun buries it (kills have their own sound: notifyKilled)
    if (this.mag.mag <= 0) this.startReload();
  }
  onPunch(R) { this.hitT = gameTime; this.hitKill = R.kill; this.hitHead = false; if (!R.kill) play2D('hit', 1, rand(0.98, 1.03), 0.03); padRumble(0.12, 0.9, 0.7); addTrauma(this, 0.16); }
  onDamaged(amount, source, dir) {
    if (source && source.clan !== this.clan) noteEnemy(this.clan, source);
    this.hitFlash = Math.min(1, (this.hitFlash || 0) + 0.35 + amount / 60);
    this.dmgInd.push({ from: source ? source.pos.clone() : V3().copy(this.pos).addScaledVector(dir, -5), t: gameTime });
    if (this.dmgInd.length > 6) this.dmgInd.shift();
    addTrauma(this, amount / 60);
    if (gameTime - this.hurtT > 0.3) { this.hurtT = gameTime; play2D('hurt', clamp(0.6 + amount / 80, 0.6, 1.2), rand(0.92, 1.08)); }
  }
  onDeath() { chargeOff(); input.fire = false; this.shotWant = 0; VM.root.visible = false; }

  update(dt) {
    super.update(dt);
    const T = gameTime;
    this.dmgInd = this.dmgInd.filter(d => T - d.t < 1.5);
    if (this.dead) { this.updateCamera(dt); return; }

    // Look
    const sens = 0.0022 * settings.sens * lerp(1, settings.adsSens, this.ads) * zoomSlow(this);
    this.yaw -= input.mdx * sens;
    this.pitch = clamp(this.pitch - input.mdy * sens * (settings.invert ? -1 : 1), -1.5, 1.5);
    this.sway.x = clamp(this.sway.x + input.mdx * 0.002, -3, 3); this.sway.y = clamp(this.sway.y + input.mdy * 0.002, -3, 3);
    applyPadLook(this, dt);   // controller right stick + aim assist
    applyTouchLook(this, dt);

    // Infinite reserve ammo (setting, on by default): the reserve is kept topped up; you still reload mags.
    if (settings.infAmmo || rules().fixed) for (let i = 0; i < this.ammo.length; i++) this.ammo[i].reserve = this.weapons[i].reserve;
    // Before GO you can look around, aim, reload and swap, but not move, shoot or throw.
    // Holding the use button at something (E, or Reload held on a controller): both hands are busy, you stand still. A short tap on the controller still reloads.
    const U = game.live && !game.over && !this.gn && this.onGround ? rules().use(this) : null, padUse = PAD.usingPad && PAD.active;
    this.canUse = U; this.using = U && (input.down.has('KeyE') || (padUse && input.down.has('KeyR'))) ? U : null;
    if (this.using) { this.useFrom ??= T; if (this.ra && !this.ra.cancelT) cancelPlayerReload(this); this.sprint = this.sprintLatch = false; this.nextFire = Math.max(this.nextFire, T + 0.2); }
    else if (this.useFrom !== undefined) { if (padUse && T - this.useFrom < 0.25 && !input.down.has('KeyR')) this.startReload(); this.useFrom = undefined; }
    const held = !game.live || game.over || !!this.using;   // countdown and post-match: look only
    // Countdown: you can still aim, reload and swap. Match over: looking around only.
    const P = game.over || this.using ? new Set() : held ? new Set([...input.pressed].filter(k => /^(Digit|KeyQ|KeyR|Swap|Bracket)/.test(k))) : input.pressed;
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
    if (P.has('KeyV') && this.weapon.fists) this.shotWant = T + PRESS_KEEP;
    else if (P.has('KeyV')) { const R = this.tryMelee(); if (R.fired) { if (this.ra && !this.ra.cancelT) cancelPlayerReload(this); this.melee = 1; this.sprint = false; this.sprintBlock = T + 0.4; if (R.hit) { this.hitT = T; this.hitKill = R.kill; this.hitHead = false; if (!R.kill) play2D('hit'); } } }
    if (P.has('KeyF')) this.useStreak();
    if (P.has('BracketRight')) { settings.sens = clamp(settings.sens * 1.15, 0.1, 6); saveSettings(); hud.toast(`Mouse sensitivity ${settings.sens.toFixed(2)}`); }
    if (P.has('BracketLeft')) { settings.sens = clamp(settings.sens / 1.15, 0.1, 6); saveSettings(); hud.toast(`Mouse sensitivity ${settings.sens.toFixed(2)}`); }
    // Right-click aims. Sprint: hold Shift (or Option/Alt), or double-tap W and keep holding it.
    const aimHeld = input.ads && !game.over && !this.using;
    if (P.has('KeyW')) { if (T - (this.lastWTap || -1) < 0.3) this.sprintLatch = true; this.lastWTap = T; }
    if (!D.has('KeyW')) this.sprintLatch = false;
    const [fwd, str] = held ? [0, 0] : padMove(D);
    const sprintHeld = this.sprintLatch || D.has('PadSprint') || D.has('ShiftLeft') || D.has('ShiftRight') || D.has('AltLeft') || D.has('AltRight');
    if (sprintHeld && !aimHeld && (this.crouch || this.prone) && !this.slide && fwd > 0.3) this.setStance('stand');

    // Move
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wish = V3(-sy * fwd + cy * str, 0, -cy * fwd - sy * str); if (wish.lengthSq() > 1) wish.normalize();
    this.sprint = sprintHeld && fwd > 0 && !aimHeld && !this.crouch && !this.prone && this.onGround && T >= this.sprintBlock && !this.slide;
    const speed = (this.sprint ? 8.2 : this.prone ? 1.25 : this.crouch ? 2.6 : lerp(5.2, 3.2, this.ads)) * this.weapon.move * this.pace;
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
    if (this.lungeTo) this.lunging(hv);
    this.vel.x = hv.x; this.vel.z = hv.z;
    this.airVy = this.vel.y; const vBefore = Math.hypot(this.vel.x, this.vel.z);
    moveBody(this, dt);
    camAccel(this, vBefore, dt);

    // Jump pads
    if (this.onGround && T > this.padCd) for (const p of PADS) {
      if (Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < 1.2 && this.pos.y < p.y + 0.3) {
        this.vel.x *= 0.6; this.vel.z *= 0.6; this.vel.y = 11.5; this.onGround = false; this.boostUsed = false; this.padCd = T + 0.5;
        play2D('pad'); burst(V3(p.x, p.y + 0.1, p.z), NEON.green, 24, 5, 0.6); break;
      }
    }

    // Shoot
    const wantAds = aimHeld && !this.weapon.fists && !this.swapId && T >= this.switchReady && !this.sprint && !this.slide && !this.gn && !this.bolting();
    this.ads = approach(this.ads, wantAds ? 1 : 0, dt / (wantAds ? this.weapon.adsTime : this.swapId ? 0.13 : 0.17));   // switching guns takes the sights down; still holding aim, they come up again with the new gun
    // Scoped in: Sprint holds your breath for up to 3 s, which steadies the scope; out of breath, it sways more for a while.
    const holdBreath = scopeOn(this) && steadyHeld(D) && !this.winded;
    this.breath = clamp(this.breath + dt * (holdBreath ? -1 / 3 : 1 / 4), 0, 1); if (this.breath <= 0) this.winded = true; if (this.breath > 0.6) this.winded = false;
    if (holdBreath !== this.steady) { this.steady = holdBreath; play2D('breath', 1, holdBreath ? 1.15 : 0.85); }
    this.tickSpin((input.fire || aimHeld) && !held && !this.sprint && !this.gn, dt); this.tickCharge();
    // A press counts even if the finger is off again before the gun is ready (between shots, coming out of a sprint, a late picture):
    // it's kept for a moment and fired then (Eliot, 2026-12-27: quick clicks on the pistols did nothing).
    const click = P.has('Fire') && !held; if (click) { this.consumed = false; if (!this.weapon.auto) this.shotWant = T + PRESS_KEEP; }
    if (held || this.gn) this.shotWant = 0; const want = this.shotWant > T, pull = input.fire || want;
    // Firing during a reload cancels it: you keep what you had, the gun snaps back up quickly.
    // Firing cancels a reload only with a NEW trigger pull made during it. If you were still holding the trigger when
    // the mag ran dry (auto-reload), the reload plays out in full instead of cutting off the moment a round is in.
    if (this.ra && !input.fire) this.ra.trigUp = true;
    if ((input.fire || click) && !held && this.ra && this.ra.trigUp && !this.ra.cancelT && this.mag.mag > 0 && !this.sprint) cancelPlayerReload(this);
    if (input.fire && !held && this.weapon.heat && this.ra && !this.reloading && !this.ra.cancelT && !this.sprint) cancelPlayerReload(this);   // the Ember fires again the moment it has cooled, even with the trigger held
    tickPlayerReload(this, T);
    if (this.weapon.mode === 'charge') this.chargeFire(T, held, click, pull);
    else if (pull && !held && !(this.ra && !this.ra.cancelT) && (this.weapon.auto || !this.consumed)) {
      const empty = this.mag.mag <= 0;
      if (this.sprint && !this.weapon.fists) { this.sprintBlock = T + 0.35; this.sprint = false; this.nextFire = Math.max(this.nextFire, T + 0.12); }
      else if (this.tryFire().fired) { this.consumed = true; if (this.weapon.fists) { this.sprintBlock = T + 0.3; this.sprint = false; } this.shotWant = 0; const h = this.weapon.punch > 1.2; padRumble(h ? 0.12 : 0.05, h ? 0.75 : 0.15, h ? 0.6 : 0.45); }
      else if (empty) this.shotWant = 0;
    }
    this.updateViewModel(dt);
    this.updateCamera(dt);
  }

  // The Judge: pull the trigger and let go for a normal shot, or keep it held until the hum tops out and let go for the
  // big one. Letting go in between is just a normal shot.
  chargeFire(T, held, click, pull) {
    if (held || (this.ra && !this.ra.cancelT) || this.gn) { this.chargeT = -1; return; }
    if (pull && this.sprint) { this.sprintBlock = T + 0.35; this.sprint = false; }
    const again = click && this.chargeT >= 0;   // let go and pressed again within one picture: that was a shot
    if (pull && this.chargeT < 0 && !this.consumed && T >= this.nextFire && T >= this.switchReady && this.mag.mag > 0) { this.startCharge(); this.consumed = true; this.shotWant = 0; }
    if (pull && !this.consumed && this.mag.mag <= 0) { this.consumed = true; this.shotWant = 0; this.tryFire(); }
    if ((!input.fire || again) && this.chargeT >= 0) {
      const full = this.chargeA() >= 1; this.chargeT = -1;
      if (this.tryFire(full).fired) padRumble(full ? 0.25 : 0.1, full ? 1 : 0.6, 0.7);
    }
  }
  setStance(s) {
    if (s === 'prone') { if (this.prone) return; this.prone = true; this.crouch = false; this.height = 0.62; this.eye = 0.42; this.sprint = false; this.sprintLatch = false; play2D('land', 0.8, 0.9); camKick(this, -0.6, -0.25, 0.15); return; }
    const wasProne = this.prone; this.prone = false;
    if (s === 'crouch') { this.crouch = false; this.setCrouch(true); }
    else { this.crouch = true; this.setCrouch(false); }
    if (wasProne) { play2D('swap', 0.8, 0.85); this.sprintBlock = gameTime + 0.35; }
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
      d.setY(0).setLength(11.5 * this.pace); this.vel.x = d.x; this.vel.z = d.z;
      play2D('slide');
    } else this.setCrouch(!this.crouch);
  }
  jump() {
    // Lying or crouched, it only gets you up (Eliot); the next press jumps. A crouch button still held then does nothing more. Out of a slide it does jump.
    if (this.prone || (this.crouch && !this.slide)) { this.setStance('stand'); this.cHoldUsed = true; this.cStandOnRelease = false; return; }
    if (this.slide) {
      this.slide = false; this.setCrouch(false);
      if (this.onGround) { this.vel.y = 5.4 * 1.05; this.onGround = false; play2D('jump', 1, rand(0.96, 1.05)); }
      return;
    }
    if (this.onGround) { this.vel.y = 5.4; this.onGround = false; camKick(this, 0.25, 0.25, 0); play2D('jump', 1, rand(0.96, 1.05)); }
    else if (!this.boostUsed) {
      this.boostUsed = true;
      const D = input.down, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const [f, s] = padMove(D);
      const wish = V3(-sy * f + cy * s, 0, -cy * f - sy * s); if (wish.lengthSq() > 1) wish.normalize();
      this.vel.x = this.vel.x * 0.8 + wish.x * 3.2; this.vel.z = this.vel.z * 0.8 + wish.z * 3.2; this.vel.y = 6.4;
      play2D('boost', 1, rand(0.97, 1.04)); burst(V3(this.pos.x, this.pos.y + 0.2, this.pos.z), NEON.cyan, 16, 3, 0.4);
    }
  }
  // Frag: press G to pull the pin (0.38 s). Keep holding to cook: the fuse runs from the pin pull, so let go
  // early for a long fuse or late for an airburst. Hold too long and it goes off in your hand.
  // A tap still pulls the pin and winds up before it leaves your hand.
  startGrenade() {
    this.gn = { t0: gameTime, pinned: false, releaseAt: -1, throwAt: -1 };
    const ra = this.ra; if (ra && !ra.swapped) { ra.swapped = true; ra.cancelT = gameTime; ra.snap = ra.last; if (VM.gun.drop) VM.gun.drop.visible = false; }   // out of a reload: the hand goes back as the gun goes down
    this.reloading = false; this.sprint = false; this.sprintLatch = false; this.fragGone = false; this.fragHot = this.fragPh = 0;
    play2D('swap', 0.9, 1.25);
  }
  updateGrenade(T, D) {
    const g = this.gn; if (!g) return;
    if (game.over) { this.gn = null; return; }   // match ended with the pin pulled: put it away
    const PIN = PIN_T, WIND = WIND_T, held = D.has('KeyG') && !this.dead;
    g.held = held && g.releaseAt < 0;   // the COOKING readout only shows while you're actually holding the button
    this.nextFire = Math.max(this.nextFire, T + 0.1); this.sprintBlock = T + 0.2;
    if (!g.pinned && T - g.t0 >= PIN) { g.pinned = true; g.lastTick = T; play2D('empty', 1, 1.2); play2D('magout', 0.7, 1.35); }
    if (g.pinned) {
      g.cookT = T - g.t0 - PIN;
      if (T - g.lastTick >= 0.5 && g.throwAt < 0) { g.lastTick = T; play2D('beep', 0.8, g.cookT > GREN_FUSE - 0.8 ? 1.5 : 1.15); }
      if (g.cookT >= GREN_FUSE) {          // cooked off in your hand
        const at = this.eyePos().add(V3(0, -0.3, 0));
        this.nextThrow = 0; if (this.throwGrenade(at, V3(0, 0, 0), GREN_FUSE)) GRENADES[GRENADES.length - 1].inHand = true; this.gn = null; this.fragGone = true; return;
      }
    }
    if (!held && g.releaseAt < 0) g.releaseAt = T;
    if (g.releaseAt >= 0 && g.throwAt < 0 && g.pinned) { g.throwAt = T + WIND; play2D('throw', 1, 0.9); }
    if (g.throwAt >= 0 && T >= g.throwAt) {
      const f = this.aimDir(), right = V3(1, 0, 0).applyQuaternion(camera.quaternion), up = V3(0, 1, 0).applyQuaternion(camera.quaternion);
      const start = this.eyePos().addScaledVector(f, 0.4).addScaledVector(right, -0.1).addScaledVector(up, -0.05);
      const vel = f.clone().multiplyScalar(18).add(V3(0, 3.1, 0)).addScaledVector(this.vel, 0.5);   // ~25% further than before
      if (this.throwGrenade(start, vel, g.cookT || 0)) { this.throwA = 1; this.tossT = T; this.sprintBlock = T + 0.4; }
      this.gn = null; this.fragGone = true;
    }
  }
  useStreak() {
    const o = this.eyePos(), d = this.aimDir(), t = rayWorld(o, d, 200);
    const far = o.clone().addScaledVector(d, 40), aim = t === Infinity ? far.setY(MAP.floorAt(far.x, far.z)) : o.clone().addScaledVector(d, t);
    if (!game.useReward(this, aim)) play2D('empty');
  }

  updateViewModel(dt) {
    const T = gameTime;
    this.sprintA = damp(this.sprintA, this.sprint ? 1 : 0, 10, dt);
    this.kick = damp(this.kick, 0, 14, dt); this.bloom = damp(this.bloom, 0, 4, dt);
    tickSwap(this, dt); this.melee = approach(this.melee, 0, dt / 0.35); this.throwA = approach(this.throwA, 0, dt / 0.5); this.holdA = approach(this.holdA, this.gn ? 1 : 0, dt / 0.18); this.proneA = approach(this.proneA || 0, this.prone ? 1 : 0, dt / 0.35);
    this.sway.x = damp(this.sway.x, 0, 8, dt); this.sway.y = damp(this.sway.y, 0, 8, dt);
    const sp = Math.hypot(this.vel.x, this.vel.z), grounded = this.onGround && !this.slide;
    // Step rhythm per stance: crouch-walk is a slower, heavier step; prone is a slow crawl.
    if (grounded) this.bob += dt * (this.prone ? (sp / 1.25) * 4.2 : this.crouch ? (sp / 2.6) * 6.5 : (sp / 5.2) * 9);
    const pos = Math.sin(this.bob) >= 0;
    if (pos !== this.bobPos && grounded && sp > 1.5) play2D('step', this.sprint ? 0.42 : this.crouch || this.prone ? 0.14 : 0.27, rand(0.93, 1.07));   // your own steps: felt, well under an enemy's
    this.bobPos = pos;
    this.bobS = damp(this.bobS || 0, grounded ? clamp(sp / 5.2, 0, 1.6) : 0, grounded ? 5 : 12, dt);   // eased: changing sides takes the speed through 0 for a moment, and the gun must not jump back to rest and out again
    const bobAmt = this.bobS * (1 - this.ads * 0.85);
    this.slide1 = damp(this.slide1 || 0, this.slide ? 1 : 0, this.slide ? 14 : 12, dt); this.slideA = damp(this.slideA || 0, this.slide1, this.slide ? 14 : 12, dt);   // tilted for a slide: eased in and, slower, out again
    const RA = reloadPose(this, T), nonAds = 1 - this.ads * 0.85;
    const ha = sstep(this.holdA), mel = Math.sin(this.melee * Math.PI), thr = Math.sin(this.throwA * Math.PI);
    const uA = chargeHands(this, dt); VM.root.visible = uA < 0.98;   // both hands on the breaching charge: the gun goes down out of view
    const sw2 = this.swap * this.swap;   // sets off gently, and settles gently
    const G = VM.gun, Q = gunPath(this, dt), am = (Q.ax + Q.ay) / 2, run = G.pair || G.fists ? 0 : Q.s;   // a gun in each hand: each runs its own path (poseTwins)
    const hip = V3().copy(HIP), aim = G.adsAt ? V3(...G.adsAt) : V3().copy(ADS); if (G.hip) hip.add(_pv.set(...G.hip)); if (G.adsZ) aim.z += G.adsZ - ADS.z;
    const p = V3(lerp(hip.x, aim.x, Q.ax), lerp(hip.y, aim.y, Q.ay), lerp(hip.z, aim.z, am));
    const wk = bobAmt * (1 - run) * (1 - Q.c) * (1 - (0.45 + 0.35 * this.ads) * (GSP.sa || 0)), dip = Math.sin(Q.ph - 0.4);   // walking: held a little lower and further out, lowest just after each side
    p.x += (Math.sin(Q.ph) * 0.027 + 0.012) * wk;
    p.y -= (dip * dip * 0.014 + 0.01) * wk;
    if (run > 0.001) {
      _pe.set(D2R(PATH.turn[0] + Q.nod), D2R(PATH.turn[1]), D2R(PATH.turn[2]), 'YXZ');
      const at = heldAt(G, PATH.at[0] + Q.u, PATH.at[1] + Q.v, _pe, hip.z + 0.02, _pv), M = 1 - Q.late;
      if (Q.late > 0) { _pf.set(D2R(PATH.turn[0] + PATH.flat * M), _pe.y, _pe.z, 'YXZ'); at.lerp(swungAt(G, PATH.at[0] - PATH.left * M, PATH.at[1] + PATH.low * M, _pf, Q.mx, Q.my, _pe, hip.z + 0.02, V3()), Q.late); }
      p.lerp(at, run);
    }
    const cr = Q.c * (1 - this.ads) * (1 - run), lie = G.pair || G.fists ? 0 : cr;
    if (lie > 0.001) {
      _pe.set(D2R(CRAWL.turn[0] - Q.cy * 90), D2R(CRAWL.turn[1] + Q.cr * 0.8), D2R(CRAWL.turn[2] + Q.cr), 'YXZ');
      p.lerp(heldAt(G, CRAWL.at[0] + Q.cx, CRAWL.at[1] + Q.cy, _pe, hip.z + 0.02 + Q.cz, _pv), lie);
    } else if (G.pair) { p.x += Q.cx * 0.5 * cr; p.y -= (0.02 + Q.cy * 0.6) * cr; }
    p.x += PATH.wind * Math.abs(Q.s1 - Q.s) * (G.pair || G.fists ? 0 : 1) - this.sway.x * 0.0085 * nonAds - 0.08 * mel;
    p.y += this.kick * 0.004 * (1 - this.ads) + this.sway.y * 0.0085 * nonAds
      - 0.2 * sw2 - 0.18 * thr - 0.2 * ha - 0.42 * uA - 0.02 * this.slideA;
    p.z += this.kick * 0.025 - 0.12 * mel;
    // Aiming down sights: keep the reload subtle so the sights stay roughly on target.
    if (this.ads > 0) { const k = 1 - 0.75 * this.ads; RA.g = RA.g.map((v, i) => v * (i === 5 ? k * 0.8 : k)); }
    p.x += RA.g[0]; p.y += RA.g[1]; p.z += RA.g[2];
    gunSpring(this, p, dt);
    VM.root.position.copy(p);
    const cant = PATH.cant * (Q.ay - Q.ax);   // on the way up and down the gun leans, straight only once it's there
    VM.root.rotation.set(
      THREE.MathUtils.degToRad(this.kick * 1.6 + (PATH.turn[0] + Q.nod) * run + (CRAWL.turn[0] - Q.cy * 90) * lie - 32 * sw2 - 20 * thr - 28 * ha + RA.g[3]),
      THREE.MathUtils.degToRad(PATH.turn[1] * run + (CRAWL.turn[1] + Q.cr * 0.8) * lie - this.sway.x * 2.2 * nonAds + 30 * mel + RA.g[4]),
      THREE.MathUtils.degToRad(PATH.turn[2] * run + (CRAWL.turn[2] + Q.cr) * lie + cant + (this.swapId ? 14 : -10) * sw2 + 12 * this.slideA - 40 * mel + RA.g[5]), 'YXZ');
    VM.root.rotation.x += GSP.x[3]; VM.root.rotation.y += GSP.x[4]; VM.root.rotation.z += GSP.x[5];
    applyReloadPose(this, RA, dt);
    // Held frag. One movement from the pocket to the throw, nothing switches from one picture to the next (Eliot, 2026-12-28): it rises, the pin is tugged
    // out and falls away while the band runs from cyan to red, then it pulses faster and faster; after the throw the empty hand opens and follows through.
    const g = this.gn, sw = g ? (g.throwAt >= 0 ? T - g.throwAt + WIND_T : -1) : this.fragGone && T >= (this.tossT ?? 1e9) ? T - this.tossT + WIND_T : -1; VM.gren.visible = sw >= 0 ? sw < TOSS.at(-1)[0] : ha > 0.02;
    if (g && g.pinned) this.pinAt = g.t0 + PIN_T;
    // The pin, once out, falls by itself: it stays out of the wind-up and the throw, and is still falling after the grenade has left (Eliot, 2026-12-28:
    // thrown at once, it swung along with the hand and vanished in mid-air).
    const pt = g ? T - g.t0 : T - (this.pinAt ?? -9) + PIN_T, gone = Math.max(0, pt - PIN_T); VM.pinRig.visible = gone < 0.4 && (g ? ha > 0.02 : pt > PIN_T);
    if (VM.pinRig.visible) {
      const pull = sstep(clamp((pt - 0.2) / (PIN_T - 0.2), 0, 1)), tug = pull * (1 - sstep(clamp((pt - PIN_T) / 0.24, 0, 1)));
      VM.pinRig.position.set(-0.15 - 0.012 * tug, lerp(-0.3, -0.135, gone > 0 ? 1 : ha) + 0.006 * tug, -0.36); VM.pinRig.rotation.set(0.3, 0.16 * tug, 0.2 + 0.2 * tug);
      VM.grenPin.position.set(0.018 + 0.035 * pull + 0.4 * gone, 0.035 + 0.012 * pull + 0.25 * gone - 3.2 * gone * gone, 0.1 * gone); VM.grenPin.rotation.set(9 * gone, Math.PI / 2, 14 * gone);
    }
    if (VM.gren.visible) {
      const t = g ? T - g.t0 : 9, k = tossAt(sw), pull = sstep(clamp((t - 0.2) / (PIN_T - 0.2), 0, 1)), tug = pull * (1 - sstep(clamp((t - PIN_T) / 0.24, 0, 1)));
      VM.gren.position.set(k[0] - 0.012 * tug, (sw >= 0 ? k[1] : lerp(-0.3, k[1], ha)) + 0.006 * tug, k[2]);
      VM.gren.rotation.set(0.3, 0.16 * tug, 0.2 + 0.2 * tug);
      if (sw > 0) VM.gren.quaternion.premultiply(_tq1.fromArray(k, 3).normalize().multiply(_tq0.fromArray(TOSS_K[0], 4).invert()));
      // The forearm keeps coming from the elbow, however the hand turns.
      const F = VM.fragArm; F.quaternion.copy(F.userData.q);
      if (sw > 0) { _tq1.copy(VM.gren.quaternion).multiply(F.userData.q); _tv1.set(0, 0, 1).applyQuaternion(_tq1); _tv2.copy(F.position).applyQuaternion(VM.gren.quaternion).add(VM.gren.position); _tv2.subVectors(TOSS_ELBOW, _tv2).normalize().sub(_tv1).multiplyScalar(sstep(clamp(sw / 0.12, 0, 1))).add(_tv1).normalize(); F.quaternion.copy(VM.gren.quaternion).invert().multiply(_tq2.setFromUnitVectors(_tv1, _tv2)).multiply(_tq1); }
      const open = sstep(clamp((sw - WIND_T + 0.03) / 0.1, 0, 1)); poseHand('g', VM.fragHold.map((v, i) => lerp(v, HAND_OPEN[i], open)));
      for (const m of VM.frag) m.visible = !this.fragGone;
      if (g) this.fragHot = sstep(clamp((t - PIN_T + 0.08) / 0.28, 0, 1));
      const left = g && g.cookT !== undefined ? GREN_FUSE - g.cookT : GREN_FUSE, hot = this.fragHot || 0; if (g && g.pinned) this.fragPh += dt * Math.PI * (left < 0.8 ? 14 : left < 1.5 ? 8 : 4);   // its own beat, so it can speed up without a jump
      VM.grenBand.material.color.copy(NEON.cyan).lerp(NEON.red, hot).multiplyScalar(lerp(2, 2 + 0.8 * Math.sin(this.fragPh || 0), hot));
    }
    gunLight();
    const on = T - this.flashT < 0.03;
    const mz = G.muzzle, grp = G.group;
    VM.flash.visible = on; if (G.pair) { const q = G.pair[this.side || 0].o; VM.flash.position.copy(mz); if (this.side) VM.flash.position.x *= -1; VM.flash.position.applyQuaternion(q.quaternion).add(q.position).add(grp.position); } else VM.flash.position.copy(mz).add(grp.position);
    VM.flash.material.color.copy(HOT).lerp(this.weapon.tracer, 0.4).multiplyScalar(2);   // burning gas, tinted by the gun
    if (on && VM.flashAt !== this.flashT) { VM.flashAt = this.flashT; VM.flash.material.rotation = rand(0, 6); VM.flash.scale.setScalar(rand(0.055, 0.085) * (this.weapon.punch > 1.2 ? 1.3 : 1) * (this.weapon.slot === 'pistol' ? 0.85 : 1)); if (!(this.adsA > 0.5)) puff(this.muzzlePos(), 0.07, 0.32, 0.3, 0.09); }
    VM.light.position.copy(VM.flash.position); VM.light.color.copy(VM.flash.material.color); VM.light.intensity = on ? 0.1 : 0; if (G.hot && !on) { const h = heatOf(this); VM.light.position.set(0, -0.01, -0.24); VM.light.color.copy(G.hot.color); VM.light.intensity = 0.035 * h * h; }   // a hot barrel lights the gun
    if (on) flash(this.muzzlePos(), VM.flash.material.color, 2.4, 0.04, 6);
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
    camera.position.set(this.pos.x + rx * C.x, this.pos.y + this.eyeCur + C.y - viewLift(this), this.pos.z + rz * C.x);
    this.roll = damp(this.roll, this.slide ? -0.06 : 0, 8, dt);
    // Through the scope the whole view drifts, and shots go where it points. Lying down or crouching helps; holding your breath nearly stops it.
    this.swayA = damp(this.swayA || 0, scopeOn(this) ? (this.steady ? 0.05 : this.winded ? 1.7 : 1) * (this.prone ? 0.4 : this.crouch ? 0.7 : 1) : 0, 5, dt);
    const sw = D2R(0.32) * this.swayA, swP = sw * (Math.sin(T * 1.5) + 0.4 * Math.sin(T * 3.7 + 1)), swY = sw * (Math.sin(T * 0.93 + 2) + 0.35 * Math.sin(T * 2.6));
    camera.rotation.set(this.pitch + C.pitch + swP, this.yaw + C.yaw + swY, this.roll + C.roll);
    this.aimFov = damp(this.aimFov ?? this.weapon.adsFov, heldGun(this).adsFov, 25, dt); if (Math.abs(this.aimFov - heldGun(this).adsFov) < 0.02) this.aimFov = heldGun(this).adsFov;   // each gun's own zoom; only a switch while aiming eases from one to the other
    const fov = settings.fov || baseHFov, hf = lerp(fov + 8 * this.sprintA, fov * this.aimFov / 90, heldGun(this).scope === 'full' || GP.who !== this ? this.ads : (GP.ax + GP.ay) / 2);   // the zoom moves with the gun
    const f = vfov(hf);
    if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
}

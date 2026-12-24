// =====================================================================  first-person reload animations
// Keyframed like a montage: gun pose, left hand, and props (mag, charging handle, fore-end, shell), with sound and ammo
// events on exact frames. Based on how shooters split reloads: a tactical reload (mag swap, rounds still chambered),
// an empty reload (mag drops free, then rack the charging handle), and a shell-by-shell loop (start / insert ×N / end)
// for the shotguns. Firing cancels any of them. The magazine animations are shared: each gun plays them at its own speed,
// with the hand's path moved to where that gun's magazine, handle and handguard are (handPath).
const D2R = THREE.MathUtils.degToRad;
const sstep = x => x * x * (3 - 2 * x);
// keys: [[time, [values...]], ...] sorted by time; eased between keys, clamped at the ends.
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) { const [t0, v0] = keys[i - 1], e = sstep((t - t0) / Math.max(t1 - t0, 1e-6)); return v0.map((a, k) => a + (v1[k] - a) * e); }
  }
  return keys[keys.length - 1][1];
}
const Z6 = [0, 0, 0, 0, 0, 0];
// Rifle reloads lift the gun up and in toward the centre of the screen so the mag well and handle are in view.
const LIFT = [-0.07, 0.055, -0.03, 4, 10, -18];
const liftEnv = (t, dur) => sstep(clamp(t / 0.25, 0, 1)) * sstep(clamp((dur - t) / 0.45, 0, 1));
const HAND_REST = [REST_L, [-0.012, -0.112, -0.215, 15, 0, -10]];   // rifle handguard, scatter fore-end
const MAG_GRAB = GRAB_L;       // where the hand holds the mag when it is seated
const PORT = [-0.005, -0.122, -0.13];          // shells go in from underneath, ahead of the trigger
const SHELL_LOW = [-0.1, -0.31, 0.0];          // hand below the screen, picking a shell off the rig

const RELOADS = {
  rifleTac: {
    dur: 1.9, ready: 1.12, magFrom: 0.3, magTo: 1.1,
    g: [[0, Z6], [0.22, [0.01, -0.012, 0.015, 2.7, -6, -20]], [0.5, [0.012, -0.016, 0.02, 3.6, -8, -24]], [1.0, [0.014, -0.02, 0.02, 4.0, -7, -24]],
      [1.1, [0.014, -0.014, 0.02, 5.9, -7, -21]], [1.18, [0.013, -0.02, 0.02, 3.6, -7, -24]], [1.55, [0.002, -0.004, 0.004, 0.5, -1, -4]], [1.9, Z6]],
    h: () => [[0, HAND_REST[0]], [0.18, [-0.04, -0.16, -0.12, 0.0, 0, -30]], [0.3, [...MAG_GRAB, -10, 0, -20]], [0.42, [-0.012, -0.2, -0.045, -4.5, 0, -20]],
      [0.6, [-0.08, -0.36, 0.03, -13.5, 0, -40]], [0.74, [-0.1, -0.42, 0.06, -13.5, 0, -40]], [0.9, [-0.03, -0.26, -0.04, -6.8, 0, -25]],
      [1.02, [-0.012, -0.198, -0.05, -4.5, 0, -20]], [1.1, [...MAG_GRAB, -10, 0, -20]], [1.2, [-0.012, -0.182, -0.055, 0.0, 0, -20]],
      [1.5, [-0.03, -0.12, -0.16, 4.5, 0, -20]], [1.8, HAND_REST[0]]],
    ev: [[0.3, 'magout'], [1.1, 'magin']],
  },
  rifleEmpty: {
    dur: 2.35, ready: 1.55, magFrom: 0.5, magTo: 1.0, dropAt: 0.12, chargeKeys: [[0, [0]], [1.35, [0]], [1.48, [0.06]], [1.51, [0]]],
    g: [[0, Z6], [0.15, [0.008, -0.01, 0.01, 2.2, -4, -14]], [0.5, [0.012, -0.016, 0.02, 3.6, -8, -22]], [0.95, [0.012, -0.02, 0.02, 4.0, -8, -22]],
      [1.02, [0.012, -0.012, 0.02, 5.9, -8, -19]], [1.1, [0.01, -0.016, 0.02, 3.6, -4, -10]], [1.3, [0, -0.01, 0.02, 2.7, 10, 18]],
      [1.48, [0, -0.01, 0.03, 2.7, 12, 20]], [1.55, [0, -0.002, 0.012, 5.4, 10, 16]], [1.7, [0, -0.008, 0.02, 2.7, 10, 17]],
      [2.05, [0, -0.002, 0.004, 0.5, 1, 2]], [2.35, Z6]],
    h: () => [[0, HAND_REST[0]], [0.12, [-0.05, -0.2, -0.12, -4.5, 0, -30]], [0.32, [-0.12, -0.42, 0.05, -13.5, 0, -40]], [0.5, [-0.1, -0.42, 0.05, -13.5, 0, -40]],
      [0.75, [-0.03, -0.27, -0.04, -6.8, 0, -25]], [0.93, [-0.012, -0.198, -0.05, -4.5, 0, -20]], [1.0, [...MAG_GRAB, -10, 0, -20]],
      [1.08, [-0.02, -0.14, -0.05, 0.0, 0, -10]], [1.25, [-0.065, -0.06, 0.04, 0.0, 30, 20]], [1.35, [-0.05, -0.05, 0.07, 0.0, 40, 30]],
      [1.48, [-0.05, -0.05, 0.13, 0.0, 40, 30]], [1.55, [-0.06, -0.065, 0.12, 0.0, 30, 20]], [1.8, [-0.04, -0.09, -0.08, 4.5, 0, -10]], [2.2, HAND_REST[0]]],
    ev: [[0.12, 'magout'], [0.5, 'magdrop'], [1.0, 'magin'], [1.38, 'bolt']],
  },
  // The Ember lets its heat out: the left hand pulls the lever, the flaps swing open and steam pours out. ventHot: it has locked itself.
  vent: {
    dur: 1.4, ready: 1.1, chargeKeys: [[0, [0]], [0.24, [0]], [0.36, [0.055]], [0.92, [0.055]], [0.98, [0]]], fins: [[0, [0]], [0.3, [0]], [0.38, [1.12]], [0.44, [1]], [0.96, [1]], [1.05, [0]]], steam: [0.32, 0.92],
    g: [[0, Z6], [0.22, [0.01, -0.01, 0.012, 2, -5, -16]], [0.36, [0.014, -0.012, 0.034, 5, -8, -24]], [0.5, [-0.02, -0.004, -0.02, 7, -27, -14]], [0.86, [-0.02, -0.004, -0.016, 7.6, -25, -13]], [1.04, [0.006, -0.006, 0.01, 0, -3, -8]], [1.4, Z6]],
    path: g => pullLever(g, [0.22, 0.36, 0.5, 0.84, 1.08]), ev: [[0.22, 'bolt'], [0.98, 'magin']],
  },
  ventHot: {
    dur: 2.6, ready: 2.2, chargeKeys: [[0, [0]], [0.62, [0]], [0.76, [0.055]], [1.86, [0.055]], [1.96, [0]]], fins: [[0, [0]], [0.05, [1.2]], [0.13, [0.95]], [0.2, [1.02]], [1.95, [1]], [2.06, [0]]], steam: [0.03, 1.8], shake: 0.5,
    g: [[0, Z6], [0.08, [0, 0.004, 0.03, 5, -3, 4]], [0.3, [0.012, -0.01, 0.02, 3, -7, -20]], [0.6, [0.012, -0.012, 0.02, 3, -7, -20]], [0.76, [0.014, -0.012, 0.038, 6, -9, -26]], [0.98, [-0.022, -0.004, -0.02, 7, -28, -14]], [1.8, [-0.02, -0.004, -0.016, 8, -24, -13]], [2.05, [0.006, -0.006, 0.01, 0, -3, -8]], [2.6, Z6]],
    path: g => { const k = pullLever(g, [0.56, 0.76, 0.94, 1.78, 2.1]); k.splice(1, 0, [0.12, [g.rest[0] - 0.045, g.rest[1] - 0.06, g.rest[2] + 0.03, g.rest[3] - 14, g.rest[4], g.rest[5] - 14]]); return k; }, ev: [[0.6, 'bolt'], [2.0, 'magin']],   // the hand jumps off the hot guard first
  },
  // Two guns at once: both magazines fall, the guns dip to the belt one after the other, come up loaded, and both slides slam shut.
  // pair: right and left, each [x, y, z, pitch, yaw, roll] on top of how it's held; magAt: out, in.
  dualTac: {
    dur: 2.6, ready: 1.95, mags: [[0.34, 1.02], [0.46, 1.3]], rack: [1.74, 1.74],
    pair: [[[0, Z6], [0.26, [-0.012, 0.035, 0.02, 22, 8, 20]], [0.38, [-0.012, 0.045, 0.02, 27, 8, 22]], [0.62, [0.01, 0.0, 0.03, 20, 4, 14]], [0.98, [0.03, -0.24, 0.08, 34, 0, 0]], [1.04, [0.03, -0.225, 0.08, 38, 0, 0]], [1.4, [-0.02, 0.02, 0.03, 16, 6, 16]], [1.7, [-0.03, 0.036, 0.02, 14, 10, 30]], [1.76, [-0.034, 0.03, 0.045, 19, 10, 27]], [1.95, [-0.02, 0.022, 0.02, 9, 7, 18]], [2.35, Z6]],
      [[0, Z6], [0.34, [0.012, 0.03, 0.02, 20, -8, -20]], [0.5, [0.012, 0.042, 0.02, 27, -8, -22]], [0.85, [-0.004, 0.01, 0.03, 20, -4, -14]], [1.26, [-0.03, -0.24, 0.08, 34, 0, 0]], [1.32, [-0.03, -0.225, 0.08, 38, 0, 0]], [1.6, [0.02, 0.01, 0.03, 16, -6, -16]], [1.72, [0.03, 0.036, 0.02, 14, -10, -30]], [1.78, [0.034, 0.03, 0.045, 19, -10, -27]], [1.98, [0.02, 0.022, 0.02, 9, -7, -18]], [2.4, Z6]]],
    ev: [[0.34, 'magout'], [0.46, 'magout'], [1.02, 'magin'], [1.3, 'magin'], [1.72, 'bolt']],
  },
};
// The left hand's way to the lever and back. at: hand on the lever, pulled, well clear of the steam, coming back, on the handguard.
function pullLever(g, at) {
  const [x, y, z] = g.handle, r = g.handleRot, H = d => [x, y, z + d, ...r];
  return [[0, g.rest], [at[0] * 0.55, [lerp(g.rest[0], x, 0.45) - 0.035, lerp(g.rest[1], y, 0.4) - 0.02, lerp(g.rest[2], z, 0.45), lerp(g.rest[3], r[0], 0.5), lerp(g.rest[4], r[1], 0.5), lerp(g.rest[5], r[2], 0.5)]], [at[0], H(0)], [at[1], H(0.055)], [at[2], [x - 0.07, y - 0.44, z + 0.1, lerp(g.rest[3], r[0], 0.4) - 12, lerp(g.rest[4], r[1], 0.4), g.rest[5] - 24]], [at[3], [x - 0.07, y - 0.42, z + 0.08, g.rest[3] - 12, g.rest[4], g.rest[5] - 24]], [at[4], g.rest]];
}
// The hand's keyframes for a gun: starts and ends on its handguard, everything else shifted to its magazine (or handle).
function handPath(kind, g) {
  const R = RELOADS[kind]; if (R.path) return R.path(g); if (R.pair) return null;
  const keys = R.h(), rack = R.chargeKeys ? [1.2, 1.6] : null, last = keys.length - 1, sh = (v, to, from) => v.map((x, i) => (i < 3 ? x + to[i] - from[i] : x));
  return keys.map(([t, v], i) => [t, i === 0 || i === last ? g.rest : rack && t > rack[0] && t < rack[1] ? (g.handleRot ? [...sh(v, g.handle, HANDLE_L).slice(0, 3), ...g.handleRot] : sh(v, g.handle, HANDLE_L)) : t > R.magTo + 0.15 ? sh(v, g.rest, REST_L) : sh(v, g.grab, GRAB_L)]);
}
// Scatter: start, one insert per shell, end (pump).
const SC = { start: 0.45, each: 0.42, push: 0.24, end: 0.5, pump: 0.22 };
const SC_G_LOAD = [0.02, 0.012, 0.02, 12, 10, -30];
function scatterPose(t, n, startEmpty, F) {
  const endAt = SC.start + n * SC.each;
  if (t < SC.start) {
    const a = t / SC.start;
    return { g: kf(a, [[0, Z6], [1, SC_G_LOAD]]), h: kf(a, [[0, F], [0.55, [-0.05, -0.2, -0.08, -10, 0, -20]], [1, [...SHELL_LOW, -20, 0, -30]]]), shell: a > 0.6, fore: 0 };
  }
  if (t < endAt) {
    const u = (t - SC.start) % SC.each, bump = u > SC.push && u < SC.push + 0.1 ? Math.sin((u - SC.push) / 0.1 * Math.PI) : 0;
    const g = SC_G_LOAD.slice(); g[3] += 3 * bump; g[1] += 0.004 * bump;
    const h = kf(u, [[0, [...SHELL_LOW, -20, 0, -30]], [0.15, [PORT[0] - 0.02, PORT[1] - 0.035, PORT[2] + 0.05, 8, 0, -22]],
      [SC.push, [...PORT, 8, 0, -15]], [0.3, [PORT[0], PORT[1] - 0.004, PORT[2] - 0.012, 8, 0, -15]], [SC.each, [...SHELL_LOW, -20, 0, -30]]]);
    return { g, h, shell: u < SC.push + 0.01 || u > 0.36, fore: 0 };
  }
  const e = t - endAt;
  return {
    g: kf(e, [[0, SC_G_LOAD], [0.14, [0.004, 0, 0.004, 4, 2, -6]], [SC.pump, [0.004, 0, 0.02, 3, 1, -5]], [0.3, [0.004, 0.004, 0.006, 9, 1, -4]], [SC.end, Z6]]),
    h: kf(e, [[0, [...SHELL_LOW, -20, 0, -30]], [0.14, F], [SC.pump, [F[0], F[1], F[2] + 0.06, F[3], F[4], F[5]]], [0.3, F], [SC.end, F]]),
    shell: false, fore: kf(e, [[0, [0]], [0.14, [0]], [SC.pump, [0.06]], [0.28, [0]]])[0],
  };
}

const REST_POSE = () => ({ g: Z6, h: VM.gun.rest, magOff: null, magVis: true, charge: 0, fore: 0, shell: false, lid: 0 });
// Between shots: the Longbow's bolt is worked by the right hand, the pump shotguns are pumped by the left.
const BOLT = { from: 0.24, back: 0.5, fwd: 0.76, end: 1.08 };
function shotPose(p, T) {
  const w = p.weapon, t = T - (p.lastFire ?? -9), P = REST_POSE();
  if (w.mode === 'bolt' && t < BOLT.end && p.mag.mag > 0) {
    P.bolt = kf(t, [[0, [0, 0]], [BOLT.from + 0.1, [0, 0]], [0.42, [0, 1]], [BOLT.back + 0.08, [0.065, 1]], [BOLT.fwd, [0, 1]], [0.86, [0, 0]]]);
    P.g = kf(t, [[0, Z6], [BOLT.from, Z6], [0.42, [-0.012, 0.012, 0.01, 2, 5, 9]], [BOLT.back + 0.08, [-0.012, 0.01, 0.024, 4, 6, 11]], [BOLT.fwd, [-0.01, 0.01, 0.006, 1.5, 4, 8]], [BOLT.end, Z6]]);
    P.rh = kf(t, [[0, [0, 0, 0]], [BOLT.from, [0, 0, 0]], [0.4, [0.05, 0.034, -0.004]], [0.46, [0.046, 0.058, -0.004]], [BOLT.back + 0.08, [0.046, 0.058, 0.061]], [BOLT.fwd, [0.046, 0.058, -0.004]], [0.86, [0.05, 0.034, -0.004]], [BOLT.end, [0, 0, 0]]]);
  } else if (w.pump && t < 0.5 && p.mag.mag > 0) {
    const f = kf(t, [[0, [0]], [0.14, [0]], [0.26, [0.055]], [0.38, [0]]])[0], h = P.h.slice(); h[2] += f; P.h = h; P.fore = f;
  }
  return P;
}

function startPlayerReload(p) {
  if (p.dead || p.reloading || (p.ra && !p.ra.cancelT)) return;
  const a = p.mag; if (a.mag >= p.weapon.mag || a.reserve <= 0) return;
  const T = gameTime;
  p.chargeT = -1;
  if (p.weapon.heat) {   // venting: the lock itself is timed by the gun (Combatant.startVent)
    p.reloading = true; p.reloadStart = T; if (p.bot) p.reloadEnd = p.bot.reloadEnd; else p.startVent();   // watching a bot: its own vent is what you hear
    const kind = a.over || a.mag <= 0 ? 'ventHot' : 'vent', R = RELOADS[kind];
    p.ra = { kind, t0: T, rate: R.ready / Math.max(0.3, p.reloadEnd - T), dur: R.dur, h: handPath(kind, VM.gun), evIdx: 0 }; return;
  }
  if (!p.weapon.shells) {
    const kind = p.weapon.dual ? 'dualTac' : a.mag === 0 ? 'rifleEmpty' : 'rifleTac', R = RELOADS[kind], rate = R.dur / (a.mag === 0 ? p.weapon.empty : p.weapon.reload);
    p.ra = { kind, t0: T, rate, dur: R.dur, h: handPath(kind, VM.gun), evIdx: 0 };
    p.reloading = true; p.reloadStart = T; p.reloadEnd = T + R.ready / rate;   // Combatant.update refills the mag at reloadEnd
  } else {
    const n = Math.min(p.weapon.mag - a.mag, a.reserve);
    p.ra = { kind: 'scatter', t0: T, n, loaded: 0, startEmpty: a.mag === 0, dur: SC.start + n * SC.each + SC.end, pumped: false };
    p.reloading = true; p.reloadStart = T; p.reloadEnd = T + SC.start + n * SC.each;   // shells go in one by one in tickPlayerReload
  }
  play2D('swap', 0.7, 0.9);
}
function cancelPlayerReload(p) {
  const ra = p.ra, T = gameTime;
  if (ra.kind === 'scatter') {
    // Stop loading; if the gun started empty it still needs the pump, so play a quick one.
    const endAt = SC.start + ra.n * SC.each;
    p.reloading = false;
    if (T - ra.t0 < endAt) { ra.n = ra.loaded; ra.dur = SC.start + ra.n * SC.each + SC.end; ra.fast = true; ra.t0 = T - (SC.start + ra.n * SC.each + 0.05) / 1.6; }
    p.nextFire = Math.max(p.nextFire, T + (ra.startEmpty && !ra.pumped ? 0.24 : 0.14));
    ra.cancelT = T; ra.snap = null;
    return;
  }
  // Rifle: if the new mag isn't seated yet, the old one goes back in and nothing is refilled.
  if (p.reloading) { p.reloading = false; ra.back = true; if (VM.gun.drop) VM.gun.drop.visible = false; }
  ra.cancelT = T; ra.snap = ra.last;
  p.nextFire = Math.max(p.nextFire, T + 0.14);
}
const gunSize = w => ({ pistol: 1.2, smg: 1.08, lmg: 0.8, sniper: 0.88 }[w.cat] || 1);   // small guns click higher, big ones clunk
// Runs every frame from Player.update: fires sound and ammo events.
function tickPlayerReload(p, T) {
  const w = p.weapon, since = T - (p.lastFire ?? -9), at = w.mode === 'bolt' ? [0.46, BOLT.fwd] : w.pump ? [0.2] : null;
  if (at && !p.ra && since < 1.2 && p.mag.mag > 0) { if (p.cycT !== p.lastFire) { p.cycT = p.lastFire; p.cycN = 0; } if (p.cycN < at.length && since >= at[p.cycN]) { play2D(w.pump ? 'pump' : 'bolt', w.pump ? 0.8 : 1, gunSize(w) * (p.cycN ? 1.1 : 0.95)); p.cycN++; } }
  const ra = p.ra; if (!ra) return;
  const t = (T - ra.t0) * (ra.rate || 1) * (ra.fast ? 1.6 : 1);
  if (ra.kind === 'scatter') {
    while (p.reloading && ra.loaded < ra.n && t >= SC.start + ra.loaded * SC.each + SC.push) {
      const a = p.mag; if (a.reserve <= 0) break;
      a.mag++; a.reserve--; ra.loaded++; play2D('shell', 1, rand(0.95, 1.05));
    }
    if (p.reloading && (ra.loaded >= ra.n || p.mag.reserve <= 0) && t >= SC.start + ra.n * SC.each) p.reloading = false;
    if (!ra.pumped && t >= SC.start + ra.n * SC.each + SC.pump - 0.03) { ra.pumped = true; play2D('pump'); }
    if (t >= ra.dur) p.ra = null;
    return;
  }
  const R = RELOADS[ra.kind];
  if (!ra.cancelT) {
    while (ra.evIdx < R.ev.length && t >= R.ev[ra.evIdx][0]) { const [, s] = R.ev[ra.evIdx++]; play2D(s, 1, gunSize(w) * rand(0.97, 1.03)); }
    if (R.dropAt !== undefined && !ra.dropped && t >= R.dropAt) {
      ra.dropped = true;
      const { mag, drop } = VM.gun;  drop.position.copy(mag.position); drop.rotation.copy(mag.rotation); drop.visible = true;
      ra.dv = V3(rand(-0.15, 0.05), -0.6, rand(0, 0.15)); ra.dw = rand(-6, -3);
    }
  }
  if (t >= ra.dur || (ra.cancelT && T - ra.cancelT > 0.22)) { p.ra = null; if (VM.gun.drop) VM.gun.drop.visible = false; }
}
// Pose for this frame (gun offset, hand, props).
function reloadPose(p, T) {
  const ra = p.ra;
  if (!ra) return shotPose(p, T);
  const t = (T - ra.t0) * (ra.rate || 1) * (ra.fast ? 1.6 : 1);
  if (ra.kind === 'scatter') { const s = scatterPose(Math.min(t, ra.dur), ra.n, ra.startEmpty, VM.gun.rest); return { g: s.g, h: s.h, magOff: null, magVis: true, charge: 0, fore: s.fore, shell: s.shell }; }
  const R = RELOADS[ra.kind];
  if (R.pair) {
    const e = ra.cancelT ? sstep(clamp((T - ra.cancelT) / 0.22, 0, 1)) : 0, at = ra.cancelT ? (ra.cancelT - ra.t0) * ra.rate : t;
    return { ...REST_POSE(), pair: R.pair.map(k => kf(at, k).map(v => v * (1 - e))), mags: R.mags.map(([out, back]) => !!ra.cancelT || !(at >= out && at < back)), racked: at >= R.rack[0] || !!ra.cancelT };
  }
  let pose;
  if (ra.cancelT && ra.snap) {
    const e = sstep(clamp((T - ra.cancelT) / 0.22, 0, 1)), s = ra.snap, rest = REST_POSE();
    pose = { g: s.g.map((v, k) => v + (rest.g[k] - v) * e), h: s.h.map((v, k) => v + (rest.h[k] - v) * e),
      magOff: s.magOff ? s.magOff.map(v => v * (1 - e)) : null, magVis: true, charge: s.charge * (1 - e), fins: (s.fins || 0) * (1 - e), fore: 0, shell: false, lid: (s.lid || 0) * (1 - e) };
  } else {
    const h = kf(t, ra.h), held = t >= R.magFrom && t <= R.magTo;
    const G = VM.gun.grab, magOff = held ? [h[0] - G[0], h[1] - G[1], h[2] - G[2]] : null;
    const magVis = R.dropAt === undefined ? true : !(t >= R.dropAt && t < R.magFrom);
    const L = liftEnv(t, R.dur), g = kf(t, R.g).map((v, k) => v + LIFT[k] * L);
    if (R.shake) { const q = R.shake * clamp(1 - t / R.steam[1], 0, 1) * Math.min(1, t / 0.05); g[0] += Math.sin(t * 71) * 0.002 * q; g[1] += Math.sin(t * 93 + 1) * 0.0024 * q; g[5] += Math.sin(t * 81 + 2) * 1.6 * q; }
    pose = { g, h, magOff, magVis, fins: R.fins ? kf(t, R.fins)[0] : 0, steam: !!R.steam && t > R.steam[0] && t < R.steam[1] ? 1 - 0.65 * (t - R.steam[0]) / (R.steam[1] - R.steam[0]) : 0, charge: R.chargeKeys ? kf(t, R.chargeKeys)[0] : 0, fore: 0, shell: false, lid: VM.gun.lid ? kf(t / R.dur, [[0, [0]], [0.05, [0]], [0.17, [1]], [0.62, [1]], [0.72, [0]]])[0] : 0 };
  }
  ra.last = pose;
  return pose;
}
const _ea = new THREE.Euler(), _v = V3(), _w = V3();
// Two guns: where each is held (from the hip apart and level, aiming pulled together and tipped inwards), each with its own kick, slide and
// falling magazine. The hands go with them.
const _tq = new THREE.Quaternion(), _th = new THREE.Quaternion();
function poseTwins(p, P, dt) {
  const G = VM.gun, T = gameTime, a = sstep(p.ads), run = p.sprintA || 0, side = p.side || 0;
  if ((p.flashT ?? -9) > 0 && p.flashT !== G.twinT) { G.twinT = p.flashT; const q = G.pair[side]; q.shotT = p.flashT; q.kick = Math.min(1.6, q.kick + 1); }
  G.pair.forEach((q, i) => {
    const s = i ? -1 : 1, A = P.pair ? P.pair[i] : Z6, sw = Math.sin((p.bob || 0) + i * 2.4) * 0.006 * clamp(Math.hypot(p.vel.x, p.vel.z) / 5.2, 0, 1.4) * (1 - 0.8 * a); q.kick = damp(q.kick, 0, 17, dt);
    q.o.position.set(s * (lerp(vmCamera.aspect < 1 ? 0.085 : 0.165, vmCamera.aspect < 1 ? 0.06 : 0.074, a) + 0.03 * run) + A[0], lerp(0, -0.062, a) + sw + 0.012 * run + 0.004 * q.kick + A[1], lerp(0, -0.02, a) + 0.03 * q.kick + A[2]);
    q.o.rotation.set(D2R(1.5 * (1 - a) + 3.4 * q.kick * (1 - 0.45 * a) + 5 * run + A[3]), D2R(s * lerp(3.2, 1.2, a) + s * 17 * run + A[4]), D2R(s * lerp(-7, 13, a) + A[5]), 'YXZ');
    if (P.mags) { const on = P.mags[i]; if (q.mag.visible && !on && !p.ra.cancelT) { q.o.updateMatrix(); q.drop.visible = true; q.drop.quaternion.copy(q.o.quaternion); if (i) { q.drop.quaternion.y *= -1; q.drop.quaternion.z *= -1; } q.drop.position.copy(q.magP).applyMatrix4(q.o.matrix); if (i) q.drop.position.x *= -1; q.v.set(rand(-0.05, 0.1), -0.7, rand(0, 0.12)); q.w = rand(-5, -2); } q.mag.visible = on; } else q.mag.visible = true;
    if (q.drop.visible) { q.v.y -= 3.2 * dt; q.drop.position.addScaledVector(q.v, dt); q.drop.rotation.x += q.w * dt; if (q.drop.position.y < -0.6) q.drop.visible = false; }
    const e = T - q.shotT; q.slide.position.z = q.slideZ + (p.mag.mag === 0 && !P.racked ? 0.03 : e < 0.07 ? 0.03 * (1 - e / 0.07) : 0);
    // The hand round its grip.
    const hand = i ? VM.lg : VM.rh, R = G.rh; _tq.copy(q.o.quaternion); hand.position.set(s * R[0], R[1], R[2]).applyQuaternion(_tq).add(q.o.position); hand.quaternion.copy(_tq).multiply(_th.setFromEuler(_ea.set(0.25, 0, s * 0.1, 'XYZ')));
  });
}
function applyReloadPose(p, P, dt) {
  const twins = !!VM.gun.pair; VM.lh.visible = !twins; VM.lg.visible = twins; tickSteam(dt); if (twins) { poseTwins(p, P, dt); poseForearms([[VM.lg, VM.larm, TWIN_ELBOW[1]], [VM.rh, VM.rarm, TWIN_ELBOW[0]]]); VM.shell.visible = false; return; }
  const h = P.h;
  VM.lh.position.set(h[0], h[1], h[2]); VM.lh.rotation.set(D2R(h[3]), D2R(h[4]), D2R(h[5]));
  const G = VM.gun, w = p.weapon, T = gameTime;
  // Mag follows the hand while held, tilting a little as it travels.
  if (G.mag) {
    if (P.magOff) {
      G.mag.position.set(G.magRest.p.x + P.magOff[0], G.magRest.p.y + P.magOff[1], G.magRest.p.z + P.magOff[2]);
      G.mag.rotation.set(G.magRest.r + clamp(-P.magOff[1] * 3, 0, 0.6), 0, clamp(P.magOff[0] * 4, -0.5, 0.5));
    } else { G.mag.position.copy(G.magRest.p); G.mag.rotation.set(G.magRest.r, 0, 0); }
    G.mag.visible = P.magVis;
  }
  if (G.charge) G.charge.position.z = G.chargeZ + P.charge;
  if (G.fore) G.fore.position.z = G.foreZ + P.fore;
  // A pistol's slide runs back with each shot, and stays back on an empty magazine until the reload racks it.
  if (G.slide) { const e = T - (p.flashT ?? -9), empty = p.mag.mag === 0 && P.charge === 0; G.slide.position.z = G.slideZ + (empty ? 0.026 : Math.max(P.charge * 0.55, e < 0.09 ? 0.032 * (1 - e / 0.09) : 0)); }
  if (G.lid) G.lid.rotation.x = 1.05 * (P.lid || 0);
  if (G.bolt) { const B = P.bolt || [0, 0]; G.bolt.position.z = G.boltZ + B[0]; G.bolt.rotation.z = B[1] * 0.9; }
  if (G.spin) G.spin.rotation.z += dt * 34 * (p.spin || 0);
  if (G.hot) {   // the Ember: how hot it is shows on the core, the drum and the bar at the back; flaps and steam as it vents
    const h = heatOf(p); heatLook(G, h, h > 0.7 ? (Math.sin(T * 31) + Math.sin(T * 47)) * 0.03 : 0); G.fins.forEach((f, i) => { f.rotation.z = (i ? -1 : 1) * 0.95 * (P.fins || 0); });
    if (P.steam > 0 && T >= (G.steamAt || 0)) { G.steamAt = T + 0.028; for (const s of [-1, 1]) steamPuff(s * 0.035, -0.045 + rand(-0.02, 0.01), -0.15 - rand(0, 0.07), s, 0.55 * P.steam); }
    else if (h > 0.6 && !p.reloading && T >= (G.steamAt || 0)) { G.steamAt = T + 0.09; steamPuff(rand(-0.02, 0.02), -0.03, -0.24 - rand(0, 0.12), 0, 0.12 * (h - 0.4)); }
  }
  // Charge coils brighten as the shot builds; the Rebound's flare up with each shot and fade.
  if (G.glow) { const c = p.chargeA ? p.chargeA() : 0, k = w.mode === 'charge' ? 0.35 + 3.2 * c * c + (c >= 1 ? 0.8 * Math.sin(T * 40) : 0) : w.mode === 'spin' ? 0.5 + 1.6 * (p.spin || 0) : 0.75 + 0.15 * Math.sin(T * 3) + 2.2 * Math.max(0, 1 - (T - (p.flashT ?? -9)) * 3); G.glow.color.copy(G.glowBase).multiplyScalar(k); }
  VM.shell.visible = P.shell && !!w.shells;
  const R = G.rh, o = P.rh || [0, 0, 0]; VM.rh.rotation.set(0.25, 0, 0.1, 'XYZ'); VM.rh.position.set(R[0] + o[0], R[1] + o[1], R[2] + o[2]);
  // The ejected mag falls out of the gun.
  const ra = p.ra;
  if (G.drop && G.drop.visible && ra && ra.dv) {
    ra.dv.y -= 3.2 * dt; G.drop.position.addScaledVector(ra.dv, dt); G.drop.rotation.x += ra.dw * dt;
    if (G.drop.position.y < -0.6) G.drop.visible = false;
  }
  poseForearms([[VM.lh, VM.larm, VM.lElbow], [VM.rh, VM.rarm, VM.rElbow]]);
}
// Forearms: stretch from the wrist back to a fixed elbow point off screen.
const TWIN_ELBOW = [V3(0.3, -0.4, 0.16), V3(-0.3, -0.4, 0.16)], heatOf = p => Combatant.prototype.heatA.call(p);
function poseForearms(arms) {
  VM.root.updateMatrixWorld(true);
  for (const [hand, arm, elbow] of arms) {
    _v.copy(hand.userData.wrist).applyEuler(_ea.copy(hand.rotation)).add(hand.position);
    arm.position.copy(_v);
    arm.lookAt(VM.root.localToWorld(_w.copy(elbow)));
  }
}

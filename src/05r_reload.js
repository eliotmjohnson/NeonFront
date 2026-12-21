// =====================================================================  first-person reload animations
// Keyframed like a montage: gun pose, left hand, and props (mag, charging handle, fore-end, shell), with sound and ammo
// events on exact frames. Based on how shooters split reloads: a tactical reload (mag swap, rounds still chambered),
// an empty reload (mag drops free, then rack the charging handle), and a shell-by-shell loop (start / insert ×N / end)
// for the scatter gun. Firing cancels any of them.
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
const HAND_REST = [[-0.012, -0.083, -0.2, 20, 0, -15], [-0.012, -0.112, -0.215, 15, 0, -10]];   // rifle handguard, scatter fore-end
const MAG_GRAB = [-0.01, -0.17, -0.05];       // where the hand holds the mag when it is seated
const PORT = [-0.05, -0.075, -0.06];           // scatter shell port, left side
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
};
// Scatter: start, one insert per shell, end (pump).
const SC = { start: 0.45, each: 0.42, push: 0.24, end: 0.5, pump: 0.22 };
const SC_G_LOAD = [0.02, 0.012, 0.02, 12, 10, -30];
function scatterPose(t, n, startEmpty) {
  const endAt = SC.start + n * SC.each;
  if (t < SC.start) {
    const a = t / SC.start;
    return { g: kf(a, [[0, Z6], [1, SC_G_LOAD]]), h: kf(a, [[0, HAND_REST[1]], [0.55, [-0.05, -0.2, -0.08, -10, 0, -20]], [1, [...SHELL_LOW, -20, 0, -30]]]), shell: a > 0.6, fore: 0 };
  }
  if (t < endAt) {
    const u = (t - SC.start) % SC.each, bump = u > SC.push && u < SC.push + 0.1 ? Math.sin((u - SC.push) / 0.1 * Math.PI) : 0;
    const g = SC_G_LOAD.slice(); g[3] += 3 * bump; g[1] += 0.004 * bump;
    const h = kf(u, [[0, [...SHELL_LOW, -20, 0, -30]], [0.15, [PORT[0] - 0.035, PORT[1] - 0.02, PORT[2] + 0.01, 0, 0, -60]],
      [SC.push, [...PORT, 0, 0, -70]], [0.3, [PORT[0] + 0.012, PORT[1], PORT[2], 0, 0, -70]], [SC.each, [...SHELL_LOW, -20, 0, -30]]]);
    return { g, h, shell: u < SC.push + 0.01 || u > 0.36, fore: 0 };
  }
  const e = t - endAt;
  const F = HAND_REST[1];
  return {
    g: kf(e, [[0, SC_G_LOAD], [0.14, [0.004, 0, 0.004, 4, 2, -6]], [SC.pump, [0.004, 0, 0.02, 3, 1, -5]], [0.3, [0.004, 0.004, 0.006, 9, 1, -4]], [SC.end, Z6]]),
    h: kf(e, [[0, [...SHELL_LOW, -20, 0, -30]], [0.14, F], [SC.pump, [F[0], F[1], F[2] + 0.06, F[3], F[4], F[5]]], [0.3, F], [SC.end, F]]),
    shell: false, fore: kf(e, [[0, [0]], [0.14, [0]], [SC.pump, [0.06]], [0.28, [0]]])[0],
  };
}

const REST_POSE = i => ({ g: Z6, h: HAND_REST[i], magOff: null, magVis: true, charge: 0, fore: 0, shell: false });

function startPlayerReload(p) {
  if (p.dead || p.reloading || (p.ra && !p.ra.cancelT)) return;
  const a = p.mag; if (a.mag >= p.weapon.mag || a.reserve <= 0) return;
  const T = gameTime;
  if (p.cur === 0) {
    const kind = a.mag === 0 ? 'rifleEmpty' : 'rifleTac', R = RELOADS[kind];
    p.ra = { kind, t0: T, dur: R.dur, h: R.h(), evIdx: 0 };
    p.reloading = true; p.reloadStart = T; p.reloadEnd = T + R.ready;   // Combatant.update refills the mag at reloadEnd
  } else {
    const n = Math.min(p.weapon.mag - a.mag, a.reserve);
    p.ra = { kind: 'scatter', t0: T, n, loaded: 0, startEmpty: a.mag === 0, dur: SC.start + n * SC.each + SC.end, pumped: false };
    p.reloading = true; p.reloadStart = T; p.reloadEnd = T + SC.start + n * SC.each;   // shells go in one by one in tickPlayerReload
  }
  play2D('swap', 0.25, 0.8);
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
  if (p.reloading) { p.reloading = false; VM.dropMag.visible = false; }
  ra.cancelT = T; ra.snap = ra.last;
  p.nextFire = Math.max(p.nextFire, T + 0.14);
}
// Runs every frame from Player.update: fires sound and ammo events.
function tickPlayerReload(p, T) {
  const ra = p.ra; if (!ra) return;
  const t = (T - ra.t0) * (ra.fast ? 1.6 : 1);
  if (ra.kind === 'scatter') {
    while (p.reloading && ra.loaded < ra.n && t >= SC.start + ra.loaded * SC.each + SC.push) {
      const a = p.mag; if (a.reserve <= 0) break;
      a.mag++; a.reserve--; ra.loaded++; play2D('shell', 0.8, rand(0.95, 1.05));
    }
    if (p.reloading && (ra.loaded >= ra.n || p.mag.reserve <= 0) && t >= SC.start + ra.n * SC.each) p.reloading = false;
    if (!ra.pumped && t >= SC.start + ra.n * SC.each + SC.pump - 0.03) { ra.pumped = true; play2D('pump', 0.85); }
    if (t >= ra.dur) p.ra = null;
    return;
  }
  const R = RELOADS[ra.kind];
  if (!ra.cancelT) {
    while (ra.evIdx < R.ev.length && t >= R.ev[ra.evIdx][0]) { const [, s] = R.ev[ra.evIdx++]; play2D(s, s === 'magdrop' ? 0.35 : 0.85, rand(0.96, 1.04)); }
    if (R.dropAt !== undefined && !ra.dropped && t >= R.dropAt) {
      ra.dropped = true;
      VM.mag.updateMatrix(); VM.dropMag.position.copy(VM.mag.position); VM.dropMag.rotation.copy(VM.mag.rotation); VM.dropMag.visible = true;
      ra.dv = V3(rand(-0.15, 0.05), -0.6, rand(0, 0.15)); ra.dw = rand(-6, -3);
    }
  }
  if (t >= ra.dur || (ra.cancelT && T - ra.cancelT > 0.22)) { p.ra = null; VM.dropMag.visible = false; }
}
// Pose for this frame (gun offset, hand, props).
function reloadPose(p, T) {
  const ra = p.ra, i = p.cur === 0 ? 0 : 1;
  if (!ra) return REST_POSE(i);
  const t = (T - ra.t0) * (ra.fast ? 1.6 : 1);
  if (ra.kind === 'scatter') { const s = scatterPose(Math.min(t, ra.dur), ra.n, ra.startEmpty); return { g: s.g, h: s.h, magOff: null, magVis: true, charge: 0, fore: s.fore, shell: s.shell }; }
  const R = RELOADS[ra.kind];
  let pose;
  if (ra.cancelT && ra.snap) {
    const e = sstep(clamp((T - ra.cancelT) / 0.22, 0, 1)), s = ra.snap, rest = REST_POSE(0);
    pose = { g: s.g.map((v, k) => v + (rest.g[k] - v) * e), h: s.h.map((v, k) => v + (rest.h[k] - v) * e),
      magOff: s.magOff ? s.magOff.map(v => v * (1 - e)) : null, magVis: true, charge: s.charge * (1 - e), fore: 0, shell: false };
  } else {
    const h = kf(t, ra.h), held = t >= R.magFrom && t <= R.magTo;
    const magOff = held ? [h[0] - MAG_GRAB[0], h[1] - MAG_GRAB[1], h[2] - MAG_GRAB[2]] : null;
    const magVis = R.dropAt === undefined ? true : !(t >= R.dropAt && t < R.magFrom);
    const L = liftEnv(t, R.dur), g = kf(t, R.g).map((v, k) => v + LIFT[k] * L);
    pose = { g, h, magOff, magVis, charge: R.chargeKeys ? kf(t, R.chargeKeys)[0] : 0, fore: 0, shell: false };
  }
  ra.last = pose;
  return pose;
}
const _ea = new THREE.Euler(), _v = V3(), _w = V3();
function applyReloadPose(p, P, dt) {
  const h = P.h;
  VM.lh.position.set(h[0], h[1], h[2]); VM.lh.rotation.set(D2R(h[3]), D2R(h[4]), D2R(h[5]));
  // Mag follows the hand while held, tilting a little as it travels.
  if (P.magOff) {
    VM.mag.position.set(VM.magRest.p.x + P.magOff[0], VM.magRest.p.y + P.magOff[1], VM.magRest.p.z + P.magOff[2]);
    VM.mag.rotation.set(VM.magRest.r + clamp(-P.magOff[1] * 3, 0, 0.6), 0, clamp(P.magOff[0] * 4, -0.5, 0.5));
  } else { VM.mag.position.copy(VM.magRest.p); VM.mag.rotation.set(VM.magRest.r, 0, 0); }
  VM.mag.visible = P.magVis;
  VM.charge.position.z = 0.07 + P.charge;
  VM.fore.position.z = VM.foreRest + P.fore;
  VM.shell.visible = P.shell && p.cur === 1;
  // The ejected mag falls out of the gun.
  const ra = p.ra;
  if (VM.dropMag.visible && ra && ra.dv) {
    ra.dv.y -= 3.2 * dt; VM.dropMag.position.addScaledVector(ra.dv, dt); VM.dropMag.rotation.x += ra.dw * dt;
    if (VM.dropMag.position.y < -0.6) VM.dropMag.visible = false;
  }
  // Forearms: stretch from the wrist back to a fixed elbow point off screen.
  VM.root.updateMatrixWorld(true);
  for (const [hand, arm, elbow] of [[VM.lh, VM.larm, VM.lElbow], [VM.rh, VM.rarm, VM.rElbow]]) {
    _v.set(0, -0.004, 0.035).applyEuler(_ea.copy(hand.rotation)).add(hand.position);
    arm.position.copy(_v); arm.scale.z = _v.distanceTo(elbow);
    arm.lookAt(VM.root.localToWorld(_w.copy(elbow)));
  }
}

// =====================================================================  fists: charged gauntlets, seen from your own eyes
// The last step of Gun Game. The movement is measured frame by frame from two videos (2026-12-28; 60 fps): Call of Duty: Infinite Warfare's fists (YouTube LRf91_1yNFg, 12.9-13.5 s and 16.3-17.5 s)
// and a first-person boxing set (R9ycq9Es-5s, 50.9-51.2 s and 53.9-54.5 s). A fist is pulled back for a moment, is fully out after 0.1 s, stays out for a good 0.1 s and is back at 0.4 s, when the
// other one goes; meanwhile the other fist drops almost out of the picture, and the punching one turns palm down as the arm stretches.
// Where a fist is: [seconds, share of the width from its own side, share of the height from the top, metres away, 0 palm inward .. 1 palm down].
const PUNCH = [[0, 0.27, 0.85, 0.42, 0], [0.045, 0.19, 0.87, 0.35, 0.08], [0.105, 0.455, 0.575, 0.7, 1], [0.21, 0.47, 0.56, 0.72, 1], [0.42, 0.27, 0.85, 0.42, 0]], PUNCH_LEN = 0.42;
const FIST = [1.4, 1.75, 1.1, 1.42, 1.78, 1.12, 1.45, 1.8, 1.14, 1.5, 1.8, 1.15, 1.39, -0.85, 1.01, 0.38, 0.82], FV = { rig: null };
const punchSeg = [k => k * k * (3 - 2 * k), k => Math.pow(k, 1.5), k => k, k => k * k * (3 - 2 * k)];
function punchAt(t, out) {   // out: five numbers as above, without the time
  const K = PUNCH; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], u = punchSeg[i](clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); for (let n = 0; n < 4; n++) out[n] = lerp(a[n + 1], b[n + 1], u); return out;
}
// How far out the arm is, -0.2 (pulled back) .. 1: for soldiers.
const punchOut = t => (t < 0 || t >= PUNCH_LEN ? 0 : t < 0.045 ? -0.2 * punchSeg[0](t / 0.045) : t < 0.105 ? lerp(-0.2, 1, punchSeg[1]((t - 0.045) / 0.06)) : t < 0.21 ? 1 : 1 - punchSeg[0]((t - 0.21) / (PUNCH_LEN - 0.21)));
function fistsVM() {
  if (VM.guns.fists) return VM.guns.fists; const root = new THREE.Group(), map = VM.flash.material.map, M = GUN_MAT; root.visible = false; VM.root.add(root); FV.rig = root;
  FV.hands = ['r', 'l'].map((s, i) => {
    const H = VM.chargeHand(s, 'f' + s), sd = i ? -1 : 1, palm = V3(0, 0, 1), fing = V3(s === 'l' ? 1 : -1, 0, 0), dev = new THREE.Group(), b = new GunBuilder(), glow = new THREE.MeshBasicMaterial({ color: 0x000000 }); glow.userData.accent = true; poseHand('f' + s, FIST);
    // The charger: a housing on the back of the hand, two arms over the knuckles to a striking bar with four studs. Everything that glows is one material.
    b.loft(M.plate, [[1.2, 0, 2.2, 2.2, 0.8], [2.2, 0, 2.5, 2.9, 1.15], [6.6, 0, 2.4, 3.1, 1.15], [7.8, 0, 2, 2.6, 0.7]], { axis: 'f', pow: 4, seg: 20 }).box(M.metal, [4.5, 0, 3.6], [3.6, 2.2, 0.5], { bevel: 0.18 });
    for (const r of [-3.1, 3.1]) b.box(M.metal, [8.6, r, 1.9], [5.4, 0.8, 0.9], { bevel: 0.25 }).box(M.metal, [11.1, r, 0.7], [1, 0.9, 2.6], { bevel: 0.25 });
    b.box(M.plate, [11.5, 0, -0.9], [1.3, 8.2, 2.9], { bevel: 0.4 }); for (const r of [-3, -1, 1, 3]) b.tube(M.metal, [12, r, -0.9], [[0, 0.86], [0.5, 0.82], [0.85, 0.5], [0.85, 0]], 'f', 14);
    b.box(glow, [12.2, 0, 0.32], [0.22, 7, 0.24]).box(glow, [12.2, 0, -2.12], [0.22, 7, 0.24]); for (const r of [-1.9, 1.9]) b.box(glow, [4.5, r, 3.5], [3.8, 0.3, 0.3]);
    dev.quaternion.setFromRotationMatrix(handBasis(palm, fing)); b.into(dev); H.hand.add(dev); root.add(H.o);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); halo.position.set(0, -0.009, -0.135); dev.add(halo);
    const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 14 * 3), 3)); for (let a = 0; a < 3; a++) for (let k = 0; k < 6; k++) { const o = a * 14 + k * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setIndex(I);
    const arcs = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide })); arcs.frustumCulled = false; dev.add(arcs);
    return { ...H, dev, glow, halo, arcs, sd, at: 0, e: 0.4, k: [0.27, 0.85, 0.42, 0] };
  });
  const R = gunVM('rifle'); return (VM.guns.fists = { fists: true, ready: true, group: new THREE.Group(), muzzle: V3(0, -0.08, -0.5), focus: null, hip: [-HIP.x, -HIP.y, -HIP.z], rest: R.rest, grab: R.grab, rh: R.rh, handle: R.handle, hold: R.hold, grabRot: R.grabRot, elbow: R.elbow });
}
const _fp = [0, 0, 0, 0], _fF = V3(), _fP = V3(), _fq1 = new THREE.Quaternion(), _fq2 = new THREE.Quaternion(), _fe = V3(), _fw = V3(), _fc = new THREE.Color();
// Little lightning between the studs: new ones 25 times a second, wilder with more charge.
function fistArcs(h, e, dt) {
  h.arcs.visible = e > 0.12; if (!h.arcs.visible) return; h.arcs.material.color.copy(FISTS.tracer).lerp(HOT, 0.45).multiplyScalar(1.1 * e); if ((h.at -= dt) > 0) return; h.at = 0.04; const a = h.arcs.geometry.attributes.position, p = a.array; let n = 0;
  for (let i = 0; i < 3; i++) {
    const r0 = rand(-0.036, 0.036), r1 = clamp(r0 + rand(-0.05, 0.05), -0.042, 0.042), up = Math.random() < 0.5, w = rand(0.0004, 0.0009), j = 0.004 + 0.006 * e;
    for (let k = 0; k < 7; k++) { const u = k / 6, b = Math.sin(Math.PI * u), x = lerp(r0, r1, u) + rand(-j, j) * b, y = lerp(up ? 0.004 : -0.022, up ? 0.026 : -0.004, u) + rand(-j, j) * b, z = -0.128 - 0.012 * b * e + (up ? 0.03 * u : 0); p[n++] = x; p[n++] = y - w; p[n++] = z; p[n++] = x + w; p[n++] = y + w; p[n++] = z; }
  }
  a.needsUpdate = true;
}
function poseFists(p, dt) {
  const T = gameTime, t0 = p.lastFire ?? -9, t = t0 >= (p.swapAt ?? -9) ? T - t0 : 9, on = t < PUNCH_LEN, turn = p.side || 0, H = Math.tan(vmCamera.fov * Math.PI / 360), W = H * Math.max(vmCamera.aspect, 1.15), run = GP.s * (on ? 0 : 1); FV.run = damp(FV.run || 0, run, on ? 40 : 14, dt);
  FV.hands.forEach((h, i) => {
    const s = h.sd, mine = on && turn === i, q = punchAt(mine ? t : 0, _fp), low = on && !mine ? Math.sin(Math.PI * clamp(t / 0.4, 0, 1)) : 0;
    if (i) { q[0] += 0.05 * (1 - q[3]); q[2] += 0.05 * (1 - q[3]); q[1] -= 0.015 * (1 - q[3]); }   // the left one leads
    q[0] -= 0.05 * low; q[1] += 0.12 * low + 0.006 * Math.sin(T * 1.9 + i * 0.7); q[2] -= 0.05 * low;
    if (FV.run > 0.001) { const u = GP.ph / (2 * Math.PI) + i * 0.5, k = c => lerp(TWIN_RUN.mid[c], twinAt(u, c), TWIN_RUN.calm); q[0] = lerp(q[0], k(0) + 0.04, FV.run); q[1] = lerp(q[1], k(1) + 0.02, FV.run); }   // running: the arms go like the Gemini's (measured there)
    for (let n = 0; n < 4; n++) h.k[n] = mine ? q[n] : damp(h.k[n], q[n], 45, dt); const [x, y, z, k] = h.k, out = clamp(k, 0, 1);
    _fq1.setFromRotationMatrix(handBasis(_fP.set(-s * 0.6, -1, -0.4), _fF.set(-s * 0.3, 0.36, -0.88))); _fq2.setFromRotationMatrix(handBasis(_fP.set(-s * 0.1, -1, -0.3), _fF.set(-s * 0.5, 0.3, -0.9))); _fq1.slerp(_fq2, out); _fF.set(0, 0, -1).applyQuaternion(_fq1);
    h.o.position.set(s * (1 - 2 * x) * W * z, (1 - 2 * y) * H * z, -z).addScaledVector(_fF, -0.075); h.hand.quaternion.copy(_fq1).multiply(h.inv);
    _fe.set(s * lerp(0.3, 0.36, out), lerp(-0.5, -0.36, out), lerp(-0.02, -0.12, out)); h.arm.quaternion.setFromUnitVectors(_fw.set(0, 0, 1), _fe.sub(h.o.position).normalize());
    // The charge: spent by a punch that lands, a little by one that misses, and built up again before that hand's next turn.
    const hit = mine && T - (p.hitT ?? -9) < 0.12 && (p.hitT ?? -9) >= t0; h.e = hit ? 1.9 : damp(h.e, mine ? (t < 0.11 ? 1.25 : 0.15) : 0.62, mine && t < 0.11 ? 30 : 7, dt);
    const e = h.e * (1 + 0.12 * Math.sin(T * 37 + i * 2) * Math.sin(T * 23)); h.glow.color.copy(_fc.copy(FISTS.tracer).lerp(HOT, clamp(e - 0.7, 0, 0.7))).multiplyScalar(0.25 + 1.7 * e); h.halo.material.color.copy(FISTS.tracer); h.halo.material.opacity = clamp(0.28 * e - 0.05, 0, 0.6); h.halo.scale.setScalar(hit ? 0.34 : 0.1 + 0.07 * e); if (hit && !h.lit) h.halo.material.rotation = rand(0, 6); h.lit = hit; fistArcs(h, e, dt);
  });
}

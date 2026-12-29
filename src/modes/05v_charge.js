// =====================================================================  planting and defusing, seen from your own eyes
// Both hands hold the charge by its sides, push it on (the claws bite), the shutters open, then the right hand turns the bezel while the ring fills. Defusing is the same way back.
// t = seconds into it, as if planting (DEMO_T.plant = 5 s). Everything is a smooth function of t.
// Letting go never snaps (Eliot, 2026-12-28): a spring brings the hands up and down and may turn round anywhere; when t jumps (picked up again halfway) the pose is blended over;
// a charge on the machine comes from there into your hands and goes back there, so it's never in two places or in none.
const CH = { rig: null, elbow: { l: V3(-0.32, -0.42, 0.05), r: V3(0.32, -0.42, 0.05) },
  // [t, wrist (from the middle of the charge), palm, fingers]
  l: [[0, [-0.158, -0.052, 0.03], [0.55, 0.1, 0.83], [0.72, 0.5, -0.48]]],
  r: [[0, [0.158, -0.052, 0.03], [-0.55, 0.1, 0.83], [-0.72, 0.5, -0.48]], [1.0, [0.158, -0.052, 0.03], [-0.55, 0.1, 0.83], [-0.72, 0.5, -0.48]], [1.25, [0.175, -0.1, 0.13], [-0.8, -0.35, 0.2], [-0.4, 0.55, -0.72]], [1.55, [0.122, -0.115, 0.138], [-0.55, -0.72, -0.25], [-0.42, 0.56, -0.71]],
    [4.35, [0.122, -0.115, 0.138], [-0.55, -0.72, -0.25], [-0.42, 0.56, -0.71]], [4.7, [0.175, -0.13, 0.15], [-0.6, -0.6, 0.1], [-0.4, 0.45, -0.8]]] };
const CH_EDGE = [0.12, 0.5, 0.35, 0.08, 0.55, 0.4, 0.1, 0.6, 0.42, 0.16, 0.65, 0.45, 0.62, -0.1, 0.1, 0.42, 0.3], CH_TURN = [0.2, 0.45, 0.3, 0.2, 0.5, 0.34, 0.3, 0.6, 0.4, 0.45, 0.75, 0.45, 0.85, -0.45, 0.1, 0.35, 0.3];
function chargeRig() {
  if (CH.rig) return CH.rig; const g = new THREE.Group(), hands = new THREE.Group(), dev = buildCharge({ plate: GUN_MAT.plate, metal: GUN_MAT.metal }); siteMats(); g.add(dev.g, hands); const R = CH.rig = { g, hands, dev }; for (const k of ['l', 'r']) { R[k] = VM.chargeHand(k); hands.add(R[k].o); CH[k].q = CH[k].map(f => new THREE.Quaternion().setFromRotationMatrix(handBasis(V3(...f[2]), V3(...f[3])))); }
  g.visible = false; vmScene.add(g); return R;
}
const step01 = (t, a, b) => sstep(clamp((t - a) / (b - a), 0, 1));
// The whole pose at t as plain numbers (so two of them can be blended), the two hands' turns beside them.
function chargeShape(t, left) {
  const arm = step01(t, 1.55, 1.75) * (1 - step01(t, 4.2, 4.4)), tw = Math.sin((t - 1.6) * 5.2) * arm;   // the bezel is turned in small twists
  const v = [step01(t, 0.3, 0.72), Math.exp(-(((t - 0.78) / 0.07) ** 2)), tw, step01(t, 0.4, 0.78), step01(t, 0.95, 1.4), -tw * 0.24 - step01(t, 1.6, 4.3) * 0.5, clamp((t - 1.5) / 3.2, 0, 1) * left / DEMO_T.fuse], q = [];
  for (const k of ['l', 'r']) {
    const K = CH[k]; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const j = Math.min(i + 1, K.length - 1), A = K[i], B = K[j], u = B === A ? 0 : step01(t, A[0], B[0]), h = K.q[i].clone().slerp(K.q[j], u), o = V3(...[0, 1, 2].map(n => lerp(A[1][n], B[1][n], u)));
    if (k === 'r') { _tq2.setFromAxisAngle(V3(0, 0, 1), -tw * 0.24); h.premultiply(_tq2); o.applyQuaternion(_tq2); }   // the right hand goes round the middle of the bezel, with it
    q.push(h); v.push(o.x, o.y, o.z);
  }
  const f = step01(t, 1.1, 1.5) * (1 - step01(t, 4.4, 4.7)); for (let j = 0; j < CH_EDGE.length; j++) v.push(lerp(CH_EDGE[j], CH_TURN[j], f));
  return { v, q };
}
const chargeMix = (A, B, k) => ({ v: A.v.map((x, i) => lerp(x, B.v[i], k)), q: A.q.map((x, i) => x.clone().slerp(B.q[i], k)) });
// Held in front of you, a = 0 (below the picture) .. 1.
function chargeHeld(g, a, S) {
  const [push, knock, tw] = S.v; g.position.set(0.004 + Math.sin(gameTime * 1.7) * 0.0012, lerp(-0.5, -0.085, a) - 0.004 * knock, -0.4 - 0.075 * push + 0.012 * knock); g.rotation.set(-0.2 + 0.1 * push + (1 - a) * 0.5, 0.02 * tw, -0.012 * tw);
}
// Where the charge on the machine is, as your hands' camera would have to draw it (its lens is narrower: further away by that much looks the same). False: behind you or on the far side.
const _cp = V3(), _cq = new THREE.Quaternion();
function chargeMount(s) {
  if (!s.bomb) return false; mountPose(s, _cp, _cq); const front = V3(0, 0, 1).applyQuaternion(_cq).dot(V3().subVectors(camera.position, _cp)) > 0.05;
  _tq1.copy(camera.quaternion).invert(); _cp.sub(camera.position).applyQuaternion(_tq1); _cq.premultiply(_tq1); if (_cp.z > -0.2) return false;
  _cp.z *= Math.tan(camera.fov * Math.PI / 360) / Math.tan(vmCamera.fov * Math.PI / 360); return front;
}
const chargeOff = () => { if (CH.rig) CH.rig.g.visible = false; CH.shown = null; player.useA = SV.useA = 0; player.useV = SV.useV = player.useG = SV.useG = 0; };
function chargeHands(p, dt) {
  const who = p.bot || p, s = p.using, on = !!(s && !who.dead && s.user === who), was = p.useOn; p.useOn = on; let a = p.useA || 0, w = p.useV || 0;
  if (!on && a === 0) { if (CH.who === p && CH.rig) { CH.rig.g.visible = false; CH.shown = null; } return 0; }
  { const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, W = 15; for (let i = 0; i < n; i++) { p.useG = (p.useG || 0) + ((on ? 1 : 0) - (p.useG || 0)) * 32 * h; w += (W * W * (p.useG - a) - 2 * W * w) * h; a += w * h; } a = clamp(a, 0, 1); if (!on && a < 0.004) a = w = p.useG = 0; }
  p.useA = a; p.useV = w; if (on) p.useS = s; const S = p.useS, R = chargeRig(), fresh = CH.who !== p || !CH.shown; CH.who = p; CH.site = S; CH.stamp = gameTime;
  if (on) CH.put = !!s.bomb; else if (was) CH.put = !!S.bomb;   // does it belong on the machine once the hands are gone?
  CH.gone = !on && CH.put && !S.bomb;   // it blew up meanwhile
  const t = on ? s.bomb ? DEMO_T.plant * (1 - s.prog) : DEMO_T.plant * s.prog : CH.put ? DEMO_T.plant : CH.t ?? 0, left = S.bomb ? fuseLeft(S) : DEMO_T.fuse;
  if (fresh) { CH.from = null; CH.seen = chargeMount(S); } else if (Math.abs(t - CH.t) > 0.12) { CH.from = CH.shown; CH.k = 0; } CH.t = t;
  if (a > 0.98 || was && !on) CH.seen = chargeMount(S);
  let P = chargeShape(t, left); if (CH.from) { CH.k = Math.min(1, CH.k + dt / 0.28); P = chargeMix(CH.from, P, sstep(CH.k)); if (CH.k >= 1) CH.from = null; } CH.shown = P; CH.a = a;
  R.g.visible = a > 0; R.dev.g.visible = !CH.gone; paintHands(who.team ?? 0); chargeHeld(R.hands, a, P); const v = P.v;
  R.dev.set({ claw: v[3], open: v[4], turn: v[5], ring: v[6], text: v[4] > 0.9 ? fuseText(left) : '' });
  const open = CH.put && CH.seen && !CH.gone ? 0.3 * (1 - a) : 0;   // the hands open to the sides as they let go of it, or come together round it
  ['l', 'r'].forEach((k, i) => {
    const H = R[k]; H.o.position.set(v[7 + i * 3] + (i ? 0.3 : -1) * open, v[8 + i * 3], v[9 + i * 3]); H.hand.quaternion.copy(P.q[i]).multiply(H.inv);
    const d = V3().subVectors(CH.elbow[k], _tv1.copy(H.o.position).applyQuaternion(R.hands.quaternion).add(R.hands.position)).applyQuaternion(_tq2.copy(R.hands.quaternion).invert()); H.arm.quaternion.setFromUnitVectors(V3(0, 0, 1), d.normalize());
    poseHand('c' + k, k === 'l' ? CH_EDGE : v.slice(13));
  });
  chargePlace(); return a;
}
// The charge itself: in your hands, on the machine, or on its way. Once more after the camera has moved, so it stays exactly on the machine while you turn.
function chargePlace() {
  const R = CH.rig; if (!R || !CH.shown || !R.g.visible) return; const g = R.dev.g, back = CH.put && CH.seen && !CH.gone; chargeHeld(g, back ? 1 : CH.a, CH.shown);
  if (back) { if (chargeMount(CH.site)) { g.position.lerp(_cp, 1 - CH.a); g.quaternion.slerp(_cq, 1 - CH.a); } else CH.seen = false; }
}
// Is the charge of this machine drawn with your hands right now, instead of on the machine?
const chargeMine = s => CH.site === s && !!CH.shown && Math.abs(gameTime - CH.stamp) < 0.05 && CH.a > 0 && (CH.who.useOn || !!CH.put && CH.seen);

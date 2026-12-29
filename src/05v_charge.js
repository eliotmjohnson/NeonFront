// =====================================================================  planting and defusing, seen from your own eyes
// Both hands hold the charge by its sides, push it on (the claws bite), the shutters open, then the right hand turns the bezel while the ring fills. Defusing is the same way back.
// t = seconds into it, as if planting (DEMO_T.plant = 5 s). Everything is a smooth function of t, so letting go at any moment just takes the hands down.
const CH = { rig: null, elbow: { l: V3(-0.32, -0.42, 0.05), r: V3(0.32, -0.42, 0.05) },
  // [t, wrist (from the middle of the charge), palm, fingers]
  l: [[0, [-0.158, -0.052, 0.03], [0.55, 0.1, 0.83], [0.72, 0.5, -0.48]]],
  r: [[0, [0.158, -0.052, 0.03], [-0.55, 0.1, 0.83], [-0.72, 0.5, -0.48]], [1.0, [0.158, -0.052, 0.03], [-0.55, 0.1, 0.83], [-0.72, 0.5, -0.48]], [1.25, [0.175, -0.1, 0.13], [-0.8, -0.35, 0.2], [-0.4, 0.55, -0.72]], [1.55, [0.122, -0.115, 0.138], [-0.55, -0.72, -0.25], [-0.42, 0.56, -0.71]],
    [4.35, [0.122, -0.115, 0.138], [-0.55, -0.72, -0.25], [-0.42, 0.56, -0.71]], [4.7, [0.175, -0.13, 0.15], [-0.6, -0.6, 0.1], [-0.4, 0.45, -0.8]]] };
const CH_EDGE = [0.12, 0.5, 0.35, 0.08, 0.55, 0.4, 0.1, 0.6, 0.42, 0.16, 0.65, 0.45, 0.62, -0.1, 0.1, 0.42, 0.3], CH_TURN = [0.2, 0.45, 0.3, 0.2, 0.5, 0.34, 0.3, 0.6, 0.4, 0.45, 0.75, 0.45, 0.85, -0.45, 0.1, 0.35, 0.3];
function chargeRig() {
  if (CH.rig) return CH.rig; const g = new THREE.Group(), dev = buildCharge({ plate: GUN_MAT.plate, metal: GUN_MAT.metal }); siteMats(); g.add(dev.g); const R = CH.rig = { g, dev }; for (const k of ['l', 'r']) { R[k] = VM.chargeHand(k); g.add(R[k].o); CH[k].q = CH[k].map(f => new THREE.Quaternion().setFromRotationMatrix(handBasis(V3(...f[2]), V3(...f[3])))); }
  g.visible = false; vmScene.add(g); return R;
}
const step01 = (t, a, b) => sstep(clamp((t - a) / (b - a), 0, 1));
function chargeHands(p, dt) {
  const s = p.using, on = !!(s && !s.dead && s.user === p); p.useA = approach(p.useA || 0, on ? 1 : 0, dt / (on ? 0.26 : 0.2)); if (on) { p.useT = s.bomb ? DEMO_T.plant * (1 - s.prog) : DEMO_T.plant * s.prog; p.useLeft = s.bomb ? DEMO_T.fuse - (gameTime - s.bomb.t) : DEMO_T.fuse; }
  if (p.useA <= 0.001) { if (CH.rig) CH.rig.g.visible = false; return 0; }
  const R = chargeRig(), t = p.useT ?? 0, a = sstep(p.useA); R.g.visible = true; paintHands(p.team ?? 0);
  // Pushed on with a short knock as the claws bite, then held still; the bezel is turned in small twists.
  const push = step01(t, 0.3, 0.72), knock = Math.exp(-(((t - 0.78) / 0.07) ** 2)), arm = step01(t, 1.55, 1.75) * (1 - step01(t, 4.2, 4.4)), tw = Math.sin((t - 1.6) * 5.2) * arm, sway = Math.sin(gameTime * 1.7) * 0.0012;
  R.g.position.set(0.004 + sway, lerp(-0.5, -0.085, a) - 0.004 * knock, -0.4 - 0.075 * push + 0.012 * knock); R.g.rotation.set(-0.2 + 0.1 * push + (1 - a) * 0.5, 0.02 * tw, -0.012 * tw);
  R.dev.set({ claw: step01(t, 0.4, 0.78), open: step01(t, 0.95, 1.4), turn: -tw * 0.24 - step01(t, 1.6, 4.3) * 0.5, ring: clamp((t - 1.5) / 3.2, 0, 1), text: t > 1.35 ? fuseText(p.useLeft ?? 45) : '' });
  for (const k of ['l', 'r']) {
    // the right hand goes round the middle of the bezel, with it
    const K = CH[k], H = R[k]; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const A = K[i], B = K[Math.min(i + 1, K.length - 1)], u = B === A ? 0 : step01(t, A[0], B[0]), q = _tq1.copy(K.q[i]).slerp(K.q[Math.min(i + 1, K.length - 1)], u);
    H.o.position.set(...[0, 1, 2].map(j => lerp(A[1][j], B[1][j], u))); if (k === 'r') { _tq2.setFromAxisAngle(V3(0, 0, 1), -tw * 0.24); q.premultiply(_tq2); H.o.position.applyQuaternion(_tq2); } H.hand.quaternion.copy(q).multiply(H.inv);
    const d = V3().subVectors(CH.elbow[k], _tv1.copy(H.o.position).applyQuaternion(R.g.quaternion).add(R.g.position)).applyQuaternion(_tq2.copy(R.g.quaternion).invert()); H.arm.quaternion.setFromUnitVectors(V3(0, 0, 1), d.normalize());
    poseHand('c' + k, k === 'l' ? CH_EDGE : CH_EDGE.map((v, j) => lerp(v, CH_TURN[j], step01(t, 1.1, 1.5) * (1 - step01(t, 4.4, 4.7)))));
  }
  return a;
}

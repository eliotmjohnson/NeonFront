// =====================================================================  soldiers: armoured androids, drawn in code, moved by recorded clips
// The shapes are built with GunBuilder (04g_guns.js) in centimetres and hang on a skeleton: every plate belongs to one bone, and a
// whole soldier is one mesh with one material (paint and lamps are vertex colours), so it costs one draw call.
// The body moves by blended motion clips (hips, spine) and feet placed by rule (STEPS), written straight into the skin's matrices; the arms are then
// bent (two-bone maths) so the hands stay on the gun wherever it points, and the whole body is placed so the head sits in the
// head hit area (rayHit, 04_combat.js) in every stance. Looks only: hits never depend on the pose.
const SK = (() => {
  const C = MODEL_META.clips, n = C.bones.length, ix = Object.fromEntries(C.bones.map((b, i) => [b, i])), q4 = a => new THREE.Quaternion(...a), TURN = new THREE.Quaternion(0, 1, 0, 0);   // the clips face +z, the game's soldiers -z
  const bind = C.bones.map(b => TURN.clone().multiply(q4(C.bind[b]))), bindPos = C.bones.map(b => V3(...C.bindPos[b]).applyQuaternion(TURN)), rest = C.rest.map(r => V3(...r));
  // The android is broader than the person who was recorded: shoulders further out, arms a little longer.
  for (const [s, x] of [['Left', -1], ['Right', 1]]) { const a = ix[s + 'Arm'], p = C.parent[a]; rest[a].copy(V3(x * 0.235, 1.445, 0.03).sub(bindPos[p]).applyQuaternion(bind[p].clone().invert())); rest[ix[s + 'ForeArm']].setLength(0.3); rest[ix[s + 'Hand']].setLength(0.295); }
  for (let i = 1; i < n; i++) bindPos[i].copy(rest[i]).applyQuaternion(bind[C.parent[i]]).add(bindPos[C.parent[i]]);
  const inv = bind.map((q, i) => new THREE.Matrix4().compose(bindPos[i], q, V3(1, 1, 1)).invert());
  return { ...C, n, ix, inv, bind, bindPos, TURN, rest, data: new Int16Array(MODEL_RAW.clips), step: 3 + n * 4 };
})();
const SKB = SK.ix, SPINE = [SKB.Spine02, SKB.Spine01, SKB.Spine], HEAD_C = V3(0, 0.1, -0.015);   // middle of the head from its joint
// Reference directions of the arms as modelled: along the bone, and the side the elbow points to; for hands the fingers and the palm.
const _bx = V3(), _by = V3(), _bz = V3(), _bm = new THREE.Matrix4();
function basisQ(out, along, side) { _by.copy(along).normalize(); _bz.copy(side).addScaledVector(_by, -side.dot(_by)).normalize(); _bx.crossVectors(_by, _bz); return out.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _bz)); }
const ARMS = ['Left', 'Right'].map(s => {
  const [u, f, h] = ['Arm', 'ForeArm', 'Hand'].map(k => SKB[s + k]), P = SK.bindPos, back = V3(0, 0, 1), H = SK['hand' + s[0]], at = (b, a, side) => basisQ(new THREE.Quaternion(), a, side).invert().multiply(SK.bind[b]);
  const fing = V3(...H.d).applyQuaternion(SK.TURN), palm = V3(...H.p).applyQuaternion(SK.TURN);
  return { u, f, h, fing, palm, A: P[u].distanceTo(P[f]), B: P[f].distanceTo(P[h]), qu: at(u, P[f].clone().sub(P[u]), back), qf: at(f, P[h].clone().sub(P[f]), back), qh: at(h, fing, palm) };
});
const LEGS = ['Left', 'Right'].map(s => { const [u, l, f, t] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(k => SKB[s + k]); const front = V3(0, 0, -1), at = (b, a) => basisQ(new THREE.Quaternion(), a, front).invert().multiply(SK.bind[b]), P = SK.bindPos; return { u, l, f, t, A: P[u].distanceTo(P[l]), B: P[l].distanceTo(P[f]), qu: at(u, P[l].clone().sub(P[u])), ql: at(l, P[f].clone().sub(P[l])) }; });

// ---- the armour. Body and head parts are placed as (forward, right, up) from the floor in the standing pose; limbs from their joint,
// hanging straight down. lod: the lighter shape for soldiers further away.
function androidShape(team, lod, fist = false) {
  const M = ARMOR_MAT, b = new GunBuilder(lod); b.fine = 0.62; const C = armorTints(team), both = [-1, 1], bones = [], out = [], hands = [];
  // Everything drawn in fn belongs to this bone. at: joint, down: which way the limb runs, fwd: its front.
  const on = (bone, fn, at = null, down = null, fwd = V3(0, 0, -1)) => {
    if (at) { const y = down.clone().normalize().negate(), z = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize().negate(), x = V3().crossVectors(y, z); b.frame = new THREE.Matrix4().makeBasis(x, y, z).setPosition(at.clone().multiplyScalar(100)); } else b.frame = null;
    fn(); const n = (b.b.get(M)?.p.length ?? 0) / 3; while (bones.length < n) bones.push(bone);
  };
  const paint = c => { b.tint = c; b.lamp = false; return b; }, lamp = () => { b.tint = C.lamp; b.lamp = true; return b; }, P = SK.bindPos;
  const shell = (c, rings, o) => paint(c).loft(M, rings, { pow: 3.2, seg: 20, sub: 2, ...o });

  on(SKB.Hips, () => {
    shell(C.dark, [[90, 0, 0, 7, 9], [94, 0, 0, 9.5, 13], [102, 0, 0, 10, 14.5], [108, 0, 0, 9, 13]]);
    paint(C.armor).slab(M, [[-7.5, 107], [7.5, 107], [8.5, 101], [4.5, 90], [2.5, 86.5], [-2.5, 86.5], [-4.5, 90], [-8.5, 101]], 9.5, 4, { axis: 'f', bevel: 1, round: 1.5 }); paint(C.plate).slab(M, [[-4.6, 105], [4.6, 105], [5.2, 101], [2.6, 92.5], [-2.6, 92.5], [-5.2, 101]], 11.4, 2, { axis: 'f', bevel: 0.6, round: 1 });
    paint(C.armor).slab(M, [[-9, 107], [9, 107], [10, 100], [5, 92], [-5, 92], [-10, 100]], -9.5, 4, { axis: 'f', bevel: 1, round: 1.5 });
    for (const s of both) { paint(C.armor).slab(M, [[-7, 108], [7, 108], [8.5, 102], [5.5, 94], [-4.5, 94], [-8.5, 101]], s * 15.4, 3.2, { bevel: 1, round: 1.6 }); paint(C.plate).slab(M, [[-4, 106], [4.6, 106], [5.4, 102], [3, 97.5], [-3, 97.5], [-5.4, 102]], s * 17, 1.6, { bevel: 0.5, round: 1 }); paint(C.dark).box(M, [9.6, s * 10.4, 103.5], [4, 4.6, 6], { bevel: 0.9 }); paint(C.steel).box(M, [11.8, s * 10.4, 105], [0.5, 2, 1], { bevel: 0.15 }); }
  });
  on(SKB.Spine02, () => { for (const u of [107.5, 111, 114.5]) shell(C.dark, [[u - 1.9, 0, 0, 8.4, 12], [u, 0, 0, 9.4, 13.2], [u + 1.9, 0, 0, 8.4, 12]], { pow: 2.6 }); for (const s of both) paint(C.armor).box(M, [8.6, s * 4.9, 111.4], [3, 8.6, 6], { bevel: 1, top: [1.06, 1] }); });
  on(SKB.Spine01, () => {
    shell(C.dark, [[113, 0, 0, 8.6, 12.4], [118, 0, 0, 10, 14.5], [124, 0, 0, 11, 16.5]]);
    for (const s of both) { paint(C.armor).slab(M, [[s * 0.6, 116], [s * 0.6, 123], [s * 14, 125], [s * 14.6, 119.5], [s * 11, 115]], 10, 4, { axis: 'f', bevel: 1, round: 1.4 }); paint(C.armor).slab(M, [[-7, 124], [8, 124], [6.6, 115], [-5, 115]], s * 14.6, 3, { bevel: 1, round: 1.4 }); }
  });
  on(SKB.Spine, () => {
    shell(C.armor, [[118, 0, 0, 9, 14], [122, 0, 0, 12, 18], [130, 0.4, 0, 13.6, 20.5], [139, 0, 0, 13.6, 21], [145, -1, 0, 11.6, 18.5], [149, -2, 0, 8.6, 12.5], [150.6, -2, 0, 6, 8]], { seg: 26 });
    for (const s of both) {
      const X = l => l.map(([r, u]) => [r * s, u]);
      paint(C.plate).slab(M, X([[1.1, 128], [1.1, 135.2], [16.8, 135.2], [17.8, 131], [15.4, 125], [7, 123]]), 13.7, 3.6, { axis: 'f', bevel: 1.1, round: 1.6 }).slab(M, X([[1.1, 140], [1.1, 146], [11, 147.6], [16.4, 144.6], [17.2, 140]]), 12.8, 3.6, { axis: 'f', bevel: 1.1, round: 1.6 });
      for (const u of [127.6, 129.3]) paint(C.dark).box(M, [15.55, s * 9.4, u], [0.3, 8 - (129.3 - u) * 0.6, 0.7], { bevel: 0.05 });
      paint(C.steel).tube(M, [15.2, s * 14, 131.8], [[0, 0.95], [0.55, 0.95], [0.75, 0.7], [0.75, 0]], 'f', 10);
      // Straps over the shoulder to the pack.
      paint(C.dark).slab(M, [[10, 144], [12.6, 147.6], [6, 151.8], [-8, 151.4], [-13, 147], [-12, 143], [-7, 148.4], [5, 148.8]], s * 11, 4, { bevel: 0.5, round: 1 });
    }
    // The light bar across the chest, sunk between the plates.
    paint(C.dark).slab(M, [[-14.6, 135.6], [-13.4, 139.8], [13.4, 139.8], [14.6, 135.6]], 13.4, 2.6, { axis: 'f', bevel: 0.3, round: 0.6 }); lamp().slab(M, [[-12.6, 136.7], [-12, 138.8], [12, 138.8], [12.6, 136.7]], 14.3, 1.6, { axis: 'f', bevel: 0.1, round: 0.4 });
    paint(C.dark).loft(M, [[146.5, -1.4, 0, 9.4, 11], [151, -1.6, 0, 9.2, 10], [154, -1.8, 0, 8.4, 8.8], [154.6, -1.8, 0, 7, 7.4]], { pow: 2.4, seg: 18, sub: 2 });
    // Jet pack: a spine between two engines.
    paint(C.dark).box(M, [-14.5, 0, 131], [6, 27, 26], { bevel: 1.8 }); paint(C.armor).slab(M, [[-13, 146.5], [-20, 146], [-24.5, 140], [-24.5, 126], [-20, 117.5], [-13, 116.5]], 0, 14, { bevel: 1.6, round: 2.4 }); paint(C.plate).slab(M, [[-3.6, 143], [3.6, 143], [5, 139], [5, 129], [2.6, 124], [-2.6, 124], [-5, 129], [-5, 139]], -24.4, 2, { axis: 'f', bevel: 0.7, round: 1.2 });
    for (const u of [138, 135.4, 132.8]) paint(C.dark).box(M, [-25.5, 0, u], [0.3, 5.4, 0.9], { bevel: 0.05 });
    for (const s of both) {
      const E = [-21, s * 12.6]; paint(C.armor).tube(M, [...E, 115], [[0, 4.9], [1.4, 5.7], [3, 6], [9.4, 6]], 'u', 22); paint(C.steel).tube(M, [...E, 124.4], [[0, 6], [0.2, 6.35], [3.4, 6.35], [3.6, 6]], 'u', 22); paint(C.plate).tube(M, [...E, 128], [[0, 6], [11.6, 6], [14.2, 5.4], [16.2, 4], [17.2, 1.9], [17.5, 0]], 'u', 22);
      paint(C.dark).tube(M, [...E, 109], [[0, 5.3], [2.2, 4.9], [5.4, 3.9], [6.4, 4.9]], 'u', 20).tube(M, [...E, 109.4], [[0, 5], [3, 3.6]], 'u', 20); lamp().tube(M, [...E, 110.2], [[0, 0], [0.05, 3.9], [1.4, 3.7]], 'u', 16);
      paint(C.dark).box(M, [-26.9, s * 12.6, 133.4], [0.9, 3, 12.6], { bevel: 0.3 }); lamp().box(M, [-27.3, s * 12.6, 133.4], [0.5, 1.5, 10.6], { bevel: 0.1 });
      paint(C.steel).tube(M, [-17, s * 7.6, 121], [[0, 0.9], [18, 0.9]], 'u', 8);
    }
  });
  // Shoulders in team paint over a plated lip.
  both.forEach((s, i) => on(SKB[['LeftShoulder', 'RightShoulder'][i]], () => {
    shell(C.dark, [[137, -2.6, s * 23, 5, 5], [143, -2.6, s * 23.4, 6.6, 6], [148, -2.6, s * 22, 5, 5]], { pow: 2.2, seg: 14 });
    shell(C.plate, [[136.6, -2.6, s * 27.6, 8.6, 4.6], [138, -2.6, s * 27.4, 9.4, 5.6], [142, -2.6, s * 26.6, 10, 7], [144, -2.6, s * 26, 9.6, 7]], { pow: 2.8 });
    shell(C.paint, [[141.4, -2.6, s * 26.6, 10.4, 7.4], [143, -2.6, s * 26.6, 10.8, 7.8], [147.6, -2.6, s * 25.6, 10.2, 7.8], [150.4, -2.6, s * 24, 8.2, 6.6], [151.2, -2.6, s * 23.4, 6.6, 5.4], [151.4, -2.6, s * 23.4, 0.4, 0.4]], { pow: 3.6 }); paint(C.plate).slab(M, [[-10.6, 147], [-7.4, 151.6], [2.2, 151.6], [5.4, 147], [3.4, 147], [1.2, 150.2], [-6.4, 150.2], [-8.6, 147]], s * 25.4, 3, { bevel: 0.4, round: 0.8 });
    paint(C.dark).box(M, [-2.6, s * 34.05, 144.4], [8, 0.5, 0.9], { bevel: 0.1 });
  }));
  on(SKB.neck, () => { for (const u of [150.5, 153, 155.5, 158]) paint(C.dark).tube(M, [-2.2, 0, u - 1.3], [[0, 5.6], [0.6, 6.3], [2, 6.3], [2.6, 5.6]], 'u', 16); });
  on(SKB.Head, () => {
    const F = -2; shell(C.armor, [[157.6, F - 0.6, 0, 6, 5.6], [160, F, 0, 9.6, 8.2], [165, F, 0, 11.2, 9.6], [171, F - 0.2, 0, 11.6, 10], [176, F - 0.8, 0, 10.8, 9.2], [179.4, F - 1.6, 0, 8, 6.8], [181, F - 2, 0, 4.4, 3.8], [181.4, F - 2, 0, 0.4, 0.4]], { pow: 2.7, seg: 26 });
    // Visor: a dark recess right across the face with the glowing band in it, brow above, jaw below.
    const wrap = (c, rings, a, o) => (c ? paint(c) : lamp()).loft(M, rings, { pow: 2.7, seg: 16, sub: 1, a0: -a, a1: a, ...o });
    wrap(C.dark, [[165.6, F, 0, 11.3, 9.7], [166, F, 0, 12, 10.2], [173.6, F, 0, 12.2, 10.4], [174, F, 0, 11.4, 9.8]], 1.45); wrap(null, [[167.7, F, 0, 12.1, 10.3], [168, F, 0, 12.6, 10.7], [171.9, F, 0, 12.7, 10.8], [172.2, F, 0, 12.2, 10.4]], 1.22);
    wrap(C.plate, [[173.4, F, 0, 12.4, 10.5], [173.8, F, 0, 13.7, 11.2], [175.6, F, 0, 13.2, 10.9], [177.6, F - 0.6, 0, 10.8, 9.2]], 1.3); wrap(C.plate, [[157.8, F, 0, 9.6, 7.4], [158.4, F, 0, 11, 8.2], [163, F, 0, 12.7, 9.9], [166, F, 0, 12.6, 10.4], [166.4, F, 0, 11.6, 9.8]], 1.05);
    for (const s of both) for (const u of [160.4, 162.1]) paint(C.dark).box(M, [F + 11.4, s * 3, u], [1.6, 3, 0.8], { bevel: 0.1 });
    paint(C.plate).slab(M, [[7, 177.4], [3, 180.8], [-5, 182.7], [-11, 179.6], [-13.8, 173], [-13, 168], [-11, 168], [-11, 173], [-8, 178], [2, 179]], 0, 4.4, { bevel: 0.7, round: 1.2 });
    for (const s of both) { paint(C.plate).tube(M, [F - 1.4, s * 9, 169.4], [[0, 4.7], [s * 1.5, 4.7], [s * 2.1, 4], [s * 2.1, 0]], 'r', 20); paint(C.paint).tube(M, [F - 1.4, s * 11, 169.4], [[0, 2.7], [s * 0.5, 2.7], [s * 0.7, 2.3], [s * 0.7, 0]], 'r', 16); }
    paint(C.dark).tube(M, [F - 5.4, 9.8, 172], [[0, 1.1], [4, 1.1], [4.2, 0.6], [14, 0.35], [14, 0]], 'u', 8); shell(C.dark, [[156.5, F - 6, 0, 4, 6], [162, F - 7, 0, 5.4, 7.6], [167, F - 7.4, 0, 4.8, 7]], { seg: 14 });
  });
  both.forEach((s, i) => {
    const A = ARMS[i], L = LEGS[i], along = (a, z) => P[z].clone().sub(P[a]);
    on(A.u, () => {
      paint(C.dark).tube(M, [0, 0, -30], [[0, 0], [0, 4.4], [24, 5], [30, 5.4], [33, 4], [34, 0]], 'u', 16); shell(C.armor, [[-25, 0, 0, 5, 4.8], [-24, 0, 0, 5.7, 5.4], [-14, 0, 0, 6.3, 5.9], [-6, 0, 0, 5.8, 5.6], [-5, 0, 0, 5, 4.8]], { seg: 18 });
      paint(C.plate).slab(M, [[-3.6, -7], [3.6, -7], [4.2, -11], [2.8, -21.6], [-2.8, -21.6], [-4.2, -11]], s * 5.9, 1.5, { bevel: 0.5, round: 1 });
    }, P[A.u], along(A.u, A.f));
    on(A.f, () => {
      paint(C.dark).tube(M, [0, 0, -29.5], [[0, 3.4], [1, 3.8], [22, 4.4], [30, 5], [33, 3.6], [34, 0]], 'u', 16); foreArmor(b, M, C, s);
      paint(C.armor).loft(M, [[-4.6, -4.6, 0, 1, 3], [-2, -5.2, 0, 1.8, 4], [2, -5.2, 0, 1.8, 4], [4, -4.6, 0, 1, 2.8]], { pow: 2.6, seg: 14, sub: 2 });   // elbow cap
    }, P[A.f], along(A.f, A.h));
    { const y = A.palm.clone().negate(), z = A.fing.clone().addScaledVector(y, -A.fing.dot(y)).normalize().negate(); b.frame = new THREE.Matrix4().makeBasis(V3().crossVectors(y, z), y, z).setPosition(P[A.h].clone().multiplyScalar(100)); const fr = b.frame, tags = gauntlet(b, M, C, s, fist ? FIST : HAND_ON[i]); b.frame = fr; hands.push(fr.clone()); const n = b.b.get(M).p.length / 3; while (bones.length < n) { const k = tags?.[bones.length]; bones.push(k ? SK.n + i * 15 + k - 1 : A.h); } }   // finger bones get numbers of their own, for hands that open (bendFingers)
    on(L.u, () => {
      paint(C.dark).tube(M, [0, 0, -38], [[0, 0], [0, 5.4], [30, 6.8], [38, 7], [42, 5], [43, 0]], 'u', 18); shell(C.armor, [[-32.5, 0.4, 0, 6.4, 5.8], [-31.5, 0.4, 0, 7.2, 6.6], [-18, 0.4, 0, 8.2, 7.6], [-7, 0, 0, 8.6, 8], [-5, 0, 0, 7.6, 7]], { seg: 20 });
      paint(C.plate).slab(M, [[-4.6, -7], [4.6, -7], [5.6, -12], [4, -27], [2, -30], [-2, -30], [-4, -27], [-5.6, -12]], 8.3, 2.4, { axis: 'f', bevel: 0.9, round: 1.4 }); paint(C.dark).box(M, [9.55, 0, -13], [0.3, 5.6, 0.8], { bevel: 0.05 });
      paint(C.plate).slab(M, [[-4.4, -5], [4.8, -5], [5.6, -10], [3.6, -22], [-2.8, -22], [-5.2, -11]], s * 8.1, 1.8, { bevel: 0.6, round: 1.2 }); paint(C.paint).slab(M, [[-2.6, -8], [3, -8], [2.4, -11.4], [-2.2, -11.4]], s * 9, 0.7, { bevel: 0.2, round: 0.6 });
    }, P[L.u], along(L.u, L.l));
    on(L.l, () => {
      paint(C.dark).tube(M, [0, 0, -44], [[0, 3.6], [6, 4], [34, 5.6], [42, 5.8], [46, 5.2], [47, 0]], 'u', 18);
      shell(C.armor, [[-41, 0, 0, 5.2, 4.8], [-40, 0, 0, 6, 5.6], [-24, -0.6, 0, 7, 6.4], [-14, -1.2, 0, 7.8, 6.8], [-7.5, -0.8, 0, 7, 6.2], [-6.5, -0.8, 0, 6, 5.4]], { seg: 20 });
      shell(C.plate, [[-7.4, 4.6, 0, 2, 3.6], [-6, 5, 0, 3.4, 5.4], [0, 5, 0, 4, 6.2], [4.6, 4.6, 0, 3, 5], [6, 4, 0, 1.4, 3]], { pow: 2.8, seg: 18 }); paint(C.dark).box(M, [8.9, 0, 0.4], [0.4, 5, 0.9], { bevel: 0.05 });   // knee
      paint(C.plate).slab(M, [[-3.6, -9.6], [3.6, -9.6], [4.6, -14], [3, -33], [1.4, -36], [-1.4, -36], [-3, -33], [-4.6, -14]], 6.6, 2.4, { axis: 'f', bevel: 0.9, round: 1.2 }); paint(C.steel).box(M, [-7.8, 0, -17], [1.6, 4, 13], { bevel: 0.5 });
      for (const k of both) paint(C.steel).tube(M, [-4.6, k * 5.2, -40], [[0, 0.8], [9, 0.8]], 'u', 6);
    }, P[L.l], along(L.l, L.f));
    // Boots: heel and instep on the foot, the toe cap on the toes. Drawn from the ankle joint, 14.8 cm up.
    const toe = V3().subVectors(P[L.t], P[L.f]).setY(0), len = toe.length() * 100, dn = V3(0, -1, 0);
    on(L.f, () => {
      paint(C.dark).slab(M, [[-8.4, -10.8], [-9, -14.2], [-8, -14.8], [len + 1, -14.8], [len + 1, -11.2], [4, -10.4]], 0, 10.8, { bevel: 0.6, round: 0.8 }); paint(C.armor).slab(M, [[-7.8, -10.8], [-7.2, -4], [-5, -0.6], [4.4, -0.6], [6.4, -4.6], [len + 1.4, -8.6], [len + 1.4, -11.4]], 0, 10, { bevel: 1.6, round: 2 });
      paint(C.plate).box(M, [5.8, 0, -6], [10, 7.4, 2.4], { pitch: -34, bevel: 0.8 }); for (const k of both) paint(C.plate).tube(M, [-1, k * 4.4, -3.4], [[0, 3], [k * 1.6, 3], [k * 2, 2.5], [k * 2, 0]], 'r', 14); shell(C.dark, [[-6, -0.4, 0, 5.6, 5.2], [1, -0.4, 0, 5.6, 5.2], [4, -0.2, 0, 4.8, 4.4]], { seg: 14 }); shell(C.armor, [[-5, -0.6, 0, 5.8, 5.4], [-4, -0.6, 0, 6.5, 5.9], [0.4, -0.6, 0, 6.5, 5.9], [1.2, -0.6, 0, 5.8, 5.3]], { seg: 16, sub: 1 });
    }, P[L.f], dn, toe);
    on(L.t, () => { const g = -P[L.t].y * 100; paint(C.dark).slab(M, [[-1.4, g + 3.4], [-1.4, g], [7.6, g], [9, g + 1.4], [9, g + 2.8], [6, g + 3.4]], 0, 10.6, { bevel: 0.6, round: 0.9 }); paint(C.plate).slab(M, [[-2, g + 3], [-2, g + 6.6], [2.6, g + 6.2], [7.4, g + 4.4], [8.4, g + 2.8]], 0, 10, { bevel: 1.3, round: 1.6 }); }, P[L.t], dn, toe);
  });
  const g = b.merged(bones), T = g.attributes.tag, n = T.count, J = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const k = T.array[i]; J[i * 4] = k < SK.n ? k : ARMS[k < SK.n + 15 ? 0 : 1].h; W[i * 4] = 255; } g.userData.fingers = T.array; g.userData.hands = hands;
  g.deleteAttribute('tag'); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); return g;
}
// The menu's android has a shape of its own whose fingers can bend: poses = the 17 angles of the left and the right hand (handPose), from the shape everybody else shares.
const HAND_ON = [handPose([0.6, 0.95, 0.7]), handPose([0.95, 1.15, 0.75])];
function ownGeo(g) { const c = g.clone(); c.userData = { ...g.userData, from: g, list: [0, 1].map(h => { const L = []; g.userData.fingers.forEach((k, i) => { if (k >= SK.n + h * 15 && k < SK.n + h * 15 + 15) L.push(i); }); return L; }), now: ['', ''] }; return c; }
function bendFingers(g, poses) {
  const U = g.userData, P = g.attributes.position, N = g.attributes.normal, P0 = U.from.attributes.position, N0 = U.from.attributes.normal;
  poses.forEach((pose, h) => { const key = pose.map(v => v.toFixed(3)).join(); if (key === U.now[h]) return; U.now[h] = key; const side = h ? 1 : -1, M = []; for (let f = 0; f < 5; f++) { const a = fingerBones(U.hands[h], side, f, HAND_ON[h]), b = fingerBones(U.hands[h], side, f, pose); b.forEach((T, j) => { const m = T.multiply(a[j].invert()); m.elements[12] *= 0.01; m.elements[13] *= 0.01; m.elements[14] *= 0.01; M.push([m, new THREE.Matrix3().setFromMatrix4(m)]); }); }
    for (const i of U.list[h]) { const [m, n] = M[U.fingers[i] - SK.n - h * 15]; _d2.fromBufferAttribute(P0, i).applyMatrix4(m); P.setXYZ(i, _d2.x, _d2.y, _d2.z); _d2.fromBufferAttribute(N0, i).applyMatrix3(n); N.setXYZ(i, _d2.x, _d2.y, _d2.z); } P.needsUpdate = N.needsUpdate = true; });
}
const ANDROID = [[], []], androidGeo = (team, far, fist = false) => ANDROID[team][far ? 1 : fist ? 2 : 0] ??= androidShape(team, far ? 2 : 0, fist);   // fist: closed hands, for someone without a gun

// ---- blending clips: addClip(name, where in it 0..1, weight), then endClips
const mixQ = new Float32Array(SK.n * 4), mixH = V3(); let mixW = 0;
function startClips() { mixQ.fill(0); mixH.set(0, 0, 0); mixW = 0; }
function addClip(name, u, w) {
  if (w < 0.002) return; const c = SK.clips[name], D = SK.data, S = SK.step, x = clamp(u, 0, 1) * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i, a = c.at + i * S, b = a + S, k = 2 / 32767;
  mixH.x += (D[a] + (D[b] - D[a]) * f) * k * w; mixH.y += (D[a + 1] + (D[b + 1] - D[a + 1]) * f) * k * w; mixH.z += (D[a + 2] + (D[b + 2] - D[a + 2]) * f) * k * w; mixW += w;
  for (let j = 0; j < SK.n * 4; j += 4) {
    const p = a + 3 + j, q = b + 3 + j, s = D[p] * D[q] + D[p + 1] * D[q + 1] + D[p + 2] * D[q + 2] + D[p + 3] * D[q + 3] < 0 ? -1 : 1; let d = 0;
    const v0 = D[p] + (D[q] * s - D[p]) * f, v1 = D[p + 1] + (D[q + 1] * s - D[p + 1]) * f, v2 = D[p + 2] + (D[q + 2] * s - D[p + 2]) * f, v3 = D[p + 3] + (D[q + 3] * s - D[p + 3]) * f;
    d = (mixQ[j] * v0 + mixQ[j + 1] * v1 + mixQ[j + 2] * v2 + mixQ[j + 3] * v3 < 0 ? -1 : 1) * k * w; mixQ[j] += v0 * d; mixQ[j + 1] += v1 * d; mixQ[j + 2] += v2 * d; mixQ[j + 3] += v3 * d;
  }
}
// Brings one bone closer to a clip's version of it (steadier chest while running, say).
const _sq = new THREE.Quaternion(), _sr = new THREE.Quaternion();
function clipBone(name, u, i, out) { const c = SK.clips[name], D = SK.data, a = c.at + Math.round(clamp(u, 0, 1) * (c.n - 1)) * SK.step + 3 + i * 4; return out.set(D[a], D[a + 1], D[a + 2], D[a + 3]).normalize(); }

const _hp = V3(), _d0 = V3(), _d1 = V3(), _d2 = V3(), _eq = new THREE.Quaternion(), _er = new THREE.Quaternion(), _one = V3(1, 1, 1), X_AX = V3(1, 0, 0), Z_AX = V3(0, 0, 1), Y_AX = V3(0, 1, 0);
// Two bones from `a` (joint 1) to `goal`, middle joint towards `pole` -> writes the middle joint and the end into the pose.
function reach(m, a, mid, end, A, B, goal, pole) {
  const P = m.P; _d0.subVectors(goal, P[a]); const d = clamp(_d0.length(), 0.08, A + B - 0.002), x = (A * A + d * d - B * B) / (2 * d); _d0.normalize();
  _d1.copy(pole).addScaledVector(_d0, -pole.dot(_d0)).normalize();
  P[mid].copy(P[a]).addScaledVector(_d0, x).addScaledVector(_d1, Math.sqrt(Math.max(0, A * A - x * x))); P[end].copy(P[a]).addScaledVector(_d0, d);
}

function buildBotModel(team) {
  const g = new THREE.Group(), root = new THREE.Group(), gun = new THREE.Group(); g.add(root); root.add(gun);
  const bones = SK.bones.map(() => new THREE.Bone()), skel = new THREE.Skeleton(bones, SK.inv), mesh = new THREE.SkinnedMesh(androidGeo(team, false), ARMOR_MAT);
  mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skel, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(V3(0, 0.8, 0), 1.7);
  skel.computeBoneTexture(); skel.update = () => {};   // the pose writes the matrices itself (writeSkin)
  const body = new THREE.Mesh(...worldGun('rifle').geo); body.castShadow = true; gun.add(body); root.add(mesh); scene.add(g);
  const m = { team, group: g, root, mesh, skel, gun, body, far: false, gunId: 'rifle', pistol: false, muzzle: V3(), muzzleBase: worldGun('rifle').muzzle.clone(), P: SK.bones.map(() => V3()), W: SK.bones.map(() => new THREE.Quaternion()), ph: Math.random(), t: rand(0, 9), dir: 0, back: false, ax: V3(0, 0, -1), fwd: 1, sp: 0, prop: 0, lp: V3() };
  poseSoldier(m, {}, 0); return m;
}
// Simpler shape beyond this many metres (at the normal view; a scope brings the detail back). Looks only.
const DETAIL_M = { ultra: 30, high: 16, medium: 10, low: 6 };
function modelDetail(m) {
  const d = m.group.position.distanceTo(camera.position) * Math.tan(camera.fov * Math.PI / 360) / 0.75, lim = DETAIL_M[settings.quality] || 15, far = d > lim * (m.far ? 0.92 : 1);
  if (far !== m.far) { m.far = far; m.mesh.geometry = androidGeo(m.team, far, m.fists); }
}
// Puts another gun in a soldier's hands (shapes: worldGun in 04h_arsenal.js).
function setModelGun(m, id) {
  if (m.gunId === id) return; m.gunId = id; const W = worldGun(id); m.body.geometry = W.geo[0]; m.body.material = W.geo[1]; m.muzzleBase.copy(W.muzzle); m.pistol = W.pistol; m.dual = W.dual; if (!!m.fists !== !!W.fists) { m.fists = !!W.fists; m.mesh.geometry = androidGeo(m.team, m.far, m.fists); } m.sep = TWIN[0]; m.body.position.set(0, 0, 0); m.body.rotation.set(0, 0, 0);
  if (W.dual && !m.twin) { m.twin = new THREE.Mesh(...W.geo); m.twin.scale.x = -1; m.twin.castShadow = true; m.gun.add(m.twin); } if (m.twin) m.twin.visible = W.dual;
  if (W.core && !m.core) { m.core = new THREE.Mesh(W.core, new THREE.MeshBasicMaterial({ color: 0x000000 })); m.gun.add(m.core); } if (m.core) m.core.visible = !!W.core;   // glows with the gun's heat
}

const _m4 = new THREE.Matrix4();
function writeSkin(m) { const B = m.skel.boneMatrices; for (let i = 0; i < SK.n; i++) _m4.compose(m.P[i], m.W[i], _one).multiply(SK.inv[i]).toArray(B, i * 16); m.skel.boneTexture.needsUpdate = true; }
// Turns the blended clips into places and directions. turn: hips turned this way (radians); extra: [bone] -> added turn, in the soldier's space.
function placeBones(m, turn, extra) {
  const { P, W } = m, k = 1 / (mixW || 1); _er.setFromAxisAngle(Y_AX, turn).multiply(SK.TURN);
  for (let i = 0; i < SK.n; i++) {
    _eq.set(mixQ[i * 4], mixQ[i * 4 + 1], mixQ[i * 4 + 2], mixQ[i * 4 + 3]).normalize(); const p = SK.parent[i];
    if (extra?.steady && (i === SPINE[0] || i === SPINE[1] || i === SPINE[2])) _eq.slerp(clipBone('aim', 0, i, _sq), extra.steady);
    if (p < 0) { W[i].copy(_er).multiply(_eq); P[i].copy(SK.rest[i]).addScaledVector(mixH, k).applyQuaternion(_er); }
    else { W[i].copy(W[p]).multiply(_eq); P[i].copy(SK.rest[i]).applyQuaternion(W[p]).add(P[p]); }
    if (extra && extra[i]) W[i].premultiply(extra[i]);
  }
}
// Where the hands go on a gun (metres from its aim line) and how they lie on it: fingers, palm.
const HOLD = {
  long: [{ at: V3(-0.012, -0.112, -0.2), d: V3(0.62, 0.12, -0.78), p: V3(0.1, 1, 0.1) }, { at: V3(0.012, -0.125, 0.075), d: V3(-0.12, -0.3, -1), p: V3(-1, 0.05, 0.1) }],
  pistol: [{ at: V3(-0.018, -0.095, 0.07), d: V3(0.45, 0.05, -1), p: V3(1, 0.25, 0.3) }, { at: V3(0.012, -0.095, 0.07), d: V3(-0.08, -0.25, -1), p: V3(-1, 0.05, 0.1) }],
};
// A gun in each hand: both held like the right one. TWIN: how far from the middle, relaxed and pulled together.
const TWIN = [0.2, 0.095];
HOLD.dual = [{ at: V3(-0.012, -0.125, 0.075), d: V3(0.12, -0.3, -1), p: V3(1, 0.05, 0.1) }, HOLD.long[1]];
const ELBOW = [V3(-0.55, -1, 0.1), V3(0.75, -0.85, 0.3)], ELBOW_LOW = [V3(-1, -0.25, 0.1), V3(1, -0.25, 0.1)], PALM = 0.085, _goal = V3(), _fing = V3(), _palm = V3(), _pole = V3(), _hc = V3(), _want = V3(), _gp = V3();
const EX = {}; for (const i of [...SPINE, SKB.neck, SKB.Hips]) EX[i] = new THREE.Quaternion(); const _tw = new THREE.Quaternion(), _eu = new THREE.Euler();
const twist = (i, x, y, z) => EX[i].setFromEuler(_eu.set(x, y, z, 'YXZ'));

// ---- steps. The recorded jog bounced 25 cm and threw its knees up (it looked like prancing), and its feet slid over the floor. So the feet are placed by
// rule: on the floor a foot moves back exactly as fast as the body moves on, whichever way it goes; in the air it swings low past the other one.
// One row per speed: m/s, stride (m, left step to left step), share of it a foot is on the floor, lift, heel up when pushing off, most in the air (radians),
// how much lower the body runs, bounce (above 0: highest over the standing leg, as in walking; below 0: lowest there, as in running), lean.
const STEPS = [[1, 1.15, 0.63, 0.05, 0.55, 0.75, 0.015, 0.012, 0.05], [3.2, 2.05, 0.4, 0.09, 0.75, 1.05, 0.05, -0.01, 0.17], [5.2, 2.75, 0.315, 0.13, 0.85, 1.35, 0.065, -0.022, 0.23], [8.2, 3.75, 0.235, 0.23, 0.95, 1.75, 0.09, -0.03, 0.5]], STEPS_LOW = [0, 1.6, 0.5, 0.07, 0.6, 0.8, 0, -0.008, 0.06];
const _st = new Float32Array(9);
function stepsAt(sp, low, side) {
  let i = 0; while (i < STEPS.length - 2 && sp > STEPS[i + 1][0]) i++; const a = STEPS[i], b = STEPS[i + 1], f = clamp((sp - a[0]) / (b[0] - a[0]), 0, 1);
  for (let k = 0; k < 9; k++) _st[k] = lerp(lerp(a[k], b[k], f), STEPS_LOW[k], low); _st[1] *= 1 - 0.2 * side; return _st;
}
// One foot at u (0..1) of its stride -> _ft: how far ahead (m, of the ball of the foot), lift, pitch (above 0: toes up), and the toes' own pitch.
const _ft = { x: 0, y: 0, p: 0, t: 0 };
function stepFoot(u, S, straight) {
  const L = S[1] * S[2], f = L * 0.42, b = f - L, up = 0.2 * straight, off = -S[4] * straight;
  if (u < S[2]) { const t = u / S[2]; _ft.x = f - L * t; _ft.y = 0; _ft.p = t < 0.2 ? up * (1 - t / 0.2) : off * sstep3((t - 0.45) / 0.55); _ft.t = Math.max(0, _ft.p); return; }
  const t = (u - S[2]) / (1 - S[2]), v = -S[1] * (1 - S[2]) * 0.3, t2 = t * t, t3 = t2 * t;
  _ft.x = (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * v + (3 * t2 - 2 * t3) * f + (t3 - t2) * v; _ft.y = S[3] * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.35 * t);
  const pk = -S[5] * straight; _ft.p = t < 0.3 ? lerp(off, pk, sstep3(t / 0.3)) : lerp(pk, up, sstep3((t - 0.3) / 0.7)); _ft.t = _ft.p * sstep3(t / 0.3);
}
// Where the feet stand: ball of the foot (right, back), turned out, heel up. Standing, crouched.
const STAND = [[[-0.14, -0.16, 0.12, 0], [0.16, 0.12, -0.5, 0]], [[-0.15, -0.16, 0.1, 0], [0.18, 0.44, -0.25, -0.95]]], BALL = SK.bindPos[LEGS[0].t].y, FOOT = LEGS.map(L => { const v = SK.bindPos[L.f].clone().sub(SK.bindPos[L.t]); v.x = 0; return v; });
const STEP_F = { at: V3(), q: new THREE.Quaternion(), t: new THREE.Quaternion() }, FEET = LEGS.map(() => ({ at: V3(), q: new THREE.Quaternion(), t: new THREE.Quaternion() })), LIE = LEGS.map(() => ({ at: V3(), q: new THREE.Quaternion(), t: new THREE.Quaternion(), knee: V3() })), _fq = new THREE.Quaternion(), _ftq = new THREE.Quaternion();
function placeFoot(F, L, i, x, y, z, yaw, pitch, toe) {   // pitch > 0 turns about the heel, < 0 about the ball of the foot
  _fq.setFromAxisAngle(Y_AX, yaw); _ftq.setFromAxisAngle(X_AX, pitch); F.at.copy(FOOT[i]); if (pitch < 0) F.at.applyQuaternion(_ftq); F.at.applyQuaternion(_fq); F.at.x += x; F.at.y += BALL + y; F.at.z += z;
  F.q.copy(_fq).multiply(_ftq).multiply(SK.bind[L.f]); F.t.copy(_fq).multiply(_ftq.setFromAxisAngle(X_AX, toe)).multiply(SK.bind[L.t]);
}
// Both feet on the floor -> FEET. mv: how much of it is walking, low: how far into the crouch, S: stepsAt.
function placeFeet(m, S, mv, low) {
  LEGS.forEach((L, i) => {
    const s = i ? 1 : -1, F = FEET[i], w = sstep3(low * 1.6 - (i ? 0 : 0.6)), a = STAND[0][i], b = STAND[1][i];   // into a crouch the right foot goes first, then the left
    placeFoot(F, L, i, lerp(a[0], b[0], w), 0.07 * Math.sin(Math.PI * w), lerp(a[1], b[1], w), lerp(a[2], b[2], w), lerp(a[3], b[3], w), 0);
    if (mv <= 0) return;
    const G = STEP_F, ax = m.ax, along = Math.abs(ax.x * Math.sin(m.dir) + ax.z * Math.cos(m.dir)), wide = lerp(lerp(0.215, 0.1, along), 0.17, low) + 0.07 * (1 - Math.min(1, ax.length())), c = Math.cos(m.dir), n = Math.sin(m.dir); stepFoot((m.ph + i * 0.5) % 1, S, along);
    placeFoot(G, L, i, ax.x * _ft.x + c * s * wide, _ft.y, ax.z * _ft.x - n * s * wide + 0.35 * S[8] * Math.max(-0.4, m.fwd) + 0.2 * low, m.dir - s * 0.06, _ft.p, _ft.t);
    F.at.lerp(G.at, mv); F.q.slerp(G.q, mv); F.t.slerp(G.t, mv);
  });
}
// ---- changing stance. Each change has its own way down and up over the same time line (0 up, 1 down); dn.w slides from one to the other when it is broken off.
// The hit area changes at once (rayHit), so the head always goes first and the limbs follow.
function wayOf(m, key, k, dt) { const o = m[key] ??= { k, w: 0 }, d = k - o.k, to = d < 0 ? 1 : 0; if (d) o.w = o.k <= 0 || o.k >= 1 ? to : o.w + clamp(to - o.w, -dt * 6, dt * 6); o.k = k; return o.w; }
const easeOut = (x, p) => 1 - Math.pow(1 - x, p), springy = x => { x = 1 - x; return 1 - x * x * x * 1.6 + x * x * 0.6; };

// s.act: a gesture in the menu (06x_gestures.js), laid over the standing pose.
// s: { vx, vz (its own right / forward speed), sp, crouch, prone, slide, air, ads, pitch, run, rl (reload 0..1), kick, hurt, land }
function poseSoldier(m, s, dt) {
  const { P, W } = m, sp = s.sp || 0, pC = s.crouch || 0, pP = s.prone || 0, sl = s.slide || 0, air = (s.air || 0) * (1 - sl), ads = (s.ads || 0) * (1 - pP), run = s.run || 0, kick = s.kick || 0, hurt = s.hurt || 0, rl = s.rl || 0; m.t += dt;
  // Which way the legs go: walking forwards or backwards along the hips, which turn part of the way towards where the body is heading.
  if (sp > 0.4) {
    let a = Math.atan2(-(s.vx || 0), s.vz ?? sp); m.fwd += (Math.cos(a) - m.fwd) * Math.min(1, dt * 9); if (Math.abs(a) > (m.back ? 1.45 : 1.75)) m.back = true; else if (Math.abs(a) < 1.4) m.back = false; const g = m.back ? -1 : 1;
    _d2.set((s.vx || 0) / sp * g, 0, -(s.vz ?? sp) / sp * g); m.ax.lerp(_d2, Math.min(1, dt * 11));   // on a change of direction the feet come together, then step the new way
    if (m.back) a -= Math.sign(a) * Math.PI; m.dir += (clamp(a * 0.55, -0.8, 0.8) - m.dir) * Math.min(1, dt * 9);
  } else { m.dir *= 1 - Math.min(1, dt * 5); m.fwd += (1 - m.fwd) * Math.min(1, dt * 5); }
  m.sp += (sp - m.sp) * Math.min(1, dt * 12);
  // Crouching: down on a spring with the head first; up with the chest leading. Lying down: knees, hand, chest, legs.
  const cu = wayOf(m, 'cw', pC, dt), pu = wayOf(m, 'pw', pP, dt), low0 = lerp(springy(pC * (0.5 + 0.5 * pC)), 1 - springy((1 - pC) * (1 - 0.5 * pC)), cu), knee = sstep3(pP / 0.3), low = Math.max(low0, knee), lowC = clamp(low, 0, 1);
  const lie = lerp(easeOut(clamp(pP / 0.7, 0, 1), 2.2), sstep3((pP - 0.38) / 0.6), pu), headK = lerp(easeOut(pP, 2.5), Math.pow(pP, 2.4), pu);
  const S = stepsAt(m.sp, lowC, 1 - Math.abs(m.fwd)), stride = pP > 0.5 ? 0.95 : S[1]; m.ph = (m.ph + (m.back ? -1 : 1) * dt * sp / stride + 1) % 1;
  const mv = sstep3(m.sp / 1.3) * (1 - air) * (1 - sl), gait = mv * (1 - pP), beat = m.ph - S[2] / 2, foot2 = Math.cos(beat * Math.PI * 4), lean = S[8] * gait * Math.max(-0.35, m.fwd), dipC = 0.2 * Math.sin(Math.PI * clamp(pC, 0, 1)) * (1 - pP);
  // Hips and spine: standing or crouched, from the clips.
  startClips(); const up = (1 - lowC) * (1 - sl);
  addClip('idle', (m.t / SK.clips.idle.dur) % 1, up * (1 - air)); addClip('cidle', (m.t / SK.clips.cidle.dur) % 1, (lowC + 0.001) * (1 - sl) * (1 - air) + sl); addClip('jump', (m.t / SK.clips.jump.dur) % 1, air * (up + lowC * (1 - sl)));
  // The upper body turns back to face the aim, left shoulder a little forward, leans into the run and bends with the view.
  const hipYaw = -0.11 * Math.cos(m.ph * Math.PI * 2) * gait, blade = m.dual ? 0 : m.fists ? -0.18 + (s.side ? -0.55 : 0.55) * punchOut(s.punch ?? 9) : m.pistol ? 0.12 : -0.42 * (1 - 0.6 * run) * (1 - lie), back = (blade - m.dir - hipYaw) / 3, look = clamp(s.pitch || 0, -0.9, 0.9), tip = look * 0.16 * (1 - pP) - 0.05 * ads - 0.1 * sl * -1.6 + 0.09 * hurt - 0.05 * rl - (lean * 0.65 + 0.08 * gait * (1 - lowC) + dipC) / 3;
  const act = s.act || null; for (const i of SPINE) act ? twist(i, tip + act.body[0] / 3, back + act.body[1] / 3, act.body[2] / 3) : twist(i, tip, back, 0); EX.steady = (0.55 - 0.3 * run) * (1 - lowC * 0.3); twist(SKB.Hips, -lean * 0.35 - dipC * 0.4, hipYaw, -0.05 * Math.cos(beat * Math.PI * 2) * gait);
  placeBones(m, m.dir, EX); EX[SKB.Hips].identity();
  if (pP > 0) lieDown(m, lie, sp);
  if (act) { _tw.setFromEuler(_eu.set(act.head[0], act.head[1], act.head[2], 'YXZ')); m.headTurn = (m.headTurn || new THREE.Quaternion()).copy(_tw); }
  // The head looks where the soldier looks, and the body is placed so it sits in the head hit area.
  const H = SKB.Head; _tw.setFromEuler(_eu.set(look * 0.75 + 0.05 * hurt, 0, 0.13 * ads * (m.dual ? 0 : m.pistol ? 0.2 : -1), 'YXZ')); if (act) _tw.premultiply(m.headTurn); W[H].copy(_tw).multiply(SK.bind[H]);
  _hc.copy(HEAD_C).applyQuaternion(_tw).add(P[H]);
  const hy = lerp(lerp(1.68 - S[6] * gait, 1.23, lerp(low, low0, pu)), 1.03, sl), k = lerp(0.55, 1, Math.max(lowC, sl, mv)), ox = _hc.x - P[H].x, oy = _hc.y - P[H].y, oz = _hc.z - P[H].z; _want.set(0, _hc.y + (hy - _hc.y) * k + S[7] * foot2 * gait - (act ? act.sink : 0), 0); if (pP > 0) { _d2.set(0, 0.34, -0.68); _want.lerp(_d2, headK); }
  const dx = _want.x - _hc.x, dy = _want.y - _hc.y, dz = _want.z - _hc.z; for (let i = 0; i < SK.n; i++) P[i].x += dx, P[i].z += dz, P[i].y += dy; _hc.copy(_want);
  // On the way down the hips stay at kneeling height until the legs are back: the body pitches forward about the head instead of sitting down on the floor.
  if (pP > 0 && pP < 1) {
    const hip = lerp(lerp(0.43, 0.17, sstep3((pP - 0.25) / 0.65)), lerp(0.45, 0.17, sstep3((pP - 0.5) / 0.48)), pu), y = P[0].y - _hc.y, z = P[0].z - _hc.z, r = Math.hypot(y, z);
    if (P[0].y < hip) { const a = Math.atan2(y, z), b = Math.asin(clamp((hip - _hc.y) / r, -1, 1)); _fq.setFromAxisAngle(X_AX, a - b); for (let i = 0; i < SK.n; i++) if (i !== H) { P[i].sub(_hc).applyQuaternion(_fq).add(_hc); W[i].premultiply(_fq); } }
  }
  // The legs reach for the feet; the knees bend to make up the difference.
  if (pP < 1) {
    placeFeet(m, S, mv * (1 - sstep3(pP * 3)), lowC);
    LEGS.forEach((L, i) => {
      const F = FEET[i], sd = i ? 1 : -1; _pole.set(-Math.sin(m.dir) + sd * lerp(0.1, 0.3, lowC), 0.15, -Math.cos(m.dir)).normalize();
      if (air > 0) { _goal.copy(P[L.f]); F.at.lerp(_goal, air); F.q.slerp(W[L.f], air); F.t.slerp(W[L.t], air); }
      if (sl > 0) { _d2.set(i ? 0.13 : -0.12, i ? 0.13 : 0.12, i ? -0.18 : -0.95); F.at.lerp(_d2, sl); _d2.set(i ? 0.5 : -0.1, 0.9, -0.5); _pole.lerp(_d2, sl).normalize(); _fq.setFromAxisAngle(X_AX, i ? -0.5 : 0.75); F.q.slerp(_ftq.copy(_fq).multiply(SK.bind[L.f]), sl); F.t.slerp(_ftq.copy(_fq).multiply(SK.bind[L.t]), sl); }
      if (pP > 0) {   // back along the floor, right leg first, each on its toes on the way
        const G = LIE[i], o = lerp(sstep3(pP * 5), sstep3((pP - 0.3) / 0.35), pu) * Math.min(1, (1 - pP) * 4), w = lerp(sstep3((pP - (i ? 0 : 0.08)) / 0.62), sstep3((pP - (i ? 0.46 : 0.26)) / 0.52), pu); _d2.copy(G.at); _d2.x -= ox; _d2.y += 0.34 - oy; _d2.z += -0.68 - oz; F.at.lerp(_d2, w); F.at.z += Math.max(0, P[L.u].z + 0.2 - F.at.z) * o; F.at.y += 0.05 * Math.sin(Math.PI * w); F.q.slerp(G.q, w); F.t.slerp(G.t, w); _pole.lerp(G.knee, w);
        _d2.copy(SK.rest[L.t]).applyQuaternion(F.q); if (F.at.y + _d2.y < 0.035) F.at.y = 0.035 - _d2.y;
        _d2.subVectors(F.at, P[L.u]).normalize(); _d2.set(sd * 0.4, -_d2.z, _d2.y); _pole.lerp(_d2, o).normalize();   // feet stay behind the hips; a knee bends to the front of its leg: forwards standing, to the floor once the foot is behind
      }
      setLeg(m, L, F, pP > 0 ? 0.07 : -1);
    });
  }
  // The gun: carried at the chest, raised to the eye to aim, across the body when sprinting; it turns about the shoulder with the view.
  m.pT = s.punch ?? 9; m.pSide = s.side || 0; m.runA = run; m.look = look;
  const G = m.gun, pL = pP > 0 ? lie : 0, brth = Math.sin(m.t * 1.7) * 0.004 * (1 - ads), bob = -Math.cos((beat - 0.06) * Math.PI * 4) * clamp(sp / 6, 0, 1) * (0.008 + 0.01 * run) * (1 - 0.6 * ads), swg = Math.sin(m.ph * Math.PI * 2) * clamp(sp / 6, 0, 1) * (0.012 + 0.03 * run);
  const dip = Math.sin(Math.min(1, rl * 1.15) * Math.PI), pist = m.pistol ? 1 : 0;
  _gp.set(lerp(lerp(0.125, 0.05, pist), lerp(0.035, 0.01, pist), ads), lerp(lerp(-0.27, -0.24, pist), 0.012, ads), lerp(lerp(-0.25, -0.42, pist), lerp(-0.27, -0.5, pist), ads));
  if (m.dual) _gp.set(0, lerp(-0.25, -0.13, ads), lerp(-0.3, -0.42, ads));
  if (run > 0) { _d2.set(m.dual ? 0 : 0.1, -0.36, -0.27); _gp.lerp(_d2, run); }
  if (pL > 0) { _d2.set(0.03, -0.035, m.pistol ? -0.46 : -0.33); _gp.lerp(_d2, pL); }
  const twin = m.dual ? 1 : 0; _gp.x += (swg * (1 - pL) + 0.02 * dip) * (1 - twin); _gp.y += (brth + bob) * (1 - pL) - (0.05 + 0.12 * twin) * dip; _gp.z += 0.035 * kick + 0.03 * dip;
  G.rotation.set(look * (1 - 0.7 * run) + 0.05 * kick - 0.42 * run + 0.22 * dip, (0.85 * run * (1 - 0.6 * pist) + 0.25 * dip) * (1 - twin), (-0.3 * run - 0.35 * dip) * (1 - pist * 0.5) * (1 - twin), 'YXZ');
  _d2.set(0.12, -0.2, 0); _gp.sub(_d2).applyAxisAngle(X_AX, look * (1 - 0.7 * run) * (1 - pP)).add(_d2); G.position.copy(_hc).add(_gp);
  if (twin) {   // side: the gun that has just fired (0 right, 1 left)
    const x = lerp(TWIN[0], TWIN[1], ads) - 0.03 * pP, sd = s.side || 0; m.sep = x; m.body.position.set(x, 0, sd ? 0 : 0.03 * kick); m.twin.position.set(-x, 0, sd ? 0.03 * kick : 0); G.position.z -= 0.035 * kick; G.rotation.x -= 0.05 * kick;
    m.body.rotation.set(sd ? 0 : 0.07 * kick, 0.05 + 0.3 * run, -0.1 * (1 - ads)); m.twin.rotation.set(sd ? 0.07 * kick : 0, -0.05 - 0.3 * run, 0.1 * (1 - ads));
  } else if (s.heat !== undefined && m.core?.visible) heatColor(s.heat, m.core.material.color);
  twinMuzzle(m, s.side || 0, m.muzzle);
  if (act && act.gw > 0) { const [x, y, z, up, left, tilt] = act.gun; _d2.set(x, y, z).add(_hc); G.position.lerp(_d2, act.gw); _tw.setFromEuler(_eu.set(up, left, tilt, 'YXZ')); G.quaternion.slerp(_tw, act.gw); } m.act = act;
  // Going down or getting up the left hand lets go of the gun and takes the weight on the floor.
  const prop = m.dual ? 0 : lerp(sstep3((pP - 0.02) / 0.4) * sstep3((0.95 - pP) / 0.32), sstep3((pP - 0.5) / 0.28) * sstep3((1 - pP) / 0.2), pu);
  m.prop += clamp(prop - m.prop, -dt * 5, dt * 5); if (act) squareShoulders(m); poseArms(m, pL, rl, m.prop); writeSkin(m);
}
// Where the shot leaves: with two guns, from the one whose turn it is.
function twinMuzzle(m, side, out) { out.copy(m.muzzleBase); if (m.dual) out.x += side ? -m.sep : m.sep; return out.applyQuaternion(m.gun.quaternion).add(m.gun.position); }
// Leg to a placed foot (F: ankle, foot, toes). floor: keep the knee above this height by turning it outwards.
function setLeg(m, L, F, floor) {
  const { P, W } = m;
  reach(m, L.u, L.l, L.f, L.A, L.B, F.at, _pole);
  if (P[L.l].y < floor) {   // the knee goes round the line from hip to foot until it is high enough, the short way
    const ax = _d0.subVectors(P[L.f], P[L.u]).normalize(), c = _k2.copy(P[L.u]).addScaledVector(ax, _d1.subVectors(P[L.l], P[L.u]).dot(ax)), e1 = _d1.subVectors(P[L.l], c), e2 = _d2.crossVectors(ax, e1), A = Math.hypot(e1.y, e2.y);
    if (A > 1e-4) { const al = Math.atan2(e2.y, e1.y), q = Math.acos(clamp((floor - c.y) / A, -1, 1)), f = Math.abs(wrapAngle(al - q)) < Math.abs(wrapAngle(al + q)) ? al - q : al + q; P[L.l].copy(c).addScaledVector(e1, Math.cos(f)).addScaledVector(e2, Math.sin(f)); }
  }
  turnLeg(m, L, _pole);
  W[L.f].copy(F.q); W[L.t].copy(F.t); P[L.t].copy(SK.rest[L.t]).applyQuaternion(F.q).add(P[L.f]);
}
const _k0 = V3(), _k1 = V3(), _k2 = V3();
// Thigh and shin face the way the knee points.
function turnLeg(m, L, pole) {
  const { P, W } = m; _k0.subVectors(P[L.f], P[L.u]).normalize(); _k1.subVectors(P[L.l], P[L.u]); _k1.addScaledVector(_k0, -_k1.dot(_k0)); if (_k1.lengthSq() < 1e-4) _k1.copy(pole); _k1.normalize();
  basisQ(W[L.u], _k0.subVectors(P[L.l], P[L.u]), _k1).multiply(L.qu); basisQ(W[L.l], _k0.subVectors(P[L.f], P[L.l]), _k1).multiply(L.ql);
}
function solveLeg(m, L, goal, pole) { const { P } = m, toe = _k2.subVectors(P[L.t], P[L.f]); reach(m, L.u, L.l, L.f, L.A, L.B, goal, pole); turnLeg(m, L, pole); P[L.t].copy(P[L.f]).add(toe); }
const _pw = SK.bones.map(() => new THREE.Quaternion()), _pp = SK.bones.map(() => V3());
function lieDown(m, k, sp) {
  const { P, W } = m; for (let i = 0; i < SK.n; i++) { _pp[i].copy(P[i]); _pw[i].copy(W[i]); }
  startClips(); addClip('idle', 0, 1); const cr = Math.sin(m.ph * Math.PI * 2) * clamp(sp, 0, 1);   // crawling: knee and opposite shoulder
  twist(SKB.Hips, 0, cr * 0.1, cr * 0.09); twist(SPINE[0], 0.13, -cr * 0.16, -cr * 0.06); twist(SPINE[1], 0.16, 0, 0); twist(SPINE[2], 0.2, 0, 0); placeBones(m, 0, EX); EX[SKB.Hips].identity();
  // Tipped over until the hips lie on the floor when the head is at its height above it.
  const h = P[0].clone(); _d2.copy(P[SKB.Head]).sub(h); _tw.setFromAxisAngle(X_AX, Math.asin(clamp(0.17 / Math.hypot(_d2.y, _d2.z), -1, 1)) - Math.atan2(_d2.y, -_d2.z)); for (let i = 0; i < SK.n; i++) { P[i].sub(h).applyQuaternion(_tw); W[i].premultiply(_tw); }
  _eq.setFromAxisAngle(X_AX, -1.15); for (const L of LEGS) { W[L.f].premultiply(_eq); W[L.t].premultiply(_eq); P[L.t].sub(P[L.f]).applyQuaternion(_eq).add(P[L.f]); }
  LEGS.forEach((L, i) => { const s = i ? 1 : -1, b = Math.max(0, s * cr); _goal.set(s * (0.2 + 0.2 * b), -0.03, 0.85 - 0.42 * b); _pole.set(s, 0.15 + 0.2 * b, -0.3); solveLeg(m, L, _goal, _pole);
    const G = LIE[i], H = P[SKB.Head]; G.at.subVectors(P[L.f], H); G.q.copy(W[L.f]); G.t.copy(W[L.t]); G.knee.subVectors(P[L.l], P[L.u]).normalize().sub(_d2.subVectors(P[L.f], P[L.l]).normalize()).normalize(); if (!(G.knee.lengthSq() > 0.5)) G.knee.set(s, 0, -0.3); });
  if (k < 1) for (let i = 0; i < SK.n; i++) { W[i].slerp(_pw[i], 1 - k); const p = SK.parent[i]; if (p < 0) P[i].lerp(_pp[i], 1 - k); else P[i].copy(SK.rest[i]).applyQuaternion(W[p]).add(P[p]); }
}
const g0 = m => worldGun(m.gunId);
// The recorded stance pulls the right shoulder back behind a rifle; someone who just stands there (the menu) has both square with the chest.
function squareShoulders(m) { const { P, W } = m, c = SKB.Spine; for (const s of ['Left', 'Right']) { const h = SKB[s + 'Shoulder'], a = SKB[s + 'Arm']; W[h].copy(W[c]).multiply(_tw.copy(SK.bind[c]).invert()).multiply(SK.bind[h]); P[a].copy(SK.rest[a]).applyQuaternion(W[h]).add(P[h]); } }
function poseArms(m, prone, rl, prop = 0) {
  const { P, W } = m, G = m.gun, hold = m.dual ? HOLD.dual : m.pistol ? HOLD.pistol : HOLD.long, belt = !m.dual && !g0(m).core, g = worldGun(m.gunId);
  ARMS.forEach((a, i) => {
    if (m.fists) {   // a boxer's guard, left and right in turn (05w_fists.js); running, the arms swing
      const sd = i ? 1 : -1, e = m.pSide === (i ? 0 : 1) ? punchOut(m.pT) : 0, up = Math.max(0, e), r = m.runA * (1 - up), sw = Math.sin(m.ph * Math.PI * 2) * sd;
      _goal.set(sd * lerp(0.14, 0.03, up), lerp(-0.19, -0.12, up) - 0.12 * r + 0.05 * sw * r, lerp(i ? -0.24 : -0.31, -0.78, e) + 0.13 * sw * r).applyAxisAngle(X_AX, m.look * (1 - prone)).add(_hc);
      _fing.set(-sd * 0.1, lerp(0.45, 0, up), -1).normalize(); _palm.set(-sd * (1 - up), -up, 0.05); _pole.lerpVectors(ELBOW[i], ELBOW_LOW[i], Math.max(prone, up * 0.5)); reach(m, a.u, a.f, a.h, a.A, a.B, _goal, _pole); setArm(m, a, _pole, _fing, _palm); return;
    }
    const h = hold[i]; _fing.copy(h.d).normalize(); _palm.copy(h.p); _goal.copy(h.at); if (!i && g.fore) _goal.fromArray(g.fore); if (i && g.grip) { _goal.y -= g.grip[0]; _goal.z += g.grip[1]; } if (m.dual) _goal.x += i ? m.sep : -m.sep; if (!i && prone && !m.pistol && !m.dual) _goal.z = Math.max(_goal.z, -0.16);
    // Reloading: the left hand takes the magazine out, down to the belt and back up with a new one.
    if (!i && rl > 0 && belt) { const o = Math.min(sstep3(rl / 0.18), sstep3((0.92 - rl) / 0.14)), b = Math.min(sstep3((rl - 0.2) / 0.2), sstep3((0.72 - rl) / 0.2)); _d2.set(-0.02, -0.21, m.pistol ? 0.05 : -0.08); _goal.lerp(_d2, o); if (b > 0) { _d2.set(-0.2, -0.4 + 0.25 * prone, -0.06); _goal.lerp(_d2, b); } }
    _goal.addScaledVector(_fing, -PALM); _goal.applyQuaternion(G.quaternion).add(G.position); _fing.applyQuaternion(G.quaternion); _palm.applyQuaternion(G.quaternion);
    if (!i && prop > 0) { _d2.set(-0.27, 0.075, _hc.z - 0.16); _goal.lerp(_d2, prop); }
    const free = m.act && m.act[i ? 'R' : 'L']; if (free && free.w > 0) { const c = free.on ? _tw.copy(W[SKB.Spine]).multiply(_sq.copy(SK.bind[SKB.Spine]).invert()) : _tw.identity(); _goal.lerp(_d2.copy(free.at).applyQuaternion(c).add(free.on ? P[ARMS[1].u] : _hc), free.w); _fing.lerp(_d2.copy(free.f).normalize().applyQuaternion(c), free.w).normalize(); _palm.lerp(_d2.copy(free.p).normalize().applyQuaternion(c), free.w).normalize(); }   // on: measured from the right shoulder, as the chest is turned
    _pole.lerpVectors(ELBOW[i], ELBOW_LOW[i], prone); if (m.act) { _pole.lerp(_d2.set(i ? 1 : -1, -0.15, -0.45), sstep3((_goal.y - P[a.u].y + 0.12) / 0.3)); if (free && free.e && free.w > 0) _pole.lerp(free.e, free.w); _pole.applyAxisAngle(_d2.subVectors(_goal, P[a.u]).normalize(), m.act.e[i]); } reach(m, a.u, a.f, a.h, a.A, a.B, _goal, _pole);   // a gesture swings each elbow clear of the chest armour; with the hand overhead it points outwards ('down' has no direction there: it flipped inwards)
    if (m.act) bendSide(m, a, _pole); setArm(m, a, _pole, _fing, _palm); if (!i && prop > 0) W[a.h].slerp(basisQ(_ftq, _fing.set(-0.35, -0.45, -1), _palm.set(0.8, -0.6, 0)).multiply(a.qh), prop);
  });
}
const sstep3 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// Which side of the arm faces back, worked out from the bend itself: measured from the pole, the upper arm turned half round in one picture whenever it swung past that direction (the wave; Eliot, 2027-01-01).
// Put into ARM_SIDE for upper arm and forearm. Only the menu's android needs it: nobody in a match reaches that far.
const ARM_SIDE = { on: false, u: V3(), f: V3() };
function bendSide(m, a, pole) { const P = m.P, x = _d0.subVectors(P[a.h], P[a.u]).normalize(), n = _d1.crossVectors(x, pole).normalize(); ARM_SIDE.u.crossVectors(n, _d2.subVectors(P[a.f], P[a.u])).normalize(); ARM_SIDE.f.crossVectors(n, _d2.subVectors(P[a.h], P[a.f])).normalize(); ARM_SIDE.on = true; }
function setArm(m, a, pole, fing, palm) { const { P, W } = m; basisQ(W[a.u], _d0.subVectors(P[a.f], P[a.u]), ARM_SIDE.on ? ARM_SIDE.u : pole).multiply(a.qu); basisQ(W[a.f], _d0.subVectors(P[a.h], P[a.f]), ARM_SIDE.on ? ARM_SIDE.f : pole).multiply(a.qf); ARM_SIDE.on = false; basisQ(W[a.h], fing, palm).multiply(a.qh); }

// The fallen: a killed soldier drops along a recorded fall (thrown back when hit from the front, folding forwards when hit from
// behind), the gun falls beside them, and after a few seconds they sink away. The bot gets a fresh model when it respawns.
const FALLEN = [];
// They come to rest on the floor, not in it (Eliot, 2026-12-27). The recorded falls know neither the armour nor the pack: backs lay 20-30 cm deep,
// and folding forwards dipped 35 cm. So the whole body is tipped about the feet until back and head lie on the floor (also up and down a ramp),
// then lifted by whatever is still too low. HULL: the outermost points of each bone's armour, enough to know where it touches.
const HULL = []; let hullOf = null;
function hulls(team) {
  if (hullOf) return HULL; const g = hullOf = androidGeo(team, true), P = g.attributes.position, J = g.attributes.skinIndex, dirs = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) dirs.push([x, y, z]);
  const best = Array.from({ length: SK.n }, () => dirs.map(() => [-Infinity, 0])); for (let i = 0; i < P.count; i++) { const B = best[J.getX(i)], x = P.getX(i), y = P.getY(i), z = P.getZ(i); dirs.forEach((d, k) => { const v = d[0] * x + d[1] * y + d[2] * z; if (v > B[k][0]) B[k] = [v, i]; }); }
  best.forEach((B, j) => { HULL[j] = B[0][0] === -Infinity ? [] : [...new Set(B.map(b => b[1]))].map(i => V3().fromBufferAttribute(P, i).applyMatrix4(SK.inv[j])); }); return HULL;
}
const PACK = 0.17, _ql = new THREE.Quaternion(), _pl = V3(), _hl = V3();   // PACK: on their back, the backpack may go this far into the floor, hidden under them; otherwise it props the whole body up
function layDown(m, f) {
  const { P, W } = m, H = hulls(m.team), g = m.group, sn = Math.sin(g.rotation.y), cs = Math.cos(g.rotation.y), y0 = g.position.y, chest = f.front ? SKB.Spine : -1;
  const floor = p => { if (!f.flat) return 0; const h = MAP.floorAt(g.position.x + p.x * cs + p.z * sn, g.position.z - p.x * sn + p.z * cs) - y0; return Math.abs(h) < 0.75 ? h : 0; };
  const gap = (from, fn) => { for (let j = 0; j < SK.n; j++) if (from(j)) for (const q of H[j]) { _pl.copy(q).applyQuaternion(W[j]).add(P[j]); fn(_pl.y - floor(_pl) + (j === chest ? PACK : 0), _pl); } };
  // tipping: only as far as they are already down
  const a = P[LEGS[0].f], b = P[LEGS[1].f], hub = _hl.addVectors(a, b).multiplyScalar(0.5), head = P[SKB.Head], len = Math.hypot(head.x - hub.x, head.z - hub.z), down = sstep3((len - 0.5) / 0.7);
  if (down > 0) {
    const ux = (head.x - hub.x) / len, uz = (head.z - hub.z) / len; let up = -Infinity, heel = 0; const legs = new Set(LEGS.flatMap(L => [L.u, L.l, L.f, L.t])); gap(j => legs.has(j), d => { if (d < heel) heel = d; });   // the heels come up to the floor anyway, and the rest with them
    gap(j => !legs.has(j) && j !== SKB.Hips, (d, p) => { const far = (p.x - hub.x) * ux + (p.z - hub.z) * uz; if (far > 0.4) up = Math.max(up, (heel - d) / far); });
    if (up > -Infinity) { _ql.setFromAxisAngle(_d0.set(-uz, 0, ux), clamp(Math.atan(up), -0.5, 0.5) * down); const h = _d1.copy(hub); for (let j = 0; j < SK.n; j++) { P[j].sub(h).applyQuaternion(_ql).add(h); W[j].premultiply(_ql); } }
  }
  let low = 0; gap(() => true, d => { if (d < low) low = d; }); m.root.position.y = -low;
}
function fallDown(m, dir) {
  const g = m.group, front = -Math.sin(g.rotation.y) * dir.x - Math.cos(g.rotation.y) * dir.z <= 0.25, hit = rayWorld(V3(g.position.x, g.position.y + 0.5, g.position.z), V3(0, -1, 0), 60);
  const floor = hit === Infinity || !MAP.floorUnder(g.position.x, g.position.z) ? -1e3 : g.position.y + 0.5 - hit, gun = m.gun; scene.attach(gun); if (m.dual) { m.body.position.set(0, 0, -0.13); m.twin.position.set(0.05, 0.06, 0.16); m.twin.rotation.set(0, 1.1, 0); }
  FALLEN.push({ m, flat: floor > -900 && !!MAP.T && Math.abs(MAP.floorAt(g.position.x, g.position.z) - floor) < 0.1, t: 0, front, clip: Math.random() < 0.5 ? 'death' : 'deathM', rate: rand(1.25, 1.6), floor, vy: 0, v: dir.clone().setY(0).normalize().multiplyScalar(rand(0.7, 1.3)), P0: m.P.map(p => p.clone()), W0: m.W.map(q => q.clone()), gv: V3(dir.x * 1.2 + rand(-0.6, 0.6), rand(0.6, 1.6), dir.z * 1.2 + rand(-0.6, 0.6)), gw: rand(-3, 3), gy: gun.rotation.y });
}
function updateDebris(dt) {
  for (let i = FALLEN.length - 1; i >= 0; i--) {
    const f = FALLEN[i], { m } = f, g = m.group, { P, W } = m; f.t += dt;
    if (f.t > 7) { scene.remove(g, m.gun); m.skel.dispose(); FALLEN.splice(i, 1); continue; }
    if (g.position.y > f.floor) { f.vy -= 12.25 * dt; g.position.y = Math.max(f.floor, g.position.y + f.vy * dt); }
    const slow = clamp(1 - f.t / 0.7, 0, 1); if (slow > 0) { g.position.addScaledVector(f.v, dt * slow); if (f.flat) { const h = MAP.floorAt(g.position.x, g.position.z); if (Math.abs(h - f.floor) < 0.3) { if (g.position.y <= f.floor) g.position.y = h; f.floor = h; } } }   // up or down a ramp
    if (f.t < 2.6) {
      const k = sstep3(f.t / 0.22);
      if (f.front) { startClips(); addClip(f.clip, f.t * f.rate / SK.clips[f.clip].dur, 1); placeBones(m, 0, null); }
      else {   // forwards: knees give way, then flat on the chest
        startClips(); addClip('cidle', 0, 1); twist(SPINE[0], -0.12, 0, 0); twist(SPINE[1], -0.1, 0, 0); twist(SPINE[2], -0.1, 0, 0); placeBones(m, 0, EX); const q = clamp((f.t - 0.22) / 0.5, 0, 1), e = q * q * (2 - q);
        if (e > 0) { const y = P[0].y; lieDown(m, e, 0); P[0].y = lerp(y, 0.12, e); for (let j = 1; j < SK.n; j++) P[j].copy(SK.rest[j]).applyQuaternion(W[SK.parent[j]]).add(P[SK.parent[j]]); }
        const o = sstep3((f.t - 0.1) / 0.5); if (o > 0) ARMS.forEach((a, j) => { const s = j ? 1 : -1; _goal.set(s * 0.42, 0.05, -0.2).applyAxisAngle(X_AX, 0).add(P[SKB.Spine]); _goal.y = lerp(P[SKB.Spine].y - 0.3, 0.05, e); _pole.set(s, 0.1, 0.4); reach(m, a.u, a.f, a.h, a.A, a.B, _goal, _pole); setArm(m, a, _pole, _fing.set(s * 0.3, -0.05, -1), _palm.set(0, -1, 0)); });
      }
      if (k < 1) for (let j = 0; j < SK.n; j++) { const p = SK.parent[j]; W[j].slerp(f.W0[j], 1 - k); if (p < 0) P[j].lerp(f.P0[j], 1 - k); else P[j].copy(SK.rest[j]).applyQuaternion(W[p]).add(P[p]); }
      if (f.floor > -900 && g.position.y <= f.floor + 0.3) layDown(m, f);
      writeSkin(m);
    }
    const G = m.gun, low = f.floor + 0.035; if (G.position.y > low) { f.gv.y -= 9.8 * dt; G.position.addScaledVector(f.gv, dt); G.rotation.set(G.rotation.x * (1 - 3 * dt), G.rotation.y + f.gw * dt, lerp(G.rotation.z, 1.5, Math.min(1, dt * 7)), 'YXZ'); if (G.position.y <= low) { G.position.y = low; G.rotation.set(0, G.rotation.y, 1.52, 'YXZ'); } }
    if (f.t > 6) { const d = dt * 0.45; m.root.position.y -= d; G.position.y -= d * 0.4; }
    modelDetail(m);
  }
}
function clearDebris() { for (const f of FALLEN) { scene.remove(f.m.group, f.m.gun); f.m.skel.dispose(); } FALLEN.length = 0; }

// How bright each soldier's armour lights are, although all share one material: of(entity) = [x times the usual, how much gold light along the outlines], or null = everyone as usual again.
function setLamp(mat, k, gold = 0) { const v = mat.userData.scanK; if (v) { v.y = k; v.z = gold; } }
let lampOf = null;
function lampHook(e) { if (lampOf && e.model) ownValues(e.model.mesh, () => { const [k, gold] = lampOf ? lampOf(e) : [1, 0]; setLamp(ARMOR_MAT, LAMP_K * k, gold); }); }   // also for the new body everyone gets when they come back
function ownLamps(of) {
  lampOf = of; for (const r of game.roster) if (r.ent.model) { if (of) lampHook(r.ent); else r.ent.model.mesh.onBeforeRender = () => {}; }
  if (!of) setLamp(ARMOR_MAT, LAMP_K);
}

// =====================================================================  soldier models, drawn in code (GunBuilder, 04g_guns.js)
// (forward, right, up) in centimetres from the hips (96 cm up). One mesh per moving piece plus its lights; colours are
// painted per vertex, so all of a soldier's armour is one material. Shapes are built once per team and shared.
// The overall size and the head's place match the hit areas in rayHit (04_combat.js): keep it that way.
const BOT_MAT = {
  suit: new THREE.MeshStandardMaterial({ map: GUN_MAT.metal.map, normalMap: GUN_MAT.metal.normalMap, roughnessMap: GUN_MAT.metal.roughnessMap, metalness: 0.6, roughness: 0.85, envMapIntensity: 0.6, vertexColors: true }),
  neon: [neonMat(TEAM_COLOR[0], 3.5), neonMat(TEAM_COLOR[1], 3.5)],
  dead: new THREE.MeshBasicMaterial({ color: 0x15161a }),
};
const LEG = [0.4, 0.365], ANKLE = 0.09, ARM = [0.3, 0.31];   // thigh, shin, ankle height; upper arm, forearm to the palm
const soldierShapes = [0, 1].map(team => {
  const M = BOT_MAT.suit, N = BOT_MAT.neon[team], both = [-1, 1], flat = { bevel: 0.02, wear: 1 };
  const DARK = [0.03, 0.032, 0.04], ARMOR = [0.085, 0.095, 0.12], PLATE = [0.3, 0.325, 0.385], PAINT = team ? [0.75, 0.05, 0.07] : [0.03, 0.42, 0.6];
  const build = f => {   // f(box, tube, light) -> centred meshes' geometry and where they go
    const b = new GunBuilder();
    f((c, p, s, bevel = 1, o = {}) => { b.tint = c; b.box(M, p, s, { bevel, wear: 1.7, ...o }); }, (c, p, prof, seg = 14) => { b.tint = c; b.tube(M, p, prof, 'u', seg); }, (p, s) => { b.tint = null; b.box(N, p, s, flat); });
    return b.geometries().map(([g, mat]) => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(V3()); g.translate(-c.x, -c.y, -c.z); return [g, mat, c]; });
  };
  const leg = s => ({
    thigh: build((box, tube) => {
      tube(DARK, [0, 0, -36], [[0, 0], [0, 5.5], [34, 6.5], [38, 5], [38, 0]]);
      box(ARMOR, [0, 0, -17], [14.5, 13.5, 25], 3.5); box(PLATE, [7.4, 0, -16], [2.6, 10, 19], 1.2); box(ARMOR, [0, s * 7, -14], [9, 2, 15], 0.9); box(DARK, [8.8, 0, -16], [0.4, 5, 1], 0.1);
    }),
    shin: build((box, tube) => {
      tube(DARK, [0, 0, -34], [[0, 0], [0, 4.5], [30, 5.5], [37, 5.5], [38, 0]]);
      box(PLATE, [5.5, 0, 0], [5, 11, 11], 2.4); box(ARMOR, [0, 0, -18], [12.5, 12, 25], 3.2); box(PLATE, [6.6, 0, -19], [2.4, 8, 20], 1.1); box(ARMOR, [-6, 0, -13], [4, 9, 14], 1.8);
    }),
    foot: build(box => { box(DARK, [4.5, 0, -6.6], [27, 12.5, 4.6], 1.2); box(ARMOR, [2, 0, -2], [17, 11.5, 9], 2.6); box(PLATE, [12.5, 0, -3.6], [9, 11.6, 5], 2); }),
  });
  const arm = s => ({
    upper: build((box, tube) => { tube(DARK, [0, 0, -30], [[0, 0], [0, 4.6], [30, 5.4], [33, 4], [34, 0]]); box(ARMOR, [0, 0, -16], [10.5, 10, 16], 2.6); box(PLATE, [0, s * 5, -15], [7.5, 1.6, 12], 0.7); }),
    fore: build((box, tube) => {
      tube(DARK, [0, 0, -26], [[0, 0], [0, 4], [22, 4.8], [29, 4.8], [30, 0]]); box(ARMOR, [0, 0, -14], [10, 9.5, 18], 2.6); box(PAINT, [0, s * 4.8, -14], [6.5, 1.5, 14], 0.7);
      box(DARK, [0, 0, -29.5], [8.5, 6.5, 8.5], 2); box(ARMOR, [0, s * 3, -28.5], [6.5, 1.6, 5.5], 0.7);
    }),
  });
  return {
    torso: build((box, tube, light) => {
      box(DARK, [0, 0, -7], [20, 27, 13], 3); box(PLATE, [10, 0, -8], [3.5, 12, 12], 1.5); box(ARMOR, [-9.5, 0, -7], [4, 17, 11], 1.6);
      for (const s of both) { box(ARMOR, [0, s * 14.5, -6], [15, 5, 12], 1.8); box(PLATE, [1, s * 17, -5], [8, 1.4, 7], 0.6); }
      for (const u of [1.5, 5.5, 9.5]) box(DARK, [0, 0, u], [20, 28, 3.6], 1.4);                                    // flexible waist
      for (const s of both) for (const u of [3.5, 9.5]) box(ARMOR, [10.2, s * 5.2, u], [2.4, 9, 5.2], 1);
      box(ARMOR, [0, 0, 19], [25, 35, 14], 4); box(ARMOR, [0, 0, 36], [29, 44, 27], 6);
      for (const s of both) { box(PLATE, [14, s * 10.2, 36.5], [5, 18, 20], 2.4); box(DARK, [16.6, s * 10.2, 31.5], [0.4, 9, 1], 0.1); box(DARK, [16.6, s * 10.2, 29.5], [0.4, 9, 1], 0.1); box(PLATE, [11.5, s * 8.5, 19], [4, 12, 9], 1.6); }
      box(DARK, [16.4, 0, 40.6], [1.6, 23.5, 4.2], 0.5); light([17.3, 0, 40.6], [0.6, 22, 2.8]);
      box(DARK, [0, 0, 50], [20, 26, 4], 1.4); tube(DARK, [0, 0, 48], [[0, 6], [13, 5.5]]);
      // Shoulders in team paint, with a lower lip.
      for (const s of both) { box(PAINT, [0, s * 27, 47.5], [20, 14.5, 9], 3); box(PLATE, [0, s * 32.4, 43], [15, 2.6, 9], 1); box(DARK, [0, s * 25, 41], [12, 6, 10], 2); }
      // Jet pack.
      box(DARK, [-16, 0, 31], [6, 30, 32], 2); box(ARMOR, [-21, 0, 33], [9, 18, 28], 2.6); box(PLATE, [-26, 0, 37], [2.6, 12, 14], 1.1); box(DARK, [-27.2, 0, 37], [0.4, 7, 1.2], 0.1); box(DARK, [-27.2, 0, 34], [0.4, 7, 1.2], 0.1);
      for (const s of both) { tube(PLATE, [-22, s * 13, 14], [[0, 0], [0, 5], [2, 6], [27, 6], [31, 3.5], [32, 0]]); tube(DARK, [-22, s * 13, 23], [[0, 6.3], [2.5, 6.3]]); tube(DARK, [-22, s * 13, 11], [[0, 5], [3.4, 4]]); light([-22, s * 13, 9.2], [6.6, 6.6, 4]); light([-28.1, s * 13, 30], [0.4, 2, 12]); }
    }),
    head: build((box, tube, light) => {
      box(ARMOR, [0.5, 0, 72], [23, 20, 20], 5); box(PLATE, [-1, 0, 81.2], [17, 7, 2.6], 1); box(DARK, [-9.5, 0, 66], [5, 14, 9], 2);
      for (const s of both) { box(PLATE, [6, s * 9.6, 66], [13, 2.6, 9], 1); box(DARK, [-2, s * 10.6, 73], [7, 2, 7], 0.8); box(PAINT, [-2, s * 11.6, 73], [3.6, 0.8, 3.6], 0.3); }
      box(DARK, [11.5, 0, 73.5], [3.5, 19.5, 8.4], 1.4); light([13.2, 0, 73.5], [1, 17.5, 5.6]); box(PLATE, [11, 0, 79], [5, 18, 3], 1); box(PLATE, [10, 0, 64.5], [8, 11, 6], 2); box(DARK, [14, 0, 64.5], [0.4, 6, 1], 0.1);
      tube(DARK, [-6, 8.5, 80], [[0, 1], [3, 1], [3, 0.5], [10, 0.4], [10, 0]], 6);
    }),
    legs: both.map(leg), arms: both.map(arm),
  };
});

function buildBotModel(team) {
  const g = new THREE.Group(), root = new THREE.Group(), S = soldierShapes[team], N = BOT_MAT.neon[team]; root.position.y = 0.96; g.add(root);
  const parts = [];
  const add = (parent, shape) => { for (const [geo, mat, at] of shape) { const m = new THREE.Mesh(geo, mat); m.position.copy(at); m.castShadow = mat !== N; parent.add(m); parts.push(m); } };
  const group = (parent, x, y, z, shape) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); add(o, shape); return o; };
  add(root, S.torso);
  const head = group(root, 0, 0.56, 0, S.head.map(([geo, mat, at]) => [geo, mat, at.clone().setY(at.y - 0.56)]));   // turns at the neck
  const legs = S.legs.map((L, i) => { const hip = group(root, i ? 0.115 : -0.115, -0.12, 0, L.thigh), knee = group(hip, 0, -LEG[0], 0, L.shin); return { hip, knee, foot: group(knee, 0, -LEG[1], 0, L.foot) }; });
  const arms = S.arms.map((A, i) => ({ sh: V3(i ? 0.27 : -0.27, 0.42, -0.02), upper: group(root, i ? 0.27 : -0.27, 0.42, -0.02, A.upper), fore: group(root, 0, 0, 0, A.fore) }));
  // The carbine lives in its own group so it can be raised to the eye when aiming down sights.
  const gun = new THREE.Group(); root.add(gun);
  const body = new THREE.Mesh(...worldGun('rifle').geo); body.position.set(0.08, 0.26, -0.34); body.castShadow = true; gun.add(body); parts.push(body);
  const trim = []; for (const [p, s] of [[[0.118, 0.27, -0.34], [0.006, 0.014, 0.3]], [[0.08, 0.348, -0.24], [0.026, 0.018, 0.084]]]) { const m = new THREE.Mesh(unitBox, N); m.position.set(...p); m.scale.set(...s); gun.add(m); parts.push(m); trim.push(m); }   // side strip, optic glass
  scene.add(g);
  const model = { body, strip: trim[0], optic: trim[1], grips: GRIPS, reach: 0, group: g, root, head, legs, arms, gun, parts, muzzle: V3(0.08, 0.28, -0.70), muzzleBase: V3(0.08, 0.28, -0.70) };
  poseArms(model); for (const i of [0, 1]) poseLeg(model, i, 0, 0);
  return model;
}
// Puts another gun in a soldier's hands (shapes: worldGun in 04h_arsenal.js). Pistols are held further out.
function setModelGun(m, id) {
  const W = worldGun(id); if (m.gunId === id) return; m.gunId = id;
  m.body.geometry = W.geo[0]; m.strip.position.set(0.08 + (id === 'cyclone' ? 0.043 : W.pistol ? 0.025 : 0.038), W.pistol ? 0.282 : 0.27, -W.strip[0] / 100); m.strip.scale.z = W.strip[1];
  m.optic.position.set(0.08, W.sight[1] / 100, -W.sight[0] / 100); m.optic.scale.set(W.pistol ? 0.012 : 0.026, W.pistol ? 0.01 : 0.018, W.pistol ? 0.02 : 0.084);
  m.muzzleBase.copy(W.muzzle); m.grips = W.pistol ? PISTOL_GRIPS : GRIPS; m.reach = W.pistol ? 0.13 : 0;
}
// Bends a leg so the foot is `fwd` metres ahead of the hip and `lift` off the ground, whatever the body's height and lean.
// `limp` (0..1) lets the leg trail behind instead (lying down), swung by `swing`.
function poseLeg(m, i, fwd, lift, toe = 0, limp = 0, swing = 0) {
  const { hip, knee, foot } = m.legs[i], [A, B] = LEG, lean = m.root.rotation.x;
  const down = Math.max(0.12, m.root.position.y - 0.12 * Math.cos(lean) - ANKLE - lift), d = Math.min(Math.hypot(fwd, down), A + B - 0.003);
  const thigh = Math.atan2(fwd, down) + Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1)), bend = Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1)) - Math.PI;
  hip.rotation.x = lerp(thigh - lean, swing, limp); knee.rotation.x = lerp(bend, -Math.abs(swing), limp); foot.rotation.x = lerp(toe - thigh - bend, -0.9, limp);
}
// Bends the arms so both hands hold the carbine wherever it is.
const GRIPS = [[V3(0.045, 0.225, -0.47), V3(-0.75, -0.75, 0.1)], [V3(0.095, 0.18, -0.17), V3(0.7, -0.8, 0.35)]];   // palm on the gun, way the elbow points
const _hand = V3(), _dir = V3(), _pole = V3(), _elbow = V3(), DOWN = V3(0, -1, 0);
const PISTOL_GRIPS = [[V3(0.05, 0.165, -0.2), V3(-0.8, -0.7, 0.2)], GRIPS[1]];   // both hands round the grip
const PRONE = [[V3(0.045, 0.19, -0.31), V3(-0.75, -0.1, -0.9)], [V3(0.095, 0.18, -0.17), V3(0.8, -0.3, -0.8)]];   // lying down: front hand further back, elbows on the floor
const _grip = V3(), _side = V3();
function poseArms(m, prone = 0) {
  const [A, B] = ARM;
  m.arms.forEach((a, i) => {
    _grip.lerpVectors(m.grips[i][0], m.reach ? m.grips[i][0] : PRONE[i][0], prone); _side.lerpVectors(m.grips[i][1], PRONE[i][1], prone);
    _hand.copy(_grip).applyEuler(m.gun.rotation).add(m.gun.position); _dir.subVectors(_hand, a.sh);
    const d = clamp(_dir.length(), 0.12, A + B - 0.002), x = (A * A + d * d - B * B) / (2 * d); _dir.normalize();
    _pole.copy(_side).addScaledVector(_dir, -_side.dot(_dir)).normalize();
    _elbow.copy(a.sh).addScaledVector(_dir, x).addScaledVector(_pole, Math.sqrt(Math.max(0, A * A - x * x)));
    a.upper.quaternion.setFromUnitVectors(DOWN, _pole.subVectors(_elbow, a.sh).normalize());
    a.fore.position.copy(_elbow); a.fore.quaternion.setFromUnitVectors(DOWN, _pole.copy(a.sh).addScaledVector(_dir, d).sub(_elbow).normalize());
  });
}

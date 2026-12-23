// =====================================================================  soldiers: one skinned model, recorded movement
// The body moves by blended motion clips (legs, hips, spine), sampled here straight into the skin's matrices; the arms are then
// bent (two-bone maths) so the hands stay on the gun wherever it points, and the whole body is placed so the head sits in the
// head hit area (rayHit, 04_combat.js) in every stance. Looks only: hits never depend on the pose.
const SK = (() => {
  const C = MODEL_META.clips, n = C.bones.length, ix = Object.fromEntries(C.bones.map((b, i) => [b, i])), q4 = a => new THREE.Quaternion(...a), TURN = new THREE.Quaternion(0, 1, 0, 0);   // the model faces +z, the game's soldiers -z
  const inv = MODEL_META.soldier.inv.map(m => new THREE.Matrix4().fromArray(m)), bind = C.bones.map(b => TURN.clone().multiply(q4(C.bind[b]))), bindPos = C.bones.map(b => V3(...C.bindPos[b]).applyQuaternion(TURN));
  return { ...C, n, ix, inv, bind, bindPos, TURN, rest: C.rest.map(r => V3(...r)), data: new Int16Array(MODEL_RAW.clips), step: 3 + n * 4, geo: { near: assetGeo('soldier', MODEL_META.soldier.near), far: assetGeo('soldier', MODEL_META.soldier.far) } };
})();
// near and far shapes have their own small texture sheets (baked from the full model, 239,000 triangles)
const BOT_MAT = [0, 1].map(team => ['near', 'far'].map(k => { const T = MODEL_MAPS, orm = T[`s_${k}_orm`]; return giLit(glowMask(new THREE.MeshStandardMaterial({ map: T[`s_${k}_${team ? 'red' : 'cyan'}`], normalMap: T[`s_${k}_normal`] || null, roughnessMap: orm, metalnessMap: orm, metalness: 1, roughness: 1 }), TEAM_GLOW[team]), { off: 0.1 }); }));
const SKB = SK.ix, SPINE = [SKB.Spine02, SKB.Spine01, SKB.Spine], HEAD_C = V3(0, 0.1, -0.015);   // middle of the head from its joint
// Reference directions of the arms as modelled: along the bone, and the side the elbow points to; for hands the fingers and the palm.
const _bx = V3(), _by = V3(), _bz = V3(), _bm = new THREE.Matrix4();
function basisQ(out, along, side) { _by.copy(along).normalize(); _bz.copy(side).addScaledVector(_by, -side.dot(_by)).normalize(); _bx.crossVectors(_by, _bz); return out.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _bz)); }
const ARMS = ['Left', 'Right'].map(s => {
  const [u, f, h] = ['Arm', 'ForeArm', 'Hand'].map(k => SKB[s + k]), P = SK.bindPos, back = V3(0, 0, 1), H = SK['hand' + s[0]], at = (b, a, side) => basisQ(new THREE.Quaternion(), a, side).invert().multiply(SK.bind[b]);
  return { u, f, h, A: P[u].distanceTo(P[f]), B: P[f].distanceTo(P[h]), qu: at(u, P[f].clone().sub(P[u]), back), qf: at(f, P[h].clone().sub(P[f]), back), qh: at(h, V3(...H.d).applyQuaternion(SK.TURN), V3(...H.p).applyQuaternion(SK.TURN)) };
});
const LEGS = ['Left', 'Right'].map(s => { const [u, l, f, t] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(k => SKB[s + k]); return { u, l, f, t, A: SK.bindPos[u].distanceTo(SK.bindPos[l]), B: SK.bindPos[l].distanceTo(SK.bindPos[f]) }; });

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
  const bones = SK.bones.map(() => new THREE.Bone()), skel = new THREE.Skeleton(bones, SK.inv), mesh = new THREE.SkinnedMesh(SK.geo.near, BOT_MAT[team][0]);
  mesh.bindMode = THREE.DetachedBindMode; mesh.bind(skel, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(V3(0, 0.8, 0), 1.7);
  skel.computeBoneTexture(); skel.update = () => {};   // the pose writes the matrices itself (writeSkin)
  const body = new THREE.Mesh(...worldGun('rifle').geo); body.castShadow = true; gun.add(body); root.add(mesh); scene.add(g);
  const m = { team, group: g, root, mesh, skel, gun, body, far: false, gunId: 'rifle', pistol: false, muzzle: V3(), muzzleBase: worldGun('rifle').muzzle.clone(), P: SK.bones.map(() => V3()), W: SK.bones.map(() => new THREE.Quaternion()), ph: Math.random(), t: rand(0, 9), dir: 0, back: false, lp: V3() };
  poseSoldier(m, {}, 0); return m;
}
// Simpler shape beyond this many metres (at the normal view; a scope brings the detail back). Looks only.
const DETAIL_M = { ultra: 30, high: 16, medium: 10, low: 6 };
function modelDetail(m) {
  const d = m.group.position.distanceTo(camera.position) * Math.tan(camera.fov * Math.PI / 360) / 0.75, lim = DETAIL_M[settings.quality] || 15, far = d > lim * (m.far ? 0.92 : 1);
  if (far !== m.far) { m.far = far; m.mesh.geometry = far ? SK.geo.far : SK.geo.near; m.mesh.material = BOT_MAT[m.team][+far]; }
}
// Puts another gun in a soldier's hands (shapes: worldGun in 04h_arsenal.js).
function setModelGun(m, id) { if (m.gunId === id) return; m.gunId = id; const W = worldGun(id); m.body.geometry = W.geo[0]; m.body.material = W.geo[1]; m.muzzleBase.copy(W.muzzle); m.pistol = W.pistol; }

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
const ELBOW = [V3(-0.55, -1, 0.1), V3(0.75, -0.85, 0.3)], ELBOW_LOW = [V3(-1, -0.25, 0.1), V3(1, -0.25, 0.1)], PALM = 0.085, _goal = V3(), _fing = V3(), _palm = V3(), _pole = V3(), _hc = V3(), _want = V3(), _gp = V3();
const EX = {}; for (const i of [...SPINE, SKB.neck, SKB.Hips]) EX[i] = new THREE.Quaternion(); const _tw = new THREE.Quaternion(), _eu = new THREE.Euler();
const twist = (i, x, y, z) => EX[i].setFromEuler(_eu.set(x, y, z, 'YXZ'));

// s: { vx, vz (its own right / forward speed), sp, crouch, prone, slide, air, ads, pitch, run, rl (reload 0..1), kick, hurt, land }
function poseSoldier(m, s, dt) {
  const { P, W } = m, sp = s.sp || 0, pC = s.crouch || 0, pP = s.prone || 0, sl = s.slide || 0, air = (s.air || 0) * (1 - sl), ads = (s.ads || 0) * (1 - pP), run = s.run || 0, kick = s.kick || 0, hurt = s.hurt || 0, rl = s.rl || 0; m.t += dt;
  // Which way the legs go: walking forwards or backwards along the hips, which turn towards where the body is heading.
  if (sp > 0.4) { let a = Math.atan2(-(s.vx || 0), s.vz ?? sp); if (Math.abs(a) > (m.back ? 1.45 : 1.75)) m.back = true; else if (Math.abs(a) < 1.4) m.back = false; if (m.back) a -= Math.sign(a) * Math.PI; m.dir += (clamp(a, -1.2, 1.2) - m.dir) * Math.min(1, dt * 10); } else m.dir *= 1 - Math.min(1, dt * 5);
  const stride = pC > 0.5 ? 1.5 : sp < 3 ? lerp(1.35, 2.1, clamp((sp - 1.2) / 1.8, 0, 1)) : sp < 5.5 ? lerp(2.1, 2.86, (sp - 3) / 2.5) : lerp(2.86, 3.7, clamp((sp - 5.5) / 2.7, 0, 1));
  m.ph = (m.ph + (m.back ? -1 : 1) * dt * sp / stride + 1) % 1;
  // Legs, hips and spine from the clips.
  startClips(); const mv = clamp(sp / 1.6, 0, 1) * (1 - air), up = (1 - pC) * (1 - sl), c1 = clamp((sp - 2) / 2.2, 0, 1), c2 = clamp((sp - 5.6) / 2, 0, 1), idle = (m.t / SK.clips.idle.dur) % 1;
  addClip('idle', idle, up * (1 - mv) * (1 - air)); addClip('walk', m.ph, up * mv * (1 - c1)); addClip('jog', m.ph, up * mv * c1 * (1 - c2)); addClip('sprint', m.ph, up * mv * c2);
  addClip('cidle', (m.t / SK.clips.cidle.dur) % 1, (pC * (1 - mv) + 0.001) * (1 - sl) * (1 - air) + sl); addClip('cwalk', m.ph, pC * mv * (1 - sl) * (1 - air)); addClip('jump', (m.t / SK.clips.jump.dur) % 1, air * (up + pC * (1 - sl)));
  // The upper body turns back to face the aim, left shoulder a little forward, and bends with the view.
  const blade = m.pistol ? 0.12 : -0.42 * (1 - 0.6 * run) * (1 - pP), back = (blade - m.dir) / 3, look = clamp(s.pitch || 0, -0.9, 0.9), tip = look * 0.16 * (1 - pP) - 0.05 * ads - 0.1 * sl * -1.6 + 0.09 * hurt - 0.05 * rl;
  for (const i of SPINE) twist(i, tip, back, 0); EX.steady = (0.55 - 0.3 * run) * (1 - pC * 0.3);
  placeBones(m, m.dir, EX);
  // Lying down: the straight body tips forward onto its chest, back arched to look ahead, legs apart and crawling.
  if (pP > 0) lieDown(m, pP, sp);
  // The head looks where the soldier looks, and the body is placed so it sits in the head hit area.
  const H = SKB.Head, N = SKB.neck; _tw.setFromEuler(_eu.set(look * 0.75 + 0.05 * hurt, 0, 0.13 * ads * (m.pistol ? 0.2 : -1), 'YXZ')); W[H].copy(_tw).multiply(SK.bind[H]);
  _hc.copy(HEAD_C).applyQuaternion(_tw).add(P[H]);
  const hy = lerp(lerp(1.68, 1.23, pC), 1.03, sl), k = lerp(0.55, 1, Math.max(pC, sl)); _want.set(0, _hc.y + (hy - _hc.y) * k, 0); if (pP > 0) { _d2.set(0, 0.34, -0.68); _want.lerp(_d2, pP); }
  const dx = _want.x - _hc.x, dy = _want.y - _hc.y, dz = _want.z - _hc.z; for (let i = 0; i < SK.n; i++) P[i].x += dx, P[i].z += dz, P[i].y += dy; _hc.copy(_want);
  // Feet stay where the clip put them on the floor; the legs bend to make up the difference.
  if (pP < 1) LEGS.forEach((L, i) => {
    _goal.copy(P[L.f]); _goal.y -= dy * (1 - pP) * (1 - air); _pole.subVectors(P[L.l], P[L.u]).normalize(); _d2.subVectors(P[L.f], P[L.l]).normalize(); _pole.sub(_d2); if (_pole.lengthSq() < 0.02) _pole.set(0, 0, -1).applyAxisAngle(Y_AX, m.dir); _pole.normalize();
    if (sl > 0) { _d2.set(i ? 0.13 : -0.12, i ? 0.13 : 0.12, i ? -0.18 : -0.95); _goal.lerp(_d2, sl); _d2.set(i ? 0.5 : -0.1, 0.9, -0.5); _pole.lerp(_d2, sl).normalize(); }
    _d2.subVectors(P[L.t], P[L.f]); const f0 = _tw.copy(W[L.f]); solveLeg(m, L, _goal, _pole, f0, sl, i);
  });
  // The gun: carried at the chest, raised to the eye to aim, across the body when sprinting; it turns about the shoulder with the view.
  const G = m.gun, brth = Math.sin(m.t * 1.7) * 0.004 * (1 - ads), bob = Math.sin(m.ph * Math.PI * 4) * clamp(sp / 6, 0, 1) * (0.012 + 0.014 * run) * (1 - 0.6 * ads), swg = Math.sin(m.ph * Math.PI * 2) * clamp(sp / 6, 0, 1) * (0.012 + 0.03 * run);
  const dip = Math.sin(Math.min(1, rl * 1.15) * Math.PI), pist = m.pistol ? 1 : 0;
  _gp.set(lerp(lerp(0.125, 0.05, pist), lerp(0.035, 0.01, pist), ads), lerp(lerp(-0.27, -0.24, pist), 0.012, ads), lerp(lerp(-0.25, -0.42, pist), lerp(-0.27, -0.5, pist), ads));
  if (run > 0) { _d2.set(0.1, -0.36, -0.27); _gp.lerp(_d2, run); }
  if (pP > 0) { _d2.set(0.03, -0.035, m.pistol ? -0.46 : -0.33); _gp.lerp(_d2, pP); }
  _gp.x += swg * (1 - pP) + 0.02 * dip; _gp.y += (brth + bob) * (1 - pP) - 0.05 * dip; _gp.z += 0.035 * kick + 0.03 * dip;
  G.rotation.set(look * (1 - 0.7 * run) + 0.05 * kick - 0.42 * run + 0.22 * dip, 0.85 * run * (1 - 0.6 * pist) + 0.25 * dip, (-0.3 * run - 0.35 * dip) * (1 - pist * 0.5), 'YXZ');
  _d2.set(0.12, -0.2, 0); _gp.sub(_d2).applyAxisAngle(X_AX, look * (1 - 0.7 * run) * (1 - pP)).add(_d2); G.position.copy(_hc).add(_gp);
  m.muzzle.copy(m.muzzleBase).applyQuaternion(G.quaternion).add(G.position);
  poseArms(m, pP, rl); writeSkin(m);
}
function solveLeg(m, L, goal, pole, foot, sl, i) {
  const { P, W } = m, was = _sr.copy(W[L.u]), a0 = _d1.subVectors(P[L.l], P[L.u]).normalize().clone(), b0 = _d1.subVectors(P[L.f], P[L.l]).normalize().clone(), toe = P[L.t].clone().sub(P[L.f]);
  reach(m, L.u, L.l, L.f, L.A, L.B, goal, pole);
  W[L.u].premultiply(_sq.setFromUnitVectors(a0, _d1.subVectors(P[L.l], P[L.u]).normalize())); W[L.l].premultiply(_sq.setFromUnitVectors(b0, _d1.subVectors(P[L.f], P[L.l]).normalize()));
  if (sl > 0) { _sq.setFromAxisAngle(X_AX, (i ? -0.5 : 0.75) * sl); W[L.f].premultiply(_sq); W[L.t].premultiply(_sq); toe.applyQuaternion(_sq); }
  P[L.t].copy(P[L.f]).add(toe);
}
const _pw = SK.bones.map(() => new THREE.Quaternion()), _pp = SK.bones.map(() => V3());
function lieDown(m, k, sp) {
  const { P, W } = m; for (let i = 0; i < SK.n; i++) { _pp[i].copy(P[i]); _pw[i].copy(W[i]); }
  startClips(); addClip('idle', 0, 1); const cr = Math.sin(m.ph * Math.PI * 2) * clamp(sp, 0, 1);
  twist(SPINE[0], 0.13, 0, cr * 0.08); twist(SPINE[1], 0.16, 0, 0); twist(SPINE[2], 0.2, 0, 0); placeBones(m, 0, EX);
  // Tipped over until the hips lie on the floor when the head is at its height above it.
  const h = P[0].clone(); _d2.copy(P[SKB.Head]).sub(h); _tw.setFromAxisAngle(X_AX, Math.asin(clamp(0.17 / Math.hypot(_d2.y, _d2.z), -1, 1)) - Math.atan2(_d2.y, -_d2.z)); for (let i = 0; i < SK.n; i++) { P[i].sub(h).applyQuaternion(_tw); W[i].premultiply(_tw); }
  _eq.setFromAxisAngle(X_AX, -1.15); for (const L of LEGS) { W[L.f].premultiply(_eq); W[L.t].premultiply(_eq); P[L.t].sub(P[L.f]).applyQuaternion(_eq).add(P[L.f]); }
  LEGS.forEach((L, i) => { const s = i ? 1 : -1, b = Math.max(0, s * cr); _goal.set(s * (0.2 + 0.14 * b), -0.05, 0.85 - 0.3 * b); _pole.set(s, -0.15, -0.3); solveLeg(m, L, _goal, _pole, null, 0, i); });
  if (k < 1) for (let i = 0; i < SK.n; i++) { W[i].slerp(_pw[i], 1 - k); const p = SK.parent[i]; if (p < 0) P[i].lerp(_pp[i], 1 - k); else P[i].copy(SK.rest[i]).applyQuaternion(W[p]).add(P[p]); }
}
function poseArms(m, prone, rl) {
  const { P, W } = m, G = m.gun, hold = m.pistol ? HOLD.pistol : HOLD.long, g = worldGun(m.gunId);
  ARMS.forEach((a, i) => {
    const h = hold[i]; _fing.copy(h.d).normalize(); _palm.copy(h.p); _goal.copy(h.at); if (!i && g.fore) _goal.fromArray(g.fore); if (!i && prone && !m.pistol) _goal.z = Math.max(_goal.z, -0.16);
    // Reloading: the left hand takes the magazine out, down to the belt and back up with a new one.
    if (!i && rl > 0) { const o = Math.min(sstep3(rl / 0.18), sstep3((0.92 - rl) / 0.14)), b = Math.min(sstep3((rl - 0.2) / 0.2), sstep3((0.72 - rl) / 0.2)); _d2.set(-0.02, -0.21, m.pistol ? 0.05 : -0.08); _goal.lerp(_d2, o); if (b > 0) { _d2.set(-0.2, -0.4 + 0.25 * prone, -0.06); _goal.lerp(_d2, b); } }
    _goal.addScaledVector(_fing, -PALM); _goal.applyQuaternion(G.quaternion).add(G.position); _fing.applyQuaternion(G.quaternion); _palm.applyQuaternion(G.quaternion);
    _pole.lerpVectors(ELBOW[i], ELBOW_LOW[i], prone); reach(m, a.u, a.f, a.h, a.A, a.B, _goal, _pole);
    setArm(m, a, _pole, _fing, _palm);
  });
}
const sstep3 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function setArm(m, a, pole, fing, palm) { const { P, W } = m; basisQ(W[a.u], _d0.subVectors(P[a.f], P[a.u]), pole).multiply(a.qu); basisQ(W[a.f], _d0.subVectors(P[a.h], P[a.f]), pole).multiply(a.qf); basisQ(W[a.h], fing, palm).multiply(a.qh); }

// The fallen: a killed soldier drops along a recorded fall (thrown back when hit from the front, folding forwards when hit from
// behind), the gun falls beside them, and after a few seconds they sink away. The bot gets a fresh model when it respawns.
const FALLEN = [];
function fallDown(m, dir) {
  const g = m.group, front = -Math.sin(g.rotation.y) * dir.x - Math.cos(g.rotation.y) * dir.z <= 0.25, hit = rayWorld(V3(g.position.x, g.position.y + 0.5, g.position.z), V3(0, -1, 0), 60);
  const floor = hit === Infinity || !MAP.floorUnder(g.position.x, g.position.z) ? -1e3 : g.position.y + 0.5 - hit, gun = m.gun; scene.attach(gun);
  FALLEN.push({ m, t: 0, front, clip: Math.random() < 0.5 ? 'death' : 'deathM', rate: rand(1.25, 1.6), floor, vy: 0, v: dir.clone().setY(0).normalize().multiplyScalar(rand(0.7, 1.3)), P0: m.P.map(p => p.clone()), W0: m.W.map(q => q.clone()), gv: V3(dir.x * 1.2 + rand(-0.6, 0.6), rand(0.6, 1.6), dir.z * 1.2 + rand(-0.6, 0.6)), gw: rand(-3, 3), gy: gun.rotation.y });
}
function updateDebris(dt) {
  for (let i = FALLEN.length - 1; i >= 0; i--) {
    const f = FALLEN[i], { m } = f, g = m.group, { P, W } = m; f.t += dt;
    if (f.t > 7) { scene.remove(g, m.gun); m.skel.dispose(); FALLEN.splice(i, 1); continue; }
    if (g.position.y > f.floor) { f.vy -= 12.25 * dt; g.position.y = Math.max(f.floor, g.position.y + f.vy * dt); }
    const slow = clamp(1 - f.t / 0.7, 0, 1); if (slow > 0) g.position.addScaledVector(f.v, dt * slow);
    if (f.t < 2.6) {
      const k = sstep3(f.t / 0.22);
      if (f.front) { startClips(); addClip(f.clip, f.t * f.rate / SK.clips[f.clip].dur, 1); placeBones(m, 0, null); }
      else {   // forwards: knees give way, then flat on the chest
        startClips(); addClip('cidle', 0, 1); twist(SPINE[0], -0.12, 0, 0); twist(SPINE[1], -0.1, 0, 0); twist(SPINE[2], -0.1, 0, 0); placeBones(m, 0, EX); const q = clamp((f.t - 0.22) / 0.5, 0, 1), e = q * q * (2 - q);
        if (e > 0) { const y = P[0].y; lieDown(m, e, 0); P[0].y = lerp(y, 0.12, e); for (let j = 1; j < SK.n; j++) P[j].copy(SK.rest[j]).applyQuaternion(W[SK.parent[j]]).add(P[SK.parent[j]]); }
        const o = sstep3((f.t - 0.1) / 0.5); if (o > 0) ARMS.forEach((a, j) => { const s = j ? 1 : -1; _goal.set(s * 0.42, 0.05, -0.2).applyAxisAngle(X_AX, 0).add(P[SKB.Spine]); _goal.y = lerp(P[SKB.Spine].y - 0.3, 0.05, e); _pole.set(s, 0.1, 0.4); reach(m, a.u, a.f, a.h, a.A, a.B, _goal, _pole); setArm(m, a, _pole, _fing.set(s * 0.3, -0.05, -1), _palm.set(0, -1, 0)); });
      }
      if (k < 1) for (let j = 0; j < SK.n; j++) { const p = SK.parent[j]; W[j].slerp(f.W0[j], 1 - k); if (p < 0) P[j].lerp(f.P0[j], 1 - k); else P[j].copy(SK.rest[j]).applyQuaternion(W[p]).add(P[p]); }
      writeSkin(m);
    }
    const G = m.gun, low = f.floor + 0.035; if (G.position.y > low) { f.gv.y -= 9.8 * dt; G.position.addScaledVector(f.gv, dt); G.rotation.set(G.rotation.x * (1 - 3 * dt), G.rotation.y + f.gw * dt, lerp(G.rotation.z, 1.5, Math.min(1, dt * 7)), 'YXZ'); if (G.position.y <= low) { G.position.y = low; G.rotation.set(0, G.rotation.y, 1.52, 'YXZ'); } }
    if (f.t > 6) { const d = dt * 0.45; m.root.position.y -= d; G.position.y -= d * 0.4; }
    modelDetail(m);
  }
}
function clearDebris() { for (const f of FALLEN) { scene.remove(f.m.group, f.m.gun); f.m.skel.dispose(); } FALLEN.length = 0; }

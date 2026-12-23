// =====================================================================  real gun models in the game's hands
// Each gun's record in VM.guns is filled from a real model (00_models.js). The aim line stays x = y = 0 and the muzzle ahead (-z),
// as in 04g/04h, so aiming, reload animations and tracers work as before. m: model; sight: what sits on the rail; hold: how far
// ahead the left hand goes; extra: added parts.
const REAL = {
  rifle: { m: 'm4', sight: (b, K, M) => holoSight(b, K, M, 3, 5.2), mount: [3, -3.1, 7, 1.4], hold: -0.27, strip: [[8, 2.35, -7.6, 9]] },
  kodiak: { m: 'ak', tint: 0x8c8c96, sight: (b, K, M) => reflexSight(b, K, M, 5, 2.2, 5.5), mount: [5, -2.7, 6, 1], hold: -0.25, strip: [[9, 1.5, -6.2, 6]] },
  hornet: { m: 'grease', sight: (b, K, M) => reflexSight(b, K, M, 4, 2, 4), mount: [4, -2.75, 5, 1.2], hold: -0.25, magHold: true, strip: [[2, 2.6, -7.4, 8]], adsZ: -0.25 },
  wasp: { m: 'suomi', sight: (b, K, M) => holoSight(b, K, M, 4, 4.6), mount: [4, -2.7, 6, 1.2], hold: -0.27, strip: [[2, 1.75, -9, 7]] },
  scatter: { m: 'shotgun', grip: -0.112, bead: [60, -2], strip: [[4, 1.75, -8, 7]] },
  rebound: { m: 'shotgun', grip: -0.112, bead: [60, -2], strip: [[4, 1.75, -8, 7], [30, 1.6, -4.4, 16]], tint: 0x8f86b8, glow: true },
  bastion: { m: 'ak', drum: true, sight: (b, K, M) => holoSight(b, K, M, 5, 5.4), mount: [5, -2.8, 7, 1.2], hold: -0.25, strip: [[9, 1.5, -6.2, 6]], tint: 0x9fb0c8, adsZ: -0.29, bipod: true },
  longbow: { m: 'sniper', grip: -0.112, hold: -0.3, strip: [[2, 1.9, -9, 8]] },
  lancer: { m: 'm4', scope: true, mount: [2, -3.6, 9, 1.6], hold: -0.29, strip: [[8, 2.35, -7.6, 9]], can: true, adsZ: -0.17, tint: 0xb9c4cc },
  sidearm: { m: 'makarov', dots: [7.6, -8.4, 0.25], strip: [[4.4, 1.36, -4.6, 5]], adsZ: -0.36, hip: [0, 0.012, -0.06] },
  judge: { m: 'luger', dots: [16.4, -6, 0.25], strip: [[5, 1.62, -5.6, 8]], adsZ: -0.38, hip: [0, 0.008, -0.05], glow: true },
};
// The left hand's turn (degrees, as the reload keys use) for its palm and fingers to point these ways.
const LH_PALM = V3(0.1, 1, 0.15), LH_FING = V3(0.72, 0.05, -0.7);
const handBasis = (palm, fing) => { const X = V3().crossVectors(palm, fing).normalize(), Y = V3().crossVectors(fing, X).normalize(); return new THREE.Matrix4().makeBasis(X, Y, fing.clone().normalize()); };
function handTurn(palm, fing) { const e = new THREE.Euler().setFromRotationMatrix(handBasis(palm, fing).multiply(handBasis(LH_PALM, LH_FING).invert())); return [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg); }
const realGeo = {}, gunPart = (m, k) => realGeo[m + k] ??= assetGeo('guns', MODEL_META.guns.guns[m][k]);
// Height of the model's underside / the middle of its barrel at some distance ahead, read from the shape itself.
function gunEdge(geo, z0, z1, f) { const p = geo.attributes.position; let lo = 9, hi = -9; for (let i = 0; i < p.count; i++) if (p.getZ(i) > z0 && p.getZ(i) < z1) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); } return lo > hi ? gunEdge(geo, z0 - 0.03, z1 + 0.03, f) : f === 'mid' ? (lo + hi) / 2 : lo; }
function realSpec(id) {
  const D = REAL[id]; if (D.muzzle) return D; const G = MODEL_META.guns.guns[D.m], body = gunPart(D.m, 'body'), z = G.body.box[0][2] / 100;
  D.muzzle = V3(0, gunEdge(body, z - 0.01, z + 0.012, 'mid'), z - (D.can ? 0.13 : 0)); D.G = G;
  D.fore = G.fore ? [0, G.fore.box[0][1] / 100, G.fore.at[2]] : D.hold ? [0, gunEdge(body, D.hold - 0.03, D.hold + 0.03), D.hold] : null; return D;
}
function realGun(id) {
  const D = realSpec(id), G = D.G, K = VM.kit, M = GUN_MAT, ac = K.neon(WEAPONS[id].tracer), g = { group: new THREE.Group(), muzzle: D.muzzle, adsZ: D.adsZ, hip: D.hip };
  let mat = realMat(D.m, true); if (D.tint) { mat = giLit(new THREE.MeshStandardMaterial({ map: mat.map, normalMap: mat.normalMap, roughnessMap: mat.roughnessMap, metalnessMap: mat.metalnessMap, metalness: 0.6, roughness: 1, envMapIntensity: 1.1, color: new THREE.Color(D.tint).multiplyScalar(1.6) }), { gun: true, off: 0 }); }
  const put = (geo, at, m = mat) => { const o = new THREE.Mesh(geo, m), h = new THREE.Group(); h.add(o); h.position.fromArray(at); g.group.add(h); return h; };
  put(gunPart(D.m, 'body'), [0, 0, 0]);
  for (const k of ['mag', 'charge', 'fore', 'slide', 'bolt']) if (G[k] && !(k === 'mag' && D.drum)) g[k] = put(gunPart(D.m, k), G[k].at);
  if (D.drum) { g.mag = put(gunPart('suomi', 'mag'), [G.mag.at[0], G.mag.at[1] + 0.012, G.mag.at[2]], realMat('suomi', true)); g.mag.children[0].scale.set(1.15, 1.15, 1.7); }
  if (G.loose) { const B = G.loose.box, geo = gunPart(D.m, 'loose'); g.mag = put(geo, [0, -0.04, (G.body.box[1][2] - 0.6 - (B[1][2] - B[0][2]) / 2) / 100]);   // its back 6 mm inside the back of the grip
    const a = G.loose.at; g.mag.children[0].position.set(a[0] - (B[0][0] + B[1][0]) / 200, a[1] - B[1][1] / 100, a[2] - (B[0][2] + B[1][2]) / 200); }   // the shape is stored around its own `at`
  // Sight, mount, accent lights: small parts built in code, on the model.
  const b = K.G(), flat = K.flat; D.sight?.(b, K, M); if (D.mount) b.box(M.metal, [D.mount[0], 0, D.mount[1]], [D.mount[2], 2, D.mount[3]], { bevel: 0.25 });
  for (const [f, r, u, l] of D.strip || []) for (const s of K.both) b.box(M.dark, [f, s * r, u], [l + 0.8, 0.16, 0.62], flat).box(ac, [f, s * (r + 0.05), u], [l, 0.14, 0.24], flat);
  if (D.bead) b.box(M.metal, [D.bead[0], 0, D.bead[1] - 0.5], [1, 0.5, 0.9], { bevel: 0.1 }).box(ac, [D.bead[0] - 0.55, 0, D.bead[1]], [0.1, 0.34, 0.34], flat);
  if (D.dots) { const [f, r, u] = D.dots, sl = K.G(); sl.box(M.metal, [f, 0, u - 0.55], [0.7, 0.4, 1.1], { bevel: 0.08 }).box(ac, [f - 0.38, 0, u - 0.2], [0.06, 0.22, 0.22], flat); for (const s of K.both) sl.box(M.metal, [r, s * 0.62, u - 0.5], [0.8, 0.6, 1.1], { bevel: 0.08 }).box(ac, [r - 0.43, s * 0.62, u - 0.25], [0.06, 0.2, 0.2], flat); const o = sl.into(new THREE.Group()), a = G.slide.at; o.position.set(-a[0], -a[1], -a[2]); g.slide.add(o); }
  if (D.scope) {
    b.tube(M.metal, [-6, 0, 0], [[0, 2.85], [0, 3.35], [0.5, 3.55], [2, 3.55], [2.5, 3.1], [6.5, 3.1], [7.6, 3.75], [10.6, 3.75], [11, 3.6], [11, 3.3]], 'f', 40).tube(M.dark, [-6, 0, 0], [[11, 3.32], [0, 2.86]], 'f', 40).tube(ac, [4.6, 0, 0], [[0, 3.34], [0, 3.22], [0.1, 3.22]], 'f', 32);
    b.tube(M.metal, [0, 3.1, 0], [[-0.9, 0], [-0.9, 0.9], [0.9, 0.9], [0.9, 0]], 'u', 14).tube(M.metal, [0, 0, 3.1], [[0, 1], [1, 1], [1.1, 0.8], [1.1, 0]], 'u', 18); for (const f of [-3.2, -0.6]) b.tube(M.metal, [f, 0, 0], [[0, 3.1], [0, 3.5], [1, 3.5], [1, 3.1]], 'f', 32);
    for (const s of K.both) b.box(M.dark, [1.5, s * 1.65, 0], [0.04, 2.3, 0.05], flat).box(M.dark, [1.5, 0, s * 1.65], [0.04, 0.05, 2.3], flat); b.box(K.dot, [1.5, 0, 0], [0.05, 0.11, 0.11], flat);
  }
  const mz = -G.body.box[0][2], mu = D.muzzle.y * 100;
  if (D.can) b.tube(M.metal, [mz - 3, 0, mu], [[0, 1.2], [0, 1.9], [0.4, 2.05], [15, 2.05], [15.6, 1.8], [15.6, 0.6], [12, 0.5]], 'f', 32).tube(M.dark, [mz + 11, 0, mu], [[0, 0.6], [0.02, 0]], 'f', 14);
  if (D.bipod) for (const s of K.both) b.tube(M.metal, [mz - 9, s * 1.6, mu - 1.6], [[0, 0.55], [17, 0.45], [17.4, 0.8], [18.6, 0.8], [18.6, 0]], 'f', 12);
  b.into(g.group); if (D.glow) g.glow = ac;
  // Where the left hand rests, takes the magazine and pulls the handle; the right hand on the grip.
  const mg = g.mag && g.mag.position, pistol = WEAPONS[id].slot === 'pistol';
  g.rest = pistol ? [-0.02, -0.1, 0.045, ...handTurn(V3(1, 0.25, 0.25), V3(0.3, 0.1, -1))] : D.magHold ? [0, D.fore[1] + 0.002, D.hold, 8, 0, -15] : [0, D.fore[1] + 0.002, D.fore[2], 8, 0, -15];
  if (mg) { const low = (G.loose ? G.loose : D.drum ? MODEL_META.guns.guns.suomi.mag : G.mag).box, h = (low[1][1] - low[0][1]) / 100; g.grab = [0, mg.y - h * (D.drum ? 1.15 : pistol ? 1 : 0.78), mg.z]; }
  if (g.charge) g.handle = [(D.G.charge.box[0][0] / 100) - 0.02, g.charge.position.y - 0.004, D.G.charge.box[1][2] / 100];
  if (pistol) g.handle = [-0.012, g.slide.position.y + 0.02, g.slide.position.z + 0.05];
  g.handleRot = pistol ? handTurn(V3(0.55, -1, 0), V3(0.8, 0.35, -0.6)) : handTurn(V3(1, -0.35, 0.1), V3(0.15, 0.25, -1));
  g.rh = pistol ? [0.004, -0.096, 0.05] : [0.004, D.grip ?? -0.132, 0.055];
  return g;
}
// The carried versions: the same models, trimmed.
function realWorldGun(id) {
  const D = realSpec(id); let mat = realMat(D.m, false); if (D.tint) { mat = giLit(new THREE.MeshStandardMaterial({ map: mat.map, normalMap: mat.normalMap, roughnessMap: mat.roughnessMap, metalnessMap: mat.metalnessMap, metalness: 0.6, roughness: 1, color: new THREE.Color(D.tint).multiplyScalar(2.2) }), { off: 0.1 }); }
  return { geo: [realGeo[D.m + 'world'] ??= assetGeo('guns', MODEL_META.guns.world[D.m]), mat], muzzle: D.muzzle, fore: D.fore && [D.fore[0], D.fore[1] + 0.005, Math.max(D.fore[2], -0.2)], pistol: WEAPONS[id].slot === 'pistol' };
}

// ---- your hands and forearms: gloves with real fingers, and the soldier's own forearm armour
{
  const mask = BOT_FP_MAT(), A = MODEL_META.soldier.arm;
  const fit = (hand, side, y, z, contact, at) => {   // y, z: which way the palm and the fingers point; contact: the spot in the palm that touches the gun at `at`
    const o = new THREE.Mesh(assetGeo('soldier', A[side + 'Hand']), mask);
    o.quaternion.setFromRotationMatrix(handBasis(y, z)); o.position.copy(at).sub(contact.clone().applyQuaternion(o.quaternion)); hand.add(o); hand.userData.wrist = o.position.clone(); return o;
  };
  const swap = (hand, keep) => { for (const c of [...hand.children]) if (c !== keep) hand.remove(c); };
  swap(VM.lh, VM.shell); swap(VM.rh); swap(VM.larm); swap(VM.rarm);
  fit(VM.lh, 'Left', LH_PALM, LH_FING, V3(0, 0.02, 0.085), V3(0, 0, 0));
  fit(VM.rh, 'Right', V3(-1, 0, 0), V3(-0.05, 0.02, -1), V3(0, 0.02, 0.075), V3(0.016, 0.005, 0));
  // The frag, held upright in the left hand, with its forearm.
  swap(VM.gren, null); const fr = new THREE.Mesh(gunPart('frag', 'body'), realMat('frag', true)), fa = new THREE.Mesh(assetGeo('soldier', A.Left), mask); VM.gren.add(fr, VM.grenBand, VM.grenPin); VM.grenBand.position.y = -0.002; VM.grenBand.scale.setScalar(0.8);
  const fh = fit(VM.gren, 'Left', V3(1, 0, 0.25), V3(0.25, 0.12, -1), V3(0, 0.022, 0.09), V3(-0.022, -0.012, 0.004)); fa.position.copy(fh.position); fa.lookAt(V3(-0.1, -0.3, 0.25)); VM.gren.add(fa);
  VM.larm.add(new THREE.Mesh(assetGeo('soldier', A.Left), mask)); VM.rarm.add(new THREE.Mesh(assetGeo('soldier', A.Right), mask));
}
function BOT_FP_MAT() { const T = MODEL_MAPS; return giLit(glowMask(new THREE.MeshStandardMaterial({ map: T.s_arm_cyan, normalMap: T.s_arm_normal, roughnessMap: T.s_arm_orm, metalnessMap: T.s_arm_orm, metalness: 1, roughness: 1.15, side: THREE.DoubleSide }), TEAM_GLOW[0]), { gun: true, off: 0 }); }
for (const k of ['rifle', 'scatter']) { VM.guns[k].group.removeFromParent(); delete VM.guns[k]; }
showGun('rifle');

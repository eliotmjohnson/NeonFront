// =====================================================================  Breach: the hacking drone, the gates and the AI cores
// Same tools as the guns and Demolition's machines (`GunBuilder`, centimetres as forward, right, up; `siteMats`). Lights are parts of their own, so they can take the colour of
// whoever pushes. Colours are always from your side (cyan = yours), as on the HUD.
const CORE = { r: 0.95, h: 2.6, y: 1.5 };   // half its width, height, middle of the brain
// What stops a shot: the plinth, the four ribs, the brain, the cap. Between them there is air.
function coreSolid(at) {
  const L = [], box = (x0, x1, y0, y1, z0, z1, a = 0) => { const c = Math.cos(a), s = Math.sin(a); L.push([[1, 0, 0, x1], [-1, 0, 0, -x0], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, z1], [0, 0, -1, -z0]].map(([x, y, z, d]) => { const X = c * x + s * z, Z = -s * x + c * z; return [X, y, Z, d + X * at.x + y * at.y + Z * at.z]; })); };
  box(-0.93, 0.93, 0, 0.4, -0.39, 0.39); box(-0.39, 0.39, 0, 0.4, -0.93, 0.93); box(-0.67, 0.67, 0, 0.4, -0.67, 0.67); box(-0.36, 0.36, 2.28, 2.58, -0.36, 0.36); box(-0.36, 0.36, 1.18, 1.82, -0.4, 0.4); box(-0.23, 0.23, 0.4, 1.06, -0.23, 0.23); box(-0.18, 0.18, 1.9, 2.28, -0.18, 0.18);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; box(0.66, 0.9, 0.4, 1.5, -0.1, 0.1, a); box(0.5, 0.84, 1.5, 2.05, -0.1, 0.1, a); box(0.28, 0.66, 2.05, 2.4, -0.1, 0.1, a); }
  return L;
}
const BRG = {};   // shapes, built once and kept
const lampMat = (k = 1) => { const m = layer(new THREE.MeshBasicMaterial({ color: 0xffffff }), 4); m.userData.k = k; return m; };
const lampSet = (m, col, k = 1) => m.color.set(col).multiplyScalar((BRIGHTMAP.on ? 0.85 : 1.05) * m.userData.k * k);
// Metal parts and light parts: make(b, l) paints both; a group with one mesh per material.
function brPart(M, light, make, twoSided = false) {
  const b = new GunBuilder(), l = new GunBuilder(), g = new THREE.Group(); make(b, l); b.into(g); for (const m of g.children) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.array.length; i++) u.array[i] *= 0.35; m.castShadow = true; m.receiveShadow = true; if (twoSided) m.material = M.ring; }
  for (const [q] of l.geometries()) g.add(new THREE.Mesh(q, light)); return g;
}
const ringPts = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.cos(a0 + i / n * Math.PI * 2) * r, Math.sin(a0 + i / n * Math.PI * 2) * r]);

// ---------------------------------------------------------------- the drone: 80 cm across. Two armoured shells round a turning core, four lift pads, three cutter arms.
function buildDrone(M) {
  const C = siteTint, P = M.plate, S = M.metal, g = new THREE.Group(), light = lampMat(), hot = lampMat(1.3), body = new THREE.Group(); g.add(body);
  body.add(brPart(M, light, (b, l) => {
    // The frame between the shells: a heavy ring, bolted, open in the middle where the core sits
    paintOn(b, C.dark).tube(S, [0, 0, -3], [[0, 19], [0, 27], [1.2, 28.4], [4.8, 28.4], [6, 27], [6, 19], [0, 19]], 'u', 48);
    siteRound(b, 12, 0.13, i => { if (i % 3) paintOn(b, C.steel).box(S, [0, 28, 0], [6, 1.6, 4], { bevel: 0.4 }); });
    for (const s of [-1, 1]) {   // upper and lower shell: a turned bell under six thick plates
      const k = s > 0 ? 1 : 0.86, prof = [[5, 20], [5, 27 * k], [8, 26 * k], [12, 20 * k], [15, 11 * k], [16, 6], [16, 0]]; paintOn(b, C.dark).tube(S, [0, 0, 0], s > 0 ? prof : prof.map(([d, r]) => [-d, r]).reverse(), 'u', 40);
      siteRound(b, 6, s > 0 ? 0 : Math.PI / 6, i => { paintOn(b, i % 2 && s > 0 ? C.armor : C.plate).slab(P, [[7 * k, 17.5], [21 * k, 13.6], [30.5 * k, 7], [30.5 * k, 4.4], [27 * k, 4.4], [20 * k, 10], [7 * k, 14]].map(([f, u]) => [f, s * u]), 0, 19 * k, { bevel: 0.9, round: 1.4 }); paintOn(b, C.steel).box(S, [24.6 * k, 0, s * 11.9], [3, 7, 1], { bevel: 0.3, pitch: -s * 34 }); });
    }
    paintOn(b, C.steel).tube(S, [0, 0, 16.4], [[0, 6.5], [2.4, 6.5], [3, 5.8], [3, 3.6], [1.6, 3.4], [1.6, 0]], 'u', 28); l.tube(S, [0, 0, 18.1], [[0, 3.2], [0.3, 0]], 'u', 24);
    paintOn(b, C.steel).tube(S, [0, 0, -20.5], [[0, 0], [0, 6], [1, 7], [4, 7]], 'u', 28); l.tube(S, [0, 0, -20.8], [[0, 0], [0.2, 3.4], [0.5, 3.4]], 'u', 24);
    siteRound(l, 3, 0.52, () => l.box(S, [28.7, 0, 0], [0.5, 9, 0.9], { bevel: 0.1 }));
    // Four lift pads on short arms, louvred, light only on the underside
    for (const f of [-1, 1]) for (const r of [-1, 1]) {
      const a = Math.atan2(r * 30, f * 25); b.frame = l.frame = new THREE.Matrix4().makeRotationY(-a);
      paintOn(b, C.steel).slab(S, [[24, 3.4], [35, 2.6], [35, -2.6], [24, -3.4]], 0, 7, { bevel: 0.7, round: 0.8 }); paintOn(b, C.plate).slab(P, [[31, -7], [41, -8.5], [48, -4.4], [48, 4.4], [41, 8.5], [31, 7]], 1.6, 5.4, { axis: 'u', bevel: 1.1, round: 1.6 });
      paintOn(b, C.dark).slab(S, [[32.5, -5.6], [40.6, -6.9], [46.4, -3.6], [46.4, 3.6], [40.6, 6.9], [32.5, 5.6]], -1.8, 2.4, { axis: 'u', bevel: 0.5, round: 1.2 }); for (let i = 0; i < 4; i++) { paintOn(b, C.steel).box(S, [34.4 + i * 3.4, 0, -3.1], [0.9, 9.5, 1.4], { bevel: 0.15 }); if (i < 3) l.box(S, [36.1 + i * 3.4, 0, -2.95], [0.9, 7.5, 0.5], { bevel: 0.05 }); }
      paintOn(b, C.dark).box(S, [40, 0, 4.7], [9, 7, 1], { bevel: 0.3 }); b.frame = l.frame = null;
    }
    // At the back: the power pack with cooling fins and two short aerials; in front: the eye
    paintOn(b, C.armor).box(P, [-31, 0, 3.4], [11, 20, 11], { bevel: 1.4, top: [0.8, 0.7], lean: 1 }); for (let i = -3; i <= 3; i++) paintOn(b, C.steel).box(S, [-36.6, i * 2.6, 3], [2.6, 0.9, 7.4], { bevel: 0.2 }); for (const r of [-1, 1]) { paintOn(b, C.dark).tube(S, [-32, r * 7.6, 8], [[0, 1], [2.4, 1], [2.6, 0.45], [15, 0.3], [15, 0]], 'u', 10); }
    paintOn(b, C.dark).box(S, [31, 0, 1], [7, 15, 9], { bevel: 1.2 }); paintOn(b, C.steel).tube(S, [33.5, 0, 1], [[0, 4.4], [2.2, 4.4], [2.6, 3.9], [2.6, 3], [1.4, 2.7], [1.4, 0]], 'f', 28); l.tube(S, [35, 0, 1], [[0, 2.4], [0.3, 1.6], [0.45, 0]], 'f', 24); for (const r of [-1, 1]) l.box(S, [34.7, r * 6, 1], [0.3, 0.9, 4], { bevel: 0.05 });
  }));
  // The core: seen through the gap between the shells, turning all the time
  const cm = coreMat(new THREE.Color(), new THREE.Color(), 1), ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 4), cm), cage = brPart(M, light, b => { siteRound(b, 5, 0, () => paintOn(b, C.steel).box(S, [18.6, 0, 0], [1.4, 3.4, 9], { bevel: 0.3 })); }); body.add(ball, cage);
  // Three cutter arms, folded back along the body until there's a gate. Joint 1 at the front ring, joint 2 halfway.
  const arms = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6].map(a => {
    const root = new THREE.Group(), up = new THREE.Group(), lo = new THREE.Group(); root.rotation.z = a - Math.PI / 2; root.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.14, -0.26); up.position.y = 0.05; lo.position.z = -0.27; root.add(brPart(M, light, b => { paintOn(b, C.dark).box(S, [0, 0, 2], [6, 6.4, 6], { bevel: 1 }); paintOn(b, C.steel).tube(S, [0, -4, 5], [[0, 0], [0, 2.6], [8, 2.6], [8, 0]], 'r', 16); }), up);
    up.add(brPart(M, light, (b, l) => { paintOn(b, C.plate).slab(P, [[-2, -2], [3, -3], [22, -2.4], [27, -1.6], [27, 1.6], [22, 2.6], [3, 3], [-2, 2]], 0, 4.6, { bevel: 0.7, round: 0.8 }); for (const r of [-1, 1]) paintOn(b, C.steel).box(S, [12, r * 2.6, 0], [15, 0.8, 2.2], { bevel: 0.2 }); paintOn(b, C.dark).tube(S, [27, -3.2, 0], [[0, 0], [0, 2.3], [6.4, 2.3], [6.4, 0]], 'r', 14); l.box(S, [12, 0, 2.95], [11, 0.7, 0.35], { bevel: 0.05 }); }), lo);
    lo.add(brPart(M, hot, (b, l) => { paintOn(b, C.armor).slab(P, [[0, -1.8], [16, -1.5], [20, -0.9], [20, 0.9], [16, 1.6], [0, 1.8]], 0, 3.2, { bevel: 0.5, round: 0.6 }); paintOn(b, C.steel).tube(S, [19, 0, 0], [[0, 1.5], [3, 1.4], [4, 0.8], [6, 0.7], [6, 0]], 'f', 14); l.tube(S, [24.4, 0, 0], [[0, 0.95], [1.4, 0.9], [2.6, 0.2], [2.6, 0]], 'f', 12); for (let i = 0; i < 3; i++) paintOn(b, C.dark).tube(S, [6 + i * 3.4, 0, 0], [[0, 2.5], [1.2, 2.5]], 'f', 12); }));
    body.add(root); return { root, up, lo };
  });
  // What they cut with: three thin beams to the lock
  const beamM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, blending: lookNow().solid ? THREE.NormalBlending : THREE.AdditiveBlending }), beams = arms.map(() => { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), beamM); q.frustumCulled = false; q.visible = false; g.add(q); return q; });
  const tip = V3(), aim = V3();
  const D = { g, body, open: 0, work: 0, lean: 0, bank: 0, light, hot, set(T, col, open, busy, lock) {
    lampSet(light, col); lampSet(hot, col, 0.35 + 0.65 * open + D.work * 0.5); cm.uniforms.uA.value.set(col).multiplyScalar(0.7); cm.uniforms.uB.value.set(col).lerp(_brW, 0.18).multiplyScalar(0.6); D.tint = D.tint || new THREE.Color(); D.tint.set(col).multiplyScalar(0.35); ball.rotation.set(T * 0.5, T * 0.8, 0); cage.rotation.y = -T * 0.7;
    const o = open * open * (3 - 2 * open); arms.forEach((A, i) => { const w = D.work * 0.05 * Math.sin(T * 2.3 + i * 2.1), h = clamp(open * 1.6 - 0.6, 0, 1); A.up.rotation.x = lerp(2.62, 0.5, o) + w; A.lo.rotation.x = lerp(-2.75, -0.72, h * h * (3 - 2 * h)) - w * 1.6; });
    body.position.y = 0.035 * Math.sin(T * 1.35); body.rotation.x = 0.03 * Math.sin(T * 0.9) + D.lean; body.rotation.z = 0.035 * Math.sin(T * 1.1 + 1) + D.bank;
    beamM.color.set(col).lerp(_brW, 0.35); g.updateMatrixWorld(true); beams.forEach((q, i) => { q.visible = busy > 0 && open > 0.95; if (!q.visible) return; arms[i].lo.localToWorld(tip.set(0, 0, -0.27)); const a = T * 1.1 + i * 2.094; aim.copy(lock.at).addScaledVector(lock.side, Math.cos(a) * lock.r).setY(lock.at.y + Math.sin(a) * lock.r); g.worldToLocal(tip); g.worldToLocal(aim); q.position.copy(tip); q.scale.z = tip.distanceTo(aim); q.lookAt(g.localToWorld(_brV.copy(tip).multiplyScalar(2).sub(aim))); beamM.opacity = 0.75 + 0.25 * Math.sin(T * 41); });
  } }; ownLight(g, D, 0); return D;
}
// The light each thing throws on its own metal: from its middle, in its own colour.
function ownLight(g, D, y) { g.traverse(o => { if (o.isMesh && (o.material === SITE_M.plate || o.material === SITE_M.metal || o.material === SITE_M.ring)) ownValues(o, () => { SITE_M.coreP.value.set(0, y, 0); SITE_M.coreC.value.copy(D.tint || _brK); SITE_M.coreW.value = 0; }); }); }
const _brK = new THREE.Color(0, 0, 0);
const _brC = new THREE.Color(), _brW = new THREE.Color(1, 1, 1), _brV = V3();

// ---------------------------------------------------------------- the core: an AI brain hung in an armoured cradle. The same on every map.
// Two lobes of folded metal; light runs in the folds.
function brainShape() {
  if (BRG.brain) return BRG.brain; const parts = [], n3 = (x, y, z) => Math.sin(x + 1.6 * Math.sin(y * 1.2 + 0.7)) * Math.sin(y * 1.1 + 1.7 * Math.sin(z * 0.9 + 1.9)) + Math.sin(z * 1.2 + 1.5 * Math.sin(x * 1.3 + 2.6)) * 0.8;
  for (const s of [-1, 1]) {
    const g = new THREE.IcosahedronGeometry(1, 40), p = g.attributes.position, G = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const v = n3(x * 5.2 + s * 3, y * 5.6, z * 5.2), fold = Math.exp(-Math.abs(v) * 3.6), k = 1 - 0.15 * fold + 0.03 * n3(x * 13, y * 13, z * 13 + s); G[i] = clamp((fold - 0.3) / 0.6, 0, 1); x *= k; y *= k; z *= k; if (x * s < 0) x *= 0.35; y = y < 0 ? y * 0.78 : y; p.setXYZ(i, s * 0.2 + x * 0.235, y * 0.36, z * 0.45); }
    g.computeVertexNormals(); g.setAttribute('aFold', new THREE.BufferAttribute(G, 1)); parts.push(g);
  }
  // smooth normals: the shape comes as loose triangles, so average them by place
  for (const g of parts) { const p = g.attributes.position, n = g.attributes.normal, K = new Map(), key = i => `${Math.round(p.getX(i) * 4e4)},${Math.round(p.getY(i) * 4e4)},${Math.round(p.getZ(i) * 4e4)}`; for (let i = 0; i < p.count; i++) { const k = key(i), q = K.get(k) || [0, 0, 0]; q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); K.set(k, q); } for (let i = 0; i < p.count; i++) { const q = K.get(key(i)), l = Math.hypot(...q) || 1; n.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); } }
  // and each corner once instead of six times: the same picture, a sixth of the work for the graphics chip
  return (BRG.brain = parts.map(g => {
    const names = Object.keys(g.attributes), A = names.map(k => g.attributes[k]), K = new Map(), ix = [], from = [], P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 4e4)},${Math.round(P.getY(i) * 4e4)},${Math.round(P.getZ(i) * 4e4)},${Math.round(uv.getX(i) * 1e4)},${Math.round(uv.getY(i) * 1e4)}`; let j = K.get(k); if (j === undefined) { K.set(k, j = from.length); from.push(i); } ix.push(j); }
    const o = new THREE.BufferGeometry(); names.forEach((k, n) => { const q = A[n], z = q.itemSize, L = new Float32Array(from.length * z); from.forEach((i, j) => { for (let c = 0; c < z; c++) L[j * z + c] = q.array[i * z + c]; }); o.setAttribute(k, new THREE.BufferAttribute(L, z)); });
    o.setIndex(ix); g.dispose(); return o;
  }));
}
function brainMat(M) {
  const m = giLit(new THREE.MeshStandardMaterial({ color: 0x59607a, metalness: 0.8, roughness: 0.42, normalMap: GUN_MAT.metal.normalMap }), { off: 0.1 }), was = m.onBeforeCompile, key = m.customProgramCacheKey(), U = { uCol: { value: new THREE.Color() }, uT: SITE_T, uK: { value: 1 } };
  m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFold; varying float vFold; varying vec3 vBP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFold = aFold; vBP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold; varying vec3 vBP; uniform vec3 uCol; uniform float uT, uK;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float w = sin(vBP.x * 17.0 + 2.0 * sin(vBP.z * 11.0 + uT * 0.6) - uT * 1.7) * sin(vBP.y * 15.0 + vBP.z * 9.0 + uT * 1.1), run = smoothstep(0.2, 1.0, w); totalEmissiveRadiance += uCol * vFold * vFold * uK * (0.95 + 1.8 * run) + vec3(1.0) * uK * pow(vFold, 6.0) * run * 0.35; diffuseColor.rgb *= 1.0 - 0.75 * vFold; }`); };
  m.customProgramCacheKey = () => key + 'brain'; return { m, U };
}
function buildCore(M) {
  const C = siteTint, P = M.plate, S = M.metal, g = new THREE.Group(), light = lampMat(), oct = r => ringPts(8, r / Math.cos(Math.PI / 8), Math.PI / 8);
  g.add(brPart(M, light, (b, l) => {
    paintOn(b, C.dark).slab(P, oct(92), 7, 14, { axis: 'u', bevel: 1.6, round: 3 }); paintOn(b, C.armor).slab(P, oct(86), 21, 14, { axis: 'u', bevel: 2, round: 4 }); paintOn(b, C.dark).slab(S, oct(70), 30, 6, { axis: 'u', bevel: 0.8, round: 3 }); paintOn(b, C.plate).slab(P, oct(62), 35.5, 6, { axis: 'u', bevel: 1.6, round: 4 });
    siteRound(b, 8, 0, i => { paintOn(b, C.steel).box(S, [87.2, 0, 20], [1.8, 40, 6.4], { bevel: 0.5 }); for (let k = -4; k <= 4; k++) paintOn(b, C.dark).box(S, [88.2, k * 4.2, 20], [0.9, 2, 4.6], { bevel: 0.2 }); if (i % 2) paintOn(b, C.steel).tube(S, [76, 0, 27.5], [[0, 4.4], [1.6, 4.4], [2.4, 3.6], [2.4, 0]], 'u', 6); });
    siteRound(l, 8, 0, () => l.box(S, [92.3, 0, 7], [0.6, 46, 1], { bevel: 0.1 })); l.tube(S, [0, 0, 38.3], [[0, 48], [0.5, 47.6], [0.5, 46], [0, 45.6]], 'u', 64);
    // The stem under the brain: a stack of turned rings
    paintOn(b, C.dark).tube(S, [0, 0, 38], [[0, 34], [4, 33], [6, 25], [10, 25], [12, 21], [30, 19], [32, 23], [38, 23], [40, 17], [52, 14], [54, 19], [59, 21], [62, 28], [66, 30], [68, 28], [68, 0]], 'u', 40); paintOn(b, [1.05, 0.72, 0.4]).tube(S, [0, 0, 54], [[0, 20.6], [0.6, 21.6], [3.4, 21.4], [4, 20]], 'u', 36); l.tube(S, [0, 0, 74], [[-1.4, 22.8], [-1.4, 23.4], [0.4, 23.4], [0.4, 22.8]], 'u', 40);
    siteRound(b, 6, 0.3, () => paintOn(b, C.steel).slab(S, [[24, 101], [30, 101], [39, 113], [41, 122], [37, 122], [34, 114], [24, 106]], 0, 4, { bevel: 0.7, round: 1 }));   // the hand it rests in
    // Four ribs: out, up and in again; armour outside, a dark spine, a line of light on the inside
    siteRound(b, 4, Math.PI / 4, () => {
      paintOn(b, C.armor).slab(P, [[62, 36], [86, 36], [91, 62], [91, 120], [86, 160], [72, 200], [50, 228], [32, 240], [28, 230], [44, 216], [62, 190], [74, 156], [78, 120], [78, 70], [72, 52], [60, 46]], 0, 15, { bevel: 1.6, round: 3 });
      paintOn(b, C.plate).slab(P, [[88, 66], [93.4, 68], [93.4, 118], [89, 156], [84, 158], [88, 118]], 0, 21, { bevel: 1.1, round: 2 }); paintOn(b, C.plate).slab(P, [[83, 166], [87, 167], [74, 203], [55, 225], [51, 222], [70, 200]], 0, 18, { bevel: 1, round: 2 });
      for (const r of [-1, 1]) { paintOn(b, C.dark).slab(S, [[80, 60], [87, 64], [87, 118], [82, 156], [70, 192], [66, 190], [77, 154], [81, 118], [81, 70]], r * 7.8, 1.6, { bevel: 0.4, round: 1.5 }); for (const u of [78, 96, 114]) paintOn(b, C.steel).tube(S, [84, r > 0 ? 8.4 : -9.6, u], [[0, 0], [0, 1.7], [1.2, 1.7], [1.2, 0]], 'r', 6); }
      paintOn(b, C.steel).box(S, [74, 0, 41], [20, 22, 8], { bevel: 1.4 }); for (const u of [104, 176]) { const R = u === 104 ? 76 : 67; paintOn(b, C.dark).box(S, [R, 0, u], [6, 9, 9], { bevel: 1 }); }
    });
    siteRound(l, 4, Math.PI / 4, () => l.slab(S, [[77.6, 72], [77.6, 119], [73.6, 155], [62, 188], [61.4, 187.6], [73, 154.6], [77, 119], [77, 72]], 0, 2, { bevel: 0.1, round: 0.2 }));
    // The cap that holds it all together, with the collar the brain hangs from
    paintOn(b, C.dark).tube(S, [0, 0, 226], [[0, 16], [0, 34], [2, 36.5], [12, 36.5], [14, 34], [14, 0]], 'u', 40); paintOn(b, C.plate).slab(P, oct(31), 244, 9, { axis: 'u', bevel: 2.4, round: 3 }); paintOn(b, C.steel).slab(S, oct(19), 251, 6, { axis: 'u', bevel: 1.2, round: 2 }); l.tube(S, [0, 0, 225.6], [[0, 27], [0, 31], [0.4, 31], [0.4, 27]], 'u', 48);
    paintOn(b, C.dark).tube(S, [0, 0, 190], [[0, 0], [0, 17], [2, 20], [6, 20], [8, 15], [14, 13], [16, 18], [22, 18], [24, 14], [30, 14], [32, 24], [38, 26]], 'u', 36); paintOn(b, [1.05, 0.72, 0.4]).tube(S, [0, 0, 207.4], [[0, 18.2], [0.5, 19], [2.7, 19], [3.2, 18.2]], 'u', 36); siteRound(b, 6, 0.8, () => paintOn(b, C.steel).slab(S, [[17, 197], [22, 197], [36, 184], [40, 175], [36, 175], [32, 182], [18, 191]], 0, 4, { bevel: 0.7, round: 1 }));
  }));
  // Eight nerves from the ribs to the brain
  { const tubes = []; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; for (const [r, y0, y1, k] of [[0.74, 1.04, 1.36, 0.2], [0.65, 1.76, 1.62, 0.2]]) { const c = Math.cos(a), s = Math.sin(a), q = new THREE.CatmullRomCurve3([V3(c * r, y0, s * r), V3(c * (r * 0.62), y0 - 0.06, s * (r * 0.62)), V3(c * k * 1.45, y1, s * k * 1.9)]); tubes.push(new THREE.TubeGeometry(q, 14, 0.011, 7)); } } const m = M.metal.clone(); m.onBeforeCompile = M.metal.onBeforeCompile; m.customProgramCacheKey = M.metal.customProgramCacheKey; for (const t of tubes) { const n = t.attributes.position.count; t.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.22), 3)); t.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); const q = new THREE.Mesh(t, m); q.castShadow = true; g.add(q); } }
  const { m, U } = brainMat(M), brain = new THREE.Group(); for (const q of brainShape()) { const k = new THREE.Mesh(q, m); k.castShadow = true; brain.add(k); } brain.position.y = CORE.y; g.add(brain);
  const D = { g, brain, tint: new THREE.Color(), set(T, col, alarm, dead) { const f = dead ? Math.max(0, 1 - dead * 0.9) * (Math.sin(dead * 47) > -0.3 ? 1 : 0.15) : 1, p = 1 + alarm * 0.7 * Math.sin(T * 9); lampSet(light, col, f * p); U.uCol.value.set(col); U.uK.value = (BRIGHTMAP.on ? 0.75 : 1.05) * f * p; brain.position.y = CORE.y + 0.012 * Math.sin(T * 0.8); brain.rotation.y = 0.06 * Math.sin(T * 0.23); D.tint.set(col).multiplyScalar(0.55 * f * p); } }; ownLight(g, D, CORE.y); return D;
}

// ---------------------------------------------------------------- the gates: a low sill across the way, the same rail under a roof, and the lock in the air that the drone cuts
function buildGate(M, g) {
  const C = siteTint, S = M.metal, P = M.plate, at = brAt(g.u, V3()), d = brDir(g.u, V3()), side = V3(-d.z, 0, d.x), grp = new THREE.Group(), light = lampMat(1), f0 = at.y - DRONE_Y;
  const reach = s => { let n = 0; while (n < 4.5) { const x = at.x + side.x * s * (n + 0.3), z = at.z + side.z * s * (n + 0.3); if (!MAP.floorUnder(x, z) || Math.abs(MAP.floorAt(x, z) - MAP.floorAt(at.x + side.x * s * n, at.z + side.z * s * n)) > 0.3) break; if (BLOCKS.some(b => b.miny < f0 + 1 && b.maxy > f0 + 0.05 && x > b.minx && x < b.maxx && z > b.minz && z < b.maxz)) break; n += 0.3; } return Math.max(0.6, n); };
  const a = reach(-1), b0 = reach(1), yaw = Math.atan2(-d.x, -d.z), step = 0.6, n = Math.max(2, Math.round((a + b0) / step)), w = (a + b0) / n * 100, roofs = [];
  const rail = brPart(M, light, (b, l) => {
    for (let i = 0; i < n; i++) {
      const r = -a * 100 + (i + 0.5) * w, x = at.x + side.x * r / 100, z = at.z + side.z * r / 100, h = q => (MAP.floorUnder(x + d.x * q, z + d.z * q) ? MAP.floorAt(x + d.x * q, z + d.z * q) : f0) - f0, u = h(0) * 100, end = i === 0 || i === n - 1, pitch = THREE.MathUtils.radToDeg(Math.atan2(h(0.2) - h(-0.2), 0.4)), roll = Math.atan2(MAP.floorAt(x + side.x * 0.2, z + side.z * 0.2) - MAP.floorAt(x - side.x * 0.2, z - side.z * 0.2), 0.4);
      b.frame = l.frame = new THREE.Matrix4().makeTranslation(r, u, 0).multiply(new THREE.Matrix4().makeRotationZ(roll)).multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(pitch)));
      paintOn(b, C.dark).box(P, [0, 0, 1], [30, w - 0.5, 3.6], { bevel: 1, top: [1, 0.8] }); paintOn(b, C.steel).box(S, [0, 0, 2.6], [7, w - 6, 1.4], { bevel: 0.3 }); l.box(S, [0, 0, 3.4], [2, w - 9, 0.5], { bevel: 0.1 }); for (const f of [-9, 9]) paintOn(b, C.steel).tube(S, [f, 0, 2.6], [[0, 1.6], [0.7, 1.6], [0.9, 1.2], [0.9, 0]], 'u', 6);
      if (end) { paintOn(b, C.armor).box(P, [0, 0, 3], [40, Math.min(w, 34), 7], { bevel: 1.6, top: [0.86, 0.8] }); paintOn(b, C.dark).box(S, [0, 0, 6.8], [22, 12, 1.4], { bevel: 0.4 }); l.box(S, [0, 0, 7.6], [15, 2.4, 0.5], { bevel: 0.1 }); }
      const top = MAP.roofAt(x, z); if (top < f0 + 5.5) { roofs.push(i); b.frame = l.frame = new THREE.Matrix4().makeTranslation(r, (top - f0) * 100, 0); paintOn(b, C.dark).box(P, [0, 0, -2], [26, w - 0.5, 5], { bevel: 1 }); paintOn(b, C.steel).box(S, [0, 0, -4.6], [7, w - 6, 1.4], { bevel: 0.3 }); l.box(S, [0, 0, -5.5], [2, w - 9, 0.5], { bevel: 0.1 }); }
    } b.frame = l.frame = null;
  }); rail.position.set(at.x, f0, at.z); rail.rotation.y = yaw; ownLight(rail, {}, -9); for (const m of rail.children) m.castShadow = false; grp.add(rail);
  // The lock: three thin rings of light round the point the drone aims at, over everyone's head
  const lockM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: lookNow().solid ? THREE.NormalBlending : THREE.AdditiveBlending }), lock = new THREE.Group(), arcs = [];
  for (const [r, w2, k, gap] of [[0.44, 0.022, 3, 0.18], [0.37, 0.012, 5, 0.1], [0.28, 0.03, 2, 0.5]]) { const h = new THREE.Group(); for (let i = 0; i < k; i++) h.add(new THREE.Mesh(new THREE.RingGeometry(r, r + w2, 40, 1, i / k * 6.283 + gap / 2, 6.283 / k - gap), lockM)); lock.add(h); arcs.push(h); }
  lock.position.copy(at); lock.rotation.y = yaw; grp.add(lock);
  // A slim post at either end with a beam between them over everyone's head and another at the ankles, each with a short veil of light. What stands or walks there stays in plain view (Eliot, 2026-12-29: more to see, still light).
  const TOP = Math.min(2.45, MAP.roofAt(at.x, at.z) - f0 - 0.25), ends = [-a + 0.22, b0 - 0.22].map(r => ({ r, u: MAP.floorAt(at.x + side.x * r, at.z + side.z * r) - f0 }));
  const posts = brPart(M, light, (b, l) => { for (const { r, u } of ends) { const x = r * 100, y = u * 100, H = TOP * 100; b.frame = l.frame = new THREE.Matrix4().makeTranslation(x, y, 0);
    paintOn(b, C.armor).box(P, [0, 0, 16], [30, 26, 26], { bevel: 2, top: [0.7, 0.7] }); paintOn(b, C.dark).box(P, [0, 0, H / 2 + 8], [11, 11, H - 22], { bevel: 1.6 }); paintOn(b, C.armor).box(P, [0, 0, H], [20, 17, 16], { bevel: 2 }); paintOn(b, C.steel).box(S, [0, 0, 62], [14, 14, 5], { bevel: 0.8 }); paintOn(b, C.steel).box(S, [0, 0, H - 38], [14, 14, 5], { bevel: 0.8 });
    for (const f of [-1, 1]) l.box(S, [f * 5.7, 0, H / 2 + 12], [0.6, 2.6, H - 112], { bevel: 0.1 }); } b.frame = l.frame = null; });
  posts.position.set(at.x, f0, at.z); posts.rotation.y = yaw; ownLight(posts, {}, -9); grp.add(posts);
  const veilG = new THREE.BufferGeometry(), VP = [], VC = [], quad = (y0, y1, c0, c1) => { const [p, q] = ends, A = [[p.r, p.u + y0, c0], [q.r, q.u + y0, c0], [q.r, q.u + y1, c1], [p.r, p.u + y1, c1]]; for (const j of [0, 1, 2, 0, 2, 3]) { VP.push(A[j][0], A[j][1], 0); VC.push(1, 1, 1, A[j][2]); } };
  quad(TOP - 0.03, TOP, 1, 1); quad(TOP - 0.42, TOP - 0.03, 0, 0.42); quad(0.28, 0.305, 1, 1); quad(0.02, 0.28, 0.3, 0.05); veilG.setAttribute('position', new THREE.Float32BufferAttribute(VP, 3)); veilG.setAttribute('color', new THREE.Float32BufferAttribute(VC, 4));
  const veilM = new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: lockM.blending }), veil = new THREE.Mesh(veilG, veilM); veil.position.set(at.x, f0, at.z); veil.rotation.y = yaw; veil.renderOrder = 2; grp.add(veil);
  const L = { at: at.clone(), side, r: 0.42 };
  return { grp, lock: L, set(T, col, q, busy) { const left = q.cut ? 0 : 1 - q.prog * 0.5; lampSet(light, col, q.cut ? 0.12 : busy ? 0.8 + 0.4 * Math.sin(T * 11) : 0.9); lock.visible = !q.cut; veil.visible = !q.cut; if (q.cut) return; veilM.color.set(col); veilM.opacity = (BRIGHTMAP.on ? 0.95 : 0.8) * (busy ? 0.55 + 0.45 * Math.sin(T * 23) * Math.sin(T * 7.3) : 0.9 + 0.1 * Math.sin(T * 1.7 + g.i)) * (1 - 0.6 * q.prog); lockM.color.set(col); lockM.opacity = (BRIGHTMAP.on ? 0.9 : 0.6) * left; arcs.forEach((h, i) => { h.rotation.z = T * [0.35, -0.6, 0.9][i] * (busy ? 2.2 : 1); h.scale.setScalar(1 - q.prog * [0.1, 0.3, 0.8][i]); }); } };
}

// ---------------------------------------------------------------- lines on the floor: the way (thin), and how close you have to be (round the drone)
const lineMat = o => { const m = layer(new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, vertexColors: true }), 6); return m; };
function wayLine() {   // two strips with a gap, so it reads as a track, not as a marking of the map
  const A = [], K = [], step = 0.4; for (const e of [0, 1]) { const W = BR.ways[e], n = Math.floor(W.L / step), a = V3(), b = V3(), y = p => (MAP.floorUnder(p.x, p.z) ? MAP.floorAt(p.x, p.z) + 0.035 : null);
    for (let i = 0; i < n; i++) { wayAt(W, i * step, a); wayAt(W, Math.min(W.L, (i + 0.72) * step), b); const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; if (W.L - i * step < 1.3) continue;
      for (const s of [-1, 1]) { const q = (p, w) => { const v = V3(p.x + nx * s * w, 0, p.z + nz * s * w); v.y = y(v) ?? -99; return v; }, c = [q(a, 0.16), q(a, 0.2), q(b, 0.2), q(b, 0.16)]; if (c.some(v => v.y < -50) || Math.max(...c.map(v => v.y)) - Math.min(...c.map(v => v.y)) > 0.35) continue; for (const j of [0, 1, 2, 0, 2, 3]) { A.push(c[j].x, c[j].y, c[j].z); K.push(1, 1, 1); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); const m = new THREE.Mesh(g, lineMat(0.4)); m.renderOrder = 2; return m;
}
const RING_N = 72;
function reachRing() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RING_N * 18), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RING_N * 18).fill(1), 3)); const m = new THREE.Mesh(g, lineMat(0.75)); m.frustumCulled = false; m.renderOrder = 2; return m; }
function ringTo(m, at, r) {
  const p = m.geometry.attributes.position.array; let k = 0; const y = (x, z) => (MAP.floorUnder(x, z) && MAP.at(...MAP.cellOf(_brV.set(x, 0, z))) !== '#' ? MAP.floorAt(x, z) + 0.04 : -99);
  for (let i = 0; i < RING_N; i++) { const a = i / RING_N * 6.2832, b = (i + 1) / RING_N * 6.2832, c = [[a, r - 0.09], [a, r], [b, r], [b, r - 0.09]].map(([t, q]) => { const x = at.x + Math.cos(t) * q, z = at.z + Math.sin(t) * q; return [x, y(x, z), z]; }), h = c.map(v => v[1]), ok = Math.min(...h) > -50 && Math.max(...h) - Math.min(...h) < 0.3; for (const j of [0, 1, 2, 0, 2, 3]) { p[k++] = ok ? c[j][0] : at.x; p[k++] = ok ? c[j][1] : -50; p[k++] = ok ? c[j][2] : at.z; } }
  m.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- all of it, built when the mode is first played on a map; `buildBreach` takes it away again with the map
function breachLooks() {
  const M = siteMats(); M.ring ||= (() => { const m = M.metal.clone(); m.onBeforeCompile = M.metal.onBeforeCompile; m.customProgramCacheKey = M.metal.customProgramCacheKey; m.side = THREE.DoubleSide; return m; })();
  const L = BR.model = { drone: buildDrone(M), cores: BR.core.map((c, t) => { const k = buildCore(M); k.g.position.copy(c); BR.root.add(k.g); return k; }), gates: BR.gates.map(g => { const k = buildGate(M, g); BR.root.add(k.grp); return k; }), line: wayLine(), ring: reachRing(), yaw: 0, ringAt: V3(0, -99, 0) };
  BR.root.add(L.drone.g, L.line, L.ring); BR.root.visible = true; const was = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer); renderer.compile(BR.root, camera, scene); renderer.setRenderTarget(was); BR.root.visible = false;
}
// The core is hacked: their androids go dark where they stand, one after another, the closest to the core first. Lights flicker out, head and gun sink.
function shutDown(T) {
  const lost = 1 - BR.won, c = BR.core[lost]; if (!BR.off) { BR.off = game.roster.filter(r => !r.inactive && r.team === lost && r.ent.model && !r.ent.dead).map(r => r.ent).sort((a, b) => a.pos.distanceTo(c) - b.pos.distanceTo(c)); ownLamps(e => { const o = e.offA || 0; return o <= 0 ? 1 : o >= 1 ? 0.02 : (1 - o) * (Math.sin(o * 60) > -0.2 ? 1 : 0.1); }); }
  BR.off.forEach((b, i) => { if (!b.offA && T - BR.wonT - 0.5 - i * 0.32 > 0) playAt('shutdown', b.pos, 1, 1.06 - i * 0.03, 70, { threat: true }); b.offA = clamp((T - BR.wonT - 0.5 - i * 0.32) / 0.75, 0, 1); });
}
function wakeUp() { if (!BR.off) return; BR.off = null; ownLamps(null); for (const r of game.roster) r.ent.offA = 0; }
let brLast = 0;
// How it glides (Eliot, 2026-12-29): the rules move it at once, the machine you see follows with some weight. follow = how closely, turn / rate / gain = how it swings round (per second, radians).
const GLIDE = { follow: 8, turn: 2.5, rate: 1.9, gain: 6 };
function glide(L, D, T, dt) {
  // A soft spring towards where the rules have it, in all three directions, so bends and ledges come out round as well. Stiffer on the quick way back to the middle.
  const p = D.g.position, w = BR.back ? 24 : GLIDE.follow, e = Math.exp(-w * dt), v = L.vel ||= V3(); if (!L.set || p.distanceTo(BR.pos) > 4) { L.set = true; p.copy(BR.pos); v.set(0, 0, 0); }
  for (const c of ['x', 'y', 'z']) { const x = p[c] - BR.pos[c], k = (v[c] + w * x) * dt; v[c] = (v[c] - w * k) * e; p[c] = BR.pos[c] + (x + k) * e; }
  if (BR.who === 0 || BR.who === 1) L.face = BR.who === 1 ? -1 : 1; else L.face ||= 1;   // contested or alone it looks where it was going
  const way = brDir(BR.u, _brV), err = wrapAngle(Math.atan2(-way.x * L.face, -way.z * L.face) - L.yaw), go = clamp(err * GLIDE.turn, -GLIDE.rate, GLIDE.rate);
  L.yv = approach(L.yv || 0, go, GLIDE.gain * dt); L.yaw = wrapAngle(L.yaw + L.yv * dt); D.g.rotation.y = L.yaw; D.lean = -0.075 * (v.x * way.x + v.z * way.z) * L.face; D.bank = 0.09 * L.yv; return way;
}
function breachVisuals(T) {
  const on = modeOn('breach') && !!BR.model; if (BR.off && (!on || BR.won < 0)) wakeUp(); BR.root.visible = on; if (!on) return; if (BR.won >= 0) shutDown(T); const L = BR.model, v = viewTeam(), dt = clamp(T - brLast, 0, 0.1); brLast = T; SITE_T.value = T;
  const w = brWork(v), g = w && w.g, busy = !!w && BR.who === w.t && !game.over, col = brCol(v), D = L.drone;
  D.open = approach(D.open, w ? 1 : 0, dt / 0.9); D.work = approach(D.work || 0, busy ? 1 : 0, dt / 0.3); const way = glide(L, D, T, dt).clone();
  const K = w ? BR.core[1 - w.t] : null, lock = g ? L.gates[BR.gates.indexOf(g)].lock : w ? { at: V3(K.x, K.y + CORE.y, K.z), side: V3(-way.z, 0, way.x), r: 0.2 } : null; D.set(T, col, D.open, busy ? 1 : 0, lock);
  BR.gates.forEach((q, i) => L.gates[i].set(T, q.t === v ? DOM_COL.ours : DOM_COL.foe, q, q === g && busy));
  L.cores.forEach((c, t) => c.set(T, t === v ? DOM_COL.ours : DOM_COL.foe, w && !g && w.t !== t && busy ? 1 : 0, BR.won === 1 - t ? T - BR.wonT : 0));
  L.line.material.color.set(BRIGHTMAP.on ? '#4a5170' : '#aab6dc'); L.ring.material.color.set(BRIGHTMAP.on && BR.who < 0 ? '#3b3f63' : col); const r = brReach(); if (L.ringAt.distanceTo(BR.pos) > 0.04) { L.ringAt.copy(BR.pos); ringTo(L.ring, BR.pos, r); }
  if (busy && lock && T > (L.sparkT || 0)) { L.sparkT = T + 0.05; const a = T * 1.1 + 2.094 * Math.floor(rand(0, 3)); burst(_brV.copy(lock.at).addScaledVector(lock.side, Math.cos(a) * lock.r).setY(lock.at.y + Math.sin(a) * lock.r), _brC.set(col), 2, 2.4, 0.35); }
}
// Handed back when the map changes.
function dropBreach() { const L = BR.model; if (!L) return; BR.model = null; for (const o of [...BR.root.children]) { BR.root.remove(o); o.traverse(q => { if (!BRG.brain?.includes(q.geometry)) q.geometry?.dispose(); }); } }

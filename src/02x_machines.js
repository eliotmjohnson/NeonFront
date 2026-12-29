// =====================================================================  Demolition: the other maps' machines (Skydock's and all shared parts: 02w_sites.js)
// Same box (210 x 125 x 115 cm), same steel, same quality; each its own silhouette, one thing to look at in the middle, one colour of light.
// (forward, right, up) in cm; in the core's own group metres with x = right, y = up, z = -forward. `mounts`: flat faces 24 x 17 cm where a charge can sit, z / x = face + 2.5 cm.
const siteEnds = f => [-1, 1].forEach(f);
// The skid every machine stands on: feet, a dark frame with cut corners, a plated deck (its top at u 31.5).
function siteSkid(b, M, C, glow, deck = C.armor) {
  for (const f of [44, -44]) for (const r of [84, -84]) paintOn(b, C.steel).box(M.metal, [f, r, 2.5], [24, 28, 5], { bevel: 1 });
  paintOn(b, C.dark).slab(M.plate, [[-51, -103], [51, -103], [60, -94], [60, 94], [51, 103], [-51, 103], [-60, 94], [-60, -94]], 11, 13, { axis: 'u', bevel: 1.2, round: 2 });
  paintOn(b, deck).slab(M.plate, [[-55, -98], [55, -98], [55, 98], [-55, 98]], 25, 13, { axis: 'u', bevel: 1.5, round: 5 });
  siteEnds(s => { paintOn(b, C.dark).box(M.metal, [s * 54.6, 0, 25], [2.4, 116, 7], { bevel: 0.6 }); paintOn(b, glow, true).box(M.metal, [s * 56, 0, 27], [0.8, 112, 0.7], { bevel: 0.1 }); for (let i = -9; i <= 9; i++) paintOn(b, C.steel).box(M.metal, [s * 55.8, i * 6, 23.4], [1.4, 3.4, 2.4], { bevel: 0.3 }); });
}
// n copies turned round the upright axis (or, axis 'r', round a line along the machine at height u).
function siteRound(b, n, from, fn, axis = 'u', u = 0) { for (let i = 0; i < n; i++) { const a = from + i / n * Math.PI * 2; b.frame = axis === 'u' ? new THREE.Matrix4().makeRotationY(a) : new THREE.Matrix4().makeTranslation(0, u, 0).multiply(new THREE.Matrix4().makeRotationX(a)); fn(i); } b.frame = null; }
// One turning part: built with the same tools, one mesh, seen from both sides.
function sitePart(M, make) { const k = new GunBuilder(), h = new THREE.Group(); make(k); k.into(h); for (const m of h.children) { m.material = M.ring; m.castShadow = true; } return h; }
const siteBolts = (b, S, pts, f, d = 1) => { for (const [r, u] of pts) b.tube(S, [f, r, u], d > 0 ? [[0, 1.5], [0.8, 1.5], [1.1, 1.1], [1.1, 0]] : [[-1.1, 0], [-1.1, 1.1], [-0.8, 1.5], [0, 1.5]], 'f', 6); };
const siteMounts = (z, x, u = 0.55, uEnd = u) => [[-0.82, u, z, 0], [0.82, u, -z, Math.PI], [x, uEnd, 0, Math.PI / 2], [-x, uEnd, 0, -Math.PI / 2]], siteLetters = (z, u = 0.55, s = 0.2) => [[0.82, u, z, s, 0], [-0.82, u, -z, s, Math.PI]];
const siteRGB = a => new THREE.Color(...a);

// Spire: a quantum server. The gilded cold stage hangs in a case of armoured glass, server towers at both ends.
SITE_BUILD.spire = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [0.42, 0.2, 1], gold = [1.25, 0.78, 0.3]; siteSkid(b, M, C, glow);
  siteEnds(s => {
    paintOn(b, C.armor).slab(P, [[-53, 31], [53, 31], [53, 104], [45, 112], [-45, 112], [-53, 104]], s * 82, 38, { bevel: 1.6, round: 3 }); paintOn(b, C.dark).slab(S, [[-55, 31], [55, 31], [55, 105], [46, 114], [-46, 114], [-55, 105]], s * 62.5, 4, { bevel: 0.8, round: 3 });
    paintOn(b, C.plate).slab(P, [[-43, 37], [43, 37], [43, 98], [36, 105], [-36, 105], [-43, 98]], s * 101.6, 2.6, { bevel: 0.8, round: 3 }); paintOn(b, glow, true).box(S, [0, s * 103, 90], [54, 0.5, 0.8], { bevel: 0.1 });
    for (const f of [-1, 1]) {
      paintOn(b, C.plate).box(P, [f * 54, s * 82, 53.5], [3, 34, 36], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[68, 39], [96, 39], [68, 68], [96, 68]].map(([r, u]) => [s * r, u]), f * 55.4, f);
      paintOn(b, C.dark).box(S, [f * 53.2, s * 82, 89], [1.6, 35, 32], { bevel: 0.4 });
      for (let i = 0; i < 6; i++) { const u = 75.5 + i * 5.2; paintOn(b, i % 3 === 1 ? C.armor : C.steel).box(S, [f * 54.2, s * 82, u], [2.4, 32, 4.3], { bevel: 0.45 }); paintOn(b, C.dark).box(S, [f * 55.4, s * 85, u], [0.6, 17, 1.6], { bevel: 0.1 }); paintOn(b, C.dark).box(S, [f * 55.8, s * 70, u], [1.6, 1.2, 3.4], { bevel: 0.3 }); for (let k = 0; k < 2; k++) paintOn(b, k ? [0.2, 1, 0.6] : glow, true).box(S, [f * 55.5, s * (73 + k * 1.8), u], [0.4, 0.9, 0.9], { bevel: 0.08 }); }
    }
    for (let i = -3; i <= 3; i++) paintOn(b, C.dark).box(S, [i * 11, s * 82, 112.4], [6, 30, 1.6], { bevel: 0.4 });
    for (const f of [-1, 1]) paintOn(b, C.steel).tube(S, [f * 50, s * 57, 31], [[0, 0], [0, 4.6], [2, 4.6], [2, 3.2], [71, 3.2], [71, 4.6], [73, 4.6], [73, 0]], 'u', 14);
  });
  paintOn(b, C.armor).slab(P, [[-53, -61], [53, -61], [53, 61], [-53, 61]], 108.5, 9, { axis: 'u', bevel: 1.4, round: 4 }); for (let i = -4; i <= 4; i++) paintOn(b, C.dark).box(S, [0, i * 12, 113.2], [70, 5, 1.2], { bevel: 0.3 });
  paintOn(b, C.steel).tube(S, [0, 0, 98], [[0, 0], [0, 38], [2, 40], [6, 40]], 'u', 40); paintOn(b, glow, true).tube(S, [0, 0, 97.4], [[0, 41.5], [0, 43], [0.7, 43], [0.7, 41.5], [0, 41.5]], 'u', 48);
  paintOn(b, C.dark).tube(S, [0, 0, 31], [[0, 40], [2, 40], [3, 38], [3, 0]], 'u', 40); paintOn(b, glow, true).tube(S, [0, 0, 34], [[0, 34], [0.4, 33.8], [0.4, 32.6], [0, 32.4]], 'u', 48);
  for (const f of [-1, 1]) { paintOn(b, C.steel).box(S, [f * 51, 0, 33], [3, 108, 3], { bevel: 0.6 }); paintOn(b, C.steel).box(S, [f * 51, 0, 102.6], [3, 108, 3], { bevel: 0.6 }); }
  return { light: glow, k: 0.5, at: 0.5, mounts: siteMounts(0.58, 1.054, 0.535, 0.62), letters: siteLetters(0.558, 0.535), core: g => {
    const T5 = [[96, 33], [84, 29], [73, 24], [63, 19], [54.5, 14]], cold = sitePart(M, k => {
      T5.forEach(([u, r], i) => { paintOn(k, gold).tube(S, [0, 0, u], [[0, 0], [0, r - 0.5], [0.4, r], [1.3, r], [1.7, r - 0.5], [1.7, 0]], 'u', 40); const n = T5[i + 1]; if (!n) return;
        for (let a = 0; a < 6; a++) { const w = a / 6 * 6.283 + i * 0.5, R = n[1] - 2.5; paintOn(k, C.steel).tube(S, [Math.cos(w) * R, Math.sin(w) * R, n[0] + 1.7], [[0, 1], [u - n[0] - 1.7, 1]], 'u', 8); }
        for (let a = 0; a < 14; a++) { const w = a / 14 * 6.283, R = n[1] * 0.62; paintOn(k, a % 2 ? gold : [0.9, 0.42, 0.22]).tube(S, [Math.cos(w) * R, Math.sin(w) * R, n[0] + 1.7], [[0, 0.45], [2, 0.45], [2, 0.8], [4, 0.8], [4, 0.45], [u - n[0] - 1.7, 0.45]], 'u', 6); } });
      paintOn(k, gold).tube(S, [0, 0, 49], [[0, 9], [0, 11], [5.5, 11], [5.5, 9]], 'u', 24); for (let a = 0; a < 3; a++) { const w = a / 3 * 6.283; paintOn(k, gold).tube(S, [Math.cos(w) * 10, Math.sin(w) * 10, 38], [[0, 0.9], [11, 0.9]], 'u', 8); } paintOn(k, gold).tube(S, [0, 0, 36.5], [[0, 0], [0, 11], [1.6, 11], [1.6, 0]], 'u', 24);
    }); const chip = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.03, 8, 24), coreMat(siteRGB(glow), new THREE.Color(0.75, 0.5, 1), 1)); chip.position.y = 0.448;
    for (const z of [-0.5, 0.5]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.68), M.glass); q.position.set(0, 0.68, z); if (z < 0) q.rotation.y = Math.PI; q.renderOrder = 3; g.add(q); } g.add(cold, chip); return T => { cold.rotation.y = T * 0.16; chip.rotation.set(T * 0.3, T * 0.2, 0); };
  } };
};

// Zenith: a reactor regulator. The light of the reactor stands behind eight pillars; control rods rise and sink out of the lid.
SITE_BUILD.zenith = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [0.06, 1, 0.62]; siteSkid(b, M, C, glow);
  paintOn(b, C.armor).tube(P, [0, 0, 31], [[0, 0], [0, 52], [6, 52], [9, 49], [9, 30], [6, 28], [6, 0]], 'u', 8); paintOn(b, C.armor).tube(P, [0, 0, 82], [[0, 30], [0, 49], [3, 52], [10, 52], [14, 46], [14, 0]], 'u', 8);
  paintOn(b, C.steel).tube(S, [0, 0, 96], [[0, 38], [2.5, 38], [3.5, 36], [3.5, 0]], 'u', 40); paintOn(b, glow, true).tube(S, [0, 0, 81.6], [[0, 28.5], [0, 30.5], [0.8, 30.5], [0.8, 28.5], [0, 28.5]], 'u', 48);
  siteRound(b, 8, Math.PI / 8, i => { paintOn(b, C.plate).box(P, [46, 0, 61], [6, 11, 43], { bevel: 1.2 }); paintOn(b, C.dark).box(S, [49.3, 0, 61], [1.4, 5, 34], { bevel: 0.4 }); paintOn(b, glow, true).box(S, [50.1, 0, 61], [0.4, 0.8, 28], { bevel: 0.1 }); paintOn(b, C.steel).box(S, [42, 0, 97.5], [5, 9, 4], { bevel: 0.8 }); });
  siteRound(b, 16, 0, () => { paintOn(b, C.steel).tube(S, [33.5, 0, 38], [[0, 1.5], [46, 1.5]], 'u', 10); });
  siteEnds(s => {
    paintOn(b, C.armor).slab(P, [[-50, 31], [50, 31], [50, 70], [42, 79], [-42, 79], [-50, 70]], s * 82, 38, { bevel: 1.8, round: 3 }); paintOn(b, C.dark).slab(S, [[-52, 31], [52, 31], [52, 71], [43, 81], [-43, 81], [-52, 71]], s * 62, 4, { bevel: 0.8, round: 3 });
    paintOn(b, C.plate).slab(P, [[-40, 37], [40, 37], [40, 66], [34, 73], [-34, 73], [-40, 66]], s * 101.6, 2.6, { bevel: 0.8, round: 3 });
    paintOn(b, C.plate).tube(P, [-45, s * 83, 95], [[0, 0], [0, 9], [3, 14], [9, 16.5], [81, 16.5], [87, 14], [90, 9], [90, 0]], 'f', 32); for (const f of [-30, -4, 22]) paintOn(b, C.dark).tube(S, [f, s * 83, 95], [[0, 16], [0, 17.8], [6, 17.8], [6, 16]], 'f', 32); for (const f of [-27, 25]) paintOn(b, C.steel).box(S, [f, s * 83, 79.5], [8, 30, 5], { bevel: 0.8 });
    paintOn(b, glow, true).tube(S, [8, s * 83, 95], [[0, 16.3], [0, 16.9], [0.8, 16.9], [0.8, 16.3]], 'f', 40);
    for (const f of [-15, 15]) { paintOn(b, C.steel).tube(S, [f, s > 0 ? 44 : -70, 90], [[0, 4.2], [26, 4.2]], 'r', 16); paintOn(b, C.dark).tube(S, [f, s > 0 ? 54 : -58, 90], [[0, 4.4], [0, 5.8], [4, 5.8], [4, 4.4]], 'r', 16); }
    for (const f of [-1, 1]) {
      paintOn(b, C.plate).box(P, [f * 51, s * 82, 53], [3, 33, 32], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[68.5, 40], [95.5, 40], [68.5, 66], [95.5, 66]].map(([r, u]) => [s * r, u]), f * 52.4, f);
      for (let i = 0; i < 3; i++) paintOn(b, i ? glow : [1, 0.62, 0.12], true).box(S, [f * 51.6, s * (74 + i * 3), 71.6], [0.8, 1.6, 1], { bevel: 0.1, pitch: f * 20 });
    }
  });
  return { light: glow, mounts: siteMounts(0.55, 1.054, 0.53, 0.54), letters: siteLetters(0.528, 0.53), core: g => {
    const heart = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.46, 40, 1), coreMat(siteRGB(glow), new THREE.Color(0.45, 1, 0.8), 0.85)); heart.position.y = 0.61; g.add(heart);
    const rods = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.0472) * 21, Math.sin(i * 1.0472) * 21])].map(([f, r], i) => { const h = sitePart(M, k => { paintOn(k, C.steel).tube(S, [f, r, 88], [[0, 2.6], [15, 2.6]], 'u', 14); paintOn(k, C.dark).tube(S, [f, r, 102], [[0, 0], [0, 4], [0.8, 4.6], [3.4, 4.6], [4.2, 4], [4.2, 0]], 'u', 18); paintOn(k, glow, true).tube(S, [f, r, 106.2], [[0, 1.8], [0.4, 1.7], [0.4, 0]], 'u', 14); }); g.add(h); return h; });
    return T => { heart.rotation.y = T * 0.12; rods.forEach((h, i) => { h.position.y = 0.038 + 0.038 * Math.sin(T * 0.5 + i * 1.7); }); };
  } };
};

// A cut crystal: six-sided prisms with pointed ends, [from, direction, length, thickness] in metres.
function siteCrystal(list) {
  const p = [], n = [], put = (...v) => { const e = v[1].clone().sub(v[0]), m = e.cross(v[2].clone().sub(v[0])).normalize(); for (const q of v) { p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); } };
  for (const [o, d, len, w] of list) { const D = V3(...d).normalize(), A = V3(D.y, D.z, -D.x).cross(D).normalize(), B = V3().crossVectors(D, A), O = V3(...o), at = (l, a, r) => O.clone().addScaledVector(D, l).addScaledVector(A, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, c = (i + 1) / 6 * 6.283, ra = w * (1 + 0.16 * Math.sin(i * 2.4)), rc = w * (1 + 0.16 * Math.sin((i + 1) % 6 * 2.4)), l0 = len * 0.17, l1 = len * 0.8, q = [at(l0, a, ra * 0.9), at(l0, c, rc * 0.9), at(l1, c, rc), at(l1, a, ra)]; put(q[0], q[1], q[2]); put(q[0], q[2], q[3]); put(q[3], q[2], at(len, 0.7, w * 0.16)); put(q[1], q[0], at(0, 2, w * 0.1)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}
const siteCrystalMat = c => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: c }, uT: SITE_T }, vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 uC; uniform float uT; varying vec3 vN, vV, vP; void main() { vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n; float f = 1.0 - max(dot(n, v), 0.0), t = dot(reflect(-v, n), normalize(vec3(0.3, 0.8, 0.5))); vec3 q = vP * 17.0 + refract(-v, n, 0.65) * 1.6;
    float cloud = 0.5 + 0.5 * sin(q.x * 0.55 + 1.9 * sin(q.y * 0.6 + 1.3 * sin(q.z * 0.7 + uT * 0.1))), crack = pow(1.0 - abs(sin(q.x * 0.8 + 2.1 * sin(q.y * 1.1) + 1.7 * sin(q.z * 0.9 + 2.0))), 14.0), side = 0.5 + 0.5 * sin(dot(vN, vec3(3.1, 5.3, 2.2)));
    vec3 deep = uC * vec3(0.3, 0.25, 0.55); gl_FragColor = vec4(mix(deep * 0.35, uC * 0.95, cloud * cloud * (0.35 + 0.65 * side)) + uC * f * f * 0.9 + (uC * 0.7 + 0.3) * crack * 0.45 + vec3(1.0, 0.9, 1.0) * pow(max(t, 0.0), 22.0) * 1.1, 1.0); }` });
// Asteroid: the refined crystal, held by claws in a miners' rig.
SITE_BUILD.asteroid = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [1, 0.2, 0.82], paint = [0.78, 0.46, 0.12]; siteSkid(b, M, C, glow);
  siteEnds(s => {
    paintOn(b, C.armor).slab(P, [[-52, 31], [52, 31], [52, 64], [38, 78], [-38, 78], [-52, 64]], s * 83, 36, { bevel: 1.8, round: 2.5 }); paintOn(b, C.plate).slab(P, [[-42, 37], [42, 37], [42, 60], [31, 71], [-31, 71], [-42, 60]], s * 101.7, 2.6, { bevel: 0.8, round: 2.5 });
    const T = (l, prof) => b.tube(S, [0, s * l, 72], s > 0 ? prof : prof.map(([d, r]) => [-d, r]).reverse(), 'r', 36);
    paintOn(b, paint); T(66, [[0, 0], [0, 26], [2, 29], [26, 29], [30, 25], [30, 0]]); paintOn(b, C.dark); T(74, [[0, 28.6], [0, 30.6], [5, 30.6], [5, 28.6]]); T(85, [[0, 28.6], [0, 30.6], [5, 30.6], [5, 28.6]]); paintOn(b, C.steel); T(56, [[0, 0], [0, 6], [4, 15], [10, 18], [10, 0]]); paintOn(b, glow, true); T(65.4, [[0, 25], [0, 26.4], [0.7, 26.4], [0.7, 25], [0, 25]]);
    siteRound(b, 3, 0.52, () => { paintOn(b, C.steel).slab(S, [[s * 67, 14], [s * 65, 25], [s * 52, 33], [s * 37, 29], [s * 27, 18.5], [s * 30, 17], [s * 40, 23], [s * 51, 25.5], [s * 58, 20], [s * 60, 13]], 0, 7, { axis: 'f', bevel: 0.7, round: 1.6 }); paintOn(b, C.dark).slab(S, [[s * 66, 19], [s * 64, 28], [s * 53, 35], [s * 47, 33.5], [s * 58, 26], [s * 61, 18]], 0, 10, { axis: 'f', bevel: 0.7, round: 1.4 }); }, 'r', 72);
    for (const f of [-1, 1]) {
      paintOn(b, C.plate).box(P, [f * 53, s * 82, 48.5], [3, 32, 27], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[69, 38], [95, 38], [69, 59], [95, 59]].map(([r, u]) => [s * r, u]), f * 54.4, f);
      paintOn(b, paint).tube(S, [f * 50, s * 62, 31], [[0, 0], [0, 6], [3, 6], [4, 3.6], [79, 3.6]], 'u', 16); paintOn(b, C.dark).box(S, [f * 50, s * 62, 109], [10, 10, 9], { bevel: 1.6 }); for (const u of [45, 78]) paintOn(b, C.dark).tube(S, [f * 50, s * 62, u], [[0, 3.6], [0, 5], [5, 5], [5, 3.6]], 'u', 16);
      for (let i = 0; i < 3; i++) paintOn(b, glow, true).box(S, [f * 52.6, s * (76 + i * 5), 66.4], [0.9, 2.6, 0.9], { bevel: 0.1, pitch: f * 45 });
    }
    paintOn(b, paint).tube(S, [-50, s * 62, 109], [[0, 3.4], [100, 3.4]], 'f', 16);
  });
  for (const f of [-1, 1]) { paintOn(b, paint).tube(S, [f * 50, -62, 109], [[0, 3.6], [124, 3.6]], 'r', 16); for (let i = -4; i <= 4; i++) paintOn(b, C.dark).tube(S, [f * 50, i * 11 - 2, 109], [[0, 3.7], [0, 4], [4, 4], [4, 3.7]], 'r', 16); }
  for (let i = -5; i <= 5; i++) paintOn(b, C.dark).box(S, [0, i * 10, 32], [88, 5, 1.6], { bevel: 0.4 });
  return { light: glow, at: 0.72, mounts: siteMounts(0.57, 1.055, 0.485, 0.53), letters: siteLetters(0.548, 0.485, 0.19), core: g => {
    const stone = new THREE.Mesh(siteCrystal([[[-0.5, 0, 0], [1, 0.03, 0.02], 1, 0.165], [[-0.24, 0.06, 0.04], [0.5, 0.8, 0.5], 0.33, 0.062], [[0.08, -0.08, 0.05], [0.45, -0.7, 0.6], 0.32, 0.056], [[0.2, 0.07, -0.06], [-0.35, 0.75, -0.6], 0.31, 0.052], [[-0.1, -0.05, -0.08], [-0.5, -0.4, -0.8], 0.33, 0.06], [[-0.02, 0.08, 0.05], [-0.3, 0.6, 0.8], 0.26, 0.04]]), siteCrystalMat(siteRGB(glow)));
    stone.castShadow = true; g.add(stone); g.position.y = 0.72; return T => { stone.rotation.x = T * 0.22; stone.position.y = 0.008 * Math.sin(T * 0.9); };
  } };
};

// Dreadnought: the targeting computer. A gimballed eye in a yoke, always sweeping, between two banks of armoured computers.
SITE_BUILD.dreadnought = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [1, 0.3, 0.06]; siteSkid(b, M, C, glow);
  siteEnds(s => {
    paintOn(b, C.armor).slab(P, [[-55, 31], [55, 31], [55, 74], [42, 103], [-42, 103], [-55, 74]], s * 83, 37, { bevel: 2, round: 2.5 }); paintOn(b, C.dark).slab(S, [[-57, 31], [57, 31], [57, 75], [43, 105], [-43, 105], [-57, 75]], s * 63, 4, { bevel: 0.8, round: 2.5 }); paintOn(b, C.plate).slab(P, [[-45, 37], [45, 37], [45, 71], [34, 97], [-34, 97], [-45, 71]], s * 101.9, 2.6, { bevel: 0.8, round: 2.5 });
    for (let i = -8; i <= 8; i++) paintOn(b, i % 2 ? C.steel : C.dark).box(S, [i * 4.6, s * 83, 107.5], [1.8, 32, 10], { bevel: 0.35 }); for (const r of [69, 97]) paintOn(b, C.dark).box(S, [0, s * r, 107], [80, 2.4, 6], { bevel: 0.5 });
    for (const f of [-1, 1]) {
      paintOn(b, C.plate).box(P, [f * 56, s * 83, 53], [3, 33, 34], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[69, 39], [97, 39], [69, 67], [97, 67]].map(([r, u]) => [s * r, u]), f * 57.4, f);
      // the display on the slope: a small range table with one line lit
      const tilt = f * -24.2; paintOn(b, C.dark).box(S, [f * 49.4, s * 83, 88], [2.4, 30, 23], { bevel: 0.6, pitch: -tilt }); for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) { const on = (i * 7 + k * 3) % 5 < 2; paintOn(b, glow.map(v => v * (on ? 0.9 : 0.12)), true).box(S, [f * (50.8 - (i - 2) * 1.75), s * (72.5 + k * 4.2), 88.6 + (i - 2) * 3.9], [0.4, 3.2, 1.4], { bevel: 0.05, pitch: -tilt }); }
    }
    paintOn(b, C.steel).slab(S, [[-16, 40], [16, 40], [12, 66], [13, 84], [7, 91], [-7, 91], [-13, 84], [-12, 66]], s * 41, 8, { bevel: 1.2, round: 3 }); paintOn(b, C.dark).tube(S, [0, s > 0 ? 45 : -55, 76], [[0, 11], [10, 11]], 'r', 28); paintOn(b, glow, true).box(S, [0, s * 45.2, 55], [3, 0.8, 16], { bevel: 0.2 });
  });
  paintOn(b, C.armor).tube(P, [0, 0, 31], [[0, 0], [0, 52], [5, 52], [9, 46], [9, 0]], 'u', 32); paintOn(b, glow, true).tube(S, [0, 0, 40], [[0, 40], [0.5, 39.8], [0.5, 38.2], [0, 38]], 'u', 48); siteRound(b, 12, 0.26, () => { paintOn(b, C.dark).box(S, [50, 0, 34], [5, 12, 4], { bevel: 0.7 }); });
  return { light: glow, at: 0.76, k: 0.6, mounts: siteMounts(0.60, 1.057, 0.53, 0.58), letters: siteLetters(0.578, 0.53), core: g => {
    const eye = new THREE.Group(), h = sitePart(M, k => {
      paintOn(k, C.plate).loft(P, [[-29.5, 0, 0, 1, 1], [-28, 0, 0, 9, 9], [-23, 0, 0, 18.5, 18.5], [-15, 0, 0, 25.4, 25.4], [-5, 0, 0, 29, 29], [5, 0, 0, 29, 29], [15, 0, 0, 25.4, 25.4], [23, 0, 0, 18.5, 18.5], [28, 0, 0, 9, 9], [29.5, 0, 0, 1, 1]], { axis: 'u', seg: 36, sub: 2 }); paintOn(k, C.dark).tube(S, [0, 0, -2.5], [[0, 28.6], [0, 30], [5, 30], [5, 28.6]], 'u', 48);
      for (const s of [-1, 1]) { const prof = [[15, 0], [15, 23], [30, 22], [32, 20], [34, 20], [35, 18.5], [35, 16], [30, 14.5], [30, 0]], L = (p, z = 0) => k.tube(S, [0, 0, 0], s > 0 ? p.map(([l, r]) => [l + z, r]) : p.map(([l, r]) => [-l - z, r]).reverse(), 'f', 36);
        paintOn(k, C.steel); L(prof); paintOn(k, C.dark); L([[24, 22], [24, 23.6], [28, 23.6], [28, 22]]); paintOn(k, glow, true); L([[33.6, 20.2], [33.6, 20.7], [34.2, 20.7], [34.2, 20.2]]); }
    }); eye.add(h);
    for (const s of [-1, 1]) { const iris = new THREE.Mesh(new THREE.SphereGeometry(0.135, 28, 12, 0, Math.PI * 2, 0, 0.75), coreMat(siteRGB(glow), new THREE.Color(1, 0.65, 0.25), 1)), lens = new THREE.Mesh(new THREE.SphereGeometry(0.235, 28, 10, 0, Math.PI * 2, 0, 0.74), M.glass); iris.rotation.x = lens.rotation.x = s * Math.PI / 2; iris.position.z = s * 0.21; lens.position.z = s * 0.17; lens.renderOrder = 3; eye.add(iris, lens); }
    g.add(eye); g.position.y = 0.76; return T => { eye.rotation.set(0.1 * Math.sin(T * 0.31), 0.62 * Math.sin(T * 0.23) + 0.16 * Math.sin(T * 0.71), 0, 'YXZ'); };
  } };
};

// Tether: the gravity lock. Two jaws hold a length of the elevator's cable; the field between them turns three free rings.
SITE_BUILD.tether = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [0.5, 0.78, 1]; siteSkid(b, M, C, glow);
  paintOn(b, C.steel).tube(S, [0, 0, 31], [[0, 0], [0, 33], [5, 33], [8, 27], [8, 20], [14, 18], [14, 0]], 'u', 36); paintOn(b, C.armor).tube(P, [0, 0, 101], [[0, 0], [0, 18], [3, 26], [10, 26], [12.5, 23], [12.5, 0]], 'u', 36); paintOn(b, C.dark).tube(S, [0, 0, 113.4], [[0, 14], [0.8, 13.4], [0.8, 0]], 'u', 24);
  for (let i = 0; i < 7; i++) { const a = i / 6 * 6.283, R = i < 6 ? 8 : 0; paintOn(b, i % 2 ? C.dark : [0.3, 0.31, 0.36]).tube(S, [Math.cos(a) * R, Math.sin(a) * R, 44], [[0, 4.1], [58, 4.1]], 'u', 12); }
  siteEnds(s => {
    paintOn(b, C.armor).slab(P, [[-54, 31], [54, 31], [54, 90], [40, 109], [-40, 109], [-54, 90]], s * 83, 37, { bevel: 2, round: 3.5 }); paintOn(b, C.plate).slab(P, [[-44, 37], [44, 37], [44, 87], [34, 102], [-34, 102], [-44, 87]], s * 101.9, 2.6, { bevel: 0.8, round: 3 }); paintOn(b, C.dark).slab(S, [[-56, 31], [56, 31], [56, 91], [41, 111], [-41, 111], [-56, 91]], s * 62.5, 4, { bevel: 0.8, round: 3.5 });
    for (const u of [52, 93]) {   // a jaw: a thick arm with a round mouth
      const mouth = Array.from({ length: 9 }, (_, i) => { const a = -1.45 + i / 8 * 2.9; return [Math.sin(a) * 15, s * Math.cos(a) * 15]; }); paintOn(b, C.plate).slab(P, [...mouth, [30, s * 2], [38, s * 14], [32, s * 46], [32, s * 62], [-32, s * 62], [-32, s * 46], [-38, s * 14], [-30, s * 2]], u, 11, { axis: 'u', bevel: 1.2, round: 1.5 });
      paintOn(b, C.dark).slab(S, [[-22, s * 26], [22, s * 26], [22, s * 58], [-22, s * 58]], u + 5.8, 1.6, { axis: 'u', bevel: 0.4, round: 3 }); for (const f of [-1, 1]) { paintOn(b, glow, true).box(S, [f * 37.6, s * 13, u], [1.4, 1, 5], { bevel: 0.15 }); paintOn(b, C.steel).tube(S, [f * 24, s * 19, u + 5.4], [[0, 3], [1, 3], [1.4, 2.4], [1.4, 0]], 'u', 6); }
    }
    for (const f of [-1, 1]) {
      paintOn(b, C.steel).tube(S, [f * 44, s > 0 ? 28 : -64, 52], [[0, 0], [0, 3], [36, 3]], 'r', 16); paintOn(b, C.dark).tube(S, [f * 44, s > 0 ? 46 : -64, 52], [[0, 0], [0, 5.6], [1, 6.4], [17, 6.4], [18, 5.6]], 'r', 20); paintOn(b, C.steel).box(S, [f * 41, s * 29, 52], [14, 6, 10], { bevel: 1.2 });
      paintOn(b, C.plate).box(P, [f * 55, s * 83, 55], [3, 33, 37], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[69, 40], [97, 40], [69, 70], [97, 70]].map(([r, u]) => [s * r, u]), f * 56.4, f); paintOn(b, C.dark).box(S, [f * 54.4, s * 83, 82], [2, 30, 9], { bevel: 0.5 }); for (let i = 0; i < 7; i++) paintOn(b, glow.map(v => v * (i < 5 ? 1 : 0.15)), true).box(S, [f * 55.5, s * (72.2 + i * 3.6), 82], [0.5, 2.2, 4.6], { bevel: 0.08 });
    }
    paintOn(b, C.dark).box(S, [0, s * 83, 110.6], [60, 22, 3.6], { bevel: 1 });
  });
  return { light: [0.32, 0.5, 0.75], at: 0.725, k: 0.8, mounts: siteMounts(0.59, 1.057, 0.55, 0.62), letters: siteLetters(0.568, 0.55), core: g => {
    const field = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.29, 36, 1, true), coreMat(new THREE.Color(0.25, 0.5, 1), new THREE.Color(0.7, 0.88, 1), 0.75)); g.add(field); g.position.y = 0.725;
    const rings = [18.5, 25, 31.5].map((r, i) => { const h = sitePart(M, k => { siteRound(k, 3, i, () => {}); for (let q = 0; q < 3; q++) { const a0 = q / 3 * 6.283 + 0.1, a1 = (q + 1) / 3 * 6.283 - 0.1; paintOn(k, i === 1 ? C.plate : C.steel).loft(S, [[-1.6, 0, 0, r, r], [-1.2, 0, 0, r + 1.8, r + 1.8], [1.2, 0, 0, r + 1.8, r + 1.8], [1.6, 0, 0, r, r]], { a0, a1, seg: 16, sub: 1 }); paintOn(k, glow, true).loft(S, [[-0.35, 0, 0, r + 2, r + 2], [0.35, 0, 0, r + 2, r + 2]], { a0: a0 + 0.3, a1: a1 - 0.3, seg: 12, sub: 1 }); } }); g.add(h); return h; });
    return T => { field.rotation.y = T * 0.3; rings.forEach((h, i) => { const w = T * [0.7, -0.45, 0.3][i], q = 0.2 + 0.05 * Math.sin(T * 0.4 + i * 2); h.rotation.set(Math.cos(w * 0.6 + i * 2) * q, w, Math.sin(w * 0.6 + i * 2) * q, 'XZY'); }); };
  } };
};

// Undercity: the district's power exchange. Three columns of plasma under a copper busbar, old, patched and still running.
SITE_BUILD.undercity = (b, M, C) => {
  const P = M.plate, S = M.metal, glow = [1, 0.14, 0.46], copper = [1.05, 0.5, 0.24], green = [0.3, 0.42, 0.4], cream = [0.85, 0.78, 0.66]; siteSkid(b, M, C, glow, green);
  paintOn(b, green).slab(P, [[-40, 31], [40, 31], [40, 58], [35, 63], [-35, 63], [-40, 58]], 0, 122, { bevel: 1.4, round: 2 });
  for (const f of [-1, 1]) { for (let i = -10; i <= 10; i++) paintOn(b, i % 2 ? C.steel : C.dark).box(S, [f * 46.5, i * 5.4, 46], [13, 1.8, 26], { bevel: 0.4 }); for (const u of [36, 56]) paintOn(b, C.dark).box(S, [f * 48, 0, u], [6, 116, 3], { bevel: 0.6 }); }
  for (const r of [-36, 0, 36]) {
    paintOn(b, C.dark).tube(S, [0, r, 62], [[0, 0], [0, 17], [3, 17], [4, 15.5], [7, 15.5], [7, 0]], 'u', 28); paintOn(b, copper).tube(S, [0, r, 69], [[0, 14.4], [0.8, 14.4], [0.8, 11.5], [2.6, 9], [2.6, 0]], 'u', 28); paintOn(b, C.dark).tube(S, [0, r, 95], [[0, 0], [0, 15.5], [3, 15.5], [4, 17], [7, 17], [7, 0]], 'u', 28); paintOn(b, copper).tube(S, [0, r, 92.4], [[0, 0], [0, 9], [1.8, 11.5], [1.8, 14.4], [2.6, 14.4]], 'u', 28);
    for (const f of [-1, 1]) for (const q of [-1, 1]) paintOn(b, C.steel).tube(S, [f * 12.5, r + q * 12.5, 65], [[0, 1.2], [34, 1.2]], 'u', 8);
  }
  paintOn(b, copper).box(S, [0, 0, 105], [12, 128, 5], { bevel: 0.8 }); for (const r of [-36, 0, 36]) paintOn(b, C.steel).tube(S, [0, r, 107], [[0, 0], [0, 6], [2, 6], [3, 4], [3, 0]], 'u', 6);
  siteEnds(s => {
    paintOn(b, green).slab(P, [[-53, 31], [53, 31], [53, 86], [47, 92], [-47, 92], [-53, 86]], s * 83, 37, { bevel: 1.6, round: 2 }); paintOn(b, C.dark).slab(S, [[-55, 31], [55, 31], [55, 87], [48, 94], [-48, 94], [-55, 87]], s * 63, 3.4, { bevel: 0.8, round: 2 }); paintOn(b, C.armor).slab(P, [[-44, 37], [44, 37], [44, 84], [-44, 84]], s * 101.8, 2.6, { bevel: 0.8, round: 3 });
    for (const f of [-28, 0, 28]) { const prof = [[0, 0], [0, 7]]; for (let i = 0; i < 4; i++) prof.push([1 + i * 3.6, 8.4 - i * 0.7], [2 + i * 3.6, 8.4 - i * 0.7], [2.8 + i * 3.6, 4.6]); prof.push([15.4, 4.6], [15.4, 0]); paintOn(b, cream).tube(S, [f, s * 83, 92], prof, 'u', 22); paintOn(b, copper).tube(S, [f, s * 83, 107], [[0, 0], [0, 3], [4, 3], [4.6, 2.4], [4.6, 0]], 'u', 14); }
    paintOn(b, copper).box(S, [0, s * 83, 109], [68, 3.4, 2.4], { bevel: 0.4 }); paintOn(b, copper).box(S, [0, s * 73, 106.5], [8, 22, 2.4], { bevel: 0.4 });
    for (const f of [-1, 1]) {
      paintOn(b, C.armor).box(P, [f * 54, s * 82, 53], [3, 33, 34], { bevel: 0.9 }); paintOn(b, C.steel); siteBolts(b, S, [[68, 39], [96, 39], [68, 67], [96, 67]].map(([r, u]) => [s * r, u]), f * 55.4, f);
      paintOn(b, C.dark).box(S, [f * 53.4, s * 82, 79.5], [2.4, 32, 11], { bevel: 0.6 }); for (const r of [73, 83]) { paintOn(b, cream).tube(S, [f > 0 ? 54.4 : -55.4, s * r, 79.5], [[0, 0], [0, 4], [1, 4], [1, 0]], 'f', 20); paintOn(b, C.dark).box(S, [f * 55.6, s * r + 0.8, 80.4], [0.4, 0.5, 4], { bevel: 0.05 }); } for (let i = 0; i < 3; i++) paintOn(b, i === 1 ? glow.map(v => v * 0.2) : glow, true).box(S, [f * 54.8, s * 93, 76.5 + i * 3], [0.6, 3.4, 1.4], { bevel: 0.1 });
      paintOn(b, C.dark).tube(S, [f * 30, s > 0 ? 60 : -66, 74], [[0, 3.4], [6, 3.4]], 'r', 14); paintOn(b, C.dark).tube(S, [f * 30, s * 58, 60], [[0, 3.4], [15, 3.4], [16.5, 2.4], [16.5, 0]], 'u', 14);
    }
  });
  return { light: glow, at: 0.82, k: 0.28, wide: 0.4, mounts: siteMounts(0.58, 1.056, 0.53, 0.6), letters: siteLetters(0.558, 0.53), core: g => {
    const mat = coreMat(siteRGB(glow), new THREE.Color(1, 0.55, 0.8), 1), glass = new THREE.CylinderGeometry(0.115, 0.115, 0.22, 28, 1, true), arcs = [], coil = off => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const t = i / 12, w = Math.sin(t * Math.PI) * 0.062, a = off + t * 8; return V3(Math.cos(a) * w, (t - 0.5) * 0.23, Math.sin(a) * w); })), 36, 0.0085, 6);
    for (const x of [-0.36, 0, 0.36]) { const h = new THREE.Group(); for (let i = 0; i < 3; i++) h.add(new THREE.Mesh(coil(i * 2.09 + x * 5), mat)); h.position.x = x; g.add(h); arcs.push(h); const q = new THREE.Mesh(glass, M.glass); q.position.x = x; q.renderOrder = 3; g.add(q); } g.position.y = 0.82;
    return T => { arcs.forEach((h, i) => { h.rotation.y = T * (1.1 + i * 0.23) * (i % 2 ? -1 : 1); const k = 1 + 0.12 * Math.sin(T * 1.7 + i * 2.1); h.scale.set(k, 1, k); }); };
  } };
};

// Foundry: the mind printer. An android's head on a turntable; the ring travels up and down and prints it, above the ring there is only a plan of light.
SITE_BUILD.foundry = (b, M, C) => {
  const P = M.clean, S = M.metal, glow = [1, 0.16, 0.7], white = [0.98, 1, 1.06]; siteSkid(b, M, C, glow, white);
  siteEnds(s => {
    paintOn(b, white).slab(P, [[-54, 31], [54, 31], [54, 80], [30, 108], [-30, 108], [-54, 80]], s * 83, 37, { bevel: 2.4, round: 12 }); paintOn(b, C.dark).slab(S, [[-55.5, 31], [55.5, 31], [55.5, 81], [31, 110], [-31, 110], [-55.5, 81]], s * 63, 3, { bevel: 0.8, round: 12 }); paintOn(b, white).slab(P, [[-44, 37], [44, 37], [44, 77], [25, 100], [-25, 100], [-44, 77]], s * 101.9, 2.6, { bevel: 0.9, round: 9 }); paintOn(b, glow, true).slab(S, [[-54.6, 31], [54.6, 31], [54.6, 80.4], [30.4, 109], [-30.4, 109], [-54.6, 80.4]], s * 65.2, 0.8, { bevel: 0.1, round: 12 });
    for (const f of [-1, 1]) {
      paintOn(b, white).box(P, [f * 55, s * 83, 53], [3, 33, 34], { bevel: 1.2 }); paintOn(b, C.steel); siteBolts(b, S, [[70, 40], [96, 40], [70, 66], [96, 66]].map(([r, u]) => [s * r, u]), f * 56.4, f); paintOn(b, C.dark).box(S, [f * 53.6, s * 83, 74.5], [2, 26, 4], { bevel: 0.6 }); for (let i = 0; i < 6; i++) paintOn(b, glow.map(v => v * (i < 4 ? 1 : 0.15)), true).box(S, [f * 54.7, s * (74 + i * 3.6), 74.5], [0.5, 2.4, 1.2], { bevel: 0.08 });
    }
    // arms that carry the ring's rails
    paintOn(b, C.steel).tube(S, [0, s * 42, 31], [[0, 0], [0, 6], [4, 6], [5, 2.4], [70, 2.4]], 'u', 16); paintOn(b, C.dark).box(S, [0, s * 54, 45], [18, 18, 8], { bevel: 1.4 }); paintOn(b, C.dark).box(S, [0, s * 54, 96], [18, 18, 8], { bevel: 1.4 });
  });
  paintOn(b, white).tube(P, [0, 0, 101], [[0, 0], [0, 32], [2, 38], [9, 40], [12.5, 36], [12.5, 0]], 'u', 44); paintOn(b, glow, true).tube(S, [0, 0, 100.4], [[0, 27], [0, 29], [0.7, 29], [0.7, 27], [0, 27]], 'u', 48); paintOn(b, C.dark).tube(S, [0, 0, 113.4], [[0, 26], [1, 25.4], [1, 0]], 'u', 36);
  paintOn(b, white).tube(P, [0, 0, 31], [[0, 0], [0, 46], [4, 46], [7, 42], [7, 0]], 'u', 44); paintOn(b, C.steel).tube(S, [0, 0, 38], [[0, 24], [2, 24], [3, 22], [3, 0]], 'u', 36); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; paintOn(b, i % 6 ? C.dark : glow, i % 6 === 0).box(S, [Math.cos(a) * 28, Math.sin(a) * 28, 38.3], [2, 2, 0.9], { bevel: 0.2 }); }
  return { light: glow, at: 0.72, k: 0.22, ink: true, mounts: siteMounts(0.59, 1.058, 0.53, 0.6), letters: siteLetters(0.568, 0.53), core: g => {
    const CUT = { value: 0.7 }, face = k => { paintOn(k, [0.95, 0.97, 1.05]).loft(P, [[41, 0, 0, 9, 9], [43, 0, 0, 6, 6], [51, 0, 0, 5.4, 5.4], [55, 1.5, 0, 7.5, 6.6], [60, 3, 0, 10.5, 8.2], [66, 2.2, 0, 11.6, 9.4], [73, 1.2, 0, 12.4, 10.2], [80, 0, 0, 12.4, 10], [86, -1, 0, 10, 8.2], [90, -1.5, 0, 6, 5], [92, -1.6, 0, 0.6, 0.6]], { seg: 32, sub: 3, pow: 2.3 });
      paintOn(k, C.dark).loft(S, [[67, 4.2, 0, 10, 8.4], [69, 4, 0, 10.8, 9], [75, 3.4, 0, 10.8, 9.2], [77, 3, 0, 10, 8.6]], { seg: 24, sub: 2, a0: -1.15, a1: 1.15, pow: 2.3 }); for (const s of [-1, 1]) { paintOn(k, C.steel).tube(S, [-1, s > 0 ? 9.2 : -11.6, 71], s > 0 ? [[0, 4.4], [1.8, 4.4], [2.4, 3.8], [2.4, 0]] : [[0, 0], [0, 3.8], [0.6, 4.4], [2.4, 4.4]], 'r', 20); paintOn(k, C.dark).box(S, [9, s * 5.4, 60], [7, 0.8, 7], { bevel: 0.2, pitch: 14 }); } };
    const head = sitePart(M, face), mat = M.ring.clone(), was = M.ring.onBeforeCompile, key = M.ring.customProgramCacheKey(); mat.onBeforeCompile = (sh, r) => { was.call(mat, sh, r); sh.uniforms.uCut = CUT; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCut;').replace('#include <opaque_fragment>', 'if (vOP.y > uCut) discard; outgoingLight += vec3(1.0, 0.3, 0.8) * smoothstep(0.022, 0.0, uCut - vOP.y) * 1.6;\n#include <opaque_fragment>'); }; mat.customProgramCacheKey = () => key + 'cut';
    const plan = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCut: CUT, uC: { value: siteRGB(glow) } }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uCut; uniform vec3 uC; varying vec3 vP; float ln(float v) { float d = abs(fract(v) - 0.5), w = fwidth(v); return 1.0 - smoothstep(0.06 + w * 0.5, 0.06 + w * 1.6, 0.5 - d); } void main() { if (vP.y < uCut) discard; float k = max(ln(vP.y * 55.0), ln(atan(vP.x, vP.z) * 3.82)); gl_FragColor = vec4(uC * 1.3 + 0.12, 0.1 + 0.62 * k); }' });
    const ghost = new THREE.Group(); for (const m of [...head.children]) { m.material = mat; const q = new THREE.Mesh(m.geometry, plan); q.renderOrder = 2; ghost.add(q); }
    const ring = sitePart(M, k => { paintOn(k, white).tube(P, [0, 0, -2.5], [[0, 26], [0, 30], [1, 31], [4, 31], [5, 30], [5, 26], [0, 26]], 'u', 48); paintOn(k, glow, true).tube(S, [0, 0, -0.4], [[0, 25.4], [0, 26.2], [0.8, 26.2], [0.8, 25.4], [0, 25.4]], 'u', 48); for (const s of [-1, 1]) { paintOn(k, C.dark).box(S, [0, s * 36, 0], [7, 12, 4], { bevel: 0.7 }); paintOn(k, C.steel).box(S, [0, s * 42, 0], [9, 8, 8], { bevel: 1 }); } for (const [f, r] of [[1, 0], [-1, 0]]) paintOn(k, C.dark).box(S, [f * 25, 0, 0], [6, 5, 3.4], { bevel: 0.6 }); });
    const turn = new THREE.Group(); turn.add(head, ghost); for (const q of [head, ghost]) { q.scale.set(1.4, 1.22, 1.4); q.position.y = -0.125; } g.add(turn, ring); return T => { const y = 0.76 + 0.17 * Math.sin(T * 0.35); CUT.value = (y + 0.125) / 1.22; ring.position.y = y; turn.rotation.y = 0.5 * Math.sin(T * 0.21) + (T * 0.1); };
  } };
};

// ---------------------------------------------------------------- what stops a shot or a look: the machine as you see it, not its whole box (see `b.parts` in 01_core.js)
// In cm: B = box [right, right, forward, forward, up, up], U / R / F = round pieces upright, along the machine, front to back [radius, centre, centre, from, to], O = ball, E = both ends from a side view.
const SITE_SOLID = (() => {
  const box = (r0, r1, f0, f1, u0, u1) => [[1, 0, 0, r1], [-1, 0, 0, -r0], [0, 0, -1, f1], [0, 0, 1, -f0], [0, 1, 0, u1], [0, -1, 0, -u0]], both = fn => [-1, 1].map(fn), side = (r0, r1, f0, f1, u0, u1) => both(s => s > 0 ? box(r0, r1, f0, f1, u0, u1) : box(-r1, -r0, f0, f1, u0, u1));
  const ring = fn => Array.from({ length: 12 }, (_, i) => fn(Math.cos((i + 0.5) / 12 * 6.2832), Math.sin((i + 0.5) / 12 * 6.2832))), U = (q, r, f, a, b) => [...ring((c, s) => [c, 0, s, q + c * r - s * f]), [0, 1, 0, b], [0, -1, 0, -a]], R = (q, f, u, a, b) => [...ring((c, s) => [0, c, s, q + c * u - s * f]), [1, 0, 0, b], [-1, 0, 0, -a]], F = (q, r, u, a, b) => [...ring((c, s) => [c, s, 0, q + c * r + s * u]), [0, 0, -1, b], [0, 0, 1, -a]];
  const O = (q, u) => { const L = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) { const l = Math.hypot(x, y, z); L.push([x / l, y / l, z / l, q + y / l * u]); } return L; };
  // ends: half depth, height of the shoulder, half depth and height of the top
  const E = (r0, r1, w, s, t, h) => { const l = Math.hypot(h - s, w - t), n = [(w - t) / l, (h - s) / l]; return side(r0, r1, -w, w, 31, h).map(P => [...P, [0, n[0], -n[1], n[0] * s + n[1] * w], [0, n[0], n[1], n[0] * s + n[1] * w]]); }, skid = box(-103, 103, -60, 60, 0, 31.5);
  return {
    skydock: [skid, ...E(60, 103, 57, 78, 36, 109), R(40, 0, 68, -62, 62), box(-62, 62, -11, 11, 104, 113), ...both(s => R(3, s * 45, 95, -64, 64)), ...both(s => R(3, s * 49, 42, -64, 64)), ...side(68, 92, -10, 10, 108, 115)],
    spire: [skid, ...E(60, 103, 55, 104, 46, 114), box(-61, 61, -52, 52, 31, 114)],
    zenith: [skid, ...E(60, 103, 52, 70, 43, 81), ...both(s => F(17.5, s * 83, 95, -45, 45)), U(52, 0, 0, 31, 96), U(38, 0, 0, 96, 100), ...both(s => R(4.5, s * 15, 90, -70, 70))],
    asteroid: [skid, ...E(65, 103, 53, 64, 38, 78), ...both(s => s > 0 ? R(28.5, 0, 72, 65, 96) : R(28.5, 0, 72, -96, -65)), ...both(s => s > 0 ? R(13, 0, 72, 56, 66) : R(13, 0, 72, -66, -56)), R(15, 0, 72, -48, 48), ...both(s => side(58.4, 65.6, s * 50 - 3.6, s * 50 + 3.6, 31, 113)).flat(), ...both(s => box(-62, 62, s * 50 - 3.6, s * 50 + 3.6, 105.4, 112.6)), ...side(58.5, 65.5, -50, 50, 105.4, 112.6), ...side(34, 58, -5, 5, 95, 104)],
    dreadnought: [skid, ...E(61, 103, 57, 75, 43, 105), ...side(66, 100, -39, 39, 103, 112.5), ...side(36, 62, -13, 13, 40, 90), O(31, 76), U(52, 0, 0, 31, 40)],
    tether: [skid, ...E(60, 103, 57, 91, 41, 112), box(-64, 64, -34, 34, 46, 59), box(-64, 64, -34, 34, 87, 100), U(14, 0, 0, 31, 101), U(26, 0, 0, 101, 114), U(33, 0, 0, 31, 38), ...both(s => side(27, 64, s * 44 - 7, s * 44 + 7, 46, 59)).flat()],
    undercity: [skid, ...E(61, 103, 55, 87, 48, 94), box(-62, 62, -53, 53, 33, 59), box(-61, 61, -38, 38, 31, 63), ...[-36, 0, 36].map(r => U(16.5, r, 0, 62, 102)), box(-64, 64, -6, 6, 102, 109), ...both(s => [-28, 0, 28].map(f => U(7.5, s * 83, f, 94, 112))).flat()],
    foundry: [skid, ...E(61, 103, 56, 81, 31, 110), U(46, 0, 0, 31, 40), U(16, 0, 0, 40, 101), U(40, 0, 0, 101, 114), ...side(39, 45, -3, 3, 31, 101), ...both(s => side(45, 63, -9, 9, 41 + (s > 0 ? 51 : 0), 49 + (s > 0 ? 51 : 0))).flat()],
  };
})();
// The same pieces as planes in the world, for a machine standing at `at`, turned by quarter turns.
function solidOf(id, at, turn, wreck = false) {
  const c = Math.cos(turn * Math.PI / 2), s = Math.sin(turn * Math.PI / 2), put = P => { const Q = P.map(([x, y, z, d]) => { const X = c * x + s * z, Z = -s * x + c * z; return [X, y, Z, d / 100 + X * at.x + y * at.y + Z * at.z]; }); if (P.in) Q.in = P.in.map(put); return Q; };
  return (wreck ? wreckSolid(id) : SITE_SOLID[id] || SITE_SOLID.skydock).map(put);
}
// A wreck is measured: cubes of about 7.5 cm wherever there is torn metal, each shrunk to the metal in it, so there is air under and beside a piece that sticks out.
const WRECK_SOLID = {};
function wreckSolid(id) {
  if (WRECK_SOLID[id]) return WRECK_SOLID[id]; const nx = 28, nz = 16, ny = 16, k = 5, C = new Map(), p = siteParts(id).wreck.attributes.position, a = V3(), b = V3(), c = V3(), out = [];
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const n = 1 + Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.02);
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const w = n - u - v, x = ((a.x * u + b.x * v + c.x * w) / n + 1.05) / 2.1 * nx, z = ((a.z * u + b.z * v + c.z * w) / n + 0.625) / 1.25 * nz, y = (a.y * u + b.y * v + c.y * w) / n / 1.2 * ny; if (x < 0 || z < 0 || y < 0 || x >= nx || z >= nz || y >= ny) continue;
      const j = (Math.floor(y) * nz + Math.floor(z)) * nx + Math.floor(x); let e = C.get(j); if (!e) C.set(j, e = { s: new Set(), b: [9e9, -9e9, 9e9, -9e9, 9e9, -9e9] }); e.s.add((Math.floor(y % 1 * k) * k + Math.floor(z % 1 * k)) * k + Math.floor(x % 1 * k)); const B = e.b; B[0] = Math.min(B[0], x); B[1] = Math.max(B[1], x); B[2] = Math.min(B[2], y); B[3] = Math.max(B[3], y); B[4] = Math.min(B[4], z); B[5] = Math.max(B[5], z); } }
  // The base is one box; the pieces above it are sorted into groups of 4 x 4 x 4 cubes, so a shot that misses a group skips all of it.
  const f = 125 / nz, g = 210 / nx, h = 120 / ny, box = B => [[1, 0, 0, B[1]], [-1, 0, 0, -B[0]], [0, 1, 0, B[3]], [0, -1, 0, -B[2]], [0, 0, 1, B[5]], [0, 0, -1, -B[4]]], base = 24, G = new Map(); out.push(box([-103, 103, 0, base, -60, 60]));
  for (const [j, { s, b }] of C) { if (s.size < 13 || b[3] * h <= base) continue; const B = [b[0] * g - 105, b[1] * g - 105, b[2] * h, b[3] * h, b[4] * f - 62.5, b[5] * f - 62.5], x = j % nx, z = Math.floor(j / nx) % nz, y = Math.floor(j / nx / nz), q = [x >> 2, y >> 2, z >> 2].join(); let e = G.get(q); if (!e) G.set(q, e = { b: B.slice(), in: [] }); e.in.push(box(B)); for (let i = 0; i < 6; i++) e.b[i] = i & 1 ? Math.max(e.b[i], B[i]) : Math.min(e.b[i], B[i]); }
  for (const e of G.values()) { const P = box(e.b); P.in = e.in; out.push(P); }
  return (WRECK_SOLID[id] = out);
}

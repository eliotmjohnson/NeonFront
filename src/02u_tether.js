// =====================================================================  Tether: looks (layout: 00m_tether.js)
LOOKS.tether = { ...LOOKS.city, at: [0, 5, 27], fog: 0.0036, deck: [1, 0.55], sun: [0xff9b7d, 5] };
PALETTE.tether = { wall: 0x5a5f82, tower: 0x474c6c, plat: 0x646c90, cover: 0x5c6280, tether0: 0x5a49a0, tether1: 0x2a7f94, tether2: 0xa03a6c, tether3: 0xa9aec6, tether4: 0x3c56a0 };
for (let i = 0; i < 5; i++) PAINT['tether' + i] = { value: new THREE.Color() };
GLOSS.tether = 0.7; GRADES.tether = { ...GRADES.skydock }; CORNERS.tether = { H: [1.5, 4], P: [0.6, 1], '#': [1.2, 1], end: [1.4, 4] };

// Concrete and steel laid over with the scans, container paint in five colours, and the few glowing things.
function tetherMat() {
  return tetherMat.m ||= (() => {
    const own = (color, metalness, roughness, scan) => giLit(worn(new THREE.MeshStandardMaterial({ color, metalness, roughness }), { scan }), { world: true }), still = (color, metalness, roughness) => giLit(new THREE.MeshStandardMaterial({ color, metalness, roughness, normalMap: MODEL_MAPS.s_steel_n, normalScale: new THREE.Vector2(0.4, 0.4) }), { off: 0.2 });
    return { con: layer(own(0x6c6b84, 0, 0.82, 'floor'), -4), plate: layer(own(0x4d5376, 0.55, 0.5, 'steel'), -1), pale: layer(own(0x8a8da8, 0.6, 0.42, 'steel'), 5.3), dark: layer(own(0x23242f, 0.5, 0.55, 'steel'), 2.1), warn: layer(own(0xb0641e, 0.3, 0.55, 'steel'), -4),
      box: [0, 1, 2, 3, 4].map(i => giLit(worn(new THREE.MeshStandardMaterial({ ...SURF.cover, metalness: 1, roughness: 1 }), { paint: 'tether' + i }), { world: true })),
      far: own(0x555b80, 0.5, 0.52, 'steel'), farDark: own(0x2a2b38, 0.5, 0.58, 'steel'), farPale: own(0x8f92ac, 0.65, 0.42, 'steel'), farWarn: own(0xb5641c, 0.3, 0.55, 'steel'), car: still(0x4a4f6c, 0.6, 0.45), carPale: still(0x8d90a8, 0.7, 0.4), coil: still(0x34343f, 0.35, 0.6), rope: still(0x565a70, 0.7, 0.45),
      cyan: neonMat(NEON.cyan, 3.2), violet: neonMat(NEON.violet, 4), pink: neonMat(NEON.red, 2.6), amber: neonMat(NEON.orange, 3), lamp: neonMat(new THREE.Color(0.86, 0.84, 1), 4.2), office: neonMat(new THREE.Color(1, 0.62, 0.42), 1.5), officeB: neonMat(new THREE.Color(0.35, 0.75, 1), 1.2) };
  })();
}
// Shapes of any kind gathered into one mesh per material. out: out of reach (looks only).
class TetherBin {
  constructor() { this.b = new Map(); }
  add(mat, geo, m4) { const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m4); let l = this.b.get(mat); if (!l) this.b.set(mat, l = []); l.push(g); return this; }
  bar(mat, a, b, r, seg = 8, r2 = r) { const A = V3(...a), d = V3(...b).sub(A), l = d.length(); return this.add(mat, new THREE.CylinderGeometry(r2, r, l, seg, 1), new THREE.Matrix4().compose(A.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.divideScalar(l)), V3(1, 1, 1))); }
  // A box between two points, w wide (level) and h high across.
  beam(mat, a, b, w, h = w) { const A = V3(...a), d = V3(...b).sub(A), l = d.length(), m = new THREE.Matrix4().lookAt(V3(), d, Math.abs(d.y) > l * 0.95 ? V3(1, 0, 0) : V3(0, 1, 0)).setPosition(A.addScaledVector(d, 0.5)); return this.add(mat, unitBox, m.multiply(new THREE.Matrix4().makeScale(w, h, l))); }
  box(mat, x, y, z, sx, sy, sz, turn = 0) { return this.add(mat, unitBox, new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, sy, sz))); }
  turned(mat, pts, x, y, z, seg = 32, tilt = null) { if (pts[0][1] > pts[pts.length - 1][1]) pts = pts.slice().reverse(); const m = new THREE.Matrix4(); if (tilt) m.makeRotationFromEuler(new THREE.Euler(...tilt)); return this.add(mat, new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), seg), m.setPosition(x, y, z)); }
  // A lattice girder: four chords and zigzag braces.
  lattice(mat, a, b, w, r = 0.09, step = w) {
    const A = V3(...a), d = V3(...b).sub(A), l = d.length(); d.divideScalar(l); const s = V3().crossVectors(d, Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize(), u = V3().crossVectors(s, d), at = (t, i, j) => A.clone().addScaledVector(d, t).addScaledVector(s, i * w / 2).addScaledVector(u, j * w / 2).toArray(), n = Math.max(1, Math.round(l / step)), Q = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const [i, j] of Q) this.bar(mat, at(0, i, j), at(l, i, j), r, 6);
    for (let k = 0; k < n; k++) for (let q = 0; q < 4; q++) { const [p, o] = [Q[q], Q[(q + 1) % 4]], f = k % 2; this.bar(mat, at(k * l / n, ...(f ? p : o)), at((k + 1) * l / n, ...(f ? o : p)), r * 0.6, 4); } return this;
  }
  meshes(shadow = false) {
    return [...this.b].map(([mat, list]) => { const n = list.reduce((a, g) => a + g.attributes.position.count, 0), G = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const v = new Float32Array(n * s); let o = 0; for (const g of list) { v.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } G.setAttribute(k, new THREE.BufferAttribute(v, s)); }
      const m = new THREE.Mesh(G, mat); m.userData.model = 'base'; m.userData.roof = true; if (mat.isMeshStandardMaterial) { m.receiveShadow = true; m.castShadow = shadow; } return m; });
  }
}
// The four sides of a level box: fn(corner, right, normal, length, side).
function boxSides(x0, z0, x1, z1, y, fn) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; DIRS4.forEach(([dx, dy], i) => { const r = [dy, 0, -dx], hn = dx ? (x1 - x0) / 2 : (z1 - z0) / 2, hl = dx ? (z1 - z0) / 2 : (x1 - x0) / 2; fn([cx + dx * hn - r[0] * hl, y, cz + dy * hn - r[2] * hl], r, [dx, 0, dy], hl * 2, i); }); }

// ---- walls: poured concrete below, steel above, a belt between; h: 5 or up to the roof
function anchorWall(K, X, A, B, h, L, R, q) {
  const m = tetherMat(), C = m.con, S = m.plate, D = m.dark, T = m.pale, i = MODEL.in, len = B - A; if (len < 0.05) return;
  const n = Math.max(1, Math.round(len / 1.5)), w = len / n;
  K.flat(D, A - 0.02, B + 0.02, 0, h, -i).box(D, A, B, 0, 0.2, -i, 0.04, 0.02);
  for (let k = 0; k < n; k++) { const a = A + k * w + (k ? 0.008 : 0), b = A + (k + 1) * w - (k < n - 1 ? 0.008 : 0);
    K.box(C, a, b, 0.215, 2.5, -i, 0, 0.02); if (b - a > 0.8) for (const u of [a + 0.28, b - 0.28]) for (const v of [0.7, 1.95]) { const s = 0.035; K.put(D, [[u - s, v - s * 0.6, 0.002], [u, v - s * 1.2, 0.002], [u + s, v - s * 0.6, 0.002], [u + s, v + s * 0.6, 0.002], [u, v + s * 1.2, 0.002], [u - s, v + s * 0.6, 0.002]], [0, 0, 1]); } }
  // The belt: a channel with a cable tray, or a plain beam.
  K.box(S, A, B, 2.52, 2.62, -i, 0.045, 0.015).box(S, A, B, 2.84, 2.94, -i, 0.045, 0.015).flat(D, A, B, 2.62, 2.84, -0.03).pipe(T, 'u', A, B, 2.68, -0.006, 0.026, 6).pipe(D, 'u', A, B, 2.755, -0.006, 0.034, 6);
  for (let k = 0; k < n; k++) { const u = A + (k + 0.5) * w; K.box(T, u - 0.03, u + 0.03, 2.6, 2.86, -i, 0.04, 0.006); }
  const v0 = 2.96, v1 = 4.29;
  if (len < 1.2 || q < 0.45) for (let k = 0; k < n; k++) { const a = A + k * w + 0.01, b = A + (k + 1) * w - 0.01; K.box(S, a, b, v0, v1, -i, 0.004, 0.014); for (const u of [a + 0.07, b - 0.07]) for (const v of [v0 + 0.08, v1 - 0.08]) X.bolt(T, u, v, 0.004); }
  else if (q < 0.75) K.sheet(S, A + 0.02, B - 0.02, v0, v1, -i + 0.022, 0.004, 0.3);
  else { const c = (A + B) / 2; K.box(S, A, c - 0.62, v0, v1, -i, 0.004, 0.014).box(S, c + 0.62, B, v0, v1, -i, 0.004, 0.014).frame(D, c - 0.6, c + 0.6, v0, v1, 0.07, -i, 0.03).louvre(S, c - 0.52, c + 0.52, v0 + 0.08, v1 - 0.08, -i, 0.006, 8); }
  K.box(S, A, B, 4.29, 4.33, -i, 0.03, 0.01).flat(D, A, B, 4.33, 4.47, 0).box(S, A, B, 4.47, 4.51, -i, 0.03, 0.01);
  if (h > 5.2) K.box(S, A, B, 4.53, h - 0.12, -i, 0.004, 0.014); else K.box(C, A, B, 4.53, h - 0.14, -i, 0, 0.02); K.box(D, A, B, h - 0.12, h, -i, 0.045, 0.02);
  for (const [on, a, b] of [[L, A, A + 0.26], [R, B - 0.26, B]]) if (on && len > 1) { K.box(S, a, b, 0.2, h - 0.12, -i, 0.036, 0.02); for (const v of [0.5, 1.4, 2.3, 3.3, 4]) X.bolt(T, (a + b) / 2, v, 0.036, 0.022); }
}
// The low parapet: a concrete bulwark with a steel cap and a line of light under it.
function parapet(K, X, A, B, L, south) {
  const m = tetherMat(), i = MODEL.in, h = 1.15; if (B - A < 0.05) return; const n = Math.max(1, Math.round((B - A) / 1.5)), w = (B - A) / n;
  K.flat(m.dark, A - 0.02, B + 0.02, 0, h, -i).box(m.dark, A, B, 0, 0.14, -i, 0.04, 0.02); for (let k = 0; k < n; k++) K.box(m.con, A + k * w + 0.008, A + (k + 1) * w - 0.008, 0.155, 0.86, -i, 0, 0.02);
  K.flat(m.dark, A, B, 0.875, 0.985, -0.02).box(m.plate, A, B, 0.99, h - 0.004, -i, 0.045, 0.02).box(L, A + 0.12, B - 0.12, 0.915, 0.945, -0.02, 0.004, 0);
  const { o, r, n: N } = K, at = u => V3(o[0] + r[0] * u + N[0] * 0.03, o[1] + 0.93, o[2] + r[2] * u + N[2] * 0.03); emitLight(at(A), at(B), V3(...N), south ? NEON.cyan : NEON.red, 0.05, SHINE.strip, 8);
}
// ---- cargo containers: 3 m wide, 2.5 m high, as long as the stack; one or two high, every one in its own colour
function containers(K, X, M, marks) {
  const m = tetherMat(), D = m.dark, i = 0.045, done = new Set();
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const t = tetherPart(x, y); if (t.kind !== 'cargo' || done.has(t)) continue; done.add(t);
    const [a, b, c, d] = t.box, p = M.toWorld(a, b), q = M.toWorld(c, d), x0 = p.x - 1.5, z0 = p.z - 1.5, x1 = q.x + 1.5, z1 = q.z + 1.5, long = c > a ? 1 : 0;
    for (let k = 0; k < t.tiers; k++) { const seed = Math.floor(cellRnd(a, b, 20 + k) * 5), W = m.box[seed], v = k * 2.5, plain = f => { K.vMap = [0.64 - v * 0.068, 0.068]; f(); K.vMap = null; };
      boxSides(x0, z0, x1, z1, p.y, (o, r, n, l, s) => { K.at(o, r, n, 3, 2.5); X.at(o, r, n, 3, 2.5); const end = (s < 2) === !!long && d - b + c - a > 0;
        plain(() => { K.flat(W, 0, l, v, v + 2.5, -i).box(W, 0, l, v + 0.015, v + 0.17, -i, 0, 0.012).box(W, 0, l, v + 2.36, v + 2.485, -i, 0, 0.012).box(W, 0, 0.15, v + 0.17, v + 2.36, -i, 0, 0.012).box(W, l - 0.15, l, v + 0.17, v + 2.36, -i, 0, 0.012); });
        for (const u of [0, l - 0.18]) for (const w of [v + 0.01, v + 2.37]) K.box(D, u, u + 0.18, w, w + 0.12, -i, 0.022, 0.01);
        if (end && cellRnd(a + s, b, 30 + k) < 0.6) {   // doors
          const h = l / 2; plain(() => K.box(W, 0.17, h - 0.008, v + 0.19, v + 2.34, -i, -0.008, 0.012).box(W, h + 0.008, l - 0.17, v + 0.19, v + 2.34, -i, -0.008, 0.012));
          for (const e of [-1, 1]) for (const g of [0.32, 0.86]) { const u = h + e * g; K.pipe(m.pale, 'v', v + 0.2, v + 2.33, u, 0.006, 0.02, 6); for (const w of [0.3, 1.2, 2.1]) K.box(D, u - 0.045, u + 0.045, v + w, v + w + 0.07, -0.01, 0.03, 0.005); K.box(m.pale, u - 0.03, u + 0.2, v + 1.05, v + 1.09, 0.004, 0.034, 0.004); }
          marks.push([o, r, n, h + 0.5, v + 1.72, 0.62, seed, 0.001]);
        } else { plain(() => K.sheet(W, 0.15, l - 0.15, v + 0.17, v + 2.36, -i + 0.008, -0.006, 0.27)); marks.push([o, r, n, l > 4 ? l - 1.5 : l / 2, v + 1.8, 0.95, seed + k + s, 0.001]); } });
      if (k === t.tiers - 1) { const h = v + 2.485; K.at([x0, p.y, z0], [1, 0, 0], [0, 0, 1], 3, 3); K.vMap = [0.64, 0.068]; K.put(W, [[0, h, 0], [x1 - x0, h, 0], [x1 - x0, h, z1 - z0], [0, h, z1 - z0]], [0, 1, 0]); K.vMap = null;
        const L = long ? x1 - x0 : z1 - z0; for (let u = 0.4; u < L - 0.3; u += 0.55) { const P = long ? [[u, 0.25], [u + 0.2, 0.25], [u + 0.2, z1 - z0 - 0.25], [u, z1 - z0 - 0.25]] : [[0.25, u], [x1 - x0 - 0.25, u], [x1 - x0 - 0.25, u + 0.2], [0.25, u + 0.2]]; K.put(W, P.map(e => [e[0], h + 0.012, e[1]]), [0, 1, 0]); } } } }
}
// Stencilled numbers and signs on the containers, all in one picture.
function markMat() {
  return markMat.m ||= giLit(new THREE.MeshStandardMaterial({ map: canvasTex(1024, (g, s) => {
    g.clearRect(0, 0, s, s); g.textBaseline = 'middle'; const F = '"Helvetica Neue", Arial, sans-serif', T = [['ORBITAL', 'TTHU 3000 19 · 45G1'], ['ZENITH', 'ZNTU 8841 07 · 45R1'], ['MERIDIAN', 'MRDU 5520 64 · 42G1'], ['KESTREL', 'KSLU 1127 30 · 45G1'], ['HALCYON', 'HLCU 7093 82 · 42P1'], ['ANCHOR', 'ANCU 0004 11 · 45G1'], ['LIFT ONLY', 'MAX GROSS 32 500 KG'], ['TITHONUS', 'TTNU 6618 25 · 45R1']];
    T.forEach(([a, b], k) => { const x = (k % 2) * 512 + 20, y = Math.floor(k / 2) * 256; g.fillStyle = 'rgba(226,228,240,.86)'; g.font = `700 88px ${F}`; g.fillText(a, x, y + 90, 470); g.font = `500 32px ${F}`; g.fillText(b, x + 2, y + 170, 470); g.fillRect(x + 2, y + 208, 300, 6); });
    g.globalCompositeOperation = 'destination-out'; const r = seeded(12); for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.7})`; g.fillRect(r() * s, r() * s, 1 + r() * 9, 1 + r() * 3); }
  }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, metalness: 0, roughness: 0.7 }), { off: 0.2 });
}
function markMesh(marks) {
  const P = [], N = [], U = []; for (const [o, r, n, u, v, w, k, d] of marks) { const h = w / 2, X = [[-w, -h], [w, -h], [w, h], [-w, h]], c = k % 8, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const t of [0, 1, 2, 0, 2, 3]) { const [a, b] = X[t]; P.push(o[0] + r[0] * (u + a) + n[0] * d, o[1] + v + b, o[2] + r[2] * (u + a) + n[2] * d); N.push(...n); U.push((c % 2 + uv[t][0]) / 2, 1 - (Math.floor(c / 2) + 1 - uv[t][1]) / 4); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); const q = new THREE.Mesh(g, markMat()); q.receiveShadow = true; q.userData.model = 'base'; mapAdd(q);
}
// ---- towers: winch houses and crane feet (control rooms with lit windows), clamps, the core
function machineSide(K, X, A, B, L, R, q, kind) {
  const m = tetherMat(), C = m.con, S = m.plate, D = m.dark, T = m.pale, i = MODEL.in, len = B - A; if (len < 0.05) return;
  const n = Math.max(1, Math.round(len / 1.5)), w = len / n, each = f => { for (let k = 0; k < n; k++) f(A + k * w + 0.01, A + (k + 1) * w - 0.01, k); };
  K.flat(D, A - 0.02, B + 0.02, 0, 9, -i).box(D, A, B, 0, 0.3, -i, 0.045, 0.02).flat(D, A, B, 3.13, 3.27, 0).box(S, A, B, 3.02, 3.12, -i, 0.045, 0.02).box(S, A, B, 3.28, 3.38, -i, 0.045, 0.02).flat(D, A, B, 8.72, 8.92, 0).box(D, A, B, 8.93, 9, -i, 0.045, 0.01);
  if (kind === 'clamp') {   // cast steel with deep ribs, a warning band, pressure lines
    each((a, b) => { K.box(S, a, b, 0.32, 1.02, -i, 0.03, 0.03).box(m.warn, a, b, 1.05, 1.2, -i, 0.047, 0.008).box(S, a, b, 1.23, 3, -i, 0.004, 0.03).box(S, a, b, 3.4, 5.6, -i, 0.004, 0.03).box(S, a, b, 5.98, 8.7, -i, 0.004, 0.03); if (b - a > 0.9) { for (const u of [a + 0.18, b - 0.18]) K.box(T, u - 0.05, u + 0.05, 1.3, 2.94, 0.004, 0.04, 0.01).box(T, u - 0.05, u + 0.05, 3.5, 5.5, 0.004, 0.04, 0.01).box(T, u - 0.05, u + 0.05, 6.1, 8.6, 0.004, 0.04, 0.01); K.frame(D, a + 0.36, b - 0.36, 1.5, 2.7, 0.05, 0, 0.03).louvre(D, a + 0.42, b - 0.42, 1.56, 2.64, -0.02, 0.01, 6); } });
    K.box(D, A, B, 5.62, 5.96, -i, 0.045, 0.03); for (let u = A + w / 2; u < B; u += w) X.bolt(T, u, 5.79, 0.045, 0.06, 0.004);
  } else {
    each((a, b) => { K.box(C, a, b, 0.32, 3, -i, 0, 0.025); });
    const win = kind === 'house' && len > 1.2;
    if (win) { K.flat(q < 0.5 ? m.office : m.officeB, A + 0.1, B - 0.1, 5.35, 6.75, -i + 0.012).box(D, A, B, 5.2, 5.34, -i, 0.045, 0.01).box(D, A, B, 6.76, 6.9, -i, 0.045, 0.01); for (let u = A; u < B - 0.05; u += 0.5) K.box(D, u, u + 0.055, 5.34, 6.76, -i, 0.03, 0.006); K.box(D, A, B, 6.02, 6.06, -i, 0.012, 0.004); each((a, b) => K.box(S, a, b, 3.4, 5.18, -i, 0.004, 0.016)); K.sheet(S, A + 0.02, B - 0.02, 6.92, 8.7, -i + 0.022, 0.006, 0.3); }
    else { each((a, b, k) => { K.box(S, a, b, 3.4, 5.9, -i, 0.004, 0.016); if (len > 1.2 && (k + (q * 7 | 0)) % 2) K.frame(D, a + 0.15, b - 0.15, 6.1, 8.4, 0.06, -i, 0.02).louvre(S, a + 0.21, b - 0.21, 6.16, 8.34, -i, 0.008, 12); else K.box(S, a, b, 5.92, 8.7, -i, 0.004, 0.016); }); }
  }
  for (const [on, a, b] of [[L, A, A + 0.24], [R, B - 0.24, B]]) if (on && len > 1) K.box(S, a, b, 0.3, 3.02, -i, 0.033, 0.02).box(S, a, b, 3.38, 8.72, -i, 0.033, 0.02);
}
// A facet of something round: the core (light in every other one) or a column (a hydraulic ram).
function ramFacet(K, l, k, core, lines) {
  const m = tetherMat(), S = m.plate, D = m.dark, T = m.pale, i = MODEL.in;
  K.flat(D, -0.01, l + 0.01, 0, 9, -i).box(D, 0, l, 0, 0.35, -i, 0.045, 0).flat(D, 0, l, 3.13, 3.27, 0).box(S, 0, l, 2.98, 3.12, -i, 0.045, 0).box(S, 0, l, 3.28, 3.42, -i, 0.045, 0).box(D, 0, l, 8.93, 9, -i, 0.045, 0).flat(D, 0, l, 8.72, 8.92, 0);
  if (!core) { K.box(S, 0, l, 0.37, 1.1, -i, 0.035, 0).box(m.warn, 0, l, 1.12, 1.26, -i, 0.04, 0).box(T, 0, l, 1.28, 2.96, -i, -0.03, 0).box(T, 0, l, 3.44, 6.2, -i, -0.03, 0).box(S, 0, l, 6.2, 6.5, -i, 0.04, 0).box(S, 0, l, 6.52, 8.7, -i, 0.01, 0); return; }
  K.box(m.violet, 0, l, 3.17, 3.23, -i, 0.02, 0).box(m.violet, 0, l, 8.79, 8.85, -i, 0.02, 0);
  const lit = k % 2 === 0, a = l * 0.2, b = l * 0.8;
  for (const [v0, v1] of [[0.4, 2.94], [3.46, 5.7], [6.1, 8.7]]) { if (lit) { K.box(S, 0, a, v0, v1, -i, 0.004, 0).box(S, b, l, v0, v1, -i, 0.004, 0).flat(m.cyan, l / 2 - 0.07, l / 2 + 0.07, v0 + 0.18, v1 - 0.18, -i + 0.008); lines.push([l / 2, v0 + 0.18, v1 - 0.18]); } else { K.box(S, 0, l, v0, v1, -i, 0.03, 0.012); for (const u of [l * 0.3, l * 0.7]) K.box(T, u - 0.05, u + 0.05, v0 + 0.1, v1 - 0.1, 0.02, 0.042, 0.006); } }
  K.box(D, 0, l, 5.74, 6.06, -i, 0.045, 0);
}
// The winches on the anchor ring: 6 x 3 m, 2.5 high, with the drum's face on the long sides.
function winches(K, X, M) {
  const m = tetherMat(), S = m.plate, D = m.dark, T = m.pale, i = MODEL.in, h = 2.5, done = new Set();
  const side = (A, B, tag) => { const len = B - A, n = Math.max(1, Math.round(len / 1.3)), w = len / n; K.flat(D, A - 0.02, B + 0.02, 0, h, -i).box(D, A, B, 0, 0.18, -i, 0.045, 0.02).box(S, A, B, 2.2, 2.36, -i, 0.03, 0.02).box(m.warn, A, B, 2.38, h, -i, 0.04, 0.01);
    if (tag) { const c = (A + B) / 2, v = 1.2, disc = (r0, r1, n1, mat, seg = 24) => { for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832, P = (r, t) => [c + Math.cos(t) * r, v + Math.sin(t) * r, n1]; K.put(mat, r0 ? [P(r0, a), P(r1, a), P(r1, b), P(r0, b)] : [[c, v, n1], P(r1, a), P(r1, b)], [0, 0, 1]); } };
      K.box(S, A, c - 1.02, 0.2, 2.18, -i, 0, 0.015).box(S, c + 1.02, B, 0.2, 2.18, -i, 0, 0.015); disc(0, 0.3, 0.04, T); disc(0.3, 0.78, -0.02, D); disc(0.78, 0.94, 0.03, S); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; X.bolt(T, c + Math.cos(a) * 0.86, v + Math.sin(a) * 0.86, 0.03, 0.03, 0.012); } for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832 + 0.2, u = [Math.cos(a), Math.sin(a)]; K.put(T, [[c + u[0] * 0.28 - u[1] * 0.05, v + u[1] * 0.28 + u[0] * 0.05, 0], [c + u[0] * 0.8 - u[1] * 0.05, v + u[1] * 0.8 + u[0] * 0.05, 0], [c + u[0] * 0.8 + u[1] * 0.05, v + u[1] * 0.8 - u[0] * 0.05, 0], [c + u[0] * 0.28 + u[1] * 0.05, v + u[1] * 0.28 - u[0] * 0.05, 0]], [0, 0, 1]); } }
    else for (let k = 0; k < n; k++) { const a = A + k * w + 0.01, b = A + (k + 1) * w - 0.01; K.box(S, a, b, 0.2, 2.18, -i, 0, 0.015); if (b - a > 0.9 && k % 2 === 0) K.frame(D, a + 0.18, b - 0.18, 0.5, 1.9, 0.05, 0, 0.03).louvre(D, a + 0.24, b - 0.24, 0.56, 1.84, -0.02, 0.01, 7); } };
  for (const b of BLOCKS) if (b.kind === 'P' && tetherPart(b.cx, b.cy).kind === 'winch') {
    const next = (n) => M.at(b.cx + n[0], b.cy + n[2]) === 'P'; const t = tetherPart(b.cx, b.cy), long = t.box[2] > t.box[0];
    for (const s of blockSegs(b)) { if (s.l < 0.05 || (Math.abs(s.n[0]) + Math.abs(s.n[2]) < 1.001 && next(s.n.map(Math.round)))) continue; for (const k of [K, X]) k.at([s.o[0], b.miny, s.o[2]], s.r, s.n, 3, 2.5); side(0, s.l, s.l > 1.5 && (long ? Math.abs(s.n[2]) > 0.9 : Math.abs(s.n[0]) > 0.9)); }
    K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(S, blockPoly(b).map(q => [q[0] - b.minx, b.maxy, q[1] - b.minz]), [0, 1, 0], [0]);
  }
}
// ---- cable reels ('m' that stand alone): two flanges and the wound cable
function reels() {
  const m = tetherMat(), at = BLOCKS.filter(b => b.reel).map(b => [(b.minx + b.maxx) / 2, b.miny, (b.minz + b.maxz) / 2, 1, 1, 1, cellRnd(b.cx, b.cy, 5) * 6.28]); if (!at.length) return;
  const L = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), seg), put = (g, mat) => { const q = instanced(g, mat, at); q.castShadow = false; q.userData.model = 'base'; };
  put(L([[0, 0.02], [1.18, 0.02], [1.2, 0.05], [1.2, 0.2], [1.17, 0.23], [1.08, 0.24]]), m.plate); put(L([[1.08, 1.66], [1.17, 1.67], [1.2, 1.7], [1.2, 1.86], [1.17, 1.9], [0.98, 1.9], [0.96, 1.86], [0.42, 1.86], [0.4, 1.9], [0, 1.9]]), m.plate);
  const wind = []; for (let k = 0; k < 11; k++) { const y = 0.24 + k * 0.1295; for (let j = 0; j <= 4; j++) { const a = -Math.PI / 2 + j / 4 * Math.PI; wind.push([1.09 + Math.cos(a) * 0.055, y + 0.065 + Math.sin(a) * 0.065]); } } put(L(wind, 28), m.coil);
  const bin = new TetherBin(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; bin.box(m.pale, Math.cos(a) * 0.7, 1.875, Math.sin(a) * 0.7, 0.5, 0.05, 0.12, -a); } for (const q of bin.meshes()) put(q.geometry, m.pale);
}

// ---- the walls, towers and cargo of the map
function tetherModels(K, X, M) {
  const m = tetherMat(), marks = [], north = [], south = [], glow = (list, mat) => { if (list.length) { const q = instanced(unitBox, mat, list, false); q.userData.model = 'base'; } };
  const face = (b, c, A, B, L, R, q, out) => { const t = tetherPart(b.cx, b.cy), h = b.maxy - b.miny, sN = b.cy >= 20;
    if (b.kind === 'H') return machineSide(K, X, A, B, L, R, q, Math.hypot(b.cx - 19.5, b.cy - 19.5) < 7 ? 'clamp' : Math.abs(b.cx - 19.5) < 2 ? 'house' : 'foot');
    if (out) { K.flat(m.con, A, B, 0, h, 0).box(m.dark, A, B, h - 0.2, h, 0, 0.045); return; }
    if (t.low) return parapet(K, X, A, B, sN ? m.cyan : m.pink, sN); anchorWall(K, X, A, B, h, L, R, q); };
  const isCore = b => b.kind === 'H' && Math.hypot(b.cx - 19.5, b.cy - 19.5) < 4;
  for (const kind of ['#', 'H']) eachSide(M, kind, c => c !== kind, (x, y, r, n, o, L, R, out, A, B) => { const b = BLOCK_AT.get(y * M.w + x), t = tetherPart(x, y); if (t.kind === 'cargo' || isCore(b)) return; for (const k of [K, X]) k.at(o, r, n, 3, 5); face(b, kind, A, B, L, R, cellRnd(x, y), out || M.at(x + n[0], y + n[2]) === '~' && kind === '#'); });
  // Where a tall wall ends at a low parapet both are '#', so eachSide thinks it carries on: without its end you look straight through it.
  for (const b of BLOCKS) if (b.kind === '#' && !tetherPart(b.cx, b.cy).low && tetherPart(b.cx, b.cy).kind !== 'cargo') for (const [dx, dy] of DIRS4) {
    if (M.at(b.cx + dx, b.cy + dy) !== '#' || !tetherPart(b.cx + dx, b.cy + dy).low) continue; const r = [dy, 0, -dx], n = [dx, 0, dy], p = M.toWorld(b.cx, b.cy), cut = s => b.corners?.find(c => c.sx === n[0] + r[0] * s && c.sz === n[2] + r[2] * s)?.R || 0;
    for (const k of [K, X]) k.at([p.x + (n[0] - r[0]) * CELL / 2, p.y, p.z + (n[2] - r[2]) * CELL / 2], r, n, 3, 5); anchorWall(K, X, cut(-1), CELL - cut(1), b.maxy - b.miny, 1, 1, 0); }
  for (const b of BLOCKS) if ('#H'.includes(b.kind) && tetherPart(b.cx, b.cy).kind !== 'cargo') {
    const p = M.toWorld(b.cx, b.cy), core = isCore(b), lines = []; let k = 0;
    if (b.corners) eachFacet(b, (o, r, n, l) => { for (const q of [K, X]) q.at([o[0], b.miny, o[1]], r, n, 3, 5); const beyond = b.kind === '#' && !M.hasFloor(...M.cellOf(V3(o[0] + r[0] * l / 2 + n[0], 0, o[1] + r[2] * l / 2 + n[2])));
      if (core) { ramFacet(K, l, k++, Math.hypot(b.cx - 19.5, b.cy - 19.5) < 1, lines); for (const [u, v0, v1] of lines.splice(0)) { const at = v => V3(o[0] + r[0] * u + n[0] * 0.1, b.miny + v, o[1] + r[2] * u + n[2] * 0.1); emitLight(at(v0), at(v1), V3(...n), NEON.cyan, 0.14, 26, 13); } } else face(b, b.kind, 0, l, 0, 0, cellRnd(b.cx, b.cy, 2 + k++), beyond); });
    // Tops: concrete with a steel edge.
    K.at([b.minx, 0, b.minz], [1, 0, 0], [0, 0, 1], 3, 3).put(b.kind === 'H' || b.maxy - b.miny > 2 ? m.plate : m.con, blockPoly(b).map(q => [q[0] - b.minx, b.maxy, q[1] - b.minz]), [0, 1, 0], [0]);
  }
  containers(K, X, M, marks); winches(K, X, M); reels(); markMesh(marks); glow(north, m.pink); glow(south, m.cyan);
  tetherLedges(K, X); tetherHulls(K, M); const far = new TetherBin(); tetherHalls(M, far); tetherTops(M, far); mapAdd(...far.meshes()); tetherFloor(M);
}
// ---- the step up to the anchor ring: steel plates, a nosing, a line of light
function tetherLedges(K, X) {
  const m = tetherMat(), i = 0.03; eachLedge((r, n, o, lo, hi, x, y) => { const X1 = x + n[0], Y1 = y + n[2], T = MAP.T, sl = (a, b) => T.sx[b * MAP.w + a] || T.sz[b * MAP.w + a]; if (sl(x, y) || sl(X1, Y1)) return; const h = hi - lo;
    if (!MAP.walkable(x, y)) { K.at(o, r, n, 3, 5).box(m.dark, 0, CELL, 0, 0.16, 0.001, 0.045, 0.01).box(m.con, 0.01, 1.49, 0.17, h - 0.02, 0.001, 0.035, 0.02).box(m.con, 1.51, CELL - 0.01, 0.17, h - 0.02, 0.001, 0.035, 0.02); return; } K.at(o, r, n, 3, 5).box(m.dark, 0, CELL, 0, 0.1, 0.001, 0.045, 0.01).box(m.plate, 0.01, 1.49, 0.11, h - 0.27, 0.001, 0.03, 0.015).box(m.plate, 1.51, CELL - 0.01, 0.11, h - 0.27, 0.001, 0.03, 0.015).box(m.plate, 0, CELL, h - 0.14, h - 0.002, 0.001, 0.045, 0.015).box(m.violet, 0, CELL, h - 0.225, h - 0.18, 0.001, 0.02, 0);
    for (const u of [0.15, 1.35, 1.65, 2.85]) for (const v of [0.2, h - 0.37]) X.bolt(m.pale, u, v, 0.03);
    const at = u => V3(o[0] + r[0] * u + n[0] * 0.06, lo + h - 0.2, o[2] + r[2] * u + n[2] * 0.06); emitLight(at(0), at(CELL), V3(...n), NEON.violet, 0.06, SHINE.strip, 9); });
}
// ---- the sides of the deck where it ends: over the shaft and under the rim
function tetherHulls(K, M) {
  const m = tetherMat(), D = m.dark, S = m.plate; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.hasFloor(x, y)) for (const [dx, dy] of DIRS4) { if (M.hasFloor(x + dx, y + dy)) continue;
    const r = [dy, 0, -dx], n = [dx, 0, dy], p = M.toWorld(x, y), h = p.y + 4, inner = Math.hypot(x - 19.5, y - 19.5) < 9; K.at([p.x + (n[0] - r[0]) * 1.5, -4, p.z + (n[2] - r[2]) * 1.5], r, n, 3, 5);
    K.box(D, 0, CELL, h - 0.28, h - 0.04, -0.01, 0.035, 0.015).box(m.con, 0.01, 1.49, h - 1.5, h - 0.3, -0.01, 0.02).box(m.con, 1.51, CELL - 0.01, h - 1.5, h - 0.3, -0.01, 0.02).box(S, 0, CELL, h - 1.8, h - 1.54, -0.01, 0.045, 0.03).box(D, 0, CELL, 0, h - 1.82, -0.02, 0.012);
    if (inner) { K.box(m.cyan, 0, CELL, h - 1.92, h - 1.84, -0.01, 0.03, 0); for (const u of [0.1, 1.45]) K.box(S, u, u + 0.14, 0, h - 1.94, -0.01, 0.12, 0.03); } else for (const u of [0.02, 1.4]) K.box(S, u, u + 0.2, 0, h - 1.82, -0.01, 0.2, 0.04); }
}
// ---- the loading halls: a ceiling of beams, sunk panels and lamps; a ribbed barrel roof with a strip of glass on top
function tetherHalls(M, B) {
  const m = tetherMat(), T = MAP.T, H = 6, up = H + ROOF_T, slab = [], beams = [], lamps = [], trim = [], R = B, roofed = (x, y) => x >= 0 && y >= 0 && x < M.w && y < M.h && T.roof[y * M.w + x] < 1e3;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (roofed(x, y)) { const p = M.toWorld(x, y), east = x > 20;
    slab.push([p.x, H + 0.45, p.z, CELL, 0.3, CELL]); for (const s of [-1.5, 1.5]) beams.push([p.x, H + 0.16, p.z + s, CELL, 0.32, s < 0 && !roofed(x, y - 1) || s > 0 && !roofed(x, y + 1) ? 0.05 : 0.22]); beams.push([p.x - 1.5, H + 0.18, p.z, 0.1, 0.28, CELL]);
    beams.push([p.x, H + 0.24, p.z, CELL, 0.12, 0.08]);
    if (M.walkable(x, y) && (x + y * 2) % 3 === 0) { lamps.push([p.x, H + 0.1, p.z, 0.24, 0.06, 2.1]); beams.push([p.x, H + 0.18, p.z, 0.42, 0.16, 2.3]); emitLight(V3(p.x, H - 0.05, p.z - 1), V3(p.x, H - 0.05, p.z + 1), V3(0, -1, 0), new THREE.Color(0.62, 0.55, 1), 0.5, 60, 14); }
    for (const [dx, dy] of DIRS4) if (!roofed(x + dx, y + dy)) { const X = p.x + dx * 1.5, Z = p.z + dy * 1.5; B.box(m.plate, X, H + 0.3, Z, dx ? 0.08 : CELL, 0.6, dx ? CELL : 0.08); B.box(m.dark, X, H + 0.04, Z, dx ? 0.09 : CELL, 0.08, dx ? CELL : 0.09);
      trim.push([X + dx * 0.035, H + 0.32, Z + dy * 0.035, dx ? 0.03 : CELL, 0.06, dx ? CELL : 0.03]); const a = V3(X + dx * 0.08, H + 0.32, Z + dy * 0.08), t = V3(dy, 0, dx).multiplyScalar(1.5); emitLight(a.clone().sub(t), a.clone().add(t), V3(dx, 0, dy), y < 20 ? NEON.red : NEON.cyan, 0.07, SHINE.strip, 12); } }
  const put = (mat, l, roof = true, shadow = false) => { const q = instanced(unitBox, mat, l, true); q.castShadow = shadow; q.userData.model = 'base'; q.userData.roof = roof; };
  put(m.plate, slab, true, true); put(m.dark, beams); put(m.lamp, lamps); for (const s of [0, 1]) { const l = trim.filter(q => (q[2] > 0) === !!s); if (l.length) put(s ? m.cyan : m.pink, l); }
  // Barrel roofs, 7 x 14 cells, with ribs, a glazed ridge and gable walls.
  const Wd = 7 * CELL, L = 14 * CELL, rise = 3.6, N = 18, pt = t => { const a = Math.PI * t; return [-Math.cos(a) * (Wd / 2 - 0.35), Math.sin(a) ** 0.8 * rise]; };
  for (const s of [-1, 1]) { const cx = s * (20 - 8.5) * CELL, K = new PartKit(); K.whole = true; K.at([cx, up, -L / 2 + 0.3], [1, 0, 0], [0, 0, 1], 3, 5); const l = L - 0.6;
    for (let k = 0; k < N; k++) { const [x0, y0] = pt(k / N), [x1, y1] = pt((k + 1) / N), d = Math.hypot(x1 - x0, y1 - y0), n = [-(y1 - y0) / d, (x1 - x0) / d, 0], glass = k >= 7 && k <= 10;
      K.put(glass ? m.farDark : m.pale, [[x0, y0, 0], [x1, y1, 0], [x1, y1, l], [x0, y0, l]], n); for (const [z, e] of [[0, -1], [l, 1]]) K.put(m.plate, [[x0, 0, z], [x0, y0, z], [x1, y1, z], [x1, 0, z]], [0, 0, e]);
      const off = 0.14, w = 0.34, a = [x0 + n[0] * off, y0 + n[1] * off], b = [x1 + n[0] * off, y1 + n[1] * off]; for (let j = 0; j <= 14; j++) { const z = 0.2 + j * (l - 0.4 - w) / 14; K.put(m.plate, [[...a, z], [...b, z], [...b, z + w], [...a, z + w]], n); for (const [q, e] of [[z, -1], [z + w, 1]]) K.put(m.dark, [[x0, y0, q], [x1, y1, q], [...b, q], [...a, q]], [0, 0, e]); } }
    for (const [mat, g] of K.geometries()) B.add(mat, g, new THREE.Matrix4());
    for (let j = 0; j < 14; j++) { const z = -L / 2 + 0.3 + 0.55 + j * (l - 0.4) / 14 + 1.1; R.box(m.violet, cx, up + rise + 0.03, z, 0.12, 0.04, 2.1); for (const u of [-1.5, 1.5]) R.box(m.officeB, cx + u, up + rise - 0.09, z, 0.9, 0.03, 2); }
    for (const [z, k] of [[-9, 0], [3, 1], [12, 2]]) { const x = cx - s * 5.6, b = up + 2.7; R.turned(m.farPale, [[0.7, 0], [0.7, 0.6], [1.05, 0.62], [1.08, 0.72], [0.75, 1.15], [0, 1.3]], x, b, z, 20); } }
}
// ---- everything above 9 m: the crown round the cable, clamp arms, sheaves on the winch houses, cranes, guy ropes. Out of reach.
const tetherAt = { mats: [], cars: [], t: 0 };
function tetherTops(M, B) {
  const m = tetherMat(), F = m.far, D = m.farDark, P = m.farPale, base = 10.25, torus = (mat, R, r, y, seg = 56, arc = 8) => { const g = new THREE.TorusGeometry(R, r, arc, seg); g.rotateX(Math.PI / 2); B.add(mat, g, new THREE.Matrix4().makeTranslation(0, y, 0)); };
  // Core: stepped collar the cable comes out of.
  B.turned(F, [[3.02, base], [3.02, base + 0.25], [2.5, base + 0.5], [2.5, base + 1.1], [2.75, base + 1.2], [2.75, base + 1.5], [1.9, base + 2.1], [1.9, base + 3], [1.35, base + 3.4], [1.3, base + 5]], 0, 0, 0, 40); torus(m.cyan, 2.53, 0.07, base + 0.82);
  // Crown: a round girder on the four columns, tied to the cable.
  torus(F, 10.6, 0.62, 11.3, 72, 10); torus(m.violet, 10.0, 0.06, 10.93, 72, 6); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); B.turned(P, [[1.5, base], [1.5, base + 0.2], [1.05, base + 0.35], [1.05, base + 1.2], [0, base + 1.3]], c * 10.607, 0, s * 10.607, 24);
    B.beam(F, [c * 10.2, 11.5, s * 10.2], [c * 1.7, 14.4, s * 1.7], 0.7, 0.9); B.bar(P, [c * 9, 12.4, s * 9], [c * 2, 17.5, s * 2], 0.16, 10); }
  for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; B.box(D, Math.cos(a) * 10.6, 11.3, Math.sin(a) * 10.6, 1.36, 1.36, 0.28, -a); }
  // Clamp arms: from each clamp tower up and in, a ram under each, holding the collar.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * 12, z = sz * 13.5, e = [x * 0.78, 19.5, z * 0.78], l = Math.hypot(x, z), jaw = [x / l * 3, 24.5, z / l * 3], yaw = Math.atan2(x, z);
    B.box(D, x, base + 0.3, z, 4.6, 0.6, 7); B.box(F, x, base + 1.3, z, 3, 1.6, 4); B.beam(F, [x, base + 1, z], e, 1.9, 1.5); B.beam(F, e, jaw, 1.6, 1.3); B.bar(P, [x * 0.92, base + 0.6, z * 0.86], [e[0] * 0.8, 20.5, e[2] * 0.8], 0.3, 12); B.bar(D, [x * 0.92, base + 0.6, z * 0.86], [x * 0.84, base + 5.5, z * 0.8], 0.5, 12);
    for (let k = 1; k < 7; k++) { const t = k / 7; B.box(D, x + (e[0] - x) * t, base + 1 + (e[1] - base - 1) * t, z + (e[2] - z) * t, 2.02, 0.22, 1.9, yaw); B.box(k % 3 ? D : m.amber, e[0] + (jaw[0] - e[0]) * t, e[1] + (jaw[1] - e[1]) * t, e[2] + (jaw[2] - e[2]) * t, 1.72, k % 3 ? 1.6 : 1.5, 0.2, yaw); }
    for (const [q, r] of [[e, 1.25], [[x, base + 1.2, z], 1.35]]) { const c = V3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(1.15); B.bar(P, [q[0] - c.x, q[1], q[2] - c.z], [q[0] + c.x, q[1], q[2] + c.z], r * 0.62, 20); } B.box(m.farWarn, jaw[0] * 1.08, 24.5, jaw[2] * 1.08, 2.4, 1.9, 0.9, yaw); B.box(m.amber, x, base + 2.2, z + sz * 1.8, 0.16, 0.16, 0.16); }
  B.turned(F, [[1.3, 22.6], [2.7, 23], [2.9, 23.3], [2.9, 25.7], [2.7, 26], [1.3, 26.6]], 0, 0, 0, 32); torus(m.cyan, 2.94, 0.08, 24.5, 40, 6);
  // Winch houses: sheaves, their ropes up to the cable, plant on the roof.
  for (const s of [-1, 1]) { const cx = s * 3, cz = s * 27; B.box(D, cx, 9.25, cz, 11, 0.5, 5.2);
    for (const q of [-3.2, 3.2]) { const x = cx + q; for (const e of [-0.75, 0.75]) B.beam(F, [x + e, 9.4, cz + 1.7], [x + e, 12, cz], 0.18, 0.5), B.beam(F, [x + e, 9.4, cz - 1.7], [x + e, 12, cz], 0.18, 0.5); const g = new THREE.TorusGeometry(1.75, 0.2, 8, 32); g.rotateY(Math.PI / 2); B.add(P, g, new THREE.Matrix4().makeTranslation(x, 12, cz)); B.bar(D, [x - 1, 12, cz], [x + 1, 12, cz], 0.26, 12); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; B.beam(P, [x, 12, cz], [x, 12 + Math.sin(a) * 1.7, cz + Math.cos(a) * 1.7], 0.12); }
      B.bar(m.rope, [x, 12 + 1.5, cz - s * 1], [q > 0 ? 1.1 : -1.1, 74, s * 0.9], 0.11, 8); }
    B.box(F, cx, 10.2, cz - s * 0.4, 2.6, 1.4, 3); B.box(m.office, cx, 10.3, cz - s * 1.92, 2, 0.5, 0.04); B.bar(P, [cx + s * 4.9, 9.4, cz + 2], [cx + s * 4.9, 17, cz + 2], 0.07, 6); B.box(m.pink, cx + s * 4.9, 17.1, cz + 2, 0.2, 0.2, 0.2); }
  // Tower cranes over the two yards, each with a container on its hook.
  for (const s of [-1, 1]) { const x = s * 12, z = s * 36, u = q => x - s * q, top = 24, w = 1.7, thin = PHONE ? 3.4 : w;
    B.box(D, x, 9.3, z, 5, 0.6, 5); B.lattice(F, [x, 9.5, z], [x, top, z], w + 0.3, 0.12, PHONE ? 4 : 2); B.box(F, x, top + 0.2, z, 3, 0.7, 3); B.box(D, u(1.6), top - 1.3, z + s * 1.7, 2, 2.2, 1.8); B.box(m.office, u(2.63), top - 1.1, z + s * 1.7, 0.03, 1.1, 1.5); B.box(m.office, u(1.6), top - 1.1, z + s * 2.62, 1.6, 1.1, 0.03);
    B.lattice(F, [u(1), top + 1, z], [u(31), top + 1, z], 1.3, 0.09, thin); B.lattice(F, [u(-1), top + 1, z], [u(-12), top + 1, z], 1.3, 0.09, thin); B.box(D, u(-10.6), top - 0.6, z, 3, 3.2, 2); B.lattice(F, [x, top + 0.5, z], [x, top + 7, z], 1.2, 0.1, thin); for (const q of [27, 16, -10]) B.bar(m.rope, [x, top + 7, z], [u(q), top + 1.7, z], 0.05, 5);
    const h = u(17); B.box(D, h, top + 0.2, z, 1.8, 0.5, 1.6); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.bar(m.rope, [h + a * 0.4, top, z + b * 0.4], [h + a * 1.2, 15.4, z + b * 2.6], 0.03, 4); B.box(m.farWarn, h, 15.3, z, 2.7, 0.25, 6); { const g = m.box[2]; B.box(m.far, h, 13.9, z, 2.9, 2.5, 6); for (let k = -11; k <= 11; k++) for (const e of [-1, 1]) B.box(F, h + e * 1.46, 13.9, z + k * 0.26, 0.06, 2.2, 0.13); }
    for (const q of [30.6, -11.6]) B.box(m.pink, u(q), top + 1.9, z, 0.25, 0.25, 0.25); }
  // Floodlights on arms, high on the crane feet and winch houses: the yards lie in the shade of the evening sun.
  const flood = (x, z, nx, nz, k = 700) => { const X = x + nx * 2.1, Z = z + nz * 2.1; B.bar(P, [x, 9.5, z], [X, 10.1, Z], 0.07, 6); B.box(D, X, 10.05, Z, 1.5, 0.22, 0.62, Math.atan2(nx, nz)); B.box(m.lamp, X, 9.92, Z, 1.36, 0.05, 0.5, Math.atan2(nx, nz)); emitLight(V3(X - nz * 0.6, 9.85, Z + nx * 0.6), V3(X + nz * 0.6, 9.85, Z - nx * 0.6), V3(nx * 0.5, -0.866, nz * 0.5), new THREE.Color(0.95, 0.78, 0.92), 0.6, k, 32); };
  for (const s of [-1, 1]) { flood(s * 14.6, s * 36, s, 0); flood(s * 9.4, s * 36, -s, 0); flood(s * 12, s * 38.6, 0, s); flood(s * -2.6, s * 27, -s, 0); flood(s * 3, s * 29.6, 0, s); for (const e of [-1, 1]) { flood(e * 14.6, s * 13.5, e, 0, 380); flood(e * 34.5, s * 20.4, 0, s, 420); } }
  // Guy ropes from the tall parts of the rim to the cable.
  for (const [cx, cy] of [[9, 3], [4, 8], [26, 1], [37, 13]]) for (const s of [1, -1]) { const p = M.toWorld(cx, cy, 5), a = [p.x * s, 5, p.z * s]; B.box(D, a[0], 5.35, a[2], 1.7, 0.7, 1.7, Math.atan2(a[0], a[2])); B.bar(F, [a[0], 5.4, a[2]], [a[0] * 0.965, 8.4, a[2] * 0.965], 0.34, 10); B.bar(m.rope, a, [a[0] * 0.02, 120, a[2] * 0.02], 0.15, 6); B.box(m.amber, a[0] * 0.965, 8.5, a[2] * 0.965, 0.3, 0.14, 0.3); }
}
// ---- lines on the floor: rails for the cargo carriers, painted rings and warnings, all following the circles
function tetherFloor(M) {
  const m = tetherMat(), sets = new Map(), add = (mat, pts, h) => { let p = sets.get(mat); if (!p) sets.set(mat, p = []); const q = pts.map(([x, z]) => [x, MAP.floorAt(x, z) + h, z]); for (const k of [0, 2, 1, 0, 3, 2]) p.push(...q[k]); };
  const ok = (x, z) => { const [a, b] = M.cellOf(V3(x, 0, z)); return a >= 0 && b >= 0 && a < M.w && b < M.h && '.abmc'.includes(M.at(a, b)) && !MAP.T.sx[b * M.w + a] && !MAP.T.sz[b * M.w + a]; };
  const paint = tetherFloor.paint ||= [0x9a9ab8, 0xd08a2a].map(c => giLit(new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.8, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { off: 0.1 }));
  const ring = (mat, R, w, h, step, on = () => true) => { const n = Math.round(6.2832 * R / step); for (let k = 0; k < n; k++) { if (!on(k)) continue; const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, P = (r, t) => [Math.cos(t) * r, Math.sin(t) * r], q = [P(R - w, a), P(R + w, a), P(R + w, b), P(R - w, b)]; if (!q.every(v => ok(...v))) continue; const y = q.map(v => MAP.floorAt(...v)); if (Math.max(...y) - Math.min(...y) > 0.01) continue; add(mat, q, h); } };
  for (const R of [47.5, 20.6]) for (const e of [-0.75, 0.75]) { ring(m.dark, R + e, 0.11, 0.012, 0.8); ring(m.pale, R + e, 0.035, 0.022, 0.8); }
  ring(paint[0], 44.4, 0.07, 0.014, 0.5, k => k % 6 < 4); ring(paint[0], 51.4, 0.07, 0.014, 0.5, k => k % 6 < 4); ring(paint[0], 25, 0.07, 0.014, 0.5);
  // A band of warning stripes along the edge of the shaft.
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.walkable(x, y)) for (const [dx, dy] of DIRS4) if (M.at(x + dx, y + dy) === '~') { const p = M.toWorld(x, y), at = (u, v) => [p.x + dx * (1.4 - v) + dy * u, p.z + dy * (1.4 - v) - dx * u]; for (let k = 0; k < 7; k++) { const u = -1.5 + k * 3 / 7, q = [at(u, 0), at(u + 0.21, 0), at(Math.min(1.5, u + 0.42), 0.42), at(Math.min(1.5, u + 0.21), 0.42)]; const s = dx * 0 + 1; if (dx + dy > 0) q.reverse(); add(paint[1], q, 0.012); } }
  for (const [mat, p] of sets) { const g = new THREE.BufferGeometry(), n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex([...Array(p.length / 3).keys()]);
    for (let i = 0; i < p.length; i += 9) { const c = (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]); if (c < 0) { const ix = g.index.array, k = i / 3, t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
    const q = new THREE.Mesh(g, mat); q.receiveShadow = true; q.userData.model = 'base'; mapAdd(q); }
}
// Where climber k is at time t: [height, size]. The three wait stacked over the clamps, pull away one by one (the top one first), ride out of sight and come back down,
// the lowest first, so they never meet on the one cable. They pull away and brake gently, and only shrink away where they're a speck.
const CAR = { dock: 31, gap: 9, rise: 950, trip: 32, apart: 10, wait: 10, away: 0 };
function tetherCar(k, t) {
  const { dock, gap, rise, trip, apart, wait, away } = CAR, up = wait + (2 - k) * apart, down = wait + 2 * apart + trip + away + k * apart, T = down - k * apart + 2 * apart + trip; t %= T;
  const u = clamp(t < down ? (t - up) / trip : 1 - (t - down) / trip, 0, 1), h = u ** 2.5; return [dock + k * gap + rise * h, 1 - clamp((h - 0.8) / 0.2, 0, 1) * 0.999];
}
// ---- the cable, the shaft it comes up through, the tower under the platform, and the city
function tetherScenery() {
  buildCity(); const m = tetherMat(), out = o => { o.userData.model = 'base'; o.userData.roof = true; mapAdd(o); return o; }, time = tetherAt.time ||= { value: 0 };
  tetherAt.cable ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: time }, vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 v; void main() { p = position; vec4 w = modelMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 p; varying vec3 n; varying vec3 v; uniform float t;
      void main() { float a = atan(p.z, p.x), s = 0.5 + 0.5 * sin(a * 7.0 + p.y * 0.55), far = smoothstep(20.0, 260.0, p.y), k = fract(p.y * 0.011 - t * 0.22), up = pow(k, 14.0) + 0.6 * pow(fract(p.y * 0.0037 - t * 0.09), 30.0);
        float rim = pow(1.0 - abs(dot(normalize(n), normalize(v))), 1.5); vec3 c = mix(vec3(0.10, 0.42, 0.75), vec3(0.32, 0.22, 0.85), far); c *= mix(0.35 + 0.9 * smoothstep(0.55, 0.95, s), 0.9, far) + rim * 0.5; c += vec3(0.5, 1.6, 2.2) * up;
        gl_FragColor = vec4(c, 1.0 - smoothstep(500.0, 1250.0, p.y)); }` });
  const g = new THREE.CylinderGeometry(1.0, 1.15, 1300, 28, 60, true); g.translate(0, 660, 0); out(new THREE.Mesh(g, tetherAt.cable)).renderOrder = -1;
  // Climbers: ring-shaped cars that ride up the cable.
  const C = new TetherBin(); C.turned(m.car, [[1.4, -3.2], [2.6, -2.9], [3.4, -2], [3.4, 1.6], [2.8, 2.6], [1.4, 3]], 0, 0, 0, 20); C.turned(m.officeB, [[3.43, -0.9], [3.43, 0.3]], 0, 0, 0, 20); C.turned(m.carPale, [[3.42, 0.5], [3.6, 0.55], [3.6, 0.85], [3.42, 0.9]], 0, 0, 0, 20); C.turned(m.pink, [[1.9, -3.1], [2.3, -3.02]], 0, 0, 0, 20); for (let k = 0; k < 3; k++) { const a = k / 3 * 6.2832; C.box(m.carPale, Math.cos(a) * 4.3, -0.6, Math.sin(a) * 4.3, 2.2, 4.4, 3, -a); }
  tetherAt.cars = C.meshes().map(q => { const i = new THREE.InstancedMesh(q.geometry, q.material, 3); i.frustumCulled = false; return out(i); }); tetherUpdate(0);
  // The shaft: a deep round well with rings of light, brighter towards the bottom.
  const DEEP = 150; tetherAt.well ||= new THREE.ShaderMaterial({ side: THREE.BackSide, fog: false, uniforms: { t: time }, vertexShader: 'varying vec3 p; void main() { p = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec3 p; uniform float t; float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      void main() { float a = atan(p.z, p.x) / 6.2831853 * 32.0, y = p.y / 6.0, d = clamp(-p.y / ${DEEP}.0, 0.0, 1.0); vec2 f = fract(vec2(a, y)), c = floor(vec2(a, y)); float seam = smoothstep(0.0, 0.04, f.x) * smoothstep(1.0, 0.96, f.x) * smoothstep(0.0, 0.05, f.y) * smoothstep(1.0, 0.95, f.y);
        vec3 k = vec3(0.030, 0.032, 0.055) * (0.5 + 0.7 * h(c)) * mix(0.3, 1.0, seam); float ring = smoothstep(0.075, 0.03, abs(f.y - 0.5)) * step(0.5, fract(c.y * 0.5 + 0.25)), run = pow(fract(p.y * 0.012 - t * 0.35), 10.0);
        vec3 glow = mix(vec3(0.25, 0.32, 1.1), vec3(0.15, 0.75, 1.2), d); k += glow * ring * (0.8 + 2.0 * run); k += glow * exp(-(1.0 - d) * 3.2) * 1.5; k += vec3(0.9, 0.5, 0.25) * step(0.93, h(c + 3.0)) * step(0.3, f.x) * step(f.x, 0.7) * step(0.25, f.y) * step(f.y, 0.38) * 0.7; gl_FragColor = vec4(k, 1.0); }` });
  const w = new THREE.CylinderGeometry(17.6, 15, DEEP - 3.9, 64, 1, true); w.translate(0, -3.9 - (DEEP - 3.9) / 2, 0); out(new THREE.Mesh(w, tetherAt.well)); { const f = new THREE.CircleGeometry(15, 40); f.rotateX(-Math.PI / 2); f.translate(0, -DEEP, 0); out(new THREE.Mesh(f, glowMat(new THREE.Color(0.35, 0.75, 1.2), 1.6))); }
  tetherAt.haze ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float y; varying vec3 n; varying vec3 v; void main() { y = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); n = normal; v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float y; varying vec3 n; varying vec3 v; void main() { float e = pow(abs(dot(normalize(n), normalize(v))), 1.6); gl_FragColor = vec4(vec3(0.20, 0.42, 0.85) * pow(max(1.0 - y, 0.0), 1.7) * e * 0.20, 1.0); }' });
  { const c = new THREE.CylinderGeometry(9.5, 14, 26, 40, 1, true); c.translate(0, 4, 0); out(new THREE.Mesh(c, tetherAt.haze)).renderOrder = 3; }
  for (const [r, y, k] of [[13.2, -1.6, 1], [10.6, -2.2, 0]]) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, b = (i + 1) / 16 * 6.2832; emitLight(V3(Math.cos(a) * r, y, Math.sin(a) * r), V3(Math.cos(b) * r, y, Math.sin(b) * r), V3(0, 1, 0), k ? NEON.cyan : NEON.violet, 1.6, 7, 15); }
  // Below: the core and its island stand on a column with four struts; the platform sits on the shoulders of a megatower.
  const B = new TetherBin(); B.turned(m.farDark, [[8.2, -4], [8.2, -4.6], [5, -7], [3.4, -12], [3.4, -DEEP]], 0, 0, 0, 24); for (let y = -16; y > -DEEP; y -= 12) B.turned(m.cyan, [[3.45, y], [3.6, y + 0.2], [3.6, y + 0.5], [3.45, y + 0.7]], 0, 0, 0, 24);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); B.beam(m.far, [c * 6, -5, s * 6], [c * 17.4, -15, s * 17.4], 1.8, 1.6); B.bar(m.farPale, [c * 4, -9, s * 4], [c * 17, -22, s * 17], 0.45, 12); }
  B.turned(m.farDark, [[17.6, -4.02], [54, -4.02], [54, -1.2], [61.3, -1.2], [61.5, -1.4], [61.5, -4.3], [62.4, -4.6], [62.4, -7.5], [58, -11], [56, -20], [50, -26]], 0, 0, 0, 72); B.turned(m.violet, [[62.45, -5.7], [62.55, -5.6], [62.55, -5.35], [62.45, -5.25]], 0, 0, 0, 72); for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832, c = Math.cos(a), s = Math.sin(a); B.beam(m.far, [c * 61, -5.5, s * 61], [c * 50.5, -30, s * 50.5], 1.6, 2.2); }
  for (const q of B.meshes()) out(q); { const t = new THREE.InstancedMesh((g => { g.computeVertexNormals(); return g; })(new THREE.CylinderGeometry(50, 54, 236, 40, 1, true).toNonIndexed()), cityMat, 1); t.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -143, 0)); t.frustumCulled = false; out(t); }
}
function tetherUpdate(dt) {
  tetherAt.t += dt; if (tetherAt.time) tetherAt.time.value = tetherAt.t % 1000; const o = tetherUpdate.o ||= new THREE.Object3D();
  tetherAt.cars.forEach(q => { for (let k = 0; k < 3; k++) { const [y, z] = tetherCar(k, tetherAt.t); o.position.set(0, y, 0); o.scale.setScalar(z); o.rotation.y = k; o.updateMatrix(); q.setMatrixAt(k, o.matrix); } q.instanceMatrix.needsUpdate = true; });
}
function tetherSigns() {
  for (const team of [1, 0]) for (const deg of [6, -38]) { const a = deg / 57.2958, s = team ? 1 : -1, x = Math.sin(a) * 57 * s, z = -Math.cos(a) * 57 * s, q = teamSign(TEAM_NAME[team], team ? 'NORTH ANCHOR' : 'SOUTH ANCHOR', TEAM_CSS[team], 10.5, 2.7, 1.3);
    q.position.set(x, 7.7, z); q.rotation.y = Math.atan2(-x, -z); mapAdd(q); const n = V3(-x, 0, -z).normalize(), t = V3(n.z, 0, -n.x).multiplyScalar(5), c = V3(x, 7.7, z).addScaledVector(n, 0.3); emitLight(c.clone().sub(t), c.clone().add(t), n, team ? NEON.red : NEON.cyan, 2.7, SHINE.banner, 16); }
}
THEMES.tether = {
  look: 'tether', sky: true, models: tetherModels, scenery: tetherScenery, update: tetherUpdate, signs: tetherSigns,
  pod: (K, X, b) => { if (!b.reel) podParts(K, X, b, 'space'); },
  // Open air over the city, wide; under the halls' steel roofs it rings.
  room: { level: 0.75, slap: 1, slapHz: 2600,
    tight: { len: 1.1, low: 0.95, high: 0.4, pre: 0.006, ring: 0.022, seed: 67, early: [[0.011, 1], [0.021, 0.9], [0.034, 0.7], [0.052, 0.5], [0.075, 0.4]] },
    wide: { len: 2.1, low: 1.8, high: 0.36, pre: 0.05, ring: 0.004, seed: 71, early: [[0.07, 1.4], [0.13, 1.1], [0.21, 0.8], [0.33, 0.55], [0.48, 0.35]] } },
};

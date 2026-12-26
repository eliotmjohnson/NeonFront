// =====================================================================  map models: how walls, towers, platforms, crates and ceilings are built
// Everything here is looks only: the solid shapes stay the plain blocks in BLOCKS, and every part keeps within
// MODEL.out of them (sticking out) or MODEL.in (set back), so what you see is what stops you and your bullets.
// Parts are merged into one mesh per material for the whole map. 'ultra' adds a second set (bolts, clamps, fine ribs).
const MODEL = {
  out: 0.045,        // furthest a part may stand out from its block (m)
  in: 0.05,          // how far panels are set back between the frames (m)
  bevel: 0.012,      // width of the worn edge on frames and panels (m)
  crateIn: 0.045,    // depth of the crates' recessed sides (m)
  chunk: 24,         // the map is cut into squares this wide (m), so what's off screen costs nothing
  coffer: 0.32,      // Spire: how far the ceiling panels sit above the beams (m)
};
class PartKit {
  constructor() { this.b = new Map(); }
  // A frame to build in: `o` is the corner, `r` along the face, `n` outward (both unit, level). uw / vh: metres per texture repeat.
  at(o, r, n, uw = 3, vh = 5) { this.o = o; this.r = r; this.n = n; this.uw = uw; this.vh = vh; this.lay = 0; return this; }
  put(mat, pts, nor, lay = null) {   // lay: [start] for level surfaces, textured by position; edges just carry on the face's texture
    const { o, r, n } = this, key = this.whole ? 0 : Math.floor(o[0] / MODEL.chunk) * 64 + Math.floor(o[2] / MODEL.chunk);
    let set = this.b.get(mat); if (!set) this.b.set(mat, set = new Map()); let d = set.get(key); if (!d) set.set(key, d = { p: [], n: [], u: [], i: [] });
    const base = d.p.length / 3, W = (a, b, c) => [r[0] * a + n[0] * c, b, r[2] * a + n[2] * c], N = W(...nor), P = pts.map(q => W(...q));
    const ax = Math.abs(nor[1]) > 0.8 ? 1 : Math.abs(nor[0]) > 0.8 ? 0 : 2;
    for (let k = 0; k < pts.length; k++) {
      const q = pts[k], s = ax === 0 ? q[2] : q[0], t = lay ? q[2] + lay[0] * this.vh : q[1];
      d.p.push(o[0] + P[k][0], o[1] + P[k][1], o[2] + P[k][2]); d.n.push(...N); d.u.push(s / this.uw, this.vMap && !lay ? this.vMap[0] + t * this.vMap[1] : t / this.vh);
    }
    const e = P[1].map((v, i) => v - P[0][i]), f = P[2].map((v, i) => v - P[0][i]);   // wind it to face along its normal
    const back = (e[1] * f[2] - e[2] * f[1]) * N[0] + (e[2] * f[0] - e[0] * f[2]) * N[1] + (e[0] * f[1] - e[1] * f[0]) * N[2] < 0;
    for (let k = 2; k < pts.length; k++) back ? d.i.push(base, base + k, base + k - 1) : d.i.push(base, base + k - 1, base + k);
    return this;
  }
  // A raised part: across u0..u1, up v0..v1, from depth n0 out to n1, with a bevelled front edge. No back.
  box(mat, u0, u1, v0, v1, n0, n1, bevel = MODEL.bevel) {
    const b = bevel < 0.006 ? 0 : Math.min(bevel, (u1 - u0) * 0.35, (v1 - v0) * 0.35, (n1 - n0) * 0.8), m = n1 - b, S = Math.SQRT1_2;
    const a = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], c = [[u0 + b, v0 + b], [u1 - b, v0 + b], [u1 - b, v1 - b], [u0 + b, v1 - b]], N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    this.put(mat, c.map(([x, y]) => [x, y, n1]), [0, 0, 1]);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4, [x, y] = N[k];
      if (b > 0.001) this.put(mat, [[...a[k], m], [...a[j], m], [...c[j], n1], [...c[k], n1]], [x * S, y * S, S]);
      if (m > n0 + 0.004) this.put(mat, [[...a[k], n0], [...a[j], n0], [...a[j], m], [...a[k], m]], [x, y, 0]);
    }
    return this;
  }
  flat(mat, u0, u1, v0, v1, n) { return this.put(mat, [[u0, v0, n], [u1, v0, n], [u1, v1, n], [u0, v1, n]], [0, 0, 1]); }
  top(mat, u0, u1, n0, n1, v, up = 1) { return this.put(mat, [[u0, v, n0], [u1, v, n0], [u1, v, n1], [u0, v, n1]], [0, up, 0], [this.lay || 0]); }
  // Round bar or pipe between two heights ('v') or along the face ('u'); c is where its middle is across the other way.
  pipe(mat, dir, a, b, c, n, rad, seg = 8) {
    const P = (l, k) => { const x = c + Math.cos(k) * rad, z = n + Math.sin(k) * rad; return dir === 'v' ? [x, l, z] : [l, x, z]; };
    for (let i = 0; i < seg; i++) { const k = i / seg * Math.PI * 2, j = (i + 1) / seg * Math.PI * 2, m = (k + j) / 2; if (Math.sin(m) < -0.6) continue; this.put(mat, [P(a, k), P(b, k), P(b, j), P(a, j)], dir === 'v' ? [Math.cos(m), 0, Math.sin(m)] : [0, Math.cos(m), Math.sin(m)]); }
    return this;
  }
  bolt(mat, u, v, n, r = 0.014, h = 0.008) {
    const q = [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]);
    this.put(mat, q.map(([x, y]) => [u + x, v + y, n + h]), [0, 0, 1]);
    for (let i = 0; i < 6; i++) { const a = q[i], b = q[(i + 1) % 6], m = (i + 0.5) * Math.PI / 3; this.put(mat, [[u + a[0], v + a[1], n], [u + b[0], v + b[1], n], [u + b[0], v + b[1], n + h], [u + a[0], v + a[1], n + h]], [Math.cos(m), Math.sin(m), 0]); }
    return this;
  }
  // Profiled sheet: trapezoid ribs running up the face.
  sheet(mat, u0, u1, v0, v1, n0, n1, pitch) {
    const c = Math.max(1, Math.round((u1 - u0) / pitch)), p = (u1 - u0) / c, L = Math.hypot(p * 0.15, n1 - n0), sx = (n1 - n0) / L, sz = p * 0.15 / L;
    for (let i = 0; i < c; i++) { const x = u0 + i * p, X = [0, 0.2, 0.35, 0.65, 0.8, 1].map(k => x + k * p), Z = [n0, n0, n1, n1, n0, n0], N = [[0, 0, 1], [-sx, 0, sz], [0, 0, 1], [sx, 0, sz], [0, 0, 1]];
      for (let k = 0; k < 5; k++) this.put(mat, [[X[k], v0, Z[k]], [X[k + 1], v0, Z[k + 1]], [X[k + 1], v1, Z[k + 1]], [X[k], v1, Z[k]]], N[k]); }
    return this;
  }
  louvre(mat, u0, u1, v0, v1, n0, n1, n) {   // slats leaning outward, dark gaps between
    const h = (v1 - v0) / n; for (let i = 0; i < n; i++) { const a = v0 + i * h, L = Math.hypot(h * 0.7, n1 - n0); this.put(mat, [[u0, a, n1], [u1, a, n1], [u1, a + h * 0.7, n0], [u0, a + h * 0.7, n0]], [0, (n1 - n0) / L, h * 0.7 / L]); this.put(mat, [[u0, a, n0], [u1, a, n0], [u1, a, n1], [u0, a, n1]], [0, -1, 0]); }
    return this;
  }
  frame(mat, u0, u1, v0, v1, w, n0, n1) { return this.box(mat, u0, u1, v0, v0 + w, n0, n1).box(mat, u0, u1, v1 - w, v1, n0, n1).box(mat, u0, u0 + w, v0 + w, v1 - w, n0, n1).box(mat, u1 - w, u1, v0 + w, v1 - w, n0, n1); }
  geometries() {
    return [...this.b].flatMap(([mat, set]) => [...set.values()].map(d => { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', d.p, 3], ['normal', d.n, 3], ['uv', d.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); if (d.c) g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); return [mat, g]; }));
  }
}
function modelMat() { if (modelMat.m) return modelMat.m; modelMats(); for (const [k, n] of [['dark', 3], ['steel', 4], ['gap', 5]]) layer(giLit(modelMat.m[k]), n); return modelMat.m; }
function modelMats() {   // the two plain ones the kit needs besides MAT; made once, nothing new to light
  return modelMat.m ||= { gap: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0.1, roughness: 0.95, envMapIntensity: 0.2 }), steel: new THREE.MeshStandardMaterial({ color: 0x6d6f70, metalness: 0.75, roughness: 0.5 }), dark: new THREE.MeshStandardMaterial({ color: 0x2a2b2c, metalness: 0.35, roughness: 0.6 }),
    solid: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) };
}
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Every open side of a block of `kind` cells: calls fn(x, y, right, normal, corner, leftEnds, rightEnds, isOutside, A, B); A..B: the part of the side left by cut-off corners.
function eachSide(M, kind, open, fn) {
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.at(x, y) === kind) for (const [dx, dy] of DIRS4) {
    const out = x + dx < 0 || y + dy < 0 || x + dx >= M.w || y + dy >= M.h, c = out ? '~' : M.at(x + dx, y + dy);
    if (!open(c, out)) continue;
    const r = [dy, 0, -dx], n = [dx, 0, dy], p = M.toWorld(x, y), o = [p.x + (n[0] - r[0]) * CELL / 2, p.y, p.z + (n[2] - r[2]) * CELL / 2];
    // Does the wall end here (a corner you can see round, or a doorway), or carry straight on?
    const same = s => { const a = x + r[0] * s, b = y + r[2] * s; return a >= 0 && b >= 0 && a < M.w && b < M.h && (M.at(a, b) === kind); };
    const b = M === MAP ? BLOCK_AT.get(y * M.w + x) : null, cut = s => b?.corners?.find(c => c.sx === n[0] + r[0] * s && c.sz === n[2] + r[2] * s)?.R || 0;
    fn(x, y, r, n, o, !same(-1), !same(1), out, cut(-1), CELL - cut(1));
  }
}
const cellRnd = (x, y, k = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

// ---- narrow pieces of a side: the same bands as the full sides, without doors and louvres. Also the facets of round and cut corners.
function plainSide(K, kind, A, B) {
  const m = modelMat(), S = m.steel, D = m.dark, i = MODEL.in, a = A + 0.012, b = B - 0.012;
  if (kind === '#') { const W = MAT.wall; K.flat(W, A - 0.03, B + 0.03, 0, 5, -i).box(D, A, B, 0, 0.16, -i, 0.03).box(W, A, B, 0.19, 0.42, -i, 0.012).box(W, a, b, 0.45, 2.44, -i, 0.004).box(W, A, B, 2.46, 2.58, -i, 0.02).flat(D, A, B, 2.6, 2.86, -i + 0.004).box(S, A, B, 2.6, 2.625, -i, 0.03, 0.004).box(S, A, B, 2.83, 2.855, -i, 0.03, 0.004).box(W, a, b, 2.88, 4.18, -i, 0.004).box(W, A, B, 4.2, 4.31, -i, 0.03).flat(D, A, B, 4.31, 4.49, 0).box(W, A, B, 4.49, 4.6, -i, 0.03).box(W, A, B, 4.63, 4.86, -i, 0.01).box(D, A, B, 4.88, 5, -i, MODEL.out); }
  else if (kind === 'H') { const W = MAT.tower; K.flat(W, A - 0.03, B + 0.03, 0, 9, -i).box(D, A, B, 0, 0.3, -i, 0.035).box(W, a, b, 0.33, 2.02, -i, 0.004).box(W, a, b, 2.04, 3.08, -i, 0.004).box(D, A, B, 3.1, 3.14, -i, 0.03).flat(D, A, B, 3.14, 3.26, 0).box(D, A, B, 3.26, 3.3, -i, 0.03).box(W, a, b, 3.33, 5.3, -i, 0.004).box(D, A, B, 5.34, 5.46, -i, 0.03).box(W, a, b, 5.48, 7.05, -i, 0.004).box(W, a, b, 7.07, 8.66, -i, 0.004).flat(D, A, B, 8.7, 8.93, 0).box(D, A, B, 8.94, 9, -i, 0.045); }
  else { const W = MAT.plat; K.flat(W, A - 0.03, B + 0.03, 0, 2.5, -i).box(D, A, B, 0, 0.14, -i, 0.03).box(W, a, b, 0.17, 2.07, -i, 0).box(W, A, B, 2.1, 2.37, -i, 0.03, 0.02).flat(D, A, B, 2.37, 2.5, 0); }
}
// Every facet of a block's cut-off corners: fn(start, right, normal, width).
function eachFacet(b, fn) {
  for (const c of b.corners || []) { const v = cornerPts(b, c); for (let i = 0; i < c.n; i++) { let [p, q] = [v[i], v[i + 1]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = (i + 0.5) / c.n * Math.PI / 2, n = [c.sx * Math.cos(a), 0, c.sz * Math.sin(a)], r = [n[2], 0, -n[0]]; if ((q[0] - p[0]) * r[0] + (q[1] - p[1]) * r[2] < 0) [p, q] = [q, p]; fn(p, r, n, l); } }
}

// ---- walls, 5 m: kick plate, lower panels, service rail, upper panels, light channel, coping
function wallSide(K, X, x, y, L, R, theme, A = 0, B = CELL) {
  const m = modelMat(), W = MAT.wall, S = m.steel, D = m.dark, G = m.gap, i = MODEL.in, o = MODEL.out, post = 0.13, { r, n } = K;
  if (theme === 'office') return officeWall(K, X, x, y, L, R, A, B, B - A < 1);
  if (B - A < 1.2) return plainSide(K, '#', A, B);
  K.flat(W, A, B, 0, 5, -i);
  K.box(D, A, B, 0, 0.16, -i, 0.03).box(W, A, B, 0.19, 0.42, -i, 0.012);
  K.box(W, A, B, 2.46, 2.58, -i, 0.02).box(W, A, B, 4.2, 4.31, -i, 0.03).box(W, A, B, 4.49, 4.6, -i, 0.03).flat(D, A, B, 4.31, 4.49, 0);
  K.box(W, A, B, 4.63, 4.86, -i, 0.01).box(D, A, B, 4.88, 5, -i, o);
  // Ends of a wall (corners and doorways) get a heavy jamb; joints in a long wall a slim cover strip, or a rib on the hull.
  const jamb = (a, b) => { K.box(W, a, b, 0.42, 4.2, -i, 0.03, 0.02); for (const v of [0.6, 1.8, 3, 4]) X.bolt(S, (a + b) / 2, v, 0.03); };
  if (L) jamb(A, A + 0.2); else if (theme === 'space') K.box(W, 0, post, 0.42, 4.2, -i, 0.04, 0.03); else K.box(D, 0, 0.035, 0.42, 4.2, -i, 0.012);
  if (R) jamb(B - 0.2, B); else if (theme === 'space') K.box(W, CELL - post, CELL, 0.42, 4.2, -i, 0.04, 0.03); else K.box(D, CELL - 0.035, CELL, 0.42, 4.2, -i, 0.012);
  const a = A + (L ? 0.2 : theme === 'space' ? post : 0.035) + 0.015, b = B - (R ? 0.2 : theme === 'space' ? post : 0.035) - 0.015, mid = (a + b) / 2, q = b - a < 2.3 ? 0.2 + 0.2 * cellRnd(x, y) : cellRnd(x, y);
  const panel = (u0, u1, v0, v1) => { K.box(W, u0, u1, v0, v1, -i, 0.004); for (const u of [u0 + 0.06, u1 - 0.06]) for (const v of [v0 + 0.06, (v0 + v1) / 2, v1 - 0.06]) X.bolt(S, u, v, 0.004); };
  // Lower bay
  if (q < 0.42) { panel(a, mid - 0.008, 0.45, 2.44); panel(mid + 0.008, b, 0.45, 2.44);  if (q > 0.27) { const c = q > 0.345 ? (a + mid) / 2 : (mid + b) / 2, z = o - 0.092 / 2; POWER_AT.push([K.o[0] + r[0] * c + n[0] * z, 1.12, K.o[2] + r[2] * c + n[2] * z, 1, 1, 1, Math.atan2(n[0], n[2])]); } }
  else if (q < 0.6) {   // service hatch: frame, door, two hinges, a lever
    panel(a, a + 0.62, 0.45, 2.44); panel(b - 0.62, b, 0.45, 2.44); const u0 = a + 0.635, u1 = b - 0.635;
    K.flat(G, u0, u1, 0.45, 2.44, -i + 0.004).frame(D, u0, u1, 0.45, 2.44, 0.07, -i, 0.02).box(W, u0 + 0.085, u1 - 0.085, 0.535, 2.355, -i, -0.006, 0.02);
    for (const v of [0.8, 2]) K.pipe(S, 'v', v, v + 0.16, u0 + 0.085, 0, 0.018, 8);
    K.box(D, u1 - 0.24, u1 - 0.14, 1.28, 1.6, -0.006, 0.006).pipe(S, 'v', 1.32, 1.56, u1 - 0.19, 0.024, 0.012, 8);
    for (const v of [0.62, 2.27]) for (const u of [u0 + 0.16, u1 - 0.16]) X.bolt(S, u, v, -0.006, 0.018);
  } else if (q < 0.8) {   // air intake: louvres in a frame over a plain panel
    panel(a, mid - 0.008, 0.45, 2.44); panel(mid + 0.008, b, 0.45, 1.3); K.flat(G, mid + 0.008, b, 1.316, 2.44, -i + 0.003).frame(D, mid + 0.008, b, 1.316, 2.44, 0.06, -i, 0.018).louvre(W, mid + 0.07, b - 0.06, 1.38, 2.38, -i + 0.004, 0.004, 11);
  } else {   // pipe chase: three risers clamped in a channel
    panel(a, b - 0.78, 0.45, 2.44); const u0 = b - 0.765; K.flat(D, u0, b, 0.42, 2.46, -i + 0.004).box(W, u0, u0 + 0.05, 0.45, 2.44, -i, 0.01).box(W, b - 0.05, b, 0.45, 2.44, -i, 0.01);
    for (const [u, r, t] of [[0.17, 0.045, S], [0.35, 0.045, S], [0.52, 0.03, D], [0.63, 0.022, S]]) K.pipe(t, 'v', 0.42, 2.46, u0 + u, -0.004, r, 10);
    for (const v of [0.85, 1.95]) K.box(D, u0 + 0.07, b - 0.07, v, v + 0.05, -i, o - 0.002, 0.004);
  }
  // Service rail: a cable tray along the wall at 2.6-2.8 m, held by a bracket every metre and a half
  K.flat(D, a, b, 2.6, 2.86, -i + 0.004).box(S, a, b, 2.6, 2.625, -i, 0.03, 0.004).box(S, a, b, 2.83, 2.855, -i, 0.03, 0.004);
  for (const [v, r, t] of [[2.665, 0.022, D], [2.715, 0.026, G], [2.772, 0.02, D]]) K.pipe(t, 'u', a, b, v, -0.008, r, 7);
  for (const u of [a + 0.35, b - 0.35]) K.box(S, u - 0.02, u + 0.02, 2.6, 2.855, -i, 0.034, 0.004);
  // Upper bay: profiled sheet or plain panels, the same for a whole run so it reads as one building
  if (theme === 'dock') { K.sheet(W, a, b, 2.88, 4.2, -i, -0.004, 0.32); for (let u = a + 0.1; u < b; u += 0.4) { X.bolt(S, u, 2.95, -0.004, 0.011); X.bolt(S, u, 4.12, -0.004, 0.011); } }
  else { panel(a, mid - 0.008, 2.88, 4.18); panel(mid + 0.008, b, 2.88, 4.18); if (theme === 'space' && q > 0.5) K.frame(D, mid + 0.2, b - 0.2, 3.15, 3.9, 0.05, 0.004, 0.022); }
  X.box(S, A + 0.4, B - 0.4, 4.7, 4.76, 0.01, 0.018, 0.003);
}
// The boundary wall's far side, only ever seen from the menu camera: the big shapes, no fittings.
function outerSide(K) { const W = MAT.wall, D = modelMat().dark; K.flat(W, 0, CELL, 0, 5, 0).box(D, 0, CELL, 4.8, 5, 0, 0.045).box(W, 0, 0.2, 0, 4.8, 0, 0.045).top(D, 0, CELL, 0, 0.045, 5); }
// ---- towers, 9 m: plinth, tall bays between ribs, machinery louvres, parapet; roofs are in 02k_shapes.js
function towerSide(K, X, x, y, L, R, A = 0, B = CELL) {
  const m = modelMat(), W = MAT.tower, S = m.steel, D = m.dark, G = m.gap, i = MODEL.in, a = A + (L ? 0.24 : 0.07), b = B - (R ? 0.24 : 0.07), q = cellRnd(x, y, 3);
  if (B - A < 1.2) return plainSide(K, 'H', A, B);
  K.flat(W, A, B, 0, 9, -i).box(D, A, B, 0, 0.3, -i, 0.035);
  K.box(W, A, a, 0.3, 3.1, -i, 0.035, 0.022).box(W, b, B, 0.3, 3.1, -i, 0.035, 0.022).box(W, A, a, 3.3, 8.68, -i, 0.035, 0.022).box(W, b, B, 3.3, 8.68, -i, 0.035, 0.022);
  K.box(D, A, B, 3.1, 3.14, -i, 0.03).flat(D, A, B, 3.14, 3.26, 0).box(D, A, B, 3.26, 3.3, -i, 0.03).flat(D, A, B, 8.7, 8.93, 0).box(D, A, B, 8.94, 9, -i, 0.045);
  const u0 = a + 0.015, u1 = b - 0.015, w = (u1 - u0) / 3;
  for (let k = 0; k < 3; k++) { const p = u0 + k * w; K.box(W, p + 0.006, p + w - 0.006, 0.33, 2.02, -i, 0.004).box(W, p + 0.006, p + w - 0.006, 2.04, 3.08, -i, 0.004); for (const v of [0.42, 1.93, 2.13, 2.99]) for (const u of [p + 0.06, p + w - 0.06]) X.bolt(S, u, v, 0.004); }
  if (q < 0.6) K.flat(G, u0, u1, 3.33, 5.3, -i + 0.003).louvre(W, u0 + 0.05, u1 - 0.05, 3.42, 5.22, -i + 0.004, 0.008, 14).frame(D, u0, u1, 3.33, 5.3, 0.07, -i, 0.022).box(D, (u0 + u1) / 2 - 0.03, (u0 + u1) / 2 + 0.03, 3.4, 5.23, -i, 0.016);
  else K.box(W, u0, u1, 3.33, 5.3, -i, 0.004);
  K.box(D, A, B, 5.34, 5.46, -i, 0.03).sheet(W, u0, u1, 5.48, 8.66, -i, 0.004, 0.24);
  K.pipe(S, 'v', 0.3, 8.68, u1 - 0.1, 0.012, 0.03, 9); for (let v = 1; v < 8.6; v += 1.5) K.box(D, u1 - 0.15, u1 - 0.05, v, v + 0.045, -i, 0.044, 0.004);
}
// ---- platforms, 2.5 m: beams on posts, ribbed infill, a non-slip nosing round the top
function platSide(K, X, x, y, L, R, A = 0, B = CELL) {
  const m = modelMat(), W = MAT.plat, S = m.steel, D = m.dark, i = MODEL.in, a = A + (L ? 0.2 : 0.08), b = B - (R ? 0.2 : 0.08), mid = (a + b) / 2;
  if (B - A < 1.2) return plainSide(K, 'P', A, B);
  K.flat(W, A, B, 0, 2.5, -i).box(D, A, B, 0, 0.14, -i, 0.03).box(W, A, B, 2.1, 2.37, -i, 0.03, 0.02).flat(D, A, B, 2.37, 2.5, 0);
  K.box(W, A, a, 0.14, 2.1, -i, 0.03, 0.02).box(W, b, B, 0.14, 2.1, -i, 0.03, 0.02).box(W, mid - 0.06, mid + 0.06, 0.14, 2.1, -i, 0.02, 0.015);
  const bay = (u0, u1, k) => { if (k < 0.55) K.sheet(W, u0, u1, 0.17, 2.07, -i, -0.006, 0.17); else { K.box(W, u0, u1, 0.17, 1.2, -i, 0).box(W, u0, u1, 1.22, 2.07, -i, 0); for (const v of [0.26, 1.11, 1.31, 1.98]) for (const u of [u0 + 0.07, u1 - 0.07]) X.bolt(S, u, v, 0); } };
  bay(a + 0.015, mid - 0.075, cellRnd(x, y, 1)); bay(mid + 0.075, b - 0.015, cellRnd(x, y, 2));
  for (const u of [(A + a) / 2, mid, (b + B) / 2]) for (const v of [2.16, 2.31]) X.bolt(S, u, v, 0.03, 0.018);
}
// ---- crates: 'm' (2.4 x 2.4 x 1.9) and 'c' (2.55 x 1.65 x 1.05), built once each and repeated
function crateParts(w, h, d, tall, fine) {
  const K = new PartKit(), m = modelMat(), W = MAT.cover, S = m.steel, D = m.dark, i = MODEL.crateIn, e = 0.02; K.whole = true;
  for (const [r, n, a, b, door] of [[[1, 0, 0], [0, 0, 1], w, d, 1], [[-1, 0, 0], [0, 0, -1], w, d, 1], [[0, 0, -1], [1, 0, 0], d, w, 0], [[0, 0, 1], [-1, 0, 0], d, w, 0]]) {
    K.at([-r[0] * a / 2 + n[0] * b / 2, -h / 2, -r[2] * a / 2 + n[2] * b / 2], r, n, a, h);
    const plain = f => { K.vMap = [0.64, 0.17 / h]; f(); K.vMap = null; };
    const lid = h * 0.84, foot = 0.12, p = 0.12;
    if (fine) {
      for (const u of [p / 2, a - p / 2]) for (const v of [foot + 0.18, lid - 0.12]) K.bolt(S, u, v, 0.005, 0.015);
      if (!tall) for (let u = 0.3; u < a - 0.2; u += 0.3) K.bolt(S, u, lid + h * 0.08, 0.004, 0.011);
      continue;
    }
    K.flat(W, 0, a, 0, h, -i).box(W, 0, a, lid + 0.012, h - 0.004, -i, 0.004).box(W, p, a - p, foot, foot + 0.09, -i, 0.004).box(W, 0, p, foot, lid, -i, 0.004).box(W, a - p, a, foot, lid, -i, 0.004).box(D, 0.16, a - 0.16, 0.02, foot - 0.01, -i, -0.012);
    for (const u of [0, a - 0.17]) for (const v of [0, h - 0.13]) { K.box(D, u, u + 0.17, v, v + 0.13, -i, e, 0.01); K.flat(m.gap, u + 0.055, u + 0.115, v + 0.035, v + 0.095, e + 0.001); }   // corner castings with their lifting holes
    const v0 = foot + 0.1, v1 = lid - 0.01;
    if (tall && door) {   // two doors with locking bars
      const c = a / 2; for (const [u0, u1] of [[p + 0.01, c - 0.006], [c + 0.006, a - p - 0.01]]) { K.box(W, u0, u1, v0, v1, -i, -0.014); const t = (u0 + u1) / 2;
        for (const u of [t - 0.22, t + 0.22]) { K.pipe(S, 'v', v0 + 0.02, v1 - 0.02, u, 0, 0.016, 8); for (const v of [v0 + 0.1, (v0 + v1) / 2, v1 - 0.14]) K.box(D, u - 0.035, u + 0.035, v, v + 0.05, -0.014, 0.018, 0.004); }
        K.box(S, t - 0.22, t - 0.02, 0.86, 0.9, -0.004, 0.018, 0.004); }
    } else if (tall) plain(() => K.sheet(W, p, a - p, v0, v1, -i, -0.006, 0.18));
    else {   // equipment case: ribbed sides, a sunk handle, two over-centre latches on the lid
      plain(() => K.sheet(W, p, a - p, v0, v1, -i, -0.012, 0.3)); const c = a / 2; K.box(D, c - 0.17, c + 0.17, 0.42, 0.62, -i, 0.002).flat(m.gap, c - 0.14, c + 0.14, 0.445, 0.595, 0.003).pipe(S, 'u', c - 0.12, c + 0.12, 0.54, 0.012, 0.012, 8);
      if (door) for (const u of [a * 0.24, a * 0.76]) K.box(S, u - 0.045, u + 0.045, lid - 0.13, lid + 0.08, -i, 0.016, 0.006).box(D, u - 0.03, u + 0.03, lid - 0.1, lid - 0.02, 0.016, 0.026, 0.004);
    }
  }
  if (!fine) { K.at([0, h / 2, 0], [1, 0, 0], [0, 0, 1], w, d / 0.2); K.lay = 0.71; K.top(W, -w / 2, w / 2, -d / 2, d / 2, 0); if (tall) for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.3) K.put(W, [[x, 0.012, -d / 2 + 0.2], [x + 0.12, 0.012, -d / 2 + 0.2], [x + 0.12, 0.012, d / 2 - 0.2], [x, 0.012, d / 2 - 0.2]], [0, 1, 0], [0.71]); }
  return K.geometries();
}
// ---- scanned props
const PROP_MAT = {}, POWER_AT = [];
function propMat(id) { const T = MODEL_MAPS; return PROP_MAT[id] ??= giLit(new THREE.MeshStandardMaterial({ map: T[`p_${id}_c`], normalMap: T[`p_${id}_n`], roughnessMap: T[`p_${id}_o`], metalnessMap: T[`p_${id}_o`], metalness: 0.7, roughness: 1, vertexColors: id === 'case', color: id === 'power' ? 0x8d8d98 : 0xffffff }), { off: 0.1 }); }
// 2 x 2 x 2 big cases, latches outward, each a few millimetres out of line and in its own shade. Faces that only touch other cases are left out.
function caseStack() {
  const src = assetGeo('props', MODEL_META.props.case).toNonIndexed(), P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, r = seeded(71), p = [], n = [], u = [], col = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) {
    const a = (z ? 0 : Math.PI) + (r() - 0.5) * 0.016, c = Math.cos(a), s = Math.sin(a), ox = (x - 0.5) * 1.275 + (r() - 0.5) * 0.02, oz = (z - 0.5) * 0.825 + (r() - 0.5) * 0.02, oy = y * 0.525 - 0.525, shade = 0.78 + r() * 0.4;
    const turn = (A, i) => [A.getX(i) * c + A.getZ(i) * s, A.getY(i), A.getZ(i) * c - A.getX(i) * s];
    for (let i = 0; i < P.count; i += 3) {
      const f = [0, 1, 2].map(k => turn(N, i + k)), m = [0, 1, 2].map(j => (f[0][j] + f[1][j] + f[2][j]) / 3);
      if (m[1] < -0.8 || (m[0] > 0.8 && !x) || (m[0] < -0.8 && x) || (m[2] > 0.8 && !z) || (m[2] < -0.8 && z)) continue;
      for (let k = 0; k < 3; k++) { const q = turn(P, i + k); p.push(q[0] + ox, Math.min(q[1] + oy, 0.525), q[2] + oz); n.push(...f[k]); u.push(U.getX(i + k), U.getY(i + k)); col.push(shade, shade, shade); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex([...Array(p.length / 3).keys()]); return g;
}
// ---- what's under the edge of a floating deck: fascia, then hull ribs well below where anyone stands
function deckEdges(K, M, theme) {
  const m = modelMat(), W = MAT.wall, S = m.steel, D = m.dark;
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.hasFloor(x, y)) for (const [dx, dy] of DIRS4) {
    if (M.hasFloor(x + dx, y + dy)) continue;
    const r = [dy, 0, -dx], n = [dx, 0, dy], p = M.toWorld(x, y); K.at([p.x + (n[0] - r[0]) * 1.5, p.y - 4, p.z + (n[2] - r[2]) * 1.5], r, n);
    K.box(D, 0, CELL, 3.72, 3.96, -0.01, 0.035, 0.015).box(W, 0, 1.49, 2.5, 3.69, -0.01, 0.02).box(W, 1.51, CELL, 2.5, 3.69, -0.01, 0.02).box(D, 0, CELL, 2.28, 2.46, -0.01, 0.045, 0.02);
    K.pipe(S, 'u', 0, CELL, 1.95, 0.04, 0.06, 9).pipe(S, 'u', 0, CELL, 1.75, 0.03, 0.045, 9);
    if (theme === 'space') for (const u of [0.02, 1.4]) K.box(W, u, u + 0.2, 0, 2.28, -0.01, 0.16, 0.05); else for (const u of [0.1, 1.45]) K.box(D, u, u + 0.12, 0, 2.28, -0.01, 0.1, 0.03);
  }
}
// ---- Spire: beams level with the 5 m ceiling, panels, ducts and trays recessed between them
function ceilingParts(K, X, M) {
  const m = modelMat(), W = MAT.ceiling, S = m.steel, D = m.dark, C = M.ceiling, H = MODEL.coffer, x0 = -M.w * CELL / 2, z0 = -M.h * CELL / 2, Wd = M.w * CELL, Dp = M.h * CELL;
  // Built lying down: 'u' is east, 'n' points at the floor.
  const beam = (cx, cz, sx, sz, lo, hi, mat, uw = 3) => { const a = cx - sx / 2, b = cx + sx / 2, c = cz - sz / 2, d = cz + sz / 2; K.at([0, 0, 0], [1, 0, 0], [0, 0, 1], uw, uw); K.top(mat, a, b, c, d, lo, -1).put(mat, [[a, lo, d], [b, lo, d], [b, hi, d], [a, hi, d]], [0, 0, 1]).put(mat, [[a, lo, c], [b, lo, c], [b, hi, c], [a, hi, c]], [0, 0, -1]).put(mat, [[b, lo, c], [b, lo, d], [b, hi, d], [b, hi, c]], [1, 0, 0]).put(mat, [[a, lo, c], [a, lo, d], [a, hi, d], [a, hi, c]], [-1, 0, 0]); };
  for (let i = 0; i <= M.w; i++) beam(clamp(x0 + i * CELL, x0 + 0.1, -x0 - 0.1), 0, i % 2 ? 0.06 : 0.2, Dp, C + (i % 2 ? 0.1 : 0), C + H, i % 2 ? D : W);
  for (let j = 0; j <= M.h; j++) beam(0, clamp(z0 + j * CELL, z0 + 0.1, -z0 - 0.1), Wd, j % 2 ? 0.06 : 0.2, C + (j % 2 ? 0.1 : 0.004), C + H, j % 2 ? D : W);
  for (const lane of [3, M.w - 4]) {   // a duct and a cable tray down each side lane
    const x = x0 + (lane + 0.32) * CELL; beam(x, 0, 0.5, Dp, C + 0.09, C + H, S, 2); for (let z = z0 + 1; z < -z0; z += 1.5) beam(x, z, 0.56, 0.05, C + 0.075, C + H, D);
    const t = x0 + (lane - 0.3) * CELL; for (const s of [-0.18, 0.18]) beam(t + s, 0, 0.025, Dp, C + 0.09, C + 0.16, S); for (let z = z0 + 0.5; z < -z0; z += 0.5) beam(t, z, 0.36, 0.03, C + 0.12, C + 0.135, S); for (const s of [-0.1, -0.02, 0.07]) beam(t + s, 0, 0.055, Dp, C + 0.14, C + 0.19, D);
  }
}
// Window frames (outer glass) with a hand rail on the line where the glass stops you.
function windowFrames(K, M) {
  const m = modelMat(), S = m.steel, D = m.dark;
  eachSide(M, 'W', (c, out) => !out && c !== 'W' && c !== '#', (x, y, r, n, o) => {
    if (x && y && x < M.w - 1 && y < M.h - 1) return;
    K.at(o, r, n).pipe(S, 'u', 0, CELL, 1.02, -0.04, 0.024, 9).pipe(S, 'u', 0, CELL, 0.55, -0.04, 0.012, 7); for (const u of [0.03, 1.5]) K.box(D, u - 0.018, u + 0.018, 0, 1.0, -0.06, -0.015, 0.004).box(D, u - 0.05, u + 0.05, 0, 0.02, -0.1, 0, 0.004);
    K.at([o[0] - n[0] * 1.5, 0, o[2] - n[2] * 1.5], r, n).box(D, 0, CELL, 2.96, 3.04, -0.05, 0.06, 0.01).box(D, 0, CELL, 4.8, 5, -0.05, 0.08, 0.01).box(D, 1.47, 1.53, 0.16, 4.8, -0.04, 0.05, 0.01);
  });
}
function pylonParts(K, X, M) {   // neon pylons: base plate, core with four fins, cap; all inside the 0.75 m block
  const m = modelMat(); for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.at(x, y) === 'L') { const p = M.toWorld(x, y);
    for (const [r, n] of [[[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, -1]], [[0, 0, -1], [1, 0, 0]], [[0, 0, 1], [-1, 0, 0]]]) {
      X.at([p.x, p.y, p.z], r, n); K.at([p.x, p.y, p.z], r, n).box(m.dark, -0.4, 0.4, 0, 0.09, 0, 0.4, 0.015).top(m.dark, -0.4, 0.4, 0, 0.4, 0.09).box(m.dark, -0.05, 0.05, 0.09, 6.42, 0.3, 0.39, 0.012).box(m.dark, -0.38, 0.38, 6.42, 6.5, 0, 0.38, 0.015).top(m.dark, -0.38, 0.38, 0, 0.38, 6.5);
      for (const u of [-0.3, 0.3]) X.bolt(m.steel, u, 0.045, 0.4, 0.02); } }
}

// The standard walls, towers, platforms and roofs (a theme's models() can call it for parts it doesn't draw itself).
function standardModels(K, X, M, theme) {
  eachSide(M, '#', c => c !== '#', (x, y, r, n, o, L, R, out, A, B) => { for (const k of [K, X]) k.at(o, r, n, 3, 5); if (out) outerSide(K); else wallSide(K, X, x, y, L, R, theme, A, B); });
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if ('#HP'.includes(M.at(x, y))) { const p = M.toWorld(x, y), c = M.at(x, y); const b = BLOCK_AT.get(y * M.w + x), mat = c === '#' ? MAT.wall : c === 'H' ? MAT.tower : MAT.plat, pts = b?.corners ? blockPoly(b) : [[p.x + 1.5, p.z + 1.5], [p.x - 1.5, p.z + 1.5], [p.x - 1.5, p.z - 1.5], [p.x + 1.5, p.z - 1.5]];
    K.at([p.x - 1.5, p.y, p.z - 1.5], [1, 0, 0], [0, 0, 1], 3, 3).put(mat, pts.map(q => [q[0] - p.x + 1.5, HEIGHTS[c], q[1] - p.z + 1.5]), [0, 1, 0], [0]);
    if (b) eachFacet(b, (o, r, n, l) => { K.at([o[0], p.y, o[1]], r, n, 3, c === '#' ? 5 : c === 'H' ? 9 : 2.5); if (c === '#' && theme === 'office') officeWall(K, X, b.cx, b.cy, 0, 0, 0, l, true); else plainSide(K, c, 0, l); }); }
  eachSide(M, 'H', c => c !== 'H', (x, y, r, n, o, L, R, out, A, B) => { for (const k of [K, X]) k.at(o, r, n, 3, 9); towerSide(K, X, x, y, L, R, A, B); });
  eachSide(M, 'P', c => c !== 'P', (x, y, r, n, o, L, R, out, A, B) => { for (const k of [K, X]) k.at(o, r, n, 3, 2.5); platSide(K, X, x, y, L, R, A, B); });
  if (!MAP_DEF.indoor) { if (theme === 'space') spaceRoofs(K, M); else dockRoofs(K, M); deckEdges(K, M, theme); } else { ceilingParts(K, X, M); windowFrames(K, M); }
  if (MAP.T) { const q = instanced(unitBox, MAT.tower, roofSlabs()); q.userData.model = 'base'; }
}
// Builds the current map's models. `fineOnly`: just the extra parts for 'ultra'.
// The height of whatever the models put on top of walls and towers under the open sky, for feet (TOPS, topAt).
function roofTops() {
  const N = TOPS.N, W = MAP.w * N, D = MAP.h * N, H = new Float32Array(W * D).fill(-1e9), base = new Float32Array(W * D).fill(1e9), v = V3(), P = new Float32Array(9), m = new THREE.Matrix4(), box = new THREE.Box3(); let low = 1e9, high = -1e9;
  for (const b of BLOCKS) { const i = b.cy * MAP.w + b.cx; if (b.maxy < 4 || (b.kind !== '#' && b.kind !== 'H') || (MAP.T && MAP.T.roof[i] < 1e3) || Number.isFinite(MAP.ceiling)) continue; low = Math.min(low, b.maxy); high = Math.max(high, b.maxy); for (let y = 0; y < N; y++) base.fill(b.maxy, (b.cy * N + y) * W + b.cx * N, (b.cy * N + y) * W + b.cx * N + N); }
  TOPS.on = false; if (low > 1e8) return; const s = N / CELL, ox = W / 2, oz = D / 2;
  for (const o of world.mapRoot.children) {
    if (!o.isMesh || o.userData.model !== 'base') continue; const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count; g.computeBoundingBox();
    for (let k = 0, K = o.isInstancedMesh ? o.count : 1; k < K; k++) {
      o.updateMatrix(); m.copy(o.matrix); if (o.isInstancedMesh) { const t = new THREE.Matrix4(); o.getMatrixAt(k, t); m.multiply(t); } box.copy(g.boundingBox).applyMatrix4(m); if (box.max.y < low + 0.03 || box.min.y > high + 2.2) continue;
      for (let t = 0; t < n; t += 3) {
        for (let c = 0; c < 3; c++) { v.fromBufferAttribute(p, ix ? ix.getX(t + c) : t + c).applyMatrix4(m); P[c * 3] = v.x * s + ox - 0.5; P[c * 3 + 1] = v.y; P[c * 3 + 2] = v.z * s + oz - 0.5; }
        if (Math.max(P[1], P[4], P[7]) < low + 0.03) continue;
        const ax = P[3] - P[0], az = P[5] - P[2], bx = P[6] - P[0], bz = P[8] - P[2], det = ax * bz - az * bx; if (Math.abs(det) < 1e-6) continue;
        for (let j = Math.max(0, Math.ceil(Math.min(P[2], P[5], P[8]))), J = Math.min(D - 1, Math.floor(Math.max(P[2], P[5], P[8]))); j <= J; j++) for (let i = Math.max(0, Math.ceil(Math.min(P[0], P[3], P[6]))), I = Math.min(W - 1, Math.floor(Math.max(P[0], P[3], P[6]))); i <= I; i++) {
          const x = i - P[0], z = j - P[2], f = (x * bz - z * bx) / det, h = (z * ax - x * az) / det; if (f < -1e-4 || h < -1e-4 || f + h > 1.0001) continue; const y = P[1] + f * (P[4] - P[1]) + h * (P[7] - P[1]), q = j * W + i; if (y > base[q] + 0.03 && y < base[q] + 2.2 && y > H[q]) H[q] = y; }
      }
    }
  }
  for (let i = 0; i < H.length; i++) if (H[i] < -1e8) H[i] = base[i] < 1e8 ? base[i] : low - 1;
  // Steep things (pipes, tanks, dishes) reach one step further, so you stop beside them and not halfway in.
  const G = H.slice(); for (let i = W + 1; i < H.length - W - 1; i++) if (base[i] < 1e8) for (const k of [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]) if (H[i + k] > H[i] + 0.4 && H[i + k] > G[i]) G[i] = H[i + k];
  Object.assign(TOPS, { on: true, low, h: G, w: W, d: D });
}
function buildModels(M = MAP) {
  POWER_AT.length = 0; const K = new PartKit(), X = new PartKit(), theme = mapStyle();
  if (themeNow()?.models) themeNow().models(K, X, M); else standardModels(K, X, M, theme);
  pylonParts(K, X, M); for (const b of BLOCKS) if (b.pod && (!themeNow()?.pod || themeNow().pod(K, X, b, theme) === false)) podParts(K, X, b, theme);
  const add = (mat, g, fine) => { const q = new THREE.Mesh(g, mat); q.receiveShadow = true; q.userData.model = fine ? 'fine' : 'base'; mapAdd(q); return q; };
  for (const [mat, g] of K.geometries()) add(mat, g);
  const fine = []; let extra = X;
  const tanks = [], barriers = [], crates = ['m', 'c'].map(k => { const at = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) if (M.at(x, y) === k) { const p = M.toWorld(x, y), b = BLOCK_AT.get(y * M.w + x); if (!b?.pod) (b?.tank ? tanks : b?.barrier ? barriers : at).push([p.x, p.y + HEIGHTS[k] / 2, p.z, 1, 1, 1, cellRnd(x, y, 7) > 0.5 ? Math.PI : 0]); } return [k, at]; });
  // Low cover is mostly stacks of scanned military cases, the rest code-built equipment cases; both fill exactly the same solid block.
  const low = crates[1][1], stacks = low.filter((_, i) => cellRnd(i, low.length, 3) < 0.7); crates[1][1] = low.filter(q => !stacks.includes(q));
  if (stacks.length) for (const [g, mat] of [[caseStack(), propMat('case')], [new THREE.BoxGeometry(2.4, 0.8, 1.5), modelMat().gap]]) { const q = instanced(g, mat, stacks); q.castShadow = false; q.userData.model = 'base'; }
  if (tanks.length) for (const [mat, g] of tankParts()) { const q = instanced(g, mat, tanks); q.castShadow = false; q.userData.model = 'base'; }
  if (barriers.length) { const q = instanced(assetGeo('props', MODEL_META.props.barrier), propMat('barrier'), barriers.flatMap(([x, y, z]) => [-1, 1].map(s => [x + s * 0.638, y - HEIGHTS.c / 2, z, 1, 1, 1, s < 0 ? 0 : Math.PI]))); q.castShadow = false; q.userData.model = 'base'; }
  if (POWER_AT.length) { const q = instanced(assetGeo('props', MODEL_META.props.power), propMat('power'), POWER_AT); q.castShadow = false; q.userData.model = 'base'; }
  const crate = (isFine, out) => { for (const [k, at] of crates) if (at.length) for (const [mat, g] of k === 'm' ? crateParts(CELL * 0.8, 1.9, CELL * 0.8, true, isFine) : crateParts(CELL * 0.85, 1.05, CELL * 0.55, false, isFine)) { const q = instanced(g, mat, at); q.castShadow = false; q.userData.model = isFine ? 'fine' : 'base'; out?.push(q); } };
  crate(false);
  // The plain blocks still cast the shadows (cheap, and exactly the solid shape). They draw nothing themselves, but
  // are always "drawn", so they also watch the quality setting: the fine parts are made the first time ultra is on.
  const blocks = []; for (const b of BLOCKS) if (b.kind !== 'W' && b.kind !== 'L' && !(b.cut && !b.sloped)) blocks.push([(b.minx + b.maxx) / 2, (b.miny + b.maxy) / 2, (b.minz + b.maxz) / 2, b.maxx - b.minx, b.maxy - b.miny, b.maxz - b.minz]);
  const solid = instanced(unitBox, modelMat().solid, blocks); solid.receiveShadow = false; solid.frustumCulled = false; solid.userData.model = 'solid';
  const cut = BLOCKS.filter(b => b.cut && !b.sloped); if (cut.length) {   // cut blocks cast their own outline
    const v = []; for (const b of cut) { const P = blockPoly(b), h = b.maxy, l = b.miny; for (let i = 0; i < P.length; i++) { const [p, q] = [P[i], P[(i + 1) % P.length]]; v.push(p[0], l, p[1], p[0], h, p[1], q[0], h, q[1], p[0], l, p[1], q[0], h, q[1], q[0], l, q[1]); if (i > 1) v.push(P[0][0], h, P[0][1], P[i][0], h, P[i][1], P[i - 1][0], h, P[i - 1][1]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([...Array(v.length / 3).keys()]); const q = new THREE.Mesh(g, modelMat().solid); q.castShadow = true; q.userData.model = 'solid'; mapAdd(q);
  }
  const root = world.mapRoot, sync = () => {
    const on = settings.quality === 'ultra';
    if (on && extra) { const parts = extra.geometries(); extra = null; for (const [mat, g] of parts) fine.push(add(mat, g, true)); crate(true, fine); }
    for (const q of fine) q.visible = on;
  };
  sync(); let last = settings.quality;
  solid.onBeforeRender = () => { if (settings.quality !== last && solid.parent === root) { last = settings.quality; queueMicrotask(() => { if (solid.parent === root) sync(); }); } };
}
function clearModels() { for (const o of world.mapRoot.children) if (o.userData.model && o.geometry !== unitBox) o.geometry.dispose(); }

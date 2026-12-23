// =====================================================================  gun models, drawn in code
// Parts are written in centimetres as (forward, right, up). Every box gets bevelled edges that catch the light and look
// worn; parts of one material are merged into one mesh, so a detailed gun costs fewer draw calls than the old plain boxes.
// Wear is painted in the shader (`used`): `aFx` says per vertex how exposed an edge is (x) and whether it's cloth (y).
//   edge: how much finish has rubbed off edges down to bare metal · grime: dust and dark dirt · smudge: handling marks in the shine
// On Ultra (uHi) the same surfaces get finer bumps, threads you can see in relief and the soft edge light of cloth.
function used(mat, { edge = 1, grime = 1, smudge = 1, bare = [0.36, 0.36, 0.37], bareMetal = 0.9 } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uHi: FX_HI, tWear: { value: WEAR }, uUsed: { value: V3(edge, grime, smudge) }, uBare: { value: new THREE.Vector4(...bare, bareMetal) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFx; varying vec2 vFx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFx; uniform sampler2D tWear; uniform float uHi; uniform vec3 uUsed; uniform vec4 uBare;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float nBroad = texture2D(tWear, vMapUv * 0.33 + 0.11).r, nMid = texture2D(tWear, vMapUv * 2.3).g, nFine = texture2D(tWear, vMapUv * 7.1 + 0.5).g;
      float cloth = max(vFx.y, 0.0), gloss = max(-vFx.y, 0.0), rub = vFx.x * (1.0 - cloth) * uUsed.x;
      // Finish is gone only here and there along an edge; the rest of it is just slightly polished.
      float chip = clamp(rub * smoothstep(0.6, 0.74, nMid * 0.5 + nFine * 0.5 + (nBroad - 0.5) * 0.3), 0.0, 1.0);
      diffuseColor.rgb *= 1.0 + 0.22 * rub + (nBroad - 0.5) * 0.35 * uUsed.y;
      diffuseColor.rgb = mix(diffuseColor.rgb, uBare.rgb, chip * 0.6);
      float dirt = smoothstep(0.52, 0.8, nBroad * 0.6 + nFine * 0.4) * uUsed.y * (1.0 - chip);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.066, 0.055), dirt * 0.35);
      if (cloth > 0.01) {   // woven cloth: threads over and under, fading out before they'd shimmer
        vec2 th = vMapUv * 150.0; float far = clamp(1.4 - max(fwidth(th.x), fwidth(th.y)), 0.0, 1.0);
        float over = step(0.5, fract((floor(th.x) + floor(th.y)) * 0.5)), thread = mix(abs(fract(th.x) - 0.5), abs(fract(th.y) - 0.5), over) * 2.0;
        diffuseColor.rgb *= 1.0 + cloth * (far * (0.35 - 0.7 * thread * thread) + (nMid - 0.5) * 0.5);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(roughnessFactor * (1.0 + (nBroad - 0.5) * 0.7 * uUsed.z - 0.12 * rub) + dirt * 0.2, 0.36, chip * 0.7), 0.2, 1.0); roughnessFactor = mix(mix(roughnessFactor, 0.96, cloth), 0.09 + 0.12 * nMid, gloss);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uHi > 0.5) {
        vec3 dn = texture2D(normalMap, vNormalMapUv * 3.7).xyz * 2.0 - 1.0; vec2 bend = dn.xy * 0.45 * (1.0 - cloth);
        if (cloth > 0.01) {
          vec2 tq = vMapUv * 150.0, sl = (fract(tq) - 0.5) * clamp(1.4 - max(fwidth(tq.x), fwidth(tq.y)), 0.0, 1.0); float ov = step(0.5, fract((floor(tq.x) + floor(tq.y)) * 0.5));
          bend += cloth * 1.1 * mix(vec2(sl.x, 0.0), vec2(0.0, sl.y), ov);
        }
        normal = normalize(normal + tbn * vec3(bend, 0.0));
        diffuseColor.rgb *= 1.0 + cloth * 0.8 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(mix(metalnessFactor * (1.0 - dirt * 0.6), uBare.w, chip), 0.0, cloth);');
  };
  mat.customProgramCacheKey = () => 'used';
  return mat;
}
const GUN_MAT = (() => {
  const pixels = (P, fn) => { const s = P.size, im = P.H.getImageData(0, 0, s, s), d = im.data; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (y * s + x) * 4, v = fn(x, y); d[i] = d[i + 1] = d[i + 2] = v; } P.H.putImageData(im, 0, 0); };
  // Bead-blasted, phosphate-coated or anodised metal: a very fine even grain, faint machining, handling scratches.
  const metal = makeSurface(1024, 61, '#a6a8ab', P => {
    pixels(P, (x, y) => 110 + (P.rnd() + P.rnd() - 1) * 26 + Math.sin(y * 0.6) * 2.5); P.scratches(70);
  }, { bump: 1.5, rough: 152 });
  // Moulded polymer: a pebbled skin, coarser than the metal's.
  const poly = makeSurface(512, 67, '#a2a3a6', P => {
    P.H.fillStyle = 'rgb(105,105,105)'; P.H.fillRect(0, 0, P.size, P.size);
    for (let i = 0; i < 9000; i++) { const v = 85 + P.rnd() * 95; P.H.fillStyle = `rgba(${v},${v},${v},.7)`; P.H.beginPath(); P.H.arc(P.rnd() * P.size, P.rnd() * P.size, 1.2 + P.rnd() * 2, 0, 7); P.H.fill(); } P.scratches(12);
  }, { bump: 1.2, rough: 190 });
  // Heavy woven cloth (sleeves) and the finer knit of the gloves.
  const weave = (seed, step, deep) => makeSurface(512, seed, '#a0a19f', P => {
    pixels(P, (x, y) => { const over = ((x / step | 0) + (y / step | 0)) & 1, t = ((over ? y : x) % step + 0.5) / step - 0.5; return 60 + deep * (1 - 4 * t * t) + P.rnd() * 22; });
  }, { bump: 1.5, rough: 235 });
  const cloth = weave(71, 8, 130), knit = weave(73, 4, 95);
  const mat = (s, color, metalness, roughness, env, o) => used(new THREE.MeshStandardMaterial({ ...s, color, metalness, roughness, envMapIntensity: env, vertexColors: true }), o);
  const plastic = { edge: 0.45, grime: 0.8, bare: [0.12, 0.12, 0.12], bareMetal: 0 };
  return {
    metal: mat(metal, 0x565a60, 0.8, 0.92, 0.55), plate: mat(metal, 0x777c84, 0.72, 0.98, 0.5), poly: mat(poly, 0x34363a, 0, 0.98, 0.5, plastic),
    glove: mat(knit, 0x43464b, 0, 1, 0.5, { ...plastic, edge: 0.25, grime: 1.2 }), sleeve: mat(cloth, 0x4b4f52, 0, 1, 0.5, { ...plastic, edge: 0.2, grime: 1.3 }),
    brass: mat(metal, 0xb9793c, 0.9, 0.62, 0.7, { edge: 0.3, bare: [0.6, 0.42, 0.2] }),
    shell: new THREE.MeshStandardMaterial({ color: 0xa83a10, metalness: 0, roughness: 0.6, envMapIntensity: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x060608, metalness: 0, roughness: 0.92, envMapIntensity: 0.15 }),
  };
})();
for (const k in GUN_MAT) giLit(GUN_MAT[k], { gun: true, off: 0 });
class GunBuilder {
  constructor() { this.b = new Map(); this.n = 0; this.tint = null; this.cloth = 0; }   // tint: linear colour painted on the next parts
  tri(mat, P, N, U, shade, edge = 0) {   // corners in any order: turned to face along their normals
    let d = this.b.get(mat); if (!d) this.b.set(mat, d = { p: [], n: [], u: [], c: [], x: [] });
    const [a, b, c] = P, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], m = N[0].map((v, i) => v + N[1][i] + N[2][i]);
    const back = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2] < 0;
    for (const i of back ? [0, 2, 1] : [0, 1, 2]) { d.p.push(P[i][0] / 100, P[i][1] / 100, P[i][2] / 100); d.n.push(...N[i]); d.u.push(...U[i]); const c = this.tint; d.c.push(...(c ? c.map(v => v * shade) : [shade, shade, shade])); d.x.push(edge, this.cloth); }
  }
  face(mat, pts, n, shade, place, off, edge = 0, ns = null) {   // ns: a normal per corner, for rounded shading   // flat polygon in part space, textured by position so detail has one scale
    const A = n.map(Math.abs), T = 1 / 18, uv = p => (A[0] >= A[1] && A[0] >= A[2] ? [p[2] * -Math.sign(n[0]), p[1]] : A[1] >= A[2] ? [p[2], p[0]] : [p[0], p[1]]).map((v, i) => v * T + off[i]);
    const P = pts.map(p => place(p, false)), N = place(n, true), Q = ns ? ns.map(v => place(v, true)) : pts.map(() => N), U = pts.map(uv);
    for (let i = 2; i < pts.length; i++) this.tri(mat, [P[0], P[i - 1], P[i]], [Q[0], Q[i - 1], Q[i]], [U[0], U[i - 1], U[i]], shade, edge);
  }
  box(mat, [f, r, u], [sf, sr, su], { pitch = 0, bevel = 0.25, wear = 1.9 } = {}) {
    if (mat.userData.accent) { if (sf > 6) { f += sf / 2 - 1.7; sf = 2.4; } if (su > 3) { u += su * 0.3; su = 1.5; } if (sr > 3) sr = 1.4; }   // accent lights are small lamps at the end of their groove, not long strips
    const h = [sr / 2, su / 2, sf / 2], b = Math.min(bevel, Math.min(...h) * 0.7), a = THREE.MathUtils.degToRad(pitch), c = Math.cos(a), s = Math.sin(a), k = ++this.n, off = [k * 0.37 % 1, k * 0.61 % 1], worn = clamp((wear - 1) / 0.9, 0, 1) * Math.min(1, (0.3 / b) ** 1.5);   // a wide slope is a surface, not an edge: hardly any wear
    const place = ([x, y, z], dir) => { const Y = y * c - z * s, Z = y * s + z * c; return dir ? [x, Y, Z] : [x + r, Y + u, Z - f]; };
    const at = (sg, ax) => sg.map((v, i) => v * (h[i] - (i === ax ? 0 : b))), sgn = [-1, 1], R = Math.SQRT1_2;
    for (let ax = 0; ax < 3; ax++) {
      const p = (ax + 1) % 3, q = (ax + 2) % 3, V = (i, j, l) => { const v = [0, 0, 0]; v[ax] = i; v[p] = j; v[q] = l; return v; };
      for (const i of sgn) this.face(mat, [V(i, -1, -1), V(i, 1, -1), V(i, 1, 1), V(i, -1, 1)].map(v => at(v, ax)), V(i, 0, 0), ax === 1 ? (i > 0 ? 1.08 : 0.55) : 0.9, place, off);
      // The bevel between this side and the next: where the finish rubs off (`used`).
      for (const i of sgn) for (const j of sgn) this.face(mat, [at(V(i, j, -1), ax), at(V(i, j, 1), ax), at(V(i, j, 1), p), at(V(i, j, -1), p)], V(i * R, j * R, 0), 1, place, off, worn, [V(i, 0, 0), V(i, 0, 0), V(0, j, 0), V(0, j, 0)]);
    }
    for (const x of sgn) for (const y of sgn) for (const z of sgn) this.face(mat, [0, 1, 2].map(i => at([x, y, z], i)), [x * 0.577, y * 0.577, z * 0.577], 1, place, off, worn, [[x, 0, 0], [0, y, 0], [0, 0, z]]);
    return this;
  }
  // Round part: a profile of [distance along, radius] turned round an axis ('f' forward, 'u' up). Going back inward makes a bore.
  tube(mat, [f, r, u], prof, axis = 'f', seg = 28) {
    const at = (l, rad, a) => axis === 'r' ? [r + l, u + Math.cos(a) * rad, -f + Math.sin(a) * rad] : axis === 'f' ? [r + Math.cos(a) * rad, u + Math.sin(a) * rad, -f - l] : [r + Math.cos(a) * rad, u + l, -f + Math.sin(a) * rad];
    for (let i = 1; i < prof.length; i++) {
      const [l0, r0] = prof[i - 1], [l1, r1] = prof[i], L = Math.hypot(l1 - l0, r1 - r0) || 1, nl = -(r1 - r0) / L, nr = (l1 - l0) / L, edge = Math.abs(nl) > 0.3 && Math.abs(nr) > 0.3 ? Math.min(1, (0.3 / L) ** 1.5) : 0, shade = edge ? 1 : nr < 0 ? 0.3 : 0.95;
      const N = a => axis === 'r' ? [nl, Math.cos(a) * nr, Math.sin(a) * nr] : axis === 'f' ? [Math.cos(a) * nr, Math.sin(a) * nr, -nl] : [Math.cos(a) * nr, nl, Math.sin(a) * nr];
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, A = at(l0, r0, a), B = at(l0, r0, b), C = at(l1, r1, b), D = at(l1, r1, a), Na = N(a), Nb = N(b), u0 = k / seg, u1 = (k + 1) / seg;
        if (r0 > 0) this.tri(mat, [A, B, C], [Na, Nb, Nb], [[l0 / 18, u0], [l0 / 18, u1], [l1 / 18, u1]], shade, edge);
        if (r1 > 0) this.tri(mat, [A, C, D], [Na, Nb, Na], [[l0 / 18, u0], [l1 / 18, u1], [l1 / 18, u0]], shade, edge);
      }
    }
    return this;
  }
  // Smooth body: rings along an axis ('u' up, 'f' forward), each [distance, centre, centre, half-size, half-size] (for 'u': forward
  // then right; for 'f': right then up). pow: 2 round, 4+ boxy. fold: how deep cloth wrinkles go. a0..a1: only part of the way round.
  loft(mat, rings, { axis = 'u', seg = 20, sub = 3, pow = 2, fold = 0, seed = 0, a0 = 0, a1 = Math.PI * 2 } = {}) {
    const R = [], n = rings.length, whole = a1 - a0 > 6.28, e = 2 / pow, sg = v => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub || (i === n - 2 && k === sub); k++) {   // smooth in-between rings
      const t = k / sub, [p, a, b, q] = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(n - 1, i + 2)]];
      R.push(a.map((v, j) => { if (!j) return lerp(v, b[0], t); const c = v + 0.5 * t * (b[j] - p[j] + t * (2 * p[j] - 5 * v + 4 * b[j] - q[j] + t * (3 * (v - b[j]) + q[j] - p[j]))); return j > 2 ? clamp(c, Math.min(v, b[j]), Math.max(v, b[j]) + 0.6) : c; }));
    }
    const P = R.map(([l, c1, c2, h1, h2]) => Array.from({ length: seg + 1 }, (_, k) => {
      const a = a0 + (a1 - a0) * (whole ? k % seg : k) / seg, m = Math.min(1, Math.min(h1, h2) / 3);
      const w = fold * m * (Math.sin(l * 0.62 + 1.9 * Math.sin(a + seed) + seed * 2.1) * 0.6 + Math.sin(l * 1.25 - 2.3 * Math.sin(a * 2 - seed) + seed) * 0.4), tuck = whole || (k && k < seg) ? 1 : 0.84, x = c1 + (h1 + w) * tuck * sg(Math.cos(a)), y = c2 + (h2 + w) * tuck * sg(Math.sin(a));   // open shells turn in at their edges, so they look thick
      return axis === 'u' ? [y, l, -x] : [x, y, -l];
    }));
    const N = P.map((row, i) => row.map((p, k) => {
      const A = P[Math.max(0, i - 1)][k], B = P[Math.min(P.length - 1, i + 1)][k], C = row[whole ? (k + seg - 1) % seg : Math.max(0, k - 1)], D = row[whole ? (k + 1) % seg : Math.min(seg, k + 1)];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - C[0], D[1] - C[1], D[2] - C[2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], [, c1, c2] = R[i], o = axis === 'u' ? [p[0] - c2, 0, p[2] + c1] : [p[0] - c1, p[1] - c2, 0], L = Math.hypot(...c);
      if (L < 1e-3) { const d = (i < P.length / 2 ? R[0][0] - R[1][0] : R[R.length - 1][0] - R[R.length - 2][0]) > 0 ? 1 : -1; return axis === 'u' ? [0, d, 0] : [0, 0, -d]; }
      const f = (c[0] * o[0] + c[1] * o[1] + c[2] * o[2] < 0 ? -1 : 1) / L; return [c[0] * f, c[1] * f, c[2] * f];
    }));
    const size = Math.max(...rings.map(r => r[3] + r[4])) / 2, uv = (i, k) => [(a1 - a0) * k / seg * size / 18, R[i][0] / 18];
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < seg; k++) {
      const q = [[i, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]], p = q.map(([a, b]) => P[a][b]), m = q.map(([a, b]) => N[a][b]), t = q.map(([a, b]) => uv(a, b));
      if (R[i][3] > 0.3) this.tri(mat, [p[0], p[1], p[2]], [m[0], m[1], m[2]], [t[0], t[1], t[2]], 0.95); if (R[i + 1][3] > 0.3) this.tri(mat, [p[0], p[2], p[3]], [m[0], m[2], m[3]], [t[0], t[2], t[3]], 0.95);
    }
    return this;
  }
  geometries() {
    return [...this.b].map(([mat, d]) => { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', d.p, 3], ['normal', d.n, 3], ['uv', d.u, 2], ['color', d.c, 3], ['aFx', d.x, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return [g, mat]; });
  }
  into(group) { for (const [g, mat] of this.geometries()) group.add(new THREE.Mesh(g, mat)); return group; }
}

// =====================================================================  first-person weapon models
// One entry per gun in VM.guns: its group, muzzle, the parts the reloads move (mag, charge, fore) and where the hands go.
// The other ten guns are in 04h_arsenal.js, built with the same kit (VM.kit). VM.gun is the one in your hands.
const GUN_GLOW = 0.62;   // brightness of the accent strips: lit, but below the bloom
const VM = { root: new THREE.Group(), rifle: new THREE.Group(), scatter: new THREE.Group(), guns: {}, gun: null, kit: null };
{
  const { metal, plate, poly, glove, sleeve, brass, dark } = GUN_MAT;
  const neon = (c, k = GUN_GLOW) => { const m = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k) }); m.userData.accent = true; return m; };
  const orange = new THREE.Color(1, 0.4, 0.05), cy = neon(NEON.cyan), or = neon(orange), both = [-1, 1];
  const G = () => new GunBuilder(), soft = { bevel: 0.8, wear: 1.35 }, flat = { bevel: 0.02, wear: 1 };
  const rail = (b, f0, f1, u, w = 2.2) => { b.box(metal, [(f0 + f1) / 2, 0, u], [f1 - f0, w * 0.8, 0.5]); for (let f = f0 + 0.6; f < f1 - 0.3; f += 1.3) b.box(metal, [f, 0, u + 0.4], [0.75, w, 0.4], { bevel: 0.12 }); };
  // Socket-head screw, sunk in a washer, facing out of either side.
  const screw = (b, f, r, u) => { const s = Math.sign(r) || 1, x = r - s * 0.12, P = p => p.map(([l, d]) => [l * s, d]); b.tube(metal, [f, x, u], P([[0, 0.52], [0.16, 0.52], [0.22, 0.46], [0.22, 0]]), 'r', 16).tube(metal, [f, x, u], P([[0.2, 0.34], [0.34, 0.34], [0.4, 0.28], [0.4, 0.15]]), 'r', 14).tube(dark, [f, x, u], P([[0.38, 0.17], [0.385, 0]]), 'r', 6); };
  // Pistol grip: a hand-filling shape with a palm swell, raked back, on a flat base cap; then the guard and a curved trigger.
  const grip = (b, w) => { b.loft(poly, [[-8.4, -3.9, 0, 2.1, w * 0.46], [-9.6, -4.1, 0, 1.75, w * 0.47], [-11.6, -4.7, 0, 1.85, w * 0.53], [-13.8, -5.3, 0, 1.95, w * 0.53], [-15.6, -5.8, 0, 2.1, w * 0.5], [-16.2, -6, 0, 2.15, w * 0.5]], { pow: 2.6, seg: 20 }).box(metal, [-6, 0, -16.3], [4.2, w * 0.96, 0.5], { bevel: 0.2 }); b.box(metal, [-0.6, 0, -12.6], [5, 1.1, 0.35], { bevel: 0.12 }).box(metal, [1.8, 0, -11.6], [0.4, 1.1, 2.2], { bevel: 0.12 }).box(metal, [-0.9, 0, -11.2], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 }); };

  // --- VX-9 rifle
  const R = G();
  R.box(metal, [-1, 0, -8.3], [27, 4.5, 4.2], { bevel: 0.35 }).box(plate, [0.5, 0, -4.7], [29, 4.8, 3.7], { bevel: 0.75, wear: 1.35 });
  R.box(metal, [-13.6, 0, -4.9], [1.6, 5.1, 4.1], { bevel: 0.7, wear: 1.4 }).box(dark, [-14.45, 0, -4.4], [0.1, 2.6, 1.6], flat);
  R.box(metal, [5, 0, -10.4], [6.4, 4.1, 2], { pitch: 12, bevel: 0.35 });
  R.box(poly, [21.5, 0, -6], [14, 5.4, 5.6], { bevel: 1.1, wear: 1.35 }).box(metal, [14.9, 0, -5.9], [1, 5.7, 5.9], { bevel: 0.9 });
  rail(R, -12.6, 13, -2.75); rail(R, 16, 28, -3.15, 1.8);
  for (const s of both) {
    for (let i = 0; i < 4; i++) R.box(dark, [17.6 + i * 2.7, s * 2.68, -5.4], [1.5, 0.1, 1.9], { ...flat, pitch: 25 });   // cooling slots
    R.box(dark, [4, s * 2.38, -4.6], [16.6, 0.12, 1], flat).box(cy, [4, s * 2.44, -4.6], [16, 0.12, 0.4], flat);
    for (const [f, u] of [[-12, -7.4], [-2.5, -7.3], [10.6, -7.4]]) screw(R, f, s * 2.3, u);
    R.box(dark, [37.6, s * 1.42, -5], [3, 0.3, 0.7], flat);
  }
  R.box(dark, [-10, -2.36, -5], [8.6, 0.15, 0.9], flat);                                       // charging handle slot
  R.box(dark, [5, 2.24, -7.6], [5, 0.1, 1.7], flat).box(metal, [5, 2.3, -7.9], [4.6, 0.16, 0.9], { bevel: 0.05 });   // ejection port
  R.box(metal, [-2.3, -2.4, -9], [1.6, 0.35, 0.5], { pitch: 25, bevel: 0.12 });                 // fire selector
  R.tube(metal, [28, 0, -5], [[0, 1.5], [1.2, 1.5], [1.4, 0.95], [6.2, 0.95]]);
  R.tube(cy, [34, 0, -5], [[0, 1.05], [0.9, 1.05]]);
  R.tube(metal, [34.8, 0, -5], [[0, 0], [0, 1.25], [0.25, 1.5], [4.9, 1.5], [5.2, 1.25], [5.2, 0.8], [3, 0.8]]).tube(dark, [37.6, 0, -5], [[0, 0.82], [0.02, 0]]);
  for (const f of [36.6, 38.2]) R.box(dark, [f, 0, -3.56], [0.8, 1.5, 0.16], flat);
  R.tube(metal, [28, 0, -7.6], [[0, 0.7], [3, 0.7], [3.3, 0.5], [3.3, 0.3], [2.8, 0]]);           // light under the barrel
  R.box(poly, [-13, 0, -6.2], [7, 4, 3.6], soft).box(poly, [-13.4, 0, -9.6], [6, 2.8, 2.6], soft).box(dark, [-16.4, 0, -7.6], [0.7, 3.7, 6], { bevel: 0.25, wear: 1 });
  grip(R, 2.9);
  // Holo sight: the opening and the dot are where they always were.
  R.box(metal, [2, 0, -2.15], [8, 3.6, 1.1], { bevel: 0.3 }).box(metal, [2, 0, 2.08], [6.4, 5.1, 0.55], { bevel: 0.25 });
  for (const s of both) R.box(metal, [2, s * 2.32, -0.1], [6, 0.5, 4.4], { bevel: 0.2 });
  R.box(poly, [1.6, -2.85, -1], [1.7, 0.8, 1.5], { bevel: 0.35, wear: 1.3 });
  R.box(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.15) }), [4, 0, 0], [0.18, 0.18, 0.18], flat);
  R.into(VM.rifle);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.041, 0.034), new THREE.MeshBasicMaterial({ color: 0x3f9fd0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false }));
  lens.position.set(0, 0.001, -0.045); VM.rifle.add(lens);
  // Detachable energy magazine, its in-hand double and the charging handle (animated by the reloads).
  const magGun = G().box(poly, [0, 0, 0], [4.4, 2.8, 10], { bevel: 0.45, wear: 1.35 }).box(metal, [0, 0, 4.6], [4.8, 3.2, 1]).box(metal, [0, 0, -4.7], [5, 3.3, 1.1], { bevel: 0.35 });
  for (const s of both) magGun.box(dark, [0.2, s * 1.38, -0.4], [1.9, 0.1, 6.6], flat).box(cy, [0.2, s * 1.43, -0.4], [1, 0.1, 5.8], flat).box(metal, [0.2, s * 1.47, -0.4], [2.1, 0.12, 0.4], flat).box(metal, [0.2, s * 1.47, -2.4], [2.1, 0.12, 0.4], flat).box(metal, [0.2, s * 1.47, 1.6], [2.1, 0.12, 0.4], flat);
  const mag = magGun.into(new THREE.Group()); mag.position.set(0, -0.135, -0.05); mag.rotation.x = THREE.MathUtils.degToRad(12); VM.rifle.add(mag);
  const charge = G().box(metal, [0, -0.3, 0], [2.4, 1, 1], { bevel: 0.2 }).box(metal, [-0.6, -1.3, 0], [1.3, 1.6, 1.1], { bevel: 0.3 }).box(cy, [-0.6, -2.12, 0], [0.7, 0.1, 0.4], flat).into(new THREE.Group());
  charge.position.set(-0.026, -0.05, 0.07); VM.rifle.add(charge);
  VM.guns.rifle = { group: VM.rifle, muzzle: V3(0, -0.05, -0.41), mag, charge };

  // --- scatter gun
  const C = G();
  C.box(metal, [-1, 0, -8.7], [30, 6, 5.4], { bevel: 0.4 }).box(plate, [-0.5, 0, -4.6], [31, 5.7, 3.6], { bevel: 1, wear: 1.35 });
  C.box(metal, [-15.2, 0, -4.8], [1.8, 6, 4.1], { bevel: 0.9, wear: 1.4 }).box(dark, [3, 0, -2.78], [23, 2.3, 0.12], flat);   // end cap, and a ribbed channel along the top
  for (let f = -13; f < 14.5; f += 1.5) if (f < -5 || f > -1.4) C.box(metal, [f, 0, -2.72], [0.8, 2.1, 0.3], { bevel: 0.1 });
  for (const s of both) {
    C.tube(metal, [14, s * 1.7, -4.6], [[0, 1.3], [21, 1.3], [21.2, 1.5], [23.7, 1.5], [24, 1.3], [24, 1], [18, 1]]).tube(dark, [32, s * 1.7, -4.6], [[0, 1.02], [0.02, 0]]);
    C.box(dark, [9, s * 3.02, -8.4], [11.6, 0.1, 1.1], flat).box(or, [9, s * 3.07, -8.4], [11, 0.1, 0.4], flat);
    for (const [f, u] of [[-13, -7.6], [-0.4, -10], [12.6, -10]]) screw(C, f, s * 3.05, u);
    C.box(metal, [-3, s * 1.4, -1.8], [1.4, 0.8, 2.6], { bevel: 0.2 });
  }
  C.box(metal, [27, 0, -3.4], [22, 1.3, 0.7], { bevel: 0.2 });                                   // rib between the barrels, with vents
  for (let f = 18; f < 37; f += 2.2) C.box(dark, [f, 0, -3.03], [1.1, 0.7, 0.05], flat);
  for (const f of [16.6, 30.5]) C.box(metal, [f, 0, -4.7], [1.3, 6.4, 3.3], { bevel: 0.8 });
  C.tube(metal, [15, 0, -7.8], [[0, 1.5], [18, 1.5], [18.4, 1.7], [19.6, 1.7], [20, 1.4], [20, 0]]);   // tube magazine
  C.box(or, [34, 0, -1.8], [0.8, 0.5, 1.4], flat).box(metal, [34, 0, -2.9], [1.8, 0.9, 0.7], { bevel: 0.15 });
  C.box(dark, [6, -2.98, -6.5], [7, 0.2, 2.2], flat).box(or, [6, -3.05, -6.5], [5.8, 0.15, 1.2], flat);   // shell port on the left side
  C.box(poly, [-6.4, -3.2, -7.9], [9.4, 0.7, 1.6], { bevel: 0.2, wear: 1.3 });                     // spare shells
  for (let i = 0; i < 4; i++) C.tube(brass, [-9.8 + i * 2.25, -3.9, -10.4], [[0, 0], [0, 0.95], [1.4, 0.95], [1.5, 0.85]], 'u', 14).tube(GUN_MAT.shell, [-9.8 + i * 2.25, -3.9, -8.9], [[0, 0.82], [3, 0.82], [3.3, 0.55], [3.3, 0]], 'u', 12);
  C.box(poly, [-13, 0, -7], [7, 4.6, 4.4], soft).box(poly, [-13.4, 0, -10.4], [6, 3, 2.6], soft).box(dark, [-16.6, 0, -8], [0.7, 4.2, 6.6], { bevel: 0.25, wear: 1 });
  grip(C, 3); C.into(VM.scatter);
  const F = G().box(poly, [0, 0, 0], [11, 6.6, 4.5], { bevel: 1.2, wear: 1.35 }).box(metal, [5.2, 0, 0.2], [0.8, 6.9, 4.6], { bevel: 0.9 }).box(metal, [-5.2, 0, 0.2], [0.8, 6.9, 4.6], { bevel: 0.9 });
  for (let i = -3; i <= 3; i++) F.box(poly, [i * 1.3, 0, -0.1], [0.6, 7.2, 3.6], { bevel: 0.25, wear: 1.3 });
  const fore = F.into(new THREE.Group()); fore.position.set(0, -0.095, -0.22); VM.scatter.add(fore);
  VM.guns.scatter = { group: VM.scatter, muzzle: V3(0, -0.046, -0.39), fore, rest: [-0.012, -0.112, -0.215, 15, 0, -10] };
  VM.kit = { G, neon, rail, screw, grip, soft, flat, both, dot: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.15) }) };
  // --- armoured gloves and forearms. Forearms run from each hand to a fixed elbow point just off screen.
  const gl = { bevel: 0.55, wear: 1.3 };
  const mkArm = side => {
    const arm = new THREE.Group(), b = G();   // 1 m long, stretched to fit
    b.loft(sleeve, [[-3, 0, 0, 2.7, 2.5], [-14, 0, 0, 3, 2.8], [-34, 0, 0, 3.7, 3.5], [-60, 0, 0, 4.3, 4], [-100, 0, 0, 4.7, 4.4]], { axis: 'f', seg: 26, sub: 14, fold: 0.42, seed: side + 2 });
    b.box(poly, [-24, 3.4 * side, 0.6], [15, 1, 3.6], { bevel: 0.45, wear: 1.4 }).box(cy, [-20, 3.95 * side, 0.6], [2, 0.1, 0.5], flat); b.into(arm); return arm;
  };
  // Left: a cupped hand, palm under the gun, thumb on the near side, fingers up the far side.
  const lh = G().box(glove, [0, 0, -1.7], [7.4, 5.2, 2.2], gl).box(poly, [0.3, -1.6, -2.7], [5, 2.6, 0.7], { bevel: 0.25 }).box(glove, [1.4, -3, 0.1], [5, 1.5, 1.9], { ...gl, pitch: 14 }).box(glove, [-1.8, -2.6, -1], [3.4, 1.7, 2.4], gl);
  for (let i = 0; i < 4; i++) lh.box(glove, [2.9 - i * 1.85, 3, 0], [1.7, 1.4, 3.6], gl).box(poly, [2.9 - i * 1.85, 3.5, -1.3], [1.3, 0.8, 1.3], { bevel: 0.25 });
  lh.box(sleeve, [-4.2, 0, -1], [2.4, 5.4, 4.6], { bevel: 0.8 }).box(cy, [-4.2, 0, 1.33], [0.5, 3.4, 0.1], flat).box(cy, [-4.2, -2.73, -1], [0.5, 0.1, 2.6], flat);
  // Right: wrapped round the pistol grip.
  const rh = G().box(glove, [-2.5, 0, 0], [2.4, 3.8, 6.6], gl).box(glove, [-0.2, 2.1, 0.2], [5, 1.2, 6], gl).box(glove, [0.4, -2.2, 2.7], [4.6, 1.3, 1.5], { ...gl, pitch: 8 }).box(poly, [-3.5, 0, 0.8], [0.7, 3, 3.8], { bevel: 0.25 });
  for (let i = 0; i < 3; i++) rh.box(glove, [2, 0, 0.7 - i * 1.7], [1.6, 4.4, 1.55], gl).box(glove, [0.4, -2.15, 0.7 - i * 1.7], [3.6, 1.1, 1.5], gl);
  rh.box(sleeve, [-3.6, 0, -3.2], [3, 5, 3], { bevel: 0.8 }).box(cy, [-3.6, -2.53, -3.2], [0.5, 0.1, 1.8], flat);
  VM.lh = lh.into(new THREE.Group()); VM.rh = rh.into(new THREE.Group()); VM.larm = mkArm(-1); VM.rarm = mkArm(1); VM.root.add(VM.lh, VM.larm, VM.rh, VM.rarm);
  VM.lElbow = V3(-0.2, -0.36, 0.1); VM.rElbow = V3(0.14, -0.42, 0.14);
  VM.rh.position.set(0.004, -0.122, 0.045); VM.rh.rotation.set(0.25, 0, 0.1);
  // An energy shell for the scatter gun, carried by the left hand.
  const shellTip = neon(orange); VM.shellTip = shellTip;   // recoloured to the gun it goes into
  VM.shell = G().tube(brass, [0.6, 0, 0], [[0, 0], [0, 1.05], [1.4, 1.05], [1.6, 0.9]]).tube(shellTip, [2.2, 0, 0], [[0, 0.88], [3.8, 0.88], [4.3, 0.5], [4.3, 0]]).into(new THREE.Group()); VM.lh.add(VM.shell);
  VM.shell.visible = false;
  // Frag held in the left hand while the pin is pulled / cooking (camera space, not attached to the gun).
  const gr = G().tube(metal, [0, 0, -3], [[0, 0], [0, 1.3], [0.8, 2.4], [2, 2.95], [4, 2.95], [5.2, 2.4], [6, 1.3], [7, 1.2], [7, 0]], 'u', 22).box(glove, [-1.2, 0, -3.2], [6.4, 5.2, 2.6], gl);
  for (let i = 0; i < 3; i++) gr.box(glove, [1.4 - i * 1.8, 3, -1.2], [1.6, 1.3, 4], gl);
  gr.box(metal, [-1.7, 0, 3.5], [2.8, 0.9, 0.35], { bevel: 0.1 }).box(metal, [-3, 0, 1.6], [0.35, 0.9, 3.8], { bevel: 0.1 });   // safety lever
  VM.gren = gr.into(new THREE.Group());
  VM.grenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.007, 22), new THREE.MeshBasicMaterial({ color: NEON.cyan.clone().multiplyScalar(2) }));
  VM.grenPin = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 8, 16), new THREE.MeshStandardMaterial({ color: 0xb8bcc6, metalness: 1, roughness: 0.25 }));
  VM.grenPin.position.set(0.018, 0.035, 0); VM.grenPin.rotation.y = Math.PI / 2;
  VM.gren.add(VM.grenBand, VM.grenPin); VM.gren.visible = false; vmScene.add(VM.gren);
  // Muzzle flash: a small ragged burst of burning gas, brightest off-centre. Never the same twice (turned and scaled per shot).
  const star = canvasTex(256, (g, s) => {
    const c = s / 2, rnd = seeded(5); g.translate(c, c); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, d = c * 0.42 * rnd(), r = c * (0.12 + 0.3 * rnd()), x = Math.cos(a) * d, y = Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-c, -c, s, s); }
    for (let i = 0; i < 7; i++) { const a = rnd() * Math.PI * 2, l = c * (0.4 + 0.5 * rnd()), w = c * 0.07; g.save(); g.rotate(a); const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(l * 0.5, -w * 0.4, l, 0); g.quadraticCurveTo(l * 0.5, w * 0.4, 0, w); g.fill(); g.restore(); }
  });
  VM.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  VM.flash.scale.setScalar(0.09); VM.root.add(VM.flash);
  VM.light = new THREE.PointLight(0xffd0a0, 0, 2, 2); VM.root.add(VM.light);
  // Light on your own gun and hands: the map's sun (key), its sky and floor (sky), and a soft rim. See gunLight.
  const sky = new THREE.HemisphereLight(0xc8d0dc, 0x3a3632, 0.5), key = new THREE.DirectionalLight(0xffe2c4, 1.6), edge = new THREE.DirectionalLight(0xc4d8f0, 0.5);
  edge.position.set(0.9, 0.7, -0.8); vmScene.add(VM.root, sky, key, edge); VM.lights = { sky, key, edge, shade: 1, lit: 1, at: 0 };
}
// Follows the map: takes the colours and strength of its sun and sky (softened towards neutral, so metal stays metal), turns
// with you, and dims when something stands between you and the sun. GUN_LIGHT: overall strengths.
const GUN_LIGHT = { key: 0.62, sky: 0.85, edge: 0.15, tint: 0.5, shade: 0.3 };
const _sunV = V3(), _white = new THREE.Color(1, 1, 1), UP_Y = V3(0, 1, 0);
function gunLight() {
  const L = VM.lights, G = GUN_LIGHT;
  _sunV.copy(sun.position).sub(sun.target.position).normalize();
  if (gameTime >= L.at || gameTime < L.at - 1) { L.at = gameTime + 0.12; L.lit = MAP_DEF.indoor || rayWorld(camera.position, _sunV, 60) === Infinity ? 1 : G.shade; }
  L.shade += (L.lit - L.shade) * 0.15;
  _sunV.applyAxisAngle(UP_Y, -camera.rotation.y); _sunV.y = Math.max(_sunV.y, 0.45); _sunV.z += 0.35;   // never from below or straight behind the gun
  L.key.position.copy(_sunV); L.key.color.copy(sun.color).lerp(_white, G.tint); L.key.intensity = sun.intensity * G.key * L.shade;
  L.sky.color.copy(hemi.color).lerp(_white, G.tint); L.sky.groundColor.copy(hemi.groundColor).lerp(_white, 0.12); L.sky.intensity = Math.max(0.35, hemi.intensity * G.sky);
  L.edge.color.copy(rim.color).lerp(_white, G.tint); L.edge.intensity = G.edge;
  vmScene.environmentRotation.y = -camera.rotation.y;   // reflections stay put in the world as you turn
}

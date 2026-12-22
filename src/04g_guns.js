// =====================================================================  gun models, drawn in code
// Parts are written in centimetres as (forward, right, up). Every box gets bevelled edges that catch the light and look
// worn; parts of one material are merged into one mesh, so a detailed gun costs fewer draw calls than the old plain boxes.
const GUN_MAT = (() => {
  const metal = makeSurface(1024, 61, '#a4a9b4', P => {
    P.panel(0, 0, 0.6, 0.4, { bolts: false }); P.panel(0.6, 0, 0.4, 0.4); P.panel(0, 0.4, 0.35, 0.6, { bolts: false }); P.panel(0.35, 0.4, 0.65, 0.6, { bolts: false }); P.scratches(150);
  }, { bump: 1.3, rough: 120 });
  const poly = makeSurface(512, 67, '#a0a4ac', P => {   // moulded grip texture
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = 85 + P.rnd() * 110; P.H.fillStyle = `rgb(${v},${v},${v})`; P.H.fillRect(x * 8 + (y % 2) * 4, y * 8, 5, 5); } P.scratches(20);
  }, { bump: 0.9, rough: 185 });
  const mat = (s, color, metalness, roughness, env) => new THREE.MeshStandardMaterial({ ...s, color, metalness, roughness, envMapIntensity: env, vertexColors: true });
  return {
    metal: mat(metal, 0x4b505c, 0.85, 0.72, 0.62), plate: mat(metal, 0x656c7b, 0.8, 0.75, 0.55), poly: mat(poly, 0x33373f, 0.1, 0.95, 0.5),
    glove: mat(poly, 0x4a505e, 0.15, 0.95, 0.5), sleeve: mat(metal, 0x414856, 0.6, 0.85, 0.5), brass: mat(metal, 0xb9793c, 0.9, 0.6, 0.7),
    shell: new THREE.MeshStandardMaterial({ color: 0xc4420c, metalness: 0.1, roughness: 0.55, envMapIntensity: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x050609, metalness: 0.2, roughness: 0.9, envMapIntensity: 0.15 }),
  };
})();
class GunBuilder {
  constructor() { this.b = new Map(); this.n = 0; this.tint = null; }   // tint: linear colour painted on the next parts
  tri(mat, P, N, U, shade) {   // corners in any order: turned to face along their normals
    let d = this.b.get(mat); if (!d) this.b.set(mat, d = { p: [], n: [], u: [], c: [] });
    const [a, b, c] = P, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], m = N[0].map((v, i) => v + N[1][i] + N[2][i]);
    const back = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2] < 0;
    for (const i of back ? [0, 2, 1] : [0, 1, 2]) { d.p.push(P[i][0] / 100, P[i][1] / 100, P[i][2] / 100); d.n.push(...N[i]); d.u.push(...U[i]); const c = this.tint; d.c.push(...(c ? c.map(v => v * shade) : [shade, shade, shade])); }
  }
  face(mat, pts, n, shade, place, off) {   // flat polygon in part space, textured by position so detail has one scale
    const A = n.map(Math.abs), T = 1 / 18, uv = p => (A[0] >= A[1] && A[0] >= A[2] ? [p[2] * -Math.sign(n[0]), p[1]] : A[1] >= A[2] ? [p[2], p[0]] : [p[0], p[1]]).map((v, i) => v * T + off[i]);
    const P = pts.map(p => place(p, false)), N = place(n, true), U = pts.map(uv);
    for (let i = 2; i < pts.length; i++) this.tri(mat, [P[0], P[i - 1], P[i]], [N, N, N], [U[0], U[i - 1], U[i]], shade);
  }
  box(mat, [f, r, u], [sf, sr, su], { pitch = 0, bevel = 0.25, wear = 1.9 } = {}) {
    const h = [sr / 2, su / 2, sf / 2], b = Math.min(bevel, Math.min(...h) * 0.7), a = THREE.MathUtils.degToRad(pitch), c = Math.cos(a), s = Math.sin(a), k = ++this.n, off = [k * 0.37 % 1, k * 0.61 % 1];
    const place = ([x, y, z], dir) => { const Y = y * c - z * s, Z = y * s + z * c; return dir ? [x, Y, Z] : [x + r, Y + u, Z - f]; };
    const at = (sg, ax) => sg.map((v, i) => v * (h[i] - (i === ax ? 0 : b))), sgn = [-1, 1], R = Math.SQRT1_2;
    for (let ax = 0; ax < 3; ax++) {
      const p = (ax + 1) % 3, q = (ax + 2) % 3, V = (i, j, l) => { const v = [0, 0, 0]; v[ax] = i; v[p] = j; v[q] = l; return v; };
      for (const i of sgn) this.face(mat, [V(i, -1, -1), V(i, 1, -1), V(i, 1, 1), V(i, -1, 1)].map(v => at(v, ax)), V(i, 0, 0), ax === 1 ? (i > 0 ? 1.08 : 0.55) : 0.9, place, off);
      // The bevel between this side and the next: brighter, like paint worn off an edge.
      for (const i of sgn) for (const j of sgn) this.face(mat, [at(V(i, j, -1), ax), at(V(i, j, 1), ax), at(V(i, j, 1), p), at(V(i, j, -1), p)], V(i * R, j * R, 0), wear, place, off);
    }
    for (const x of sgn) for (const y of sgn) for (const z of sgn) this.face(mat, [0, 1, 2].map(i => at([x, y, z], i)), [x * 0.577, y * 0.577, z * 0.577], wear, place, off);
    return this;
  }
  // Round part: a profile of [distance along, radius] turned round an axis ('f' forward, 'u' up). Going back inward makes a bore.
  tube(mat, [f, r, u], prof, axis = 'f', seg = 18) {
    const at = (l, rad, a) => axis === 'f' ? [r + Math.cos(a) * rad, u + Math.sin(a) * rad, -f - l] : [r + Math.cos(a) * rad, u + l, -f + Math.sin(a) * rad];
    for (let i = 1; i < prof.length; i++) {
      const [l0, r0] = prof[i - 1], [l1, r1] = prof[i], L = Math.hypot(l1 - l0, r1 - r0) || 1, nl = -(r1 - r0) / L, nr = (l1 - l0) / L, shade = Math.abs(nl) > 0.3 && Math.abs(nr) > 0.3 ? 1.9 : nr < 0 ? 0.3 : 0.95;
      const N = a => axis === 'f' ? [Math.cos(a) * nr, Math.sin(a) * nr, -nl] : [Math.cos(a) * nr, nl, Math.sin(a) * nr];
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2, A = at(l0, r0, a), B = at(l0, r0, b), C = at(l1, r1, b), D = at(l1, r1, a), Na = N(a), Nb = N(b), u0 = k / seg, u1 = (k + 1) / seg;
        if (r0 > 0) this.tri(mat, [A, B, C], [Na, Nb, Nb], [[l0 / 18, u0], [l0 / 18, u1], [l1 / 18, u1]], shade);
        if (r1 > 0) this.tri(mat, [A, C, D], [Na, Nb, Na], [[l0 / 18, u0], [l1 / 18, u1], [l1 / 18, u0]], shade);
      }
    }
    return this;
  }
  geometries() {
    return [...this.b].map(([mat, d]) => { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', d.p, 3], ['normal', d.n, 3], ['uv', d.u, 2], ['color', d.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return [g, mat]; });
  }
  into(group) { for (const [g, mat] of this.geometries()) group.add(new THREE.Mesh(g, mat)); return group; }
}

// =====================================================================  first-person weapon models
const VM = { root: new THREE.Group(), rifle: new THREE.Group(), scatter: new THREE.Group(), muzzle: [V3(0, -0.05, -0.41), V3(0, -0.046, -0.39)] };
{
  const { metal, plate, poly, glove, sleeve, brass, dark } = GUN_MAT;
  const neon = (c, k = 1.15) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k) });
  const orange = new THREE.Color(1, 0.4, 0.05), cy = neon(NEON.cyan), or = neon(orange), both = [-1, 1];
  const G = () => new GunBuilder(), soft = { bevel: 0.8, wear: 1.35 }, flat = { bevel: 0.02, wear: 1 };
  const rail = (b, f0, f1, u, w = 2.2) => { b.box(metal, [(f0 + f1) / 2, 0, u], [f1 - f0, w * 0.8, 0.5]); for (let f = f0 + 0.6; f < f1 - 0.3; f += 1.3) b.box(metal, [f, 0, u + 0.4], [0.75, w, 0.4], { bevel: 0.12 }); };
  const screw = (b, f, r, u) => b.box(metal, [f, r, u], [0.75, 0.3, 0.75], { bevel: 0.22 }).box(dark, [f, r * 1.045, u], [0.5, 0.1, 0.12], flat);
  const grip = (b, w) => { b.box(poly, [-5, 0, -12.5], [3.4, w, 7.4], { pitch: -14, ...soft }); b.box(metal, [-0.6, 0, -12.6], [5, 1.1, 0.35], { bevel: 0.12 }).box(metal, [1.8, 0, -11.6], [0.4, 1.1, 2.2], { bevel: 0.12 }).box(metal, [-0.9, 0, -11.2], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 }); };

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
  VM.mag = magGun.into(new THREE.Group()); VM.mag.position.set(0, -0.135, -0.05); VM.mag.rotation.x = THREE.MathUtils.degToRad(12); VM.rifle.add(VM.mag);
  VM.magRest = { p: VM.mag.position.clone(), r: VM.mag.rotation.x };
  VM.dropMag = VM.mag.clone(); VM.dropMag.visible = false;
  VM.charge = G().box(metal, [0, -0.3, 0], [2.4, 1, 1], { bevel: 0.2 }).box(metal, [-0.6, -1.3, 0], [1.3, 1.6, 1.1], { bevel: 0.3 }).box(cy, [-0.6, -2.12, 0], [0.7, 0.1, 0.4], flat).into(new THREE.Group());
  VM.charge.position.set(-0.026, -0.05, 0.07); VM.rifle.add(VM.charge);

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
  VM.fore = F.into(new THREE.Group()); VM.fore.position.set(0, -0.095, -0.22); VM.scatter.add(VM.fore); VM.foreRest = VM.fore.position.z;

  VM.root.add(VM.rifle, VM.scatter, VM.dropMag);
  // --- armoured gloves and forearms. Forearms run from each hand to a fixed elbow point just off screen.
  const gl = { bevel: 0.55, wear: 1.3 };
  const mkArm = side => {
    const arm = new THREE.Group(), b = G();   // 1 m long, stretched to fit
    for (const [f, len, w] of [[-52, 96, 4.8], [-60, 60, 5.6]]) b.box(sleeve, [f, 0, 0], [len, w, w - 0.5], { bevel: 1 });
    b.box(dark, [-55, 2.82 * side, 0.8], [46, 0.1, 1.3], flat).box(cy, [-55, 2.87 * side, 0.8], [42, 0.1, 0.5], flat); b.into(arm); return arm;
  };
  // Left: a cupped hand, palm under the gun, thumb on the near side, fingers up the far side.
  const lh = G().box(glove, [0, 0, -1.7], [7.4, 5.2, 2.2], gl).box(sleeve, [0.3, -1.6, -2.7], [5, 2.6, 0.7], { bevel: 0.25 }).box(glove, [1.4, -3, 0.1], [5, 1.5, 1.9], { ...gl, pitch: 14 }).box(glove, [-1.8, -2.6, -1], [3.4, 1.7, 2.4], gl);
  for (let i = 0; i < 4; i++) lh.box(glove, [2.9 - i * 1.85, 3, 0], [1.7, 1.4, 3.6], gl).box(sleeve, [2.9 - i * 1.85, 3.5, -1.3], [1.3, 0.8, 1.3], { bevel: 0.25 });
  lh.box(sleeve, [-4.2, 0, -1], [2.4, 5.4, 4.6], { bevel: 0.8 }).box(cy, [-4.2, 0, 1.33], [0.5, 3.4, 0.1], flat).box(cy, [-4.2, -2.73, -1], [0.5, 0.1, 2.6], flat);
  // Right: wrapped round the pistol grip.
  const rh = G().box(glove, [-2.5, 0, 0], [2.4, 3.8, 6.6], gl).box(glove, [-0.2, 2.1, 0.2], [5, 1.2, 6], gl).box(glove, [0.4, -2.2, 2.7], [4.6, 1.3, 1.5], { ...gl, pitch: 8 }).box(sleeve, [-3.5, 0, 0.8], [0.7, 3, 3.8], { bevel: 0.25 });
  for (let i = 0; i < 3; i++) rh.box(glove, [2, 0, 0.7 - i * 1.7], [1.6, 4.4, 1.55], gl).box(glove, [0.4, -2.15, 0.7 - i * 1.7], [3.6, 1.1, 1.5], gl);
  rh.box(sleeve, [-3.6, 0, -3.2], [3, 5, 3], { bevel: 0.8 }).box(cy, [-3.6, -2.53, -3.2], [0.5, 0.1, 1.8], flat);
  VM.lh = lh.into(new THREE.Group()); VM.rh = rh.into(new THREE.Group()); VM.larm = mkArm(-1); VM.rarm = mkArm(1); VM.root.add(VM.lh, VM.larm, VM.rh, VM.rarm);
  VM.lElbow = V3(-0.2, -0.36, 0.1); VM.rElbow = V3(0.14, -0.42, 0.14);
  VM.rh.position.set(0.004, -0.122, 0.045); VM.rh.rotation.set(0.25, 0, 0.1);
  // An energy shell for the scatter gun, carried by the left hand.
  VM.shell = G().tube(brass, [0.6, 0, 0], [[0, 0], [0, 1.05], [1.4, 1.05], [1.6, 0.9]]).tube(or, [2.2, 0, 0], [[0, 0.88], [3.8, 0.88], [4.3, 0.5], [4.3, 0]]).into(new THREE.Group()); VM.lh.add(VM.shell);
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
  // Muzzle flash: a hot core with uneven spikes.
  const star = canvasTex(256, (g, s) => {
    const c = s / 2, rnd = seeded(5); g.translate(c, c);
    for (let i = 0; i < 11; i++) { const a = (i + rnd() * 0.7) / 11 * Math.PI * 2, l = c * (0.45 + 0.52 * rnd()), w = c * 0.09; g.save(); g.rotate(a); const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, '#ffffffee'); q.addColorStop(1, '#ffffff00'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.restore(); }
    const q = g.createRadialGradient(0, 0, 0, 0, 0, c * 0.6); q.addColorStop(0, '#ffffff'); q.addColorStop(0.3, '#ffffff99'); q.addColorStop(1, '#ffffff00'); g.fillStyle = q; g.fillRect(-c, -c, s, s);
  });
  VM.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  VM.flash.scale.setScalar(0.09); VM.root.add(VM.flash);
  VM.light = new THREE.PointLight(0x66ddff, 0, 2, 2); VM.root.add(VM.light);
  vmScene.add(VM.root, new THREE.HemisphereLight(0x8a7cff, 0x101018, 0.4));
  const key = new THREE.DirectionalLight(0xffb48a, 1.3); key.position.set(-1, 1.2, 0.6); vmScene.add(key);
  const fill = new THREE.DirectionalLight(0x5fd4ff, 0.5); fill.position.set(1, 0.2, -0.4); vmScene.add(fill);
}

// The carbine in a bot's hands: the same rifle, simplified. One shape shared by every bot.
const BOT_GUN = (() => {
  const b = new GunBuilder(), M = GUN_MAT, r = 8, big = { bevel: 0.9 };
  b.box(M.metal, [27, r, 24.4], [28, 6, 6], big).box(M.metal, [27, r, 29], [30, 6.4, 5], big).box(M.metal, [48, r, 27], [17, 7, 7.5], { bevel: 1.6 }).box(M.metal, [30, r, 17.5], [6, 4, 11], { pitch: 12, ...big });
  b.box(M.metal, [10, r, 25], [9, 5, 8], big).box(M.metal, [19, r, 18], [4.5, 4, 9], { pitch: -14, ...big }).box(M.metal, [24, r, 34.5], [8, 5, 4.5], big);
  b.tube(M.metal, [56, r, 28], [[0, 1.5], [7, 1.5], [7, 2.1], [13, 2.1], [13, 1], [11, 0]], 'f', 10);
  const [g, m] = b.geometries()[0]; g.translate(-0.08, -0.26, 0.34); return [g, m];   // centred, so it tumbles properly when dropped
})();

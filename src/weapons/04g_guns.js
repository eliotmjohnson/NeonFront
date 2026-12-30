await BOOT.step('Assembling the guns', 0.74);
// =====================================================================  gun models, drawn in code
// Parts are written in centimetres as (forward, right, up). Every box gets bevelled edges that catch the light and look
// worn; parts of one material are merged into one mesh, so a detailed gun costs fewer draw calls than the old plain boxes.
// Wear is painted in the shader (`used`): `aFx` says per vertex how exposed an edge is (x) and whether it's cloth (y).
//   edge: how much finish has rubbed off edges down to bare metal · grime: dust and dark dirt · smudge: handling marks in the shine
// On Ultra (uHi) the same surfaces get finer bumps, threads you can see in relief and the soft edge light of cloth.
//   scan: how strongly the photo-scanned steel of the map walls shows (brightness, scratches, chips down to rust, dents, shine)
// aFx.x = 2 marks a lamp: it glows in its own painted colour, so lights need no material (or draw call) of their own.
function used(mat, { edge = 1, grime = 1, smudge = 1, bare = [0.42, 0.42, 0.45], bareMetal = 0.9, scan = 1, lamp = 3 } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uScanK: { value: (mat.userData.scanK ||= new THREE.Vector3(scan, lamp, 0)) }, tScanD: { value: MODEL_MAPS.s_steel_d }, tScanN: { value: MODEL_MAPS.s_steel_n }, uHi: FX_HI, tWear: { value: WEAR }, uUsed: { value: V3(edge, grime, smudge) }, uBare: { value: new THREE.Vector4(...bare, bareMetal) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFx; varying vec2 vFx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFx; uniform sampler2D tWear, tScanD, tScanN; uniform vec3 uScanK; uniform float uHi; uniform vec3 uUsed; uniform vec4 uBare;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float nBroad = texture2D(tWear, vMapUv * 0.33 + 0.11).r, nMid = texture2D(tWear, vMapUv * 2.3).g, nFine = texture2D(tWear, vMapUv * 7.1 + 0.5).g;
      float cloth = max(vFx.y, 0.0), gloss = max(-vFx.y, 0.0), lamp = step(1.5, vFx.x), rub = min(vFx.x, 1.0) * (1.0 - lamp) * (1.0 - cloth) * uUsed.x;
      vec2 sUv = vMapUv * 0.31; vec3 sD = texture2D(tScanD, sUv).rgb; float sL = mix(1.0, clamp(pow(sD.r * sD.r * 3.0, 1.35), 0.35, 1.9), uScanK.x * (1.0 - cloth)), sG = (sD.b * 2.0 - 1.0) * uScanK.x;
      diffuseColor.rgb = mix(diffuseColor.rgb * sL, vec3(0.15, 0.085, 0.055), sD.g * 0.55 * uScanK.x * (1.0 - cloth));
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
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix((roughnessFactor + clamp(sG * 1.6, -0.22, 0.25)) * (1.0 + (nBroad - 0.5) * 0.7 * uUsed.z - 0.12 * rub) + dirt * 0.2, 0.36, chip * 0.7), 0.2, 1.0); roughnessFactor = mix(mix(roughnessFactor, 0.96, cloth), 0.09 + 0.12 * nMid, gloss);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sn = texture2D(tScanN, sUv).xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(sn.xy * 1.5 * uScanK.x * (1.0 - cloth), 0.0)); }
      if (uHi > 0.5) {
        vec3 dn = texture2D(normalMap, vNormalMapUv * 3.7).xyz * 2.0 - 1.0; vec2 bend = dn.xy * 0.45 * (1.0 - cloth);
        if (cloth > 0.01) {
          vec2 tq = vMapUv * 150.0, sl = (fract(tq) - 0.5) * clamp(1.4 - max(fwidth(tq.x), fwidth(tq.y)), 0.0, 1.0); float ov = step(0.5, fract((floor(tq.x) + floor(tq.y)) * 0.5));
          bend += cloth * 1.1 * mix(vec2(sl.x, 0.0), vec2(0.0, sl.y), ov);
        }
        normal = normalize(normal + tbn * vec3(bend, 0.0));
        diffuseColor.rgb *= 1.0 + cloth * 0.8 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(mix(metalnessFactor * (1.0 - dirt * 0.6), uBare.w, chip), 0.0, cloth);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (lamp > 0.5) { totalEmissiveRadiance += vColor.rgb * uScanK.y; diffuseColor.rgb = vec3(0.0); roughnessFactor = 0.5; metalnessFactor = 0.0; }\nif (uScanK.z > 0.0) { float rim = 1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += vec3(1.0, 0.56, 0.1) * uScanK.z * (0.1 + 0.9 * rim * rim); }');   // z: power (Singularity), a gold light along every outline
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
  // The same metal as armour plating: seams between plates with cut corners, small bolts, slots and stencilled marks (one tile = 18 cm).
  const hull = makeSurface(1024, 83, '#a6a8ab', P => {
    pixels(P, () => 128 + (P.rnd() + P.rnd() - 1) * 20); const S = P.size, { H, C, R } = P;
    const plate = (x, y, w, h, cut) => {
      const path = (g, d) => { const [a, b, c, e, q] = [x + d, y + d, x + w - d, y + h - d, cut]; g.beginPath(); g.moveTo(a + (q & 1 ? 44 : 0), b); g.lineTo(c - (q & 2 ? 44 : 0), b); g.lineTo(c, b + (q & 2 ? 44 : 0)); g.lineTo(c, e - (q & 4 ? 44 : 0)); g.lineTo(c - (q & 4 ? 44 : 0), e); g.lineTo(a + (q & 8 ? 44 : 0), e); g.lineTo(a, e - (q & 8 ? 44 : 0)); g.lineTo(a, b + (q & 1 ? 44 : 0)); g.closePath(); };
      const t = P.rnd() - 0.5; path(C, 0); C.fillStyle = t > 0 ? `rgba(225,230,245,${t * 0.3})` : `rgba(0,0,0,${-t * 0.34})`; C.fill();
      for (const [g, st, lw, d] of [[H, 'rgb(60,60,60)', 11, 0], [H, 'rgb(10,10,10)', 6, 0], [C, 'rgba(6,7,12,.62)', 6, 0], [C, 'rgba(225,232,250,.16)', 3, 7], [R, 'rgb(210,210,210)', 6, 0], [R, 'rgb(105,105,105)', 5, 8]]) { g.strokeStyle = st; g.lineWidth = lw; path(g, d); g.stroke(); }
      for (const [bx, by, on] of [[x + 26, y + 26, !(cut & 1)], [x + w - 26, y + 26, !(cut & 2)], [x + w - 26, y + h - 26, !(cut & 4)], [x + 26, y + h - 26, !(cut & 8)]]) if (on && P.rnd() < 0.7) for (const [g, f, r] of [[H, 'rgb(40,40,40)', 11], [H, 'rgb(190,190,190)', 7.5], [C, 'rgba(6,7,12,.5)', 11], [C, 'rgba(170,176,195,.6)', 7.5], [H, 'rgb(60,60,60)', 3]]) { g.fillStyle = f; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); }
    };
    let y = 0; for (const [h, ws] of [[250, [400, 230, 394]], [310, [250, 474, 300]], [200, [560, 464]], [264, [330, 330, 364]]]) { let x = 0; for (const w of ws) { plate(x, y, w, h, P.rnd() * 16 | 0); if (P.rnd() < 0.45) for (let i = 0; i < 3; i++) { const sx = x + w * 0.5 - 50, sy = y + h * 0.6 + i * 20; H.fillStyle = 'rgb(15,15,15)'; H.fillRect(sx, sy, 100, 9); C.fillStyle = 'rgba(4,5,9,.75)'; C.fillRect(sx, sy, 100, 9); } x += w; } y += h; }
    C.font = '700 30px "Chakra Petch", sans-serif'; C.fillStyle = 'rgba(18,20,28,.6)'; C.fillText('NF-31', 440, 70); C.fillText('04', 60, 640); C.fillText('A7', 690, 850); P.scratches(60);
  }, { bump: 1.9, rough: 150 });
  // Moulded polymer: a pebbled skin, coarser than the metal's.
  const poly = makeSurface(512, 67, '#a2a3a6', P => {
    P.H.fillStyle = 'rgb(105,105,105)'; P.H.fillRect(0, 0, P.size, P.size);
    for (let i = 0; i < 9000; i++) { const v = 85 + P.rnd() * 95; P.H.fillStyle = `rgba(${v},${v},${v},.7)`; P.H.beginPath(); P.H.arc(P.rnd() * P.size, P.rnd() * P.size, 1.2 + P.rnd() * 2, 0, 7); P.H.fill(); } P.scratches(12);
  }, { bump: 1.2, rough: 190 });
  const mat = (s, color, metalness, roughness, env, o) => used(new THREE.MeshStandardMaterial({ ...s, color, metalness, roughness, envMapIntensity: env, vertexColors: true }), o);
  const plastic = { edge: 0.45, grime: 0.8, bare: [0.12, 0.12, 0.12], bareMetal: 0, scan: 0.35 };
  return {
    metal: mat(metal, 0x7d8299, 0.66, 0.9, 1), plate: mat(hull, 0xb6bdd6, 0.58, 0.9, 1), poly: mat(poly, 0x565a6c, 0, 0.98, 0.8, plastic),
    brass: mat(metal, 0xb9793c, 0.9, 0.62, 0.7, { edge: 0.3, bare: [0.6, 0.42, 0.2] }),
    shell: new THREE.MeshStandardMaterial({ color: 0xa83a10, metalness: 0, roughness: 0.6, envMapIntensity: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x060608, metalness: 0, roughness: 0.92, envMapIntensity: 0.15 }),
  };
})();
for (const k in GUN_MAT) giLit(GUN_MAT[k], { gun: true, off: 0 });
// Corners that are the same in every way are stored once: about a third of the work for the graphics chip.
function weld(g, parts, n) {
  const keys = Object.keys(parts), seen = new Map(), index = new Uint32Array(n), from = [], P = parts.position[1], N = parts.normal[1], U = parts.uv[1], C = parts.color[1], X = parts.aFx[1], q = (v, k) => Math.round(v * k);
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = i * 2, key = `${parts.tag ? parts.tag[1][i] : 0},${q(P[a], 1e4)},${q(P[a + 1], 1e4)},${q(P[a + 2], 1e4)},${q(N[a], 50)},${q(N[a + 1], 50)},${q(N[a + 2], 50)},${q(U[b], 500)},${q(U[b + 1], 500)},${q(C[a], 100)},${q(C[a + 1], 100)},${q(X[b], 20)}`; let j = seen.get(key);
    if (j === undefined) { j = from.length; seen.set(key, j); from.push(i); } index[i] = j;
  }
  for (const k of keys) { const [w, A] = parts[k], B = new A.constructor(from.length * w); from.forEach((i, j) => { for (let c = 0; c < w; c++) B[j * w + c] = A[i * w + c]; }); g.setAttribute(k, new THREE.BufferAttribute(B, w)); }
  g.setIndex(new THREE.BufferAttribute(from.length < 65536 ? new Uint16Array(index) : index, 1)); return g;
}
class GunBuilder {
  // lod: a lighter version of the same parts, for soldiers' guns and soldiers far away (few bevels, no small parts).
  // tint: linear colour painted on the next parts; lamp: they glow; frame: a Matrix4 that turns them (centimetres).
  constructor(lod = 0) { this.b = new Map(); this.n = 0; this.tint = null; this.cloth = 0; this.lod = lod; this.lamp = false; this.frame = null; this.fine = 1; }   // fine: how many sides round parts get
  tri(mat, P, N, U, shade, edge = 0) {   // corners in any order: turned to face along their normals
    if (this.lamp) edge = 2;
    if (this.frame) { const e = this.frame.elements; P = P.map(([x, y, z]) => [0, 1, 2].map(i => e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i])); N = N.map(([x, y, z]) => [0, 1, 2].map(i => e[i] * x + e[4 + i] * y + e[8 + i] * z)); }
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
  // top: [width, length] of the top compared to the bottom, lean: how far forward the top sits (cm): sloped plates.
  box(mat, [f, r, u], [sf, sr, su], { pitch = 0, bevel = 0.25, wear = 1.9, top = null, lean = 0 } = {}) {
    const big = Math.max(sf, sr, su), thin = Math.min(sf, sr, su), accent = mat.userData.accent || this.lamp;
    if (this.lod && !accent && (big < 2.6 * this.lod || (thin < 0.35 && big < 9))) return this;
    const h = [sr / 2, su / 2, sf / 2], sharp = this.lod && (thin < 3 * this.lod || big < 8), b = sharp ? 0 : Math.min(bevel, Math.min(...h) * 0.7), a = THREE.MathUtils.degToRad(pitch), c = Math.cos(a), s = Math.sin(a), k = ++this.n, off = [k * 0.37 % 1, k * 0.61 % 1], worn = b ? clamp((wear - 1) / 0.9, 0, 1) * Math.min(1, (0.3 / b) ** 1.5) : 0;   // a wide slope is a surface, not an edge: hardly any wear
    const T = top || lean ? [((top?.[0] ?? 1) - 1) / su, ((top?.[1] ?? 1) - 1) / su, lean / su] : null;
    const bend = ([x, y, z], dir) => {
      const q = (dir ? 0 : y) + su / 2, kx = 1 + T[0] * q, kz = 1 + T[1] * q; if (!dir) return [x * kx, y, z * kz - T[2] * q];
      const n = [x / kx, y - x * T[0] * Math.sign(x) * h[0] / kx - z * (T[1] * Math.sign(z) * h[2] - T[2]) / kz, z / kz], l = Math.hypot(...n); return n.map(v => v / l);
    };
    const place = (p, dir) => { const [x, y, z] = T ? bend(p, dir) : p, Y = y * c - z * s, Z = y * s + z * c; return dir ? [x, Y, Z] : [x + r, Y + u, Z - f]; };
    const at = (sg, ax) => sg.map((v, i) => v * (h[i] - (i === ax ? 0 : b))), sgn = [-1, 1], R = Math.SQRT1_2;
    for (let ax = 0; ax < 3; ax++) {
      const p = (ax + 1) % 3, q = (ax + 2) % 3, V = (i, j, l) => { const v = [0, 0, 0]; v[ax] = i; v[p] = j; v[q] = l; return v; };
      for (const i of sgn) this.face(mat, [V(i, -1, -1), V(i, 1, -1), V(i, 1, 1), V(i, -1, 1)].map(v => at(v, ax)), V(i, 0, 0), ax === 1 ? (i > 0 ? 1.08 : 0.55) : 0.9, place, off);
      // The bevel between this side and the next: where the finish rubs off (`used`).
      if (b) for (const i of sgn) for (const j of sgn) this.face(mat, [at(V(i, j, -1), ax), at(V(i, j, 1), ax), at(V(i, j, 1), p), at(V(i, j, -1), p)], V(i * R, j * R, 0), 1, place, off, worn, [V(i, 0, 0), V(i, 0, 0), V(0, j, 0), V(0, j, 0)]);
    }
    if (b) for (const x of sgn) for (const y of sgn) for (const z of sgn) this.face(mat, [0, 1, 2].map(i => at([x, y, z], i)), [x * 0.577, y * 0.577, z * 0.577], 1, place, off, worn, [[x, 0, 0], [0, y, 0], [0, 0, z]]);
    return this;
  }
  // Machined plate: any outline with rounded corners, `w` thick, with a bevelled rim. axis 'r': outline in [forward, up], thick
  // sideways (a gun's side view); 'f': outline in [right, up], thick forwards; 'u': outline in [forward, right], thick upwards. at: the middle of its thickness. mirror: also at -at.
  slab(mat, line, at, w, { axis = 'r', bevel = 0.3, round = 0.8, wear = 1.7, shade = 0.92 } = {}) {
    const lod = this.lod; if (lod && !this.lamp && Math.max(...[0, 1].map(i => Math.max(...line.map(p => p[i])) - Math.min(...line.map(p => p[i])))) < 3 * lod) return this;
    const L = line.filter((p, i) => { const q = line[(i + 1) % line.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; }), n = L.length, area = L.reduce((t, p, i) => { const q = L[(i + 1) % n]; return t + p[0] * q[1] - q[0] * p[1]; }, 0); if (area < 0) L.reverse();
    const b = lod && w < 5 ? 0 : Math.min(bevel, w * 0.35), worn = b ? clamp((wear - 1) / 0.9, 0, 1) * Math.min(1, (0.3 / b) ** 1.5) : 0, k = ++this.n, off = [k * 0.37 % 1, k * 0.61 % 1], E = L.map((p, i) => { const q = L[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, l]; });
    // The rim: outline points with the way out and how far the face is set in.
    const O = [];
    for (let i = 0; i < n; i++) {
      const p = L[i], a = E[(i + n - 1) % n], c = E[i], dot = clamp(a[0] * c[0] + a[1] * c[1], -1, 1), turn = a[0] * c[1] - a[1] * c[0];
      const m = [(a[0] + c[0]) / (1 + dot + 1e-6), (a[1] + c[1]) / (1 + dot + 1e-6)], inn = [p[0] - m[0] * b, p[1] - m[1] * b];
      if (turn < 0.03 || lod) { O.push({ p, q: inn, n: a }, { p, q: inn, n: c }); continue; }
      const half = Math.tan(Math.acos(dot) / 2), r = Math.max(b * 1.02, Math.min(round, Math.min(a[2], c[2]) * 0.48 / half)), o = [p[0] - m[0] * r, p[1] - m[1] * r], N = this.fine < 1 ? 1 : turn > 0.5 ? 3 : 2;
      for (let j = 0; j <= N; j++) { let x = lerp(a[0], c[0], j / N), y = lerp(a[1], c[1], j / N); const l = Math.hypot(x, y); x /= l; y /= l; O.push({ p: [o[0] + x * r, o[1] + y * r], q: [o[0] + x * (r - b), o[1] + y * (r - b)], n: [x, y], arc: j > 0 }); }
    }
    const T = 1 / 18, to = axis === 'r' ? ([x, y], z) => [z, y, -x] : axis === 'u' ? ([x, y], z) => [y, z, -x] : ([x, y], z) => [x, y, -z], uv = ([x, y]) => [x * T + off[0], y * T + off[1]];
    const tris = THREE.ShapeUtils.triangulateShape(O.map(o => new THREE.Vector2(...o.q)), []);
    for (const s of [-1, 1]) {
      const z = at + s * w / 2, zi = z - s * b, F = to([0, 0], s); 
      for (const t of tris) this.tri(mat, t.map(i => to(O[i].q, z)), [F, F, F], t.map(i => uv(O[i].q)), shade);
      if (b) for (let i = 0; i < O.length; i++) { const A = O[i], B = O[(i + 1) % O.length], na = to(A.n, 0), nb = to(B.n, 0), P = [to(A.p, zi), to(B.p, zi), to(B.q, z), to(A.q, z)], U = [uv(A.p), uv(B.p), uv(B.q), uv(A.q)]; if (Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1]) < 1e-4) continue; this.tri(mat, [P[0], P[1], P[2]], [na, nb, F], [U[0], U[1], U[2]], 1, worn); this.tri(mat, [P[0], P[2], P[3]], [na, F, F], [U[0], U[2], U[3]], 1, worn); }
    }
    let run = 0;
    for (let i = 0; i < O.length; i++) {
      const A = O[i], B = O[(i + 1) % O.length], l = Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1]); if (l < 1e-4) continue;
      const z0 = at - w / 2 + b, z1 = at + w / 2 - b, na = to(A.n, 0), nb = to(B.n, 0), sh = 0.8 + 0.28 * (A.n[1] + B.n[1]) / 2, u0 = run * T, u1 = (run + l) * T; run += l;
      this.tri(mat, [to(A.p, z0), to(B.p, z0), to(B.p, z1)], [na, nb, nb], [[u0, z0 * T], [u1, z0 * T], [u1, z1 * T]], sh, B.arc ? worn * 0.6 : 0); this.tri(mat, [to(A.p, z0), to(B.p, z1), to(A.p, z1)], [na, nb, na], [[u0, z0 * T], [u1, z1 * T], [u0, z1 * T]], sh, B.arc ? worn * 0.6 : 0);
    }
    return this;
  }
  // The same plate on both sides of the gun or body.
  pair(mat, line, at, w, o = {}) { for (const s of [-1, 1]) this.slab(mat, o.axis === 'f' ? line.map(([x, y]) => [x * s, y]) : line, o.axis === 'f' ? at : at * s, w, o); return this; }
  // Round part: a profile of [distance along, radius] turned round an axis ('f' forward, 'u' up). Going back inward makes a bore.
  tube(mat, [f, r, u], prof, axis = 'f', seg = 28) {
    if (this.lod) { if (Math.max(...prof.map(p => p[1])) < 0.75 * this.lod && prof.at(-1)[0] - prof[0][0] < 8) return this; seg = this.lod > 1 ? 6 : Math.max(6, Math.min(12, seg >> 1)); } else if (this.fine < 1) seg = Math.max(6, Math.round(seg * this.fine));
    // Barrels and other long tubes that begin in the open get a back wall, short rings an inside wall: without them you looked right through the gun
    // (Eliot, 2026-12-27, the Hornet). Not above the rail: sights stay open.
    if (axis === 'f' && u <= -2.5 && prof[0][1] > 0) { const len = prof.at(-1)[0] - prof[0][0]; if (len > 3) prof = [[prof[0][0], 0], ...prof]; else if (len > 0.3 && prof[1][0] === prof[0][0] && prof.at(-1)[1] > 0) prof = [...prof, prof[0]]; }
    const at = (l, rad, a) => axis === 'r' ? [r + l, u + Math.cos(a) * rad, -f + Math.sin(a) * rad] : axis === 'f' ? [r + Math.cos(a) * rad, u + Math.sin(a) * rad, -f - l] : [r + Math.cos(a) * rad, u + l, -f + Math.sin(a) * rad];
    for (let i = 1; i < prof.length; i++) {
      const [l0, r0] = prof[i - 1], [l1, r1] = prof[i], L = Math.hypot(l1 - l0, r1 - r0) || 1, way = axis === 'r' && prof.at(-1)[0] < prof[0][0] ? -1 : 1, nl = -(r1 - r0) / L * way, nr = (l1 - l0) / L * way, edge = Math.abs(nl) > 0.3 && Math.abs(nr) > 0.3 ? Math.min(1, (0.3 / L) ** 1.5) : 0, shade = edge ? 1 : nr < 0 ? 0.3 : 0.95;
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
  loft(mat, rings, { axis = 'u', seg = 20, sub = 3, pow = 2, fold = 0, seed = 0, a0 = 0, a1 = Math.PI * 2, wear = 0 } = {}) {
    if (this.lod) { seg = this.lod > 1 ? Math.max(4, Math.min(8, seg >> 1)) : Math.max(4, seg >> 1); sub = 1; } else if (this.fine < 1) seg = Math.max(8, Math.round(seg * this.fine));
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
  // Everything in one shape, each material's colour painted on: one draw call (soldiers and what they carry).
  merged(tag = null) {   // tag: one number per corner (which bone it hangs on)
    const all = [...this.b], n = all.reduce((t, [, d]) => t + d.p.length, 0) / 3, g = new THREE.BufferGeometry(), out = { position: [3, 'p'], normal: [3, 'n'], uv: [2, 'u'], color: [3, 'c'], aFx: [2, 'x'] };
    if (tag) out.tag = [1, Uint8Array.from(tag)];
    for (const k in out) { if (k === 'tag') continue; const [w, key] = out[k], A = new Float32Array(n * w); let at = 0; for (const [mat, d] of all) { const v = d[key]; if (key === 'c') { const c = mat.color, k = mat.userData.accent ? 1 : mat.userData.tone ?? 1; for (let i = 0; i < v.length; i += 3) { A[at + i] = v[i] * c.r * k; A[at + i + 1] = v[i + 1] * c.g * k; A[at + i + 2] = v[i + 2] * c.b * k; } } else if (key === 'x' && mat.userData.accent) for (let i = 0; i < v.length; i += 2) A[at + i] = 2; else A.set(v, at); at += v.length; } out[k] = [w, A]; }
    return weld(g, out, n);
  }
  into(group) { for (const [g, mat] of this.geometries()) group.add(new THREE.Mesh(g, mat)); return group; }
}

// =====================================================================  armour, shared by the soldiers and your own arms
// One material for all of it: paint and lamps are vertex colours. Colours are linear and lie under a grey texture, so they look high.
const LAMP_K = 3, ARMOR_MAT = giLit(used(new THREE.MeshStandardMaterial({ map: GUN_MAT.plate.map, normalMap: GUN_MAT.plate.normalMap, roughnessMap: GUN_MAT.plate.roughnessMap, metalness: 0.55, roughness: 0.9, envMapIntensity: 1, vertexColors: true }), { edge: 0.9 }), { soldier: true, off: 0.1 });
const ARMOR_FP = giLit(used(ARMOR_MAT.clone(), { edge: 0.9, lamp: 1.6 }), { gun: true, off: 0 });
const armorTints = team => ({ dark: [0.05, 0.053, 0.066], armor: [0.31, 0.34, 0.45], plate: [0.82, 0.87, 1.05], steel: [0.5, 0.53, 0.6], paint: team ? [0.85, 0.045, 0.075] : [0.03, 0.46, 0.72], lamp: team ? [1, 0.05, 0.09] : [0.05, 0.72, 1] });
// Forearm plating, elbow at 0, wrist 29 cm down (up/down axis).
function foreArmor(b, M, C, s) {
  const paint = c => { b.tint = c; b.lamp = false; return b; };
  paint(C.armor).loft(M, [[-26.5, 0, 0, 3.9, 3.9], [-25.5, 0, 0, 4.7, 4.6], [-16, 0, 0, 5.4, 5.2], [-7, 0, 0, 6.2, 5.8], [-4.5, 0, 0, 5.4, 5]], { pow: 3, seg: 20, sub: 2 }); paint(C.steel).tube(M, [0, 0, -28.4], [[0, 4.1], [0.3, 4.5], [1.6, 4.5], [1.9, 4.1]], 'u', 18);
  paint(C.paint).slab(M, [[-3.4, -7], [3.2, -7], [4, -11], [2.8, -22], [1, -24.4], [-1.6, -24.4], [-3, -21], [-4, -11]], s * 5.5, 1.5, { bevel: 0.5, round: 1 }); paint(C.dark).box(M, [0, s * 6.2, -15.6], [2, 0.5, 8.4], { bevel: 0.1 }); b.tint = C.lamp; b.lamp = true; b.box(M, [0, s * 6.35, -15.6], [0.7, 0.4, 7], { bevel: 0.1 }); b.lamp = false;
  paint(C.plate).slab(M, [[-3, -8], [3, -8], [3.6, -12], [2.4, -23], [-2.4, -23], [-3.6, -12]], 5.6, 1.4, { axis: 'f', bevel: 0.5, round: 0.9 });
}
// A hand in an armoured glove: wrist at 0, fingers forward, back of the hand up; side: -1 left, 1 right. curl: how far each finger joint
// is bent (radians); trigger: the index finger stays straighter. Adds to b in the frame it already has.
// pose: 17 numbers, three joints for each finger from the index on, then the thumb (sideways, round, three joints), in radians.
const FINGER_L = [3.9, 4.4, 4.1, 3.3], handPose = (curl, { trigger = 0, thumb = 0.5 } = {}) => [...[0, 1, 2, 3].flatMap(i => curl.map((c, j) => c * (i === 0 ? 1 - trigger : 1) * (j ? 1 : 1 + i * 0.06))), 0.75, -1.1, 0.15, thumb, thumb * 0.8];
const fingerLens = i => (i === 4 ? [3.6, 3.1, 2.5] : [1, 0.68, 0.55].map(k => FINGER_L[i] * k)), _bt = new THREE.Matrix4();
// Where the three bones of finger i (4: thumb) are, for a hand at `base` (centimetres).
function fingerBones(base, side, i, pose) {
  const t = -side, th = i === 4, b = pose.slice(i * 3, th ? 17 : i * 3 + 3), at = th ? [2.6, t * 3.4, -0.7] : [9.4 - (i === 3 ? 0.7 : 0), t * (3.2 - i * 2.1), 0], T = base.clone().multiply(_bt.makeTranslation(at[1], at[2], -at[0])).multiply(_bt.makeRotationY(th ? -t * b[0] : -t * (1 - i * 0.7) * 0.05));
  if (th) T.multiply(_bt.makeRotationZ(t * b[1])); return fingerLens(i).map((l, j) => { T.multiply(_bt.makeRotationX(-b[j + (th ? 2 : 0)])); const M = T.clone(); T.multiply(_bt.makeTranslation(0, 0, -l)); return M; });
}
function gauntlet(b, M, C, side, pose) {   // returns which bone each corner hangs on (0: the palm)
  const base = b.frame ? b.frame.clone() : new THREE.Matrix4(), t = -side, paint = c => { b.tint = c; b.lamp = false; return b; }, tag = [], mark = k => { const n = b.b.get(M).p.length / 3; while (tag.length < n) tag.push(k); };
  if (b.lod) { paint(C.dark).box(M, [4.4, 0, 0], [10, 8, 4]).box(M, [10.6, 0, -2.8], [4, 7.6, 6.4], { pitch: -30 }).box(M, [6, t * 4.2, -2.6], [5, 2.4, 4]); return; }
  paint(C.dark).loft(M, [[-1, 0, 0, 3, 2.3], [1.5, 0, 0, 3.7, 2.2], [6, t * 0.1, 0, 4.4, 1.9], [9.4, 0, 0, 4.3, 1.6], [10.2, 0, 0, 3.8, 1]], { axis: 'f', pow: 3, seg: 18, sub: 2 });
  paint(C.armor).slab(M, [[-2.8, 1.4], [2.8, 1.4], [3.7, 5], [3.7, 8], [2.6, 9.2], [-2.6, 9.2], [-3.7, 8], [-3.7, 5]].map(([r, f]) => [f, r]), 2.1, 1.3, { axis: 'u', bevel: 0.4, round: 0.8 }); mark(0);
  // One finger bone after another, each turned from the last; a plate rides on its back.
  for (let i = 0; i < 5; i++) { const L = fingerLens(i), w = i === 4 ? 1.12 : 0.98 - (i === 3 ? 0.12 : 0); fingerBones(base, side, i, pose).forEach((T, j) => {
    b.frame = T; const l = L[j], r = w * (1 - j * 0.1);
    paint(C.dark).tube(M, [0, 0, 0], b.fine < 1 ? [[-r * 0.5, r * 0.6], [0, r], [l, r * 0.9], [l + r * 0.5, 0]] : [[-r * 0.8, 0], [-r * 0.6, r * 0.62], [0, r], [l - 0.2, r * 0.94], [l + r * 0.35, r * 0.6], [l + r * 0.55, 0]], 'f', 12);
    paint(j ? C.armor : C.plate).box(M, [l * 0.52, 0, r * 0.82], [l * 0.74, r * 1.65, r * 0.7], { bevel: b.fine < 1 ? 0 : 0.28, top: [0.8, 0.86] }); mark(1 + i * 3 + j); }); }
  b.frame = base; return tag;
}
// =====================================================================  first-person weapon models
// One entry per gun in VM.guns: its group, muzzle, the parts the reloads move (mag, charge, fore) and where the hands go.
// The other ten guns are in 04h_arsenal.js, built with the same kit (VM.kit). VM.gun is the one in your hands.
const GUN_GLOW = 0.95;   // brightness of the accent strips
// The frag: a ribbed steel body with bolted collars and a lever; its light band is a part of its own (it blinks).
function fragParts(b, M) {
  b.tube(M.metal, [0, 0, -3.4], [[0, 0], [0, 1.7], [0.5, 2.3], [1.3, 2.8], [2.8, 2.95], [2.9, 2.7], [3.9, 2.7], [4, 2.95], [5.5, 2.8], [6.3, 2.2], [6.8, 1.4], [7.6, 1.3], [7.6, 0]], 'u', 26).tube(M.plate, [0, 0, 2.6], [[0, 2.3], [0.1, 2.5], [0.6, 2.3], [0.7, 1.8]], 'u', 22);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.box(M.plate, [Math.sin(a) * 2.75, Math.cos(a) * 2.75, -1.6], [Math.abs(Math.sin(a)) * 0.5 + 0.9, Math.abs(Math.cos(a)) * 0.5 + 0.9, 1.7], { bevel: 0.25 }); }
  return b.box(M.metal, [-1.7, 0, 4.3], [3, 1, 0.4], { bevel: 0.12 }).slab(M.plate, [[-2.9, 4.6], [-3.4, 4.1], [-3.5, -0.4], [-3.1, -0.4], [-2.9, 3.9]], 0, 0.95, { bevel: 0.1, round: 0.2 });
}
const SHELL_AT = [0.03, 0.03, 0.006];   // a shell lies out at the fingertips, not in the palm
const VM = { root: new THREE.Group(), guns: {}, gun: null, kit: null };
{
  const { metal, poly, brass, dark } = GUN_MAT;
  const neon = (c, k = GUN_GLOW) => { const m = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k) }); m.userData.accent = true; return m; };
  const orange = new THREE.Color(1, 0.4, 0.05), both = [-1, 1];
  const G = () => new GunBuilder(), soft = { bevel: 0.8, wear: 1.35 }, flat = { bevel: 0.02, wear: 1 };
  const rail = (b, f0, f1, u, w = 2.2) => { b.box(metal, [(f0 + f1) / 2, 0, u], [f1 - f0, w * 0.8, 0.5]); for (let f = f0 + 0.6; f < f1 - 0.3; f += 1.3) b.box(metal, [f, 0, u + 0.4], [0.75, w, 0.4], { bevel: 0.12 }); };
  // Socket-head screw, sunk in a washer, facing out of either side.
  const screw = (b, f, r, u) => { const s = Math.sign(r) || 1, x = r - s * 0.12, P = p => p.map(([l, d]) => [l * s, d]); b.tube(metal, [f, x, u], P([[0, 0.52], [0.16, 0.52], [0.22, 0.46], [0.22, 0]]), 'r', 16).tube(metal, [f, x, u], P([[0.2, 0.34], [0.34, 0.34], [0.4, 0.28], [0.4, 0.15]]), 'r', 14).tube(dark, [f, x, u], P([[0.38, 0.17], [0.385, 0]]), 'r', 6); };
  // Pistol grip: a hand-filling shape with a palm swell, raked back, on a flat base cap; then the guard and a curved trigger.
  // A finger needs 2 cm of room at the trigger: a gun whose body hangs lower than u -10.4 sets everything `drop` cm lower, one whose magazine sits in front of the
  // trigger sets it `back` cm further back (Eliot, 2026-12-27: no finger was on the trigger). Says where the trigger is (kit.trig), for tools/poses/grips.py.
  const grip = (b, w, drop = 0, back = 0) => {
    const F = f => f - back, U = u => u - drop, up = drop ? 0.8 : 0; VM.kit.trig = [F(-0.9), U(-11.2)];
    b.loft(poly, [[-8.4, -3.9, 0, 2.1, w * 0.46], [-9.6, -4.1, 0, 1.75, w * 0.47], [-11.6, -4.7, 0, 1.85, w * 0.53], [-13.8, -5.3, 0, 1.95, w * 0.53], [-15.6, -5.8, 0, 2.1, w * 0.5], [-16.2, -6, 0, 2.15, w * 0.5]].map(([u, f, ...q]) => [U(u), F(f), ...q]), { pow: 2.6, seg: 20 }).box(metal, [F(-6), 0, U(-16.3)], [4.2, w * 0.96, 0.5], { bevel: 0.2 });
    b.box(metal, [F(-0.6), 0, U(-12.6)], [5, 1.1, 0.35], { bevel: 0.12 }).box(metal, [F(1.8), 0, U(-11.6) + up / 2], [0.4, 1.1, 2.2 + up], { bevel: 0.12 }).box(metal, [F(-0.9), 0, U(-11.2)], [0.45, 0.6, 1.9], { pitch: 12, bevel: 0.15 });
  };

  const hot = () => { const m = new THREE.MeshBasicMaterial({ color: 0x000000 }); m.userData.accent = true; return m; };   // glows with a gun's heat (heatLook)
  VM.kit = { G, neon, hot, rail, screw, grip, soft, flat, both, dot: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.15) }) };
  // --- your hands and forearms (the gauntlets are fitted in 04r_hands.js). Forearms run from each hand towards an elbow just off screen.
  VM.lh = new THREE.Group(); VM.rh = new THREE.Group(); VM.larm = new THREE.Group(); VM.rarm = new THREE.Group(); VM.root.add(VM.lh, VM.larm, VM.rh, VM.rarm);
  VM.lElbow = V3(-0.36, -0.27, 0.1); VM.rElbow = V3(0.16, -0.36, 0.36);   // left, right: behind and outside, or the wrists bend sideways as no wrist can (Eliot, 2026-12-27)
  VM.rh.position.set(0.004, -0.122, 0.045); VM.rh.rotation.set(0.25, 0, 0.1);
  // An energy shell for the scatter gun, carried by the left hand.
  const shellTip = neon(orange); VM.shellTip = shellTip;   // recoloured to the gun it goes into
  VM.shell = G().tube(brass, [0.6, 0, 0], [[0, 0], [0, 1.05], [1.4, 1.05], [1.6, 0.9]]).tube(shellTip, [2.2, 0, 0], [[0, 0.88], [3.8, 0.88], [4.3, 0.5], [4.3, 0]]).into(new THREE.Group()); VM.lh.add(VM.shell);
  VM.shell.visible = false; VM.shell.position.set(...SHELL_AT);
  // Frag held in the left hand while the pin is pulled / cooking (camera space, not attached to the gun).
  const gr = fragParts(G(), GUN_MAT);
  VM.gren = gr.into(new THREE.Group());
  VM.grenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.007, 22), new THREE.MeshBasicMaterial({ color: NEON.cyan.clone().multiplyScalar(2) }));
  VM.grenPin = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 8, 16), new THREE.MeshStandardMaterial({ color: 0xb8bcc6, metalness: 1, roughness: 0.25 }));
  VM.grenPin.position.set(0.018, 0.035, 0); VM.grenPin.rotation.y = Math.PI / 2;
  VM.gren.add(VM.grenBand); VM.frag = [...VM.gren.children]; VM.gren.visible = false; VM.pinRig = new THREE.Group(); VM.pinRig.add(VM.grenPin); VM.pinRig.visible = false; vmScene.add(VM.gren, VM.pinRig);   // pinRig: goes with the grenade, but not with the throw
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
// Steam in front of your own gun: soft puffs that drift up and away as it vents.
VM.steam = Array.from({ length: 26 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SMOKE[0].s.material.map, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.renderOrder = 3; VM.root.add(s); return { s, t: 1, life: 1, v: V3(), k: 0, size: 1 }; }); VM.steamI = 0;
function steamPuff(x, y, z, side, k) { const p = VM.steam[VM.steamI++ % VM.steam.length]; p.s.position.set(x, y, z); p.v.set(side * rand(0.16, 0.34), rand(0.08, 0.26), rand(-0.05, 0.12)); p.t = 0; p.life = rand(0.3, 0.55); p.k = k; p.size = rand(0.05, 0.085); p.s.material.rotation = rand(0, 6.28); p.s.visible = true; }
function tickSteam(dt) { for (const p of VM.steam) { if (!p.s.visible) continue; p.t += dt; const a = p.t / p.life; if (a >= 1) { p.s.visible = false; continue; } p.v.multiplyScalar(1 - 2.2 * dt); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.size * (0.5 + 2.4 * a)); const w = 1 - a; p.s.material.color.setRGB(0.42 + 0.5 * w * w, 0.36 + 0.2 * w, 0.36 + 0.1 * w); p.s.material.opacity = p.k * Math.min(1, a * 8) * w; } }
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

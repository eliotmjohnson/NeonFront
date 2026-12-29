// =====================================================================  Demolition: the machines, their wrecks and the breaching charge
// Built like the guns: `GunBuilder` in centimetres as (forward, right, up), here seen from the machine's front; 210 wide, 125 deep, 115 high (SITE), everything inside that box.
// One design per map (SITE_BUILD), each with one thing to look at: a core that turns slowly. The wreck is made from the machine itself (`wreckOf`): split, crumpled, its torn edges glow and cool.
const SITE_M = {}, SITE_T = { value: 0 };
const siteTint = { dark: [0.13, 0.14, 0.17], armor: [0.4, 0.43, 0.54], plate: [0.92, 0.95, 1.08], steel: [0.7, 0.73, 0.8], soot: [0.05, 0.05, 0.06] };
function siteMats() {
  if (SITE_M.plate) return SITE_M;
  const mk = (s, o, metal, rough) => { const m = giLit(used(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, metalness: metal, roughness: rough, envMapIntensity: 1, vertexColors: true }), { lamp: 2.4, ...o }), { off: 0.1 }); const was = m.onBeforeCompile, key = m.customProgramCacheKey();
    // The core lights its own machine: a small light worked out right here, no lamp in the scene.
    m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, { uCoreP: SITE_M.coreP, uCoreC: SITE_M.coreC, uCoreW: SITE_M.coreW, uFill: SITE_M.fill }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP, vON; uniform vec3 uCoreP, uCoreC, uFill; uniform float uCoreW;').replace('#include <opaque_fragment>', `{ vec3 l = uCoreP - vOP; l.x -= clamp(l.x, -uCoreW, uCoreW); float d = length(l), k = max(dot(normalize(vON), l / d) * 0.85 + 0.15, 0.0) / (0.05 + d * d * 3.2) * smoothstep(1.5, 0.3, d); outgoingLight += uCoreC * k * (diffuseColor.rgb * 0.9 + 0.02) + diffuseColor.rgb * uFill * (0.6 + 0.4 * vON.y + 0.25 * vON.z * vON.z); }   // and a little light of its own, so it stands out in a dark corner\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => key + 'core'; return m; };
  SITE_M.fill = { value: new THREE.Color(0.2, 0.22, 0.32) }; SITE_M.coreW = { value: 0.12 }; SITE_M.coreP = { value: V3(0, 0.68, 0) }; SITE_M.coreC = { value: new THREE.Color(0.12, 0.42, 1) };
  SITE_M.plate = mk(GUN_MAT.plate, { edge: 0.8, grime: 0.9, scan: 0.8 }, 0.55, 0.9); SITE_M.metal = mk(GUN_MAT.metal, { edge: 0.9, grime: 0.9, scan: 0.7 }, 0.62, 0.85);
  SITE_M.clean = mk(GUN_MAT.plate, { edge: 0.35, grime: 0.12, scan: 0.12 }, 0.12, 0.62);   // lacquered white, for the factory
  // Torn metal: soot, and a glow that lives in `aHot` (1 = the very edge) and cools by `uHot`.
  const hot = SITE_M.wreck = new THREE.MeshStandardMaterial({ map: GUN_MAT.metal.map, normalMap: GUN_MAT.metal.normalMap, metalness: 0.45, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }); hot.color.setScalar(1.9); giLit(hot, { off: 0.1 });
  const was = hot.onBeforeCompile; hot.onBeforeCompile = (sh, r) => { was.call(hot, sh, r); sh.uniforms.uHot = SITE_M.hot; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHot; varying float vHot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot = aHot;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHot; uniform float uHot;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float h = clamp(vHot * (0.35 + 0.65 * uHot) - (1.0 - uHot) * 0.5, 0.0, 1.0); totalEmissiveRadiance += vec3(1.0, 0.1 + 0.42 * h * h, 0.015 + 0.16 * h * h * h) * h * h * 3.0; }`); };
  SITE_M.hot = { value: 0 }; const key = hot.customProgramCacheKey(); hot.customProgramCacheKey = () => key + 'hot';
  // Armoured glass: hardly there from the front, a bright edge where it curves away.
  SITE_M.glass = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uC: { value: new THREE.Color(0.6, 0.8, 1) } }, vertexShader: 'varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uC; varying vec3 vN, vV; void main() { vec3 n = normalize(vN), v = normalize(vV); float f = pow(1.0 - abs(dot(n, v)), 2.2), s = pow(max(dot(n, normalize(v + vec3(0.2, 0.9, 0.3))), 0.0), 90.0); gl_FragColor = vec4(uC * (0.06 + 0.5 * f) + s * 0.35, 0.05 + 0.36 * f + s * 0.3); }' });
  return SITE_M;
}
// The core: slow streams of light on a dark ground, brightest at the rim, so it has a shape instead of being a white blob.
function coreMat(a, b, k = 1) {
  return new THREE.ShaderMaterial({ uniforms: { uT: SITE_T, uA: { value: a }, uB: { value: b }, uK: { value: k } }, vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uT, uK; uniform vec3 uA, uB; varying vec3 vP, vN, vV;
      float n3(vec3 p) { return sin(p.x + 1.7 * sin(p.y * 1.3 + uT * 0.35)) * sin(p.y * 1.1 + 1.9 * sin(p.z * 0.9 - uT * 0.27)) * sin(p.z * 1.2 + 1.6 * sin(p.x * 1.4 + uT * 0.31)); }
      void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))), s = n3(vP * 26.0) * 0.65 + n3(vP * 47.0 + 3.0) * 0.35, v = 1.0 - exp(-abs(s) * 5.5); vec3 c = mix(uB * 2.4 + 0.3, uA * 0.5, v) + uA * pow(f, 2.0) * 1.8; gl_FragColor = vec4(c * uK, 1.0); }` });
}
const paintOn = (b, c, lamp = false) => { b.tint = c; b.lamp = lamp; return b; };

const SITE_BUILD = {
  // Skydock: an antimatter fuel cell in its cradle. Two armoured housings hold a glass vessel; magnet coils keep the core in the middle of it.
  skydock(b, M, C) {
    const P = M.plate, S = M.metal, glow = [0.06, 0.62, 1];
    // The skid it stands on
    for (const [f, r] of [[44, 84], [-44, 84], [44, -84], [-44, -84]]) paintOn(b, C.steel).box(S, [f, r, 2.5], [24, 28, 5], { bevel: 1 });
    paintOn(b, C.dark).slab(P, [[-60, -103], [60, -103], [60, 103], [-60, 103]].flatMap(([f, r]) => { const a = Math.sign(f), c = Math.sign(r); return a * c > 0 ? [[f, r - c * 9], [f - a * 9, r]] : [[f - a * 9, r], [f, r - c * 9]]; }), 11, 13, { axis: 'u', bevel: 1.2, round: 2 });
    paintOn(b, C.armor).slab(P, [[-55, -98], [55, -98], [55, 98], [-55, 98]], 25, 13, { axis: 'u', bevel: 1.5, round: 5 });
    for (const s of [-1, 1]) { paintOn(b, C.dark).box(S, [s * 54.6, 0, 25], [2.4, 116, 7], { bevel: 0.6 }); for (let i = -7; i <= 7; i++) paintOn(b, C.steel).box(S, [s * 55.6, i * 7.4, 25], [2.2, 3.4, 6], { bevel: 0.4, pitch: 0 }); paintOn(b, glow, true).box(S, [s * 56, 0, 30.2], [0.8, 112, 0.7], { bevel: 0.1 }); }
    // End housings: a side view with cut shoulders, layered plates outside, a turned collar inside
    for (const s of [-1, 1]) {
      const body = [[-56, 31], [56, 31], [56, 78], [36, 108], [-36, 108], [-56, 78]], skin = [[-47, 38], [47, 38], [47, 75], [30, 100], [-30, 100], [-47, 75]];
      paintOn(b, C.armor).slab(P, body, s * 80, 36, { bevel: 2, round: 3.5 }); paintOn(b, C.plate).slab(P, skin, s * 98.8, 3.2, { bevel: 0.9, round: 3 });
      paintOn(b, C.dark).slab(S, body.map(([f, u]) => [f * 1.035, 66 + (u - 66) * 1.03]), s * 66, 5, { bevel: 0.8, round: 3 }); paintOn(b, C.dark).slab(S, body.map(([f, u]) => [f * 1.035, 66 + (u - 66) * 1.03]), s * 92, 4, { bevel: 0.8, round: 3 });
      // cap with a bolted flange, and a ring of light set back into it
      const cap = (l, prof) => b.tube(S, [0, s * l, 68], s > 0 ? prof : prof.map(([d, r]) => [-d, r]).reverse(), 'r', 40);
      paintOn(b, C.steel); cap(98.8, [[0, 27], [3.4, 27], [3.4, 23.5], [2.2, 23], [2.2, 17], [4.6, 16], [4.6, 5], [3.2, 4.4], [3.2, 0]]); paintOn(b, glow, true); cap(101, [[0, 22.4], [0.35, 22.2], [0.35, 21.1], [0, 20.9]]);
      paintOn(b, C.dark); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box(S, [Math.cos(a) * 25.2, s * 102.4, 68 + Math.sin(a) * 25.2], [2.3, 1.4, 2.3], { bevel: 0.5 }); }
      paintOn(b, C.steel).tube(S, [0, s > 0 ? 46 : -62, 68], [[0, 34], [0, 41], [3, 44], [13, 44], [16, 41], [16, 34]], 'r', 40);
      // coils round the vessel
      for (const [l, w] of [[38, 5], [29, 5]]) { paintOn(b, [1.05, 0.72, 0.4]).tube(S, [0, s * l - w / 2, 68], [[0, 30.6], [0, 38], [0.8, 39], [w - 0.8, 39], [w, 38], [w, 30.6], [0, 30.6]], 'r', 40); }
      for (const [f, u] of [[0, 107.5], [40, 68], [-40, 68]]) if (u < 100) paintOn(b, C.dark).box(S, [f, s * 34, u], [5, 22, 9], { bevel: 1 });
      for (const f of [-1, 1]) { paintOn(b, glow, true).box(S, [f * 56.3, s * 80, 80.5], [0.9, 24, 0.9], { bevel: 0.15 }); paintOn(b, C.dark).box(S, [f * 55.8, s * 80, 80.5], [1.2, 28, 3.2], { bevel: 0.4 }); }
      // lifting lugs, hoses down to the skid, small steady lights
      paintOn(b, C.steel).box(S, [0, s * 80, 110.6], [18, 24, 5], { bevel: 1 }); paintOn(b, C.dark).box(S, [0, s * 80, 113.4], [9, 14, 2.4], { bevel: 0.8 });
      for (const f of [-1, 1]) { paintOn(b, C.dark).tube(S, [f * 52, s * 56, 30], [[0, 3.6], [2, 3.6], [2, 2.7], [26, 2.7], [26, 3.6], [28, 3.6]], 'u', 14); paintOn(b, C.steel).tube(S, [f * 52, s > 0 ? 50 : -62, 60], [[0, 3.4], [12, 3.4]], 'r', 14); }
      for (let i = 0; i < 3; i++) paintOn(b, i ? glow : [0.15, 1, 0.45], true).box(S, [57.4, s * (72 + i * 4), 72], [0.8, 2, 1], { bevel: 0.1 });
      paintOn(b, C.dark).box(S, [57, s * 76, 72], [1.2, 15, 4], { bevel: 0.4 });
    }
    // Tie rods and the spine keep the housings apart
    for (const [f, u] of [[45, 95], [-45, 95], [49, 42], [-49, 42]]) { paintOn(b, C.steel).tube(S, [f, -64, u], [[0, 3], [128, 3]], 'r', 18); for (const r of [-61, -22, 22, 61]) paintOn(b, C.dark).tube(S, [f, r - 2.5, u], [[0, 3.9], [0.6, 4.4], [4.4, 4.4], [5, 3.9]], 'r', 18); }
    for (const s of [-1, 1]) for (const r of [-22, 22]) paintOn(b, C.dark).box(S, [s * 47, r, 68], [3, 4.4, 50], { bevel: 0.8 });
    paintOn(b, C.armor).slab(P, [[-9, 104.5], [9, 104.5], [12, 108], [9, 112], [-9, 112], [-12, 108]], 0, 127, { bevel: 0.8, round: 1 }); for (let i = -4; i <= 4; i++) paintOn(b, C.dark).box(S, [0, i * 12, 112.4], [13, 5, 1.2], { bevel: 0.3 });
    // Control desk at the front, sloping, with a real little display
    paintOn(b, C.armor).box(P, [55, 0, 41], [9, 46, 13], { bevel: 1.2, pitch: -14 }); paintOn(b, C.dark).box(S, [59.6, -6, 42.2], [1.2, 28, 8.6], { bevel: 0.4, pitch: -14 }); paintOn(b, C.steel).box(S, [59.6, 16, 42.2], [1.6, 10, 8.6], { bevel: 0.4, pitch: -14 });
    for (let i = 0; i < 9; i++) paintOn(b, glow.map(v => v * 0.6), true).box(S, [60.3, -17.5 + i * 2.7, 39.6 + [0, 1, 2.2, 1.4, 2.8, 2, 1, 1.8, 0.8][i] / 2], [0.4, 1.5, 0.8 + [0, 1, 2.2, 1.4, 2.8, 2, 1, 1.8, 0.8][i]], { bevel: 0.05, pitch: -14 });
    return { core: g => {   // held in the middle: a small bright body and three rings turning round it
      const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 5), coreMat(new THREE.Color(0.05, 0.35, 1), new THREE.Color(0.35, 0.75, 1), 1)), rings = [];
      for (const [r, w] of [[0.16, 0.02], [0.2, 0.024], [0.245, 0.028]]) { const k = new GunBuilder(), R = r * 100, W = w * 100; for (let i = 0; i < 3; i++) { paintOn(k, i % 2 ? C.steel : C.plate); k.loft(S, [[-W / 2, 0, 0, R, R], [W / 2, 0, 0, R, R]], { a0: i / 3 * 6.283 + 0.12, a1: (i + 1) / 3 * 6.283 - 0.12, seg: 16, sub: 1 }); k.loft(S, [[-W / 2, 0, 0, R - 1.4, R - 1.4], [W / 2, 0, 0, R - 1.4, R - 1.4]], { a0: i / 3 * 6.283 + 0.12, a1: (i + 1) / 3 * 6.283 - 0.12, seg: 16, sub: 1 }); } const h = new THREE.Group(); k.into(h); for (const m of h.children) m.material = M.ring; rings.push(h); g.add(h); }
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.96, 48, 1, true), M.glass); glass.rotation.z = Math.PI / 2; glass.renderOrder = 3; g.add(sph, glass); g.position.set(0, 0.68, 0);
      return T => { sph.rotation.set(T * 0.2, T * 0.31, 0); rings[0].rotation.set(T * 0.5, 0, T * 0.21); rings[1].rotation.set(1.1 + T * 0.16, T * 0.34, 0); rings[2].rotation.set(0.5, 0, 1.57 + T * 0.2); };
    } };
  },
};

const SITE_GEO = {};   // per map: built once and kept (two of the same kind stand on a map)
function siteParts(id) {
  if (SITE_GEO[id]) return SITE_GEO[id]; const M = siteMats(), b = new GunBuilder(); M.ring ||= (() => { const m = M.metal.clone(); m.onBeforeCompile = M.metal.onBeforeCompile; m.customProgramCacheKey = M.metal.customProgramCacheKey; m.side = THREE.DoubleSide; return m; })();
  const D = (SITE_BUILD[id] || SITE_BUILD.skydock)(b, M, siteTint), geo = b.geometries(); for (const [g, m] of geo) { const u = g.attributes.uv; for (let i = 0; i < u.array.length; i++) u.array[i] *= m === M.plate || m === M.clean ? 0.2 : 0.42; }   // plates in the size of a machine, not of a gun
  return (SITE_GEO[id] = { geo, D, wreck: wreckOf(geo) });
}
// The wreck, from any machine: cut fine, everything above the skid crumpled and pushed down below 0.7 m, one half thrown open, a torn gap across the middle.
function wreckOf(parts) {
  const P = [], N = [], U = [], Q = [], H = [], n1 = (x, y, z) => Math.sin(x * 9.1 + 2.3 * Math.sin(z * 7.3 + y * 3.1)) * 0.5 + Math.sin(z * 11.7 + 1.9 * Math.sin(x * 6.1 - y * 8.3)) * 0.5, seam = (y, z) => 0.1 + 0.16 * n1(y * 0.9, 3.1, z * 0.8) + 0.05 * n1(y * 4, 1.2, z * 5);
  const move = (x, y, z) => {
    const up = Math.max(0, y - 0.2), k = up / 0.95, side = x > seam(y, z) ? 1 : -1; let X = x, Y = y, Z = z;
    const crush = 0.5 + 0.16 * n1(x * 0.5, 0.3, z * 0.6) - (side > 0 ? 0.16 : 0); Y = 0.2 * Math.min(1, y / 0.2) + up * crush; X += side * k * 0.1 * (1 - Math.abs(x) / 1.05); Z += k * 0.1 * n1(x * 0.7, y, z * 0.5) + (side > 0 ? k * 0.09 : 0); Y += k * 0.09 * n1(x * 1.3, y * 1.2, z * 1.1);
    if (y < 0.2) { const near = Math.exp(-((x - 0.1) ** 2) / 0.05); Y -= near * 0.06 * Math.min(1, y / 0.1); }
    if (Y > 0.56) Y = 0.56 + 0.14 * (1 - Math.exp((0.56 - Y) / 0.14));   // squeezed, not cut off: tops at one height would flicker
    return [clamp(X, -1.05, 1.05), clamp(Y, 0.004, 0.7), clamp(Z, -0.625, 0.625)];
  };
  const put = (p, u, c) => {
    const m = [0, 1, 2].map(i => (p[0][i] + p[1][i] + p[2][i]) / 3), gap = Math.abs(m[0] - seam(m[1], m[2])), open = m[1] > 0.2 ? 0.06 + 0.1 * clamp((m[1] - 0.2) / 0.9, 0, 1) : m[1] > 0.12 ? 0.03 : 0; if (gap < open || (m[1] > 1.02 && n1(m[0] * 2, 1, m[2] * 2) > 0.1)) return;
    const q = p.map(v => move(...v)), e = q[1].map((v, i) => v - q[0][i]), f = q[2].map((v, i) => v - q[0][i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    for (let i = 0; i < 3; i++) { P.push(...q[i]); N.push(n[0] / l, n[1] / l, n[2] / l); U.push(...u[i]); const d = Math.abs(p[i][0] - seam(p[i][1], p[i][2])) - open, s = 0.45 + 0.75 * clamp(d / 0.6, 0, 1); Q.push(Math.min(c[i][0], 1) * s * 0.55, Math.min(c[i][1], 1) * s * 0.5, Math.min(c[i][2], 1) * s * 0.48); H.push(open ? clamp(1 - d / 0.05, 0, 1) : 0); }
  };
  const cut = (p, u, c, deep) => {
    const L = [0, 1, 2].map(i => { const a = p[i], b = p[(i + 1) % 3]; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }), k = L.indexOf(Math.max(...L)); if (L[k] < (Math.abs((p[0][0] + p[1][0] + p[2][0]) / 3 - 0.1) < 0.24 ? 0.075 : 0.2) || deep > 11) return put(p, u, c);
    const a = k, b = (k + 1) % 3, o = (k + 2) % 3, mid = v => v[a].map((x, i) => (x + v[b][i]) / 2), [mp, mu, mc] = [mid(p), mid(u), mid(c)]; cut([p[a], mp, p[o]], [u[a], mu, u[o]], [c[a], mc, c[o]], deep + 1); cut([mp, p[b], p[o]], [mu, u[b], u[o]], [mc, c[b], c[o]], deep + 1);
  };
  for (const [g] of parts) { const A = g.attributes, v = (q, w, i) => Array.from(q.array.slice(i * w, i * w + w)); for (let i = 0; i < A.position.count; i += 3) { const I = [i, i + 1, i + 2], p = I.map(j => v(A.position, 3, j)), big = Math.max(...[0, 1, 2].map(k => Math.hypot(...p[k].map((x, a) => x - p[(k + 1) % 3][a])))); if (big < 0.06) continue; cut(p, I.map(j => v(A.uv, 2, j)), I.map(j => (A.aFx.array[j * 2] > 1.5 ? [0.1, 0.1, 0.1] : v(A.color, 3, j))), 0); } }
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', Q, 3], ['aHot', H, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); return g;
}
// The letter: stencilled paint on the housings, front, back and both ends.
const SITE_LETTER = [];
function siteLetter(i, dark = false) {
  const k = i + (dark ? 2 : 0); if (SITE_LETTER[k]) return SITE_LETTER[k]; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = dark ? '#1b1d26' : '#e9edf5'; g.font = '700 215px "Chakra Petch", sans-serif'; g.fillText('AB'[i], 128, 140);
  g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 90; k++) { const r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1, q = Math.abs(Math.sin(k * 78.233) * 12543.123) % 1; g.globalAlpha = 0.5; g.fillRect(r * 256, q * 256, 2 + 9 * ((r * 7) % 1), 1 + 2 * ((q * 5) % 1)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (SITE_LETTER[k] = layer(giLit(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, metalness: 0.1, depthWrite: false, emissive: 0xdfe8ff, emissiveMap: t, emissiveIntensity: dark ? 0 : 0.45 }), { off: 0.1 }), 3));
}
// Where a charge can sit: x, y, z of its back, turn. The one nearest to whoever plants it is taken.
const MOUNT_AT = { skydock: [[-0.8, 0.70, 0.585, 0], [0.8, 0.70, -0.585, Math.PI], [1.06, 0.68, 0, Math.PI / 2], [-1.06, 0.68, 0, -Math.PI / 2]] };
const LETTER_AT = { skydock: [[0.80, 0.535, 0.6, 0.2, 0], [-0.80, 0.535, -0.6, 0.2, Math.PI]] };   // x, y, z, size, turn
function buildSite(i, at, turn) {
  const id = MAP_ID, S = siteParts(id), grp = new THREE.Group(), whole = new THREE.Group(), core = new THREE.Group(), wreck = new THREE.Mesh(S.wreck, SITE_M.wreck); grp.position.copy(at); grp.rotation.y = turn * Math.PI / 2;
  for (const [g, m] of S.geo) { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; whole.add(q); } wreck.castShadow = wreck.receiveShadow = true; wreck.visible = false;
  const D = S.D; SITE_M.coreC.value.setRGB(...(D.light || [0.12, 0.42, 1])).multiplyScalar(D.k ?? 1); SITE_M.coreP.value.y = D.at ?? 0.68; SITE_M.coreW.value = D.wide ?? 0.12; const turnCore = D.core(core); whole.add(core); for (const [x, y, z, s, r] of D.letters || LETTER_AT.skydock) { const q = new THREE.Mesh(new THREE.PlaneGeometry(s, s), siteLetter(i, !!D.ink)); q.position.set(x, y, z); q.rotation.y = r; whole.add(q); }
  const charge = buildCharge(SITE_M); charge.g.visible = false; grp.add(whole, wreck, charge.g); grp.visible = false; scene.add(grp);
  const M = { grp, whole, wreck, turnCore, charge, heat: 0, mounts: D.mounts || MOUNT_AT.skydock }; wreck.onBeforeRender = () => { SITE_M.hot.value = M.heat; SITE_M.wreck.uniformsNeedUpdate = true; }; return M;   // each wreck cools by itself
}
// Handed back to the graphics chip when the map changes. The shapes of a map's machine go too: only this map's are ever needed.
function dropSite(s) { const m = s.model; if (!m) return; s.model = null; scene.remove(m.grp); m.grp.traverse(o => { o.geometry?.dispose(); if (o.material?.map?.isCanvasTexture && m.charge.g.getObjectById(o.id)) { o.material.map.dispose(); o.material.dispose(); } }); for (const id in SITE_GEO) delete SITE_GEO[id]; }
// Shaders of the machines, the wreck and the charge in your hands, before the first of them is seen.
function warmSites(L) {
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(composer.readBuffer); for (const s of L) renderer.compile(s.model.grp, camera, scene); renderer.compile(chargeRig().g, vmCamera, vmScene); renderer.setRenderTarget(was);
}
function siteState(s) { const m = s.model; if (!m) return; m.whole.visible = !s.dead; m.wreck.visible = s.dead; }
const mountNear = (s, pos) => { const p = s.model.grp.worldToLocal(pos.clone()); return s.model.mounts.slice().sort((a, b) => Math.hypot(a[0] - p.x, a[2] - p.z) - Math.hypot(b[0] - p.x, b[2] - p.z))[0]; };
const mountLocal = ([x, y, z, r], o) => o.set(x + Math.sin(r) * 0.022, y, z + Math.cos(r) * 0.022);
function mountPose(s, p, q) { const m = s.model, at = s.bomb.at ||= mountNear(s, s.bomb.by.pos); m.grp.updateMatrixWorld(true); m.grp.localToWorld(mountLocal(at, p)); q.setFromAxisAngle(V3(0, 1, 0), at[3] + m.grp.rotation.y); }
function siteLook(s, T) {
  // The charge on the machine: from the moment someone else puts it there; what you hold yourself is drawn in your hands.
  const m = s.model, own = chargeMine(s), t = s.bomb ? (s.user ? DEMO_T.plant * (1 - s.prog) : 9) : s.user ? DEMO_T.plant * s.prog : 0, e = s.user || (s.bomb && s.bomb.by), show = !s.dead && !own && t > 0.35; m.charge.g.visible = show;
  if (show) {
    if (m.on !== (s.bomb || s.user)) { m.on = s.bomb || s.user; m.at = s.bomb ? s.bomb.at ||= mountNear(s, s.bomb.by.pos) : mountNear(s, e.pos); }
    mountLocal(m.at, m.charge.g.position); m.charge.g.rotation.y = m.at[3];
    m.charge.set({ claw: step01(t, 0.4, 0.78), open: step01(t, 0.95, 1.4), turn: -step01(t, 1.6, 4.3) * 0.5, ring: s.bomb && !s.user ? fuseLeft(s) / DEMO_T.fuse : clamp((t - 1.5) / 3.2, 0, 1) * (s.bomb ? fuseLeft(s) / DEMO_T.fuse : 1), text: t > 1.35 ? fuseText(s.bomb ? fuseLeft(s) : DEMO_T.fuse) : '' });
  } else m.on = null;
  SITE_T.value = T; if (!s.dead) s.model.turnCore(T); else s.model.heat = clamp(1 - (T - s.blown) / 45, 0, 1) ** 1.5; }

// ---------------------------------------------------------------- the breaching charge
// A flat armoured case the size of a hardback (24 x 17 x 4 cm). Four claws bite into the machine, two shutters slide apart, a turned bezel frames a small amber display.
// Own space in metres: x right, y up, +z towards whoever plants it. set(): claw, open 0..1, turn (bezel, radians), ring 0..1, text.
function buildCharge(M) {
  const g = new THREE.Group(), C = siteTint, part = make => { const b = new GunBuilder(), q = new THREE.Group(); make(b); b.into(q); for (const m of q.children) m.castShadow = true; g.add(q); return q; }, P = M.plate, S = M.metal, amber = [1, 0.42, 0.06];
  const box8 = (w, h, c) => [[-w, -h + c], [-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c]];
  part(b => {
    paintOn(b, C.dark).slab(S, box8(12, 8.5, 2), 1.4, 1.6, { axis: 'f', bevel: 0.35, round: 0.8 }); paintOn(b, C.armor).slab(P, box8(11.2, 7.7, 1.8), 0, 1.6, { axis: 'f', bevel: 0.4, round: 0.8 });
    paintOn(b, C.dark).slab(S, box8(6.1, 6.1, 1.8), -0.95, 0.5, { axis: 'f', bevel: 0.15, round: 0.5 });   // the bay under the shutters
    for (const s of [-1, 1]) { paintOn(b, C.steel).box(S, [-1.1, 0, s * 6.75], [0.9, 21, 0.9], { bevel: 0.2 });   // rails they slide in
      paintOn(b, C.dark).box(S, [-0.6, s * 9.2, 0], [1, 3, 9.5], { bevel: 0.3 }); for (let i = -3; i <= 3; i++) paintOn(b, C.steel).box(S, [-0.95, s * 9.2, i * 1.25], [0.6, 2.6, 0.45], { bevel: 0.12 });   // grips at the sides
      for (const u of [-1, 1]) { paintOn(b, C.steel).tube(S, [-0.6, s * 10, u * 6.4], [[0, 0], [0, 0.62], [0.5, 0.62], [0.6, 0.5], [0.6, 0.28], [0.35, 0.26], [0.35, 0]].map(([l, r]) => [-l, r]).reverse(), 'f', 12); paintOn(b, C.dark).box(S, [1.2, s * 11.9, u * 4.6], [2.4, 1.6, 2.8], { bevel: 0.3 }); } }
    paintOn(b, amber, true).box(S, [-1.62, 0, 7.45], [0.14, 5, 0.22], { bevel: 0.04 });
  });
  const shut = [-1, 1].map(s => part(b => { paintOn(b, C.plate).slab(P, [[0, -5.9], [5.6, -5.9], [5.6, 5.9], [0, 5.9]].map(([x, y]) => [s * x, y]), -1.65, 0.8, { axis: 'f', bevel: 0.25, round: 0.5 }); paintOn(b, C.dark).slab(S, [[1.1, -4.4], [4.6, -4.4], [4.6, 4.4], [1.1, 2.4]].map(([x, y]) => [s * x, y]), -2.08, 0.25, { axis: 'f', bevel: 0.08, round: 0.4 }); for (const u of [-1, 1]) paintOn(b, C.steel).box(S, [-2.2, s * 3.4, u * 3.2], [0.4, 1.4, 0.35], { bevel: 0.1 }); paintOn(b, amber, true).box(S, [-2.12, s * 0.45, 0], [0.12, 0.18, 7], { bevel: 0.03 }); }));
  const claws = [-1, 1].flatMap(s => [-1, 1].map(u => { const q = part(b => { paintOn(b, C.steel).box(S, [2.1, s * 0.4, 0], [5.4, 0.9, 1.7], { bevel: 0.25 }); paintOn(b, C.dark).slab(S, [[3.6, s * 0.6], [5.6, s * 0.4], [5.9, -s * 1.6], [4.6, -s * 0.5], [3.6, -s * 0.2]], 0, 1.3, { axis: 'u', bevel: 0.15, round: 0.2 }); paintOn(b, C.dark).tube(S, [0, s * 0.35, -1.05], [[0, 0], [0, 0.75], [2.1, 0.75], [2.1, 0]], 'u', 12); }); q.position.set(s * 0.125, u * 0.046, 0); q.userData.s = s; return q; }));
  const dial = part(b => { paintOn(b, C.steel).tube(S, [-1.2, 0, 0], [[-1.7, 4.15], [-1.7, 4.55], [-1.3, 5], [0, 5.1], [0, 4.1], [-1.7, 4.1]], 'f', 48); paintOn(b, C.dark); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; b.box(S, [-2.05, Math.cos(a) * 5, Math.sin(a) * 5], [1.1, 0.34, 0.34], { bevel: 0.08 }); } });
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const disp = new THREE.Mesh(new THREE.CircleGeometry(0.0405, 40), layer(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.7, 1.7, 1.7) }), 3)); disp.position.z = 0.0145; g.add(disp); let was = '';
  const draw = (ring, text) => {
    const k = Math.round(ring * 40) + text; if (k === was) return; was = k; x.fillStyle = '#070504'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2 - Math.PI / 2, on = i < Math.round(ring * 40); x.strokeStyle = on ? '#ffa62e' : '#3a240c'; x.lineWidth = 6; x.beginPath(); x.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); x.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114); x.stroke(); }
    x.fillStyle = '#ffb347'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 66px "Chakra Petch", sans-serif'; x.fillText(text, 128, 134); tex.needsUpdate = true;
  };
  return { g, set({ claw = 1, open = 1, turn = 0, ring = 1, text = '' }) { for (const q of claws) q.rotation.y = q.userData.s * (1 - claw) * 1.75; shut.forEach((q, i) => { q.position.x = (i ? 1 : -1) * 0.054 * open; }); dial.rotation.z = turn; draw(ring, text); } };
}
const fuseText = s => `0:${String(Math.max(0, Math.ceil(s))).padStart(2, '0')}`;

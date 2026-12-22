// =====================================================================  surfaces: colour, bumps, shine and wear, all drawn in code
// Each surface is painted three times with the same layout: colour, height (turned into a normal map, so seams, bevels
// and rivets catch the light) and roughness (worn edges shine, dirt doesn't). Fixed seed: the same look every time.
function seeded(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// `plan(P)` calls P.panel(...) etc.; returns { map, normalMap, roughnessMap }.
function makeSurface(size, seed, base, plan, { bump = 2.2, repeat = [1, 1], rough = 150 } = {}) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); };
  const C = mk(), H = mk(), R = mk(), rnd = seeded(seed), u = size / 1024, gray = v => `rgb(${v},${v},${v})`;
  C.fillStyle = base; C.fillRect(0, 0, size, size); H.fillStyle = gray(60); H.fillRect(0, 0, size, size); R.fillStyle = gray(rough); R.fillRect(0, 0, size, size);
  const box = (g, x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x * size, y * size, w * size, h * size); };
  const P = {
    rnd, u, size, C, H, R,
    // A raised plate with a bevelled edge, its own slight shade, worn bright rim and corner bolts.
    panel(x, y, w, h, o = {}) {
      const g = 5 * u / size, tone = o.tone ?? (rnd() - 0.5) * 0.16, lift = o.lift ?? 150 + rnd() * 40;
      x += g; y += g; w -= 2 * g; h -= 2 * g;
      for (let i = 0; i < 5; i++) { const k = i * 1.6 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(60 + (lift - 60) * (i + 1) / 5)); }
      box(C, x, y, w, h, tone > 0 ? `rgba(190,205,240,${tone})` : `rgba(0,0,0,${-tone * 2})`);
      box(R, x, y, w, h, gray(rough + (rnd() - 0.5) * 36));
      C.strokeStyle = 'rgba(200,214,245,.16)'; C.lineWidth = 2 * u; C.strokeRect(x * size + u, y * size + u, w * size - 2 * u, h * size - 2 * u);
      R.strokeStyle = gray(rough * 0.55); R.lineWidth = 4 * u; R.strokeRect(x * size + u, y * size + u, w * size - 2 * u, h * size - 2 * u);
      if (o.bolts !== false) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.bolt(x + (a ? w - 0.018 : 0.018), y + (b ? h - 0.018 : 0.018));
    },
    bolt(x, y) { for (const [g, f, r] of [[H, gray(110), 7], [H, gray(235), 5], [C, 'rgba(8,10,16,.7)', 7], [C, 'rgba(150,162,190,.5)', 4.5], [R, gray(70), 5]]) { g.fillStyle = f; g.beginPath(); g.arc(x * size, y * size, r * u, 0, 7); g.fill(); } },
    recess(x, y, w, h, shade = 0.45) { for (let i = 0; i < 4; i++) { const k = i * 2 * u / size; box(H, x + k, y + k, w - 2 * k, h - 2 * k, gray(140 - i * 32)); } box(C, x, y, w, h, `rgba(0,0,0,${shade})`); box(R, x, y, w, h, gray(205)); },
    vent(x, y, w, h, n) { P.recess(x, y, w, h, 0.55); for (let i = 0; i < n; i++) { const yy = y + h * (i + 0.25) / n, hh = h * 0.42 / n; box(H, x + 0.008, yy, w - 0.016, hh, gray(190)); box(C, x + 0.008, yy, w - 0.016, hh, 'rgba(120,134,165,.35)'); box(R, x + 0.008, yy, w - 0.016, hh, gray(110)); } },
    label(x, y, text, px, color = 'rgba(210,222,250,.38)') { C.fillStyle = color; C.font = `700 ${px * u}px "Chakra Petch", sans-serif`; C.textBaseline = 'top'; C.fillText(text, x * size, y * size); },
    scratches(n) { for (let i = 0; i < n; i++) { const x = rnd() * size, y = rnd() * size, a = rnd() * 7, l = (8 + rnd() * rnd() * 60) * u; for (const [g, f, w] of [[C, 'rgba(205,216,240,.09)', 1], [R, gray(80), 1.6], [H, 'rgba(0,0,0,.12)', 1.2]]) { g.strokeStyle = f; g.lineWidth = w * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } },
  };
  plan(P);
  // Fine grain on the colour, then height -> normals (wrapping round, so it tiles).
  const ci = C.getImageData(0, 0, size, size), cd = ci.data; for (let i = 0; i < cd.length; i += 4) { const n = (rnd() - 0.5) * 12; cd[i] += n; cd[i + 1] += n; cd[i + 2] += n; } C.putImageData(ci, 0, 0);
  const hd = H.getImageData(0, 0, size, size).data, N = mk(), ni = N.createImageData(size, size), nd = ni.data, m = size - 1, at = (x, y) => hd[((y & m) * size + (x & m)) * 4], k = bump / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * size + x) * 4;
    nd[i] = 127.5 + dx * l; nd[i + 1] = 127.5 + dy * l; nd[i + 2] = 127.5 + l; nd[i + 3] = 255;
  }
  N.putImageData(ni, 0, 0);
  const tex = (g, srgb) => { const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(C, true), normalMap: tex(N), roughnessMap: tex(R) };
}
const SURF = {
  deck: makeSurface(1024, 11, '#3a4050', P => {
    P.panel(0, 0, 0.5, 0.5); P.panel(0.5, 0, 0.5, 0.25); P.panel(0.5, 0.25, 0.5, 0.25); P.panel(0, 0.5, 0.25, 0.5); P.panel(0.25, 0.5, 0.75, 0.5);
    // Anti-slip tread on one plate.
    for (let y = 0; y < 9; y++) for (let x = 0; x < 17; x++) { const px = (0.31 + x * 0.039 + (y % 2) * 0.0195) * P.size, py = (0.56 + y * 0.046) * P.size, a = (x + y) % 2 ? 0.7 : -0.7; for (const [g, f] of [[P.H, 'rgb(215,215,215)'], [P.C, 'rgba(165,178,208,.13)'], [P.R, 'rgb(95,95,95)']]) { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = f; g.fillRect(-9 * P.u, -2.5 * P.u, 18 * P.u, 5 * P.u); g.restore(); } }
    P.recess(0.07, 0.24, 0.36, 0.02); P.scratches(45);
  }, { bump: 1.5, rough: 150 }),
  wall: makeSurface(1024, 23, '#3b4258', P => {
    P.panel(0, 0, 0.62, 0.36); P.panel(0.62, 0, 0.38, 0.2); P.panel(0.62, 0.2, 0.38, 0.16); P.panel(0, 0.36, 0.3, 0.42); P.panel(0.3, 0.36, 0.7, 0.42); P.panel(0, 0.78, 1, 0.22);
    P.vent(0.68, 0.05, 0.26, 0.1, 5); P.recess(0.36, 0.42, 0.58, 0.3, 0.2); P.panel(0.375, 0.435, 0.55, 0.27, { bolts: false, lift: 120 });
    P.recess(0.05, 0.875, 0.9, 0.025); P.label(0.05, 0.05, 'NF-31', 34); P.label(0.05, 0.095, 'HULL SECTION', 15); P.scratches(24);
  }, { bump: 2.4, repeat: [1, 1.6], rough: 140 }),
  tower: makeSurface(1024, 37, '#2c3242', P => {
    for (let i = 0; i < 4; i++) { P.panel(i / 4, 0, 0.25, 0.62); P.panel(i / 4, 0.62, 0.25, 0.38); if (i % 2) P.vent(i / 4 + 0.05, 0.7, 0.15, 0.2, 7); else P.recess(i / 4 + 0.1, 0.06, 0.05, 0.5, 0.35); } P.scratches(25);
  }, { bump: 2.4, repeat: [1, 3], rough: 120 }),
  plat: makeSurface(1024, 41, '#4a5166', P => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) P.panel(x / 3, y / 2, 1 / 3, 0.5); P.recess(0.39, 0.12, 0.22, 0.26, 0.3); P.vent(0.06, 0.62, 0.21, 0.26, 6); P.scratches(60);
  }, { bump: 2.2, rough: 150 }),
  cover: makeSurface(512, 53, '#434958', P => {
    const s = P.size; P.panel(0, 0.16, 0.5, 0.84); P.panel(0.5, 0.16, 0.5, 0.84); P.recess(0.1, 0.42, 0.3, 0.3, 0.3); P.recess(0.6, 0.42, 0.3, 0.3, 0.3); P.scratches(40); P.label(0.11, 0.8, 'CARGO', 60);
    const g = P.C; g.save(); g.beginPath(); g.rect(0, 0, s, s * 0.16); g.clip(); g.fillStyle = '#d9a41c'; g.fillRect(0, 0, s, s * 0.16);
    g.fillStyle = '#14151a'; for (let x = -s; x < s * 2; x += s / 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s / 12, 0); g.lineTo(x + s / 12 - s * 0.16, s * 0.16); g.lineTo(x - s * 0.16, s * 0.16); g.fill(); }
    g.fillStyle = 'rgba(40,36,30,.55)'; for (let i = 0; i < 90; i++) g.fillRect(P.rnd() * s, P.rnd() * s * 0.16, 1 + P.rnd() * 7, 1 + P.rnd() * 3); g.restore();   // chipped paint
    P.H.fillStyle = 'rgb(170,170,170)'; P.H.fillRect(0, 0, s, s * 0.155);
  }, { bump: 2.2, rough: 150 }),
};
// Wear: soft tiling noise, sampled by position in the world at two sizes, so no two walls look the same.
// r: broad stains, g: finer blotches.
const WEAR = (() => {
  const n = 256, d = new Uint8Array(n * n * 4), rnd = seeded(97), oct = f => { const v = Array.from({ length: f * f }, rnd); return (x, y) => { const a = x / n * f, b = y / n * f, i = Math.floor(a), j = Math.floor(b), s = q => q * q * (3 - 2 * q), u = s(a - i), w = s(b - j), g = (p, q) => v[(q % f) * f + (p % f)]; return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), w); }; };
  const A = [4, 8, 16, 32].map(oct), B = [16, 32, 64, 128].map(oct), sum = (O, x, y) => O.reduce((t, f, i) => t + f(x, y) * 0.5 ** (i + 1), 0) / 0.9375;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 255 * clamp((sum(A, x, y) - 0.5) * 2 + 0.5, 0, 1); d[i + 1] = 255 * clamp((sum(B, x, y) - 0.5) * 2 + 0.5, 0, 1); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
// Corner shading: how much of the light around each bit of floor is blocked by the walls and boxes next to it, worked
// out from the map grid when a map is built (nothing to compute per frame).
const surfU = { tWear: { value: WEAR }, tOcc: { value: null }, uOccS: { value: new THREE.Vector2(1, 1) } };
function bakeCorners() {
  const K = 10, W = MAP.w * K, H = MAP.h * K, d = new Uint8Array(W * H), half = { '#': [1.5, 1.5, 1], W: [1.5, 1.5, 1], H: [1.5, 1.5, 1], P: [1.5, 1.5, 0.9], m: [1.2, 1.2, 0.85], c: [1.275, 0.825, 0.7], L: [0.35, 0.35, 0.7] }, R = 1.7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = (x + 0.5) / K, py = (y + 0.5) / K, cx = Math.floor(px), cy = Math.floor(py); let light = 1;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (i < 0 || j < 0 || i >= MAP.w || j >= MAP.h) continue; const b = half[MAP.at(i, j)]; if (!b) continue;
      const dx = Math.max(0, Math.abs(px - i - 0.5) * CELL - b[0]), dy = Math.max(0, Math.abs(py - j - 0.5) * CELL - b[1]), q = 1 - Math.hypot(dx, dy) / R;
      if (q > 0) light = Math.min(light, 1 - 0.62 * b[2] * q * q) * (light < 1 ? 1 - 0.18 * q : 1);
    }
    d[y * W + x] = 255 * light;
  }
  surfU.tOcc.value?.dispose(); const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  surfU.tOcc.value = t; surfU.uOccS.value.set(1 / (MAP.w * CELL), 1 / (MAP.h * CELL));
}
// Adds wear and corner shading to a standard material.
function worn(mat, wear = 1) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, surfU, { uWear: { value: wear } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sP = vec4(transformed, 1.0); vec3 sN = objectNormal;
      #ifdef USE_INSTANCING
        sP = instanceMatrix * sP; sN = mat3(instanceMatrix) * sN;
      #endif
      vSP = (modelMatrix * sP).xyz; vSN = mat3(modelMatrix) * sN;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; uniform sampler2D tWear, tOcc; uniform vec2 uOccS; uniform float uWear;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 aN = abs(normalize(vSN)); bool flat_ = aN.y > 0.6;
      vec2 wUv = flat_ ? vSP.xz : aN.x > aN.z ? vSP.zy : vSP.xy;
      float wA = texture2D(tWear, wUv * 0.043).r, wB = texture2D(tWear, wUv * 0.21 + 0.37).g;
      float stain = (wA - 0.5) * 0.42 + (wB - 0.5) * 0.3;
      diffuseColor.rgb *= 1.0 + stain * uWear;
      float shade = 1.0; vec2 oUv = vSP.xz * uOccS + 0.5;
      if (vSP.y > -0.3 && oUv.x > 0.0 && oUv.y > 0.0 && oUv.x < 1.0 && oUv.y < 1.0) {
        if (flat_) { if (vSP.y < 0.2) shade = texture2D(tOcc, oUv).r; }
        else { float g = clamp(vSP.y / 1.5, 0.0, 1.0); shade = mix(0.58, 1.0, g * (2.0 - g)); diffuseColor.rgb *= mix(vec3(0.8, 0.74, 0.68), vec3(1.0), smoothstep(0.0, 0.9, vSP.y + (wB - 0.5) * 0.8)); }
      }
      diffuseColor.rgb *= shade;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.0 + stain * 0.9 * uWear), 0.08, 1.0);');
  };
  mat.customProgramCacheKey = () => 'worn';
  return mat;
}

// =====================================================================  Foundry: how it looks (layout: 00m_foundry.js)
// White lacquer, frosted glass and neon. Every wall, machine and crate is an outline (its solid shape) with a profile swept along it, so corners are really round and the shine
// runs round them; seams, joints and scuffs are drawn in the shader in real metres. Light comes from lamps you can see. Each part of the factory has its own neon and brightness.
LOOKS.foundry = { env: 'foundry', polish: true, at: [-34, 2.6, -8], envK: 1, hemi: [0xaab4ff, 0x8890b0, 1], sun: [0xff9b7d, 5], rim: 0, bloom: 0.42, fog: 0.0026, deck: [0, 0.2], metal: 0.3, lamp: 0, bounce: [0, 0], skyK: 4.5, fill: [0.02, 0.02, 0.035], floor: [0.42, 0.43, 0.48], roof: [0.4, 0.41, 0.46], solid: true, mirror: true };
PALETTE.foundry = { wall: 0xd4d8e4, tower: 0xd4d8e4, plat: 0xc8cddb, cover: 0xb9bfd2 };
GLOSS.foundry = 0;
GRADES.foundry = { exposure: 0.95, contrast: 1.3, sat: 1.2, shadow: [0.88, 0.93, 1.12], light: [1.0, 1.0, 1.0], vig: 0.18, grain: 0.011, shafts: 0.004 };
const FD_PINK = new THREE.Color(1, 0.1, 0.42), FD_ICE = new THREE.Color(0.72, 0.85, 1), FD_WHITE = new THREE.Color(0.98, 0.985, 1), FD_T = { value: 0 };
// Each part of the factory: its neon, a second colour, its lamps' tint and strength.
// Eliot's rule: in the bright rooms the white is the star and the neon the seasoning (thin lines that hardly tint anything); in the others it's the other way round (`bright`).
const FD_ZONE = {
  cradle: { neon: NEON.cyan, two: FD_PINK, lamp: FD_WHITE, k: 15 }, vault: { neon: NEON.violet, two: NEON.cyan, lamp: new THREE.Color(0.45, 0.25, 1), k: 1.6 }, parts: { neon: NEON.violet, two: FD_PINK, lamp: new THREE.Color(0.55, 0.45, 1), k: 2.2 },
  casting: { neon: NEON.red, two: NEON.orange, lamp: new THREE.Color(1, 0.55, 0.62), k: 2.4 }, paint: { neon: FD_PINK, two: NEON.violet, lamp: new THREE.Color(1, 0.35, 0.7), k: 1.3 }, spine: { neon: NEON.violet, two: NEON.cyan, lamp: new THREE.Color(0.55, 0.5, 1), k: 2.4 },
  yard: { neon: NEON.orange, two: FD_PINK, lamp: FD_WHITE, k: 0 }, loading: { neon: NEON.cyan, two: NEON.violet, lamp: FD_WHITE, k: 17 }, showroom: { neon: NEON.cyan, two: FD_PINK, lamp: FD_WHITE, k: 20 }, dispatch: { neon: NEON.cyan, two: NEON.orange, lamp: FD_WHITE, k: 16 },
};
for (const z in FD_ZONE) FD_ZONE[z].bright = FD_ZONE[z].k > 13;
function fdZone(x, y) {
  if (MAP_ID !== 'foundry' && themeNow()?.zone) return themeNow().zone;   // the staging area is built from these parts too
  if (y >= 9 && y <= 28 && x >= 8 && x <= 24 && Math.hypot(x - FD_R.x, y - FD_R.y) < 8.8) return 'cradle';
  if (y <= 10 && x <= 14) return 'vault'; if (y <= 10 && x <= 22) return 'parts'; if (y <= 8) return 'casting'; if (x <= 9 && y <= 28) return 'paint'; if (x >= 31 && y <= 30) return 'yard'; if (x >= 23 && y <= 28) return 'spine';
  return x <= 15 ? 'loading' : x <= 29 ? 'showroom' : 'dispatch';
}
const fdRnd = (x, y, k = 0) => cellRnd(x + 0.3, y + 0.7, k + 40);

// ---- materials
// The lacquer: seams every `seam` metres (across, up; 0 = none), polished patches, scuffs near the floor, corner shading. floor: tiles by position in the world.
function fdCoat(color, rough, { metal = 0, seam = [0, 0], floor = false, off = 0, env = 1.3, dirt = 1, grip = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, envMapIntensity: env }), v = q => `vec2(${q.map(k => k.toFixed(3)).join()})`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, surfU, { tFlr: GI.u.tFlr, tScanN: { value: MODEL_MAPS.s_steel_n } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying vec2 vFU;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sP = vec4(transformed, 1.0); vec3 sN = objectNormal;
      #ifdef USE_INSTANCING
        sP = instanceMatrix * sP; sN = mat3(instanceMatrix) * sN;
      #endif
      vSP = (modelMatrix * sP).xyz; vSN = mat3(modelMatrix) * sN; vFU = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSP; varying vec3 vSN; varying vec2 vFU; uniform sampler2D tWear, tOcc, tFlr, tScanN; uniform vec2 uOccS; vec2 fdTilt; float fdLine;
      // A seam: a dark gap 8 mm wide with rounded edges 3 cm wide either side. x: how dark, y: which way the edge leans.
      vec2 fdSeam(float p, float every, float px) { float f = fract(p / every + 0.5) * every - every * 0.5, a = abs(f); return vec2(1.0 - smoothstep(0.004, 0.004 + max(px, 0.003), a), sign(f) * smoothstep(0.034, 0.006, a) * 0.42) * min(1.0, 0.012 / max(px, 1e-5)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 fN = normalize(vSN), aN = abs(fN); bool fdUp = fN.y > 0.6; vec2 wUv = aN.y > 0.6 ? vSP.xz : aN.x > aN.z ? vSP.zy : vSP.xy; fdTilt = vec2(0.0); fdLine = 0.0;
        float wA = texture2D(tWear, wUv * 0.043).r, wB = texture2D(tWear, wUv * 0.21 + 0.37).g, fdRough = 0.0, shade = 1.0, wy = 9.0; vec2 oUv = vSP.xz * uOccS + 0.5;
        if (oUv.x > 0.0 && oUv.y > 0.0 && oUv.x < 1.0 && oUv.y < 1.0) { vec2 fg = (vSP.xz + fN.xz * 0.3) * uOccS + 0.5, fs = vec2(textureSize(tFlr, 0)); vec4 ff = texture2D(tFlr, fg); vec2 fv = (fract(fg * fs) - 0.5) * 3.0; wy = vSP.y - (ff.x + ff.y * fv.x + ff.z * fv.y); }
        ${floor ? `
        vec2 fQ = vSP.xz, fS = vec2(1.5); vec2 cell = floor(fQ / fS), fx = fwidth(fQ); float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 a = fdSeam(fQ.x, fS.x, fx.x), b = fdSeam(fQ.y, fS.y, fx.y); fdLine = max(a.x, b.x); fdTilt = vec2(a.y, b.y) * 0.5;
        diffuseColor.rgb *= 0.955 + 0.06 * h; fdRough += (h - 0.5) * 0.05;
        if (fN.y < 0.999 && fN.y > 0.6) { float along = abs(fN.x) > abs(fN.z) ? vSP.x : vSP.z, px = fwidth(along), r = smoothstep(0.42, 0.5, abs(fract(along / 0.15) - 0.5) + 0.12) * (1.0 - smoothstep(0.03, 0.08, px)); diffuseColor.rgb *= 1.0 - 0.6 * r; fdRough += 0.35 * r; }   // ramps: grip ribs across
        if (aN.y > 0.6 && wy < 0.2) shade = mix(1.0, texture2D(tOcc, oUv).r, 0.55);` : `
        vec2 fx = fwidth(vFU);
        ${seam[0] ? `{ vec2 a = fdSeam(vFU.x, ${seam[0].toFixed(3)}, fx.x); fdLine = a.x; fdTilt.x = a.y; diffuseColor.rgb *= 0.965 + 0.05 * fract(sin(floor(vFU.x / ${seam[0].toFixed(3)} + 0.5) * 12.9898 + floor(vSP.y * 0.4)) * 43758.5453); }` : ''}
        ${seam[1] ? `{ vec2 a = fdSeam(vFU.y, ${seam[1].toFixed(3)}, fx.y); fdLine = max(fdLine, a.x); fdTilt.y = a.y; }` : ''}
        if (aN.y < 0.6) { float g = clamp(wy / 1.3, 0.0, 1.0); shade = mix(0.72, 1.0, g * (2.0 - g)); }`}
        float scuff = ${dirt.toFixed(2)} * (${floor ? 'smoothstep(0.45, 1.0, texture2D(tWear, wUv * 1.7).g) * smoothstep(0.35, 0.8, wA) * 0.04' : '(1.0 - smoothstep(0.02, 0.55, wy + (wB - 0.5) * 0.5)) * 0.04 * step(aN.y, 0.6) + 0.0'});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.20, 0.26), scuff); diffuseColor.rgb *= shade * (1.0 - 0.86 * fdLine);
        fdRough += (wA - 0.5) * 0.06 + scuff * 1.2 + fdLine * 0.5;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + fdRough, 0.06, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 T = aN.y > 0.6 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(fN.z, 0.0, -fN.x)), B = aN.y > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0); float near = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition));
          vec2 d = fdTilt + (texture2D(tScanN, wUv / 2.3).rg - 0.5) * 0.05 * near + (texture2D(tWear, wUv * 0.6).ba - 0.5) * 0.012;   // hairline scratches up close, and the faint waves of sprayed paint
          normal = normalize(normal + (viewMatrix * vec4(T * d.x + B * d.y, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => `fd${+floor}${v(seam)}${dirt}`; return layer(giLit(m, { world: true, floor, polish: floor }), off);
}
// A phone's Low (Eliot, 2026-12-27: you couldn't tell the floor is shiny): the floor follows its own mirrored ray through the map's grid, at most FD_GLOSS.cells cells far. No extra pass, no second drawing:
// walls, machines, cover, pillars, the round hall and the ring appear where they really stand, lit by the baked light there. Lamps come from fdLampMap, blurrier the further away; about 4 times as strong as on High when you look down (fdMirrors: true to life, easy to miss). Soldiers aren't mirrored.
// tG per cell: half width, half depth, top, round corners (bits 1-8, + 16 x radius in dm). Half width -1: only what lies inside the ring's circles is solid; -2: only what lies outside the hall's.
// Three cells: a ray that passes a corner crosses its own square, the one beside it and the one behind the corner. With two, that last square never showed (Eliot, 2026-12-27).
const FD_GLOSS = { cells: 3, u: { tG: { value: null }, tLamp: { value: null }, tNeon: { value: null }, uGd: { value: new THREE.Vector2() }, uGo: { value: new THREE.Vector2() } } };
function fdGlossMap() {
  const d = new Float32Array(MAP.w * MAP.h * 4), U = FD_GLOSS.u;
  for (const b of BLOCKS) { const i = (b.cy * MAP.w + b.cx) * 4, c = b.corners || []; d.set(b.ring ? [-1, 0, b.maxy, 0] : b.round ? [-2, 0, b.maxy, 0] : [(b.maxx - b.minx) / 2, (b.maxz - b.minz) / 2, b.maxy, c.reduce((s, q) => s + (q.sx > 0 ? 1 : 2) * (q.sz > 0 ? 1 : 4), 0) + 16 * Math.round((c[0]?.R || 0) * 10)], i); }
  U.tG.value?.dispose(); (U.tG.value = new THREE.DataTexture(d, MAP.w, MAP.h, THREE.RGBAFormat, THREE.FloatType)).needsUpdate = true; U.uGd.value.set(MAP.w, MAP.h); U.uGo.value.set(...FD_AT());
}
// All ceiling lamps seen from above, 8 x 8 points per cell: one look-up tells a floor pixel whether its mirrored ray ends in one.
function fdLampMap() {
  const N = 8, W = MAP.w * N, H = MAP.h * N, d = new Uint8Array(W * H * 4), px = CELL / N;
  for (const q of fdList.cards) { if (q.n[1] > -0.5) continue; const [x, y, z] = q.c, cell = Math.floor(MAP.gy(z)) * MAP.w + Math.floor(MAP.gx(x)); if (Math.abs(MAP.T.roof[cell] - y) > 1) continue;
    const u = x / px + W / 2, v = z / px + H / 2, R = q.w / 2 / px + 1.5; for (let j = Math.max(0, Math.floor(v - R)); j <= Math.min(H - 1, v + R); j++) for (let i = Math.max(0, Math.floor(u - R)); i <= Math.min(W - 1, u + R); i++) {
      const a = (i + 0.5 - u) * px, b = (j + 0.5 - v) * px, up = q.up || [0, 1, 0], cover = (p, h) => clamp((h / 2 + px * 0.75 - Math.abs(p)) / (px * 1.5), 0, 1), k = cover(a * q.r[0] + b * q.r[2], q.w) * cover(a * up[0] + b * up[2], q.h); if (k > 0) ['r', 'g', 'b'].forEach((c, n) => { const o = (j * W + i) * 4 + n; d[o] = Math.max(d[o], Math.min(255, k * q.col[c] * 100)); }); } }
  // Each cell's neon, for the light lines on what stands there.
  const e = new Uint8Array(MAP.w * MAP.h * 4); for (let i = 0; i < MAP.w * MAP.h; i++) e.set(FD_ZONE[fdZone(i % MAP.w, (i / MAP.w) | 0)].neon.toArray().map(c => Math.min(255, c * 255)), i * 4);
  const U = FD_GLOSS.u; U.tNeon.value?.dispose(); (U.tNeon.value = new THREE.DataTexture(e, MAP.w, MAP.h)).needsUpdate = true; U.tLamp.value?.dispose(); const t = U.tLamp.value = new THREE.DataTexture(d, W, H); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
}
function fdGloss(mat) {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r); if (!phoneLow() || FD_GLOSS.cells < 0) return; Object.assign(sh.uniforms, FD_GLOSS.u);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform highp sampler2D tG; uniform sampler2D tLamp, tNeon; uniform vec2 uGd, uGo;
      // Where the ray o + d t meets a circle: x going in, y coming out.
      vec2 fdCirc(vec2 o, vec2 d, float R) { float a = dot(d, d), b = dot(o, d), q = b * b - a * (dot(o, o) - R * R); if (q < 0.0) return vec2(1e6, -1e6); q = sqrt(q); return vec2(-b - q, -b + q) / a; }
      // What the ray meets. w: how far (1e6: nothing); n: the way it faces; h: height above its foot; tall: how tall it is (0: a ceiling).
      float fdMeet(vec3 o, vec3 d, out vec3 n, out float h, out float tall) {
        vec2 s = vec2(d.x < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0), id = 1.0 / max(abs(d.xz), vec2(1e-5)), g = o.xz / 3.0 + uGd * 0.5, c = floor(g), side = (s * (c - g) + max(s, 0.0)) * 3.0 * id, O = o.xz - uGo, hall = fdCirc(O, d.xz, ${FD_R.hall.toFixed(1)}), out_ = fdCirc(O, d.xz, ${FD_R.out.toFixed(1)}), core = fdCirc(O, d.xz, ${FD_R.core.toFixed(1)});
        float at = 0.0; n = vec3(0.0, -1.0, 0.0); h = 9.0; tall = 0.0;
        for (int i = 0; i < ${FD_GLOSS.cells}; i++) {
          if (c.x < 0.0 || c.y < 0.0 || c.x >= uGd.x || c.y >= uGd.y) return 1e6;
          vec4 b = texelFetch(tG, ivec2(c), 0), f = texelFetch(tFlr, ivec2(c), 0); vec2 m = (c + 0.5 - uGd * 0.5) * 3.0, p = o.xz - m; float end = min(side.x, side.y), hit = 1e6; vec2 q = p + d.xz * at, k = vec2(0.0);
          if (i > 0 && f.x + f.y * q.x + f.z * q.y > o.y + d.y * at + 0.02) { n = abs(q.x) > abs(q.y) ? vec3(-s.x, 0.0, 0.0) : vec3(0.0, 0.0, -s.y); h = o.y + d.y * at - (f.x - 1.25); tall = 1.25; return at; }   // a ledge
          if (b.z > 0.0) {
            if (b.x > 0.0) {   // a box, its corners perhaps round
              vec2 a = (-s * b.xy - p) * s * id, e = (s * b.xy - p) * s * id; float t = max(a.x, a.y);
              if (t >= 0.0 && t < min(e.x, e.y)) { q = p + d.xz * t; k = a.x > a.y ? vec2(-s.x, 0.0) : vec2(0.0, -s.y); hit = t; float R = floor(b.w / 16.0) * 0.1, bits = mod(b.w, 16.0), bit = (q.x > 0.0 ? 1.0 : 2.0) * (q.y > 0.0 ? 1.0 : 4.0); vec2 C = b.xy - R;
                if (R > 0.0 && abs(q.x) > C.x && abs(q.y) > C.y && mod(floor(bits / bit), 2.0) > 0.5) { C *= sign(q); hit = fdCirc(p - C, d.xz, R).x; k = (p + d.xz * hit - C) / R; } }
            } else if (b.x > -1.5) { float r = length(q + m - uGo); if (r > ${FD_R.out.toFixed(1)}) hit = out_.x; else hit = r > ${FD_R.core.toFixed(1)} ? at : core.y; k = normalize(O + d.xz * hit) * (r > ${FD_R.core.toFixed(1)} ? 1.0 : -1.0); if (hit < at - 1e-3 || hit > end) hit = 1e6; }
            else { hit = length(q + m - uGo) > ${FD_R.hall.toFixed(1)} ? at : hall.y; k = -normalize(O + d.xz * hit); if (hit < at - 1e-3 || hit > end) hit = 1e6; }
            if (hit < 1e5) { float y = o.y + d.y * hit; if (y < b.z && y < f.w) { n = vec3(k.x, 0.0, k.y); h = y - o.y; tall = min(b.z, f.w) - o.y; return hit; } }
          }
          if (o.y + d.y * end > f.w) return max((f.w - o.y) / d.y, at);   // the ceiling
          if (side.x < side.y) { side.x += 3.0 * id.x; c.x += s.x; } else { side.y += 3.0 * id.y; c.y += s.y; } at = end; if (at > 2.9) return 1e6;   // faded out by then
        }
        return 1e6;
      }
      void main() {`).replace('#include <opaque_fragment>', `{ vec3 v = vSP - cameraPosition; float far = length(v); v /= far;
        if (fN.y > 0.999 && far < 34.0) {
          float k = 0.15 + 0.6 * pow(1.0 + v.y, 3.0); vec2 w = (texture2D(tWear, vSP.xz * 0.6).ba - 0.5) * 0.012; vec3 n, d = normalize(vec3(v.x + w.x, max(-v.y, 0.004), v.z + w.y)); float h = 9.0, tall = 0.0, t = ${FD_GLOSS.cells ? 'fdMeet(vSP + vec3(0.0, 0.004, 0.0), d, n, h, tall)' : '1e6'};
          if (tall < 0.5 || t > 1e5) { t = 1e6; float up = texelFetch(tFlr, ivec2(floor(vSP.xz / 3.0 + uGd * 0.5)), 0).w - vSP.y; vec2 a = d.xz * up / d.y; float up2 = texelFetch(tFlr, ivec2(floor((vSP.xz + a) / 3.0 + uGd * 0.5)), 0).w - vSP.y;   // the ceiling where the ray ends counts, not the one above this floor: streaks broke off in every doorway
            if (abs(up2 - up) > 0.1) { up = up2; a = d.xz * up / d.y; up2 = texelFetch(tFlr, ivec2(floor((vSP.xz + a) / 3.0 + uGd * 0.5)), 0).w - vSP.y; } if (up < 20.0 && abs(up2 - up) < 0.1) { outgoingLight += textureLod(tLamp, (vSP.xz + a) / (uGd * 3.0) + 0.5, clamp(log2(0.2 * up / d.y), 0.0, 2.0)).rgb * 2.55 * (k + 0.06) * (1.0 - fdLine) * smoothstep(19.0, 11.0, length(a)); } }
          if (t < 1e5) { vec3 H = vSP + d * t; vec4 a, b, c; giAt(H + n * 0.4, a, b, c); vec3 col = giShade(a, b, c, n) * 0.31831 * (tall > 0.0 ? 0.76 : 0.42);
            // The profile of what stands there, by its height: dark foot, dark channels with a light line in them, the machines' darker middle.
            float e = 0.012 + 0.0025 * (far + t), dark = 1.0 - smoothstep(0.14 - e, 0.14 + e, h); vec2 ch = tall > 3.0 ? vec2(tall > 12.0 ? 3.0 : 2.72, 0.1) : tall > 2.2 ? vec2(1.78, 0.06) : tall > 1.5 ? vec2(0.67, 0.05) : tall < 1.2 ? vec2(0.8, 0.06) : vec2(-9.0, 0.0); dark = max(dark, (1.0 - smoothstep(ch.y - e, ch.y + e, abs(h - ch.x))) * step(0.0, ch.x));
            if (tall > 2.2 && tall < 3.0) { dark = max(dark, 1.0 - smoothstep(0.06 - e, 0.06 + e, abs(h - 0.92))); dark = max(dark, 0.55 * smoothstep(0.98 - e, 0.98 + e, h) * (1.0 - smoothstep(1.72 - e, 1.72 + e, h))); }
            vec2 li = vec2(abs(h - ch.x), abs(h - 0.92)); float glow = (1.0 - smoothstep(0.0, 0.1 + 0.07 * t + e, tall > 2.2 && tall < 3.0 ? min(li.x, li.y) : li.x)) * step(0.0, ch.x);
            col = col * (1.0 - 0.94 * dark) + texelFetch(tNeon, ivec2(floor((H.xz + n.xz * 0.3) / 3.0 + uGd * 0.5)), 0).rgb * 1.7 * glow; outgoingLight = mix(outgoingLight, col, k * (1.0 - fdLine) * smoothstep(34.0, 24.0, far) * smoothstep(2.9, 1.6, t)); } } }   // fades out before the last cell: a ray cut off there left a jagged edge
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key + (phoneLow() && FD_GLOSS.cells >= 0 ? '|gloss' + FD_GLOSS.cells : ''); return mat;
}
function fdMat() {
  if (fdMat.m) return fdMat.m;
  const g = modelMat(), lit = (c, k) => neonMat(c, k), glow = {}; Object.keys(FD_ZONE).forEach((z, i) => glow[z] = { neon: layer(lit(FD_ZONE[z].neon, FD_ZONE[z].bright ? 1.7 : 2.6), 7.75 + i * 1.5), two: layer(lit(FD_ZONE[z].two, FD_ZONE[z].bright ? 1.5 : 2.4), 11.5 + i * 1.5),   // each room's tubes in their own order: they meet end to end in the doorways
    lamp: lit(FD_ZONE[z].lamp.clone().lerp(new THREE.Color(1, 1, 1), 0.55), 0.55 + Math.min(1.4, FD_ZONE[z].k / 11)) });
  return fdMat.m = { ...g, glow,
    wall: fdCoat(0xe6e9f1, 0.2, { seam: [1.5, 0] }), tall: fdCoat(0xe6e9f1, 0.2, { seam: [1.5, 1.25] }), plain: fdCoat(0xe6e9f1, 0.17), satin: fdCoat(0xb4bacb, 0.42, { seam: [0.75, 0] }), soft: fdCoat(0xc6cbd9, 0.5, { dirt: 0.5 }), under: fdCoat(0xc9cedc, 0.55, { dirt: 0.3, off: -2 }),
    floor: fdGloss(fdCoat(0xb9bfd0, 0.09, { env: 2.2, metal: 0.12,  floor: true, off: -4 })), ink: fdCoat(0x16181f, 0.3, { dirt: 0.4, off: 2 }), steel: fdCoat(0x9ea4b6, 0.28, { metal: 0.9, off: 3 }), rubber: fdCoat(0x1c1e26, 0.7, { dirt: 0.6, off: 1 }), fins: fdCoat(0x343949, 0.45, { metal: 0.4, seam: [0.5, 0], off: 1 }), slats: fdCoat(0x3a3f50, 0.4, { metal: 0.5, seam: [0.1, 0], off: 1 }),
    pane: layer(new THREE.MeshStandardMaterial({ color: 0x9fb2d8, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.6 }), 1),
    fluid: fdFluid(), screen: fdScreen(), print: fdPrint(), shell: fdShellMat() };
}
// Paint and coolant behind glass: slow bubbles in a glowing bath. The colour is the mesh's own (vertex colours).
function fdFluid() {
  return layer(new THREE.ShaderMaterial({ fog: true, vertexColors: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: FD_T }]),
    vertexShader: 'varying vec2 vU; varying vec3 vC, vN, vE;\n#include <fog_pars_vertex>\nvoid main() { vU = uv; vC = color; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform float uT; varying vec2 vU; varying vec3 vC, vN, vE;\n#include <fog_pars_fragment>
      void main() { vec2 q = vU * vec2(3.0, 2.2) - vec2(0.0, uT * 0.22); vec2 c = floor(q * 2.0), f = fract(q * 2.0) - 0.5; float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), r = length(f - (vec2(h, fract(h * 7.3)) - 0.5) * 0.5), b = step(0.55, h) * smoothstep(0.13 * h, 0.13 * h - 0.05, r) * smoothstep(0.03, 0.09, r + 0.03);
        float e = clamp(dot(normalize(vN), normalize(vE)), 0.0, 1.0), w = 0.75 + 0.25 * sin(vU.x * 5.0 + sin(vU.y * 6.0 + uT * 0.5) * 1.4 + uT * 0.3); gl_FragColor = vec4(vC * (0.35 + 1.0 * e * e) * w + b * 0.5 * (vC + 0.3), 1.0);
      #include <fog_fragment>
      }` }), 1);
}
// One picture sheet for everything written or shown: 8 displays (4 x 2) in the upper half, prints for the walls below. The words are in the city's script.
function fdSheet() {
  if (fdSheet.t) return fdSheet.t; const S = 1024, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d'); }, g = mk(), p = mk(), rnd = seeded(411), col = ['#39d8ff', '#ff3f8e', '#a46bff', '#ffb066'];
  const letter = (g, x, y, s, id, lw) => { const X = v => x + s * (0.1 + 0.2 * v), Y = v => y + s * (0.08 + 0.14 * v); g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const q of UC_SCRIPT[id % UC_SCRIPT.length].split(' ')) if (q[0] === '.') { g.moveTo(X(+q[1]) - lw * 0.1, Y(+q[2])); g.lineTo(X(+q[1]) + lw * 0.1, Y(+q[2])); } else if (q[0] === 'o') { g.moveTo(X(+q[1]) + s * 0.12, Y(+q[2])); g.arc(X(+q[1]), Y(+q[2]), s * 0.12, 0, 7); } else for (let k = 0; k < q.length; k += 2) g[k ? 'lineTo' : 'moveTo'](X(+q[k]), Y(+q[k + 1])); g.stroke(); };
  g.fillStyle = '#05070d'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) { const w = 256, h = 160, x = (i % 4) * w, y = Math.floor(i / 4) * h, c = col[i % 4]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#0b1222'); q.addColorStop(1, '#070912'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = c; g.globalAlpha = 0.25; g.lineWidth = 1; for (let k = 16; k < w; k += 16) { g.beginPath(); g.moveTo(k, 30); g.lineTo(k, h - 12); g.stroke(); } g.globalAlpha = 1; for (let k = 0; k < 5; k++) letter(g, 10 + k * 17, 7, 15, i * 5 + k, 1.8); g.fillRect(10, 27, w - 20, 1.5); g.fillRect(w - 46, 10, 36, 10);
    if (i % 4 === 0) { g.lineWidth = 2; g.strokeStyle = '#dff6ff'; g.beginPath(); g.ellipse(74, 58, 11, 14, 0, 0, 7); g.moveTo(63, 78); g.lineTo(46, 84); g.lineTo(40, 122); g.moveTo(85, 78); g.lineTo(102, 84); g.lineTo(108, 122); g.moveTo(60, 78); g.lineTo(88, 78); g.lineTo(84, 116); g.lineTo(88, 152); g.moveTo(60, 78); g.lineTo(64, 116); g.lineTo(60, 152); g.stroke(); g.strokeStyle = c; for (let k = 0; k < 4; k++) { const Y = 58 + k * 24; g.beginPath(); g.moveTo(92, Y); g.lineTo(130, Y); g.stroke(); g.fillStyle = c; g.globalAlpha = 0.3; g.fillRect(136, Y - 6, 104, 12); g.globalAlpha = 1; g.fillRect(136, Y - 6, 104 * (0.3 + rnd() * 0.65), 12); } }
    else if (i % 4 === 1) { g.lineWidth = 2.5; for (let l = 0; l < 3; l++) { g.strokeStyle = l ? col[(i + l) % 4] : '#fff'; g.beginPath(); for (let k = 0; k <= 48; k++) g.lineTo(12 + k * 4.8, 92 + Math.sin(k * 0.33 + l * 1.9) * 22 * Math.exp(-((k - 24) ** 2) / 420) + (rnd() - 0.5) * 5 + l * 14 - 12); g.stroke(); } }
    else if (i % 4 === 2) { for (let r = 0; r < 4; r++) { g.lineWidth = 6; g.globalAlpha = 0.25; g.beginPath(); g.arc(72, 92, 14 + r * 12, 0, 7); g.stroke(); g.globalAlpha = 1; g.beginPath(); g.arc(72, 92, 14 + r * 12, -1.57, -1.57 + 1.2 + rnd() * 4.6); g.stroke(); } for (let k = 0; k < 6; k++) for (let j = 0; j < 5; j++) letter(g, 144 + j * 18, 38 + k * 19, 15, i + k * 5 + j, 1.7); }
    else for (let k = 0; k < 17; k++) { const v = 12 + rnd() * 86; g.globalAlpha = 0.5 + rnd() * 0.5; g.fillRect(12 + k * 14, h - 14 - v, 9, v); }
    g.restore(); }
  // Prints: four big letters, a warning stripe, small lettering (ink on clear).
  for (let i = 0; i < 4; i++) { p.strokeStyle = '#fff'; letter(p, i * 256 + 8, 8, 236, [3, 9, 15, 20][i], 27); }
  p.fillStyle = '#fff'; for (let x = -1; x < 17; x++) { p.beginPath(); p.moveTo(x * 64, 320); p.lineTo(x * 64 + 32, 320); p.lineTo(x * 64 + 64, 256); p.lineTo(x * 64 + 32, 256); p.fill(); }
  p.strokeStyle = '#fff'; for (let i = 0; i < 8; i++) { const x = (i % 4) * 256, y = 336 + (i >> 2) * 80; for (let k = 0; k < 6; k++) letter(p, x + 8 + k * 30, y + 6, 28, i * 6 + k, 3.4); for (let k = 0; k < 13; k++) letter(p, x + 8 + k * 14, y + 42, 12, i * 3 + k, 1.5); p.fillRect(x + 196, y + 8, 46, 46); p.clearRect(x + 202, y + 14, 34, 34); letter(p, x + 206, y + 17, 28, i + 11, 3.4); }
  const t = c => { const q = new THREE.CanvasTexture(c.canvas); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; }; return fdSheet.t = { screen: t(g), print: t(p) };
}
const FD_PIC = { screen: i => [(i % 4) / 4, 1 - (Math.floor((i & 7) / 4) + 1) * 160 / 1024, 0.25, 160 / 1024], big: i => [(i % 4) / 4, 0.75, 0.25, 0.25], stripe: () => [0, 1 - 320 / 1024, 1, 64 / 1024], text: i => [(i % 4) / 4, 1 - (416 + 80 * ((i % 8) >> 2)) / 1024, 0.25, 80 / 1024] };
function fdScreen() { const m = layer(new THREE.MeshBasicMaterial({ map: fdSheet().screen, color: new THREE.Color(1.5, 1.5, 1.5) }), 5); return m; }
function fdPrint() { return layer(giLit(new THREE.MeshStandardMaterial({ alphaMap: null, map: fdSheet().print, transparent: true, depthWrite: false, vertexColors: true, metalness: 0, roughness: 0.35 }), { off: 0.2 }), 4); }

// ---- the sweeper: quads with their own normals, straight into PartKit's lists (one mesh per material and part of the map)
const FD_C = [1, 1, 1];
function fdPut(K, mat, P, N, U, C = null) {   // P, N: 3 or 4 corners and normals; U: uv
  const key = Math.floor(P[0][0] / MODEL.chunk) * 64 + Math.floor(P[0][2] / MODEL.chunk); let set = K.b.get(mat); if (!set) K.b.set(mat, set = new Map()); let d = set.get(key); if (!d) set.set(key, d = { p: [], n: [], u: [], i: [] });
  const b = d.p.length / 3, e = P[1].map((v, i) => v - P[0][i]), f = P[2].map((v, i) => v - P[0][i]), back = (e[1] * f[2] - e[2] * f[1]) * N[0][0] + (e[2] * f[0] - e[0] * f[2]) * N[0][1] + (e[0] * f[1] - e[1] * f[0]) * N[0][2] < 0;
  P.forEach((q, k) => { d.p.push(...q); d.n.push(...N[k]); d.u.push(...U[k]); }); if (mat.vertexColors) { d.c ||= []; for (const _ of P) d.c.push(...(C || FD_C)); }
  for (let k = 2; k < P.length; k++) back ? d.i.push(b, b + k, b + k - 1) : d.i.push(b, b + k - 1, b + k);
}
// A profile: [height, depth] points become pieces with their own normals; { r } on a point rounds that corner. Depth is outward from the solid face (never past 0.045).
function fdProfile(pts) {
  const out = [], P = []; pts.forEach((q, i) => { const a = pts[i - 1], c = pts[i + 1], r = q[2] || 0; if (!r || !a || !c) return P.push([q[0], q[1], null]);
    const u = [a[0] - q[0], a[1] - q[1]], v = [c[0] - q[0], c[1] - q[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), R = Math.min(r, lu * 0.49, lv * 0.49), A = [q[0] + u[0] / lu * R, q[1] + u[1] / lu * R], B = [q[0] + v[0] / lv * R, q[1] + v[1] / lv * R], n = R > 0.1 ? 6 : 3;
    for (let k = 0; k <= n; k++) { const t = k / n, s = 1 - t; P.push([A[0] * s * s + q[0] * 2 * s * t + B[0] * t * t, A[1] * s * s + q[1] * 2 * s * t + B[1] * t * t, k && k < n ? 1 : k ? 2 : 3]); } });
  const nor = i => { const a = P[i], b = P[i + 1], dv = b[0] - a[0], dd = b[1] - a[1], l = Math.hypot(dv, dd) || 1; return [-dd / l, dv / l]; };   // [up, out]
  const avg = (a, b) => { const s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; };
  for (let i = 0; i + 1 < P.length; i++) { const n = nor(i); if (Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) < 1e-5) continue; const at = (k, o) => P[k][2] === null || !P[k + o] || k + o < 0 ? n : P[k][2] === 1 ? avg(n, nor(o < 0 ? k - 1 : k)) : P[k][2] === 3 ? (o < 0 ? nor(k - 1) : n) : (o > 0 && k + 1 < P.length ? nor(k) : n);
    out.push([P[i], P[i + 1], at(i, -1), at(i + 1, 1)]); }
  return out;
}
// path: [{ x, z, n: [nx, nz], u }...]; prof: from fdProfile, heights measured from `y`.
function fdSweep(K, mat, path, prof, y = 0, C = null) {
  for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1]; if (b.gap) continue; for (const [p, q, np, nq] of prof) { const at = (s, w) => [s.x + s.n[0] * w[1], y + w[0], s.z + s.n[1] * w[1]], N = (s, m) => [s.n[0] * m[1], m[0], s.n[1] * m[1]];
    fdPut(K, mat, [at(a, p), at(b, p), at(b, q), at(a, q)], [N(a, np), N(b, np), N(b, nq), N(a, nq)], [[a.u, y + p[0]], [b.u, y + p[0]], [b.u, y + q[0]], [a.u, y + q[0]]], C); } }
}
const fdBand = (v0, v1, d) => fdProfile([[v0, d], [v1, d]]);
// A panel standing at depth d with rounded edges, on a gap at depth g.
const fdPanel = (v0, v1, d, g = -0.05, r = 0.03) => fdProfile([[v0, g], [v0, d, r], [v1, d, r], [v1, g]]);
// Level lid over an outline (convex).
function fdLid(K, mat, poly, y, inset = 0, up = 1) { const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cz = poly.reduce((s, q) => s + q[1], 0) / poly.length, P = poly.map(q => { const l = Math.hypot(q[0] - cx, q[1] - cz) || 1, k = 1 - inset / l; return [cx + (q[0] - cx) * k, y, cz + (q[1] - cz) * k]; }); fdPut(K, mat, P, P.map(() => [0, up, 0]), P.map(q => [q[0], q[2]])); }
// The open sides of a block as runs of path points: pieces that meet at a gentle angle share a normal, so round is round. see(seg, mid): false leaves a piece out.
function fdRuns(b, see, part = s => [s]) {
  const S = blockSegs(b).flatMap(part).map(s => ({ ...s, a: s.o, b: [s.o[0] + s.r[0] * s.l, 0, s.o[2] + s.r[2] * s.l], mid: [s.o[0] + s.r[0] * s.l / 2, s.o[2] + s.r[2] * s.l / 2] })).filter(s => s.l > 0.01 && see(s)), used = new Set(), runs = [], near = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.01;
  for (const s0 of S) { if (used.has(s0)) continue; let run = [s0]; used.add(s0); for (;;) { const t = S.find(s => !used.has(s) && near(s.a, run[run.length - 1].b)); if (!t) break; used.add(t); run.push(t); } for (;;) { const t = S.find(s => !used.has(s) && near(s.b, run[0].a)); if (!t) break; used.add(t); run.unshift(t); } runs.push(run); }
  return runs.map(run => { const closed = run.length > 2 && near(run[0].a, run[run.length - 1].b), path = []; let u = Math.abs(run[0].r[0]) > Math.abs(run[0].r[2]) ? run[0].a[0] * Math.sign(run[0].r[0]) : run[0].a[2] * Math.sign(run[0].r[2]);
    const join = (p, q) => { const c = p.n[0] * q.n[0] + p.n[2] * q.n[2]; if (c < 0.6) return null; if (p.l > q.l * 2.2) return p.n; if (q.l > p.l * 2.2) return q.n; const v = [p.n[0] + q.n[0], 0, p.n[2] + q.n[2]], l = Math.hypot(v[0], v[2]); return [v[0] / l, 0, v[2] / l]; };
    run.forEach((s, i) => { const prev = run[i - 1] || (closed ? run[run.length - 1] : null), next = run[i + 1] || (closed ? run[0] : null), na = s.na || (prev && join(prev, s)) || s.n, nb = s.nb || (next && join(s, next)) || s.n, pt = (q, n) => ({ x: q[0], z: q[2], n: [n[0], n[2]], u });
      if (!i || !(prev && join(prev, s))) path.push({ ...pt(s.a, na), gap: true }); u += s.l; path.push(pt(s.b, nb)); }); path.segs = run; path.closed = closed; return path; });
}
// Every piece bent round a given middle instead (the hall, the ring): exact round normals.
const fdRound = (path, sign) => { const [ox, oz] = FD_AT(); for (const p of path) { const x = p.x - ox, z = p.z - oz, l = Math.hypot(x, z), a = Math.atan2(z, x); if (p.n[0] * x / l * sign + p.n[1] * z / l * sign > 0.93) { p.n = [x / l * sign, z / l * sign]; } p.u = -sign * a * l; } for (let i = 1; i < path.length; i++) while (path[i].u < path[i - 1].u - 6) path[i].u += Math.PI * 2 * Math.hypot(path[i].x - ox, path[i].z - oz); return path; };

// ---- things that glow: tubes (drawn, lighting the room and mirrored in the floor) and lamps
const fdList = { tubes: {}, cards: [], lamps: [], shells: [], inlay: {}, beams: [] };
function fdTube(a, b, zone, { two = false, w = 0.035, k = 26, n = null, reach = 11, mirror = true, lit = true } = {}) {
  const Z = FD_ZONE[zone], c = two ? Z.two : Z.neon; k *= Z.bright ? 0.3 : 0.62; if (!Z.bright) w *= 1.35; (fdList.tubes[zone + (two ? '2' : '')] ||= { zone, two, l: [] }).l.push([a, b, w]);
  if (lit) emitLight(V3(...a), V3(...b), n && V3(...n), c, 0.12, k, reach);
  if (mirror && n) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L > 0.3) fdList.cards.push({ c: a.map((v, i) => (v + b[i]) / 2), r: b.map((v, i) => (v - a[i]) / L), n, w: L, h: 0.09, col: c.clone().multiplyScalar(2.4) }); }
}
function fdTubePath(path, v, d, zone, o = {}) { let run = null; for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1]; if (b.gap) continue; const at = p => [p.x + p.n[0] * d, v, p.z + p.n[1] * d], n = [a.n[0] + b.n[0], 0, a.n[1] + b.n[1]], l = Math.hypot(n[0], n[2]) || 1, L = Math.hypot(b.x - a.x, b.z - a.z); fdTube(at(a), at(b), zone, { n: n.map(q => q / l), ...o, lit: o.lit !== false && L > 0.5, mirror: o.mirror !== false && L > 0.5 }); } }
// A lamp in a ceiling at height y: a frame and a glowing field w x l. axis 0: long along x.
function fdLamp(K, x, y, z, w, l, zone, k = 1, axis = 0) {
  const m = fdMat(), Z = FD_ZONE[zone], hx = (axis ? w : l) / 2, hz = (axis ? l : w) / 2, box = (x0, x1, z0, z1, lo, mat) => { fdPut(K, mat, [[x0, lo, z0], [x1, lo, z0], [x1, lo, z1], [x0, lo, z1]], Array(4).fill([0, -1, 0]), [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); for (const [a, b, n] of [[[x0, z0], [x1, z0], [0, 0, -1]], [[x1, z0], [x1, z1], [1, 0, 0]], [[x1, z1], [x0, z1], [0, 0, 1]], [[x0, z1], [x0, z0], [-1, 0, 0]]]) fdPut(K, mat, [[a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], Array(4).fill(n), [[0, 0], [1, 0], [1, 1], [0, 1]]); };
  const f = 0.09; box(x - hx - f, x + hx + f, z - hz - f, z - hz, y - 0.12, m.plain); box(x - hx - f, x + hx + f, z + hz, z + hz + f, y - 0.12, m.plain); box(x - hx - f, x - hx, z - hz, z + hz, y - 0.12, m.plain); box(x + hx, x + hx + f, z - hz, z + hz, y - 0.12, m.plain);
  fdPut(K, m.glow[zone].lamp, [[x - hx, y - 0.05, z - hz], [x + hx, y - 0.05, z - hz], [x + hx, y - 0.05, z + hz], [x - hx, y - 0.05, z + hz]], Array(4).fill([0, -1, 0]), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const a = axis ? V3(x, y - 0.1, z - hz) : V3(x - hx, y - 0.1, z), b = axis ? V3(x, y - 0.1, z + hz) : V3(x + hx, y - 0.1, z); emitLight(a, b, V3(0, -1, 0), Z.lamp, w, Z.k * k, 17); fdList.cards.push({ c: [x, y - 0.06, z], r: axis ? [0, 0, 1] : [1, 0, 0], up: axis ? [1, 0, 0] : [0, 0, 1], n: [0, -1, 0], w: l, h: w, col: Z.lamp.clone().multiplyScalar(0.7 + Math.min(1.25, Z.k / 14)) });
}

// ---- walls
// What a stretch of wall looks out on: the open cell in front, its part of the factory, the floor there and how high it is.
function fdFront(b, s) {
  for (const d of [0.25, 0.9, 1.6, 2.4, 3.2]) { const X = s.mid[0] + s.n[0] * d, Z = s.mid[1] + s.n[2] * d, x = Math.floor(MAP.gx(X)), y = Math.floor(MAP.gy(Z)); if (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) return null; if (MAP.at(x, y) === '#') { if (x !== b.cx || y !== b.cy) return null; continue; } if (x === b.cx && y === b.cy && b.kind !== 'R') continue;
    const lo = Math.min(...[0, 0.5, 1].map(t => { const px = s.a[0] + (s.b[0] - s.a[0]) * t + s.n[0] * d - s.r[0] * (t - 0.5) * 0.02, pz = s.a[2] + (s.b[2] - s.a[2]) * t + s.n[2] * d - s.r[2] * (t - 0.5) * 0.02, q = clamp(px, (x - MAP.w / 2) * CELL + 0.01, (x + 1 - MAP.w / 2) * CELL - 0.01), w = clamp(pz, (y - MAP.h / 2) * CELL + 0.01, (y + 1 - MAP.h / 2) * CELL - 0.01); return MAP.floorAt(q, w); }));
    return { x, y, zone: b.round ? 'cradle' : fdZone(x, y), lo, roof: Math.max(MAP.T.roof[y * MAP.w + x], ...(Math.abs(s.n[0]) > 0.03 && Math.abs(s.n[2]) > 0.03 && b.kind !== 'R' ? [[b.cx + Math.sign(s.n[0]), b.cy], [b.cx, b.cy + Math.sign(s.n[2])]].map(([a, c]) => (MAP.hasFloor(a, c) && MAP.at(a, c) !== '#' ? MAP.T.roof[c * MAP.w + a] : 0)) : [0])) }; }
  return null;
}
// A shop window in a wall: a lit chamber behind the glass, 1.1 m deep. at: middle on the wall; fill(K, o, r, n): what's in it.
function fdNiche(K, o, r, n, w, v0, v1, zone, deep = 1.05) {
  const m = fdMat(), at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, v, o[2] + r[2] * u + n[2] * d], h = w / 2, q = (mat, P, N) => fdPut(K, mat, P, Array(4).fill(N), P.map((_, i) => [i % 3 ? w : 0, i > 1 ? v1 - v0 : 0])), neg = v => v.map(k => -k);
  q(m.soft, [at(-h, v0, -deep), at(h, v0, -deep), at(h, v1, -deep), at(-h, v1, -deep)], n); q(m.soft, [at(-h, v0, 0), at(-h, v0, -deep), at(-h, v1, -deep), at(-h, v1, 0)], r); q(m.soft, [at(h, v0, 0), at(h, v0, -deep), at(h, v1, -deep), at(h, v1, 0)], neg(r)); q(m.plain, [at(-h, v0, 0), at(h, v0, 0), at(h, v0, -deep), at(-h, v0, -deep)], [0, 1, 0]); q(m.soft, [at(-h, v1, 0), at(h, v1, 0), at(h, v1, -deep), at(-h, v1, -deep)], [0, -1, 0]);
  q(m.glow[zone].lamp, [at(-h + 0.12, v1 - 0.01, -0.12), at(h - 0.12, v1 - 0.01, -0.12), at(h - 0.12, v1 - 0.01, -0.3), at(-h + 0.12, v1 - 0.01, -0.3)], [0, -1, 0]); for (const s of [-1, 1]) q(m.glow[zone].neon, [at(s * (h - 0.05), v0 + 0.1, -deep + 0.02), at(s * (h - 0.09), v0 + 0.1, -deep + 0.02), at(s * (h - 0.09), v1 - 0.1, -deep + 0.02), at(s * (h - 0.05), v1 - 0.1, -deep + 0.02)], n);
  q(m.pane, [at(-h, v0, -0.03), at(h, v0, -0.03), at(h, v1, -0.03), at(-h, v1, -0.03)], n);
  return at;
}
// Extra pieces on a straight stretch of wall 3 m wide. K's frame starts at the left end, on the floor in front.
function fdFeature(K, X, f, h, q, o, r, n, wide, hole) {
  const m = fdMat(), D = m.ink, S = m.steel, z = f.zone, mid = wide / 2, at = (u, v, d) => [o[0] + r[0] * u + n[0] * d, o[1] + v, o[2] + r[2] * u + n[2] * d], card = (mat, u0, u1, v0, v1, d, pic, C = null) => fdPut(K, mat, [at(u0, v0, d), at(u1, v0, d), at(u1, v1, d), at(u0, v1, d)], Array(4).fill(n), [[pic[0], pic[1]], [pic[0] + pic[2], pic[1]], [pic[0] + pic[2], pic[1] + pic[3]], [pic[0], pic[1] + pic[3]]], C);
  const seed = Math.floor(q * 997), tint = FD_ZONE[z].neon.clone().lerp(new THREE.Color(0.1, 0.1, 0.16), 0.35).toArray();
  if (hole) return;
  if (q < 0.2) {   // a display in a dark frame, a small one under it
    K.box(D, mid - 0.92, mid + 0.92, 1.12, 2.3, 0, 0.034, 0.02); card(m.screen, mid - 0.86, mid + 0.86, 1.18, 2.24, 0.036, FD_PIC.screen(seed)); K.box(S, mid - 0.3, mid + 0.3, 0.95, 1.02, 0, 0.04, 0.01); card(m.print, mid + 0.35, mid + 0.9, 0.9, 1.07, 0.006, FD_PIC.text(seed), [0.12, 0.13, 0.2]);
  } else if (q < 0.36) {   // air: fine slats in a rounded frame
    K.box(m.plain, mid - 0.95, mid + 0.95, 0.42, 1.5, 0, 0.02, 0.016).flat(D, mid - 0.86, mid + 0.86, 0.51, 1.41, 0.023).louvre(m.satin, mid - 0.86, mid + 0.86, 0.52, 1.4, 0.032, 0.046, 14); card(m.print, mid - 0.95, mid - 0.3, 1.62, 1.82, 0.005, FD_PIC.text(seed), [0.14, 0.15, 0.22]);
  } else if (q < 0.5) {   // pipes in three sizes, held by clamps
    K.flat(D, mid - 0.55, mid + 0.55, 0.16, 2.5, 0.004); for (const [u, w, t] of [[-0.36, 0.034, S], [-0.12, 0.034, m.plain], [0.1, 0.022, S], [0.24, 0.022, m.plain], [0.38, 0.022, S]]) K.pipe(t, 'v', 0.16, 2.5, mid + u, 0.008, w, 10); for (const v of [0.5, 1.35, 2.2]) K.box(m.plain, mid - 0.5, mid + 0.5, v, v + 0.07, 0, 0.045, 0.008);
  } else if (q < 0.7) {   // a letter as big as a person, in the room's colour
    card(m.print, mid - 0.95, mid + 0.95, 0.42, 2.32, 0.003, FD_PIC.big(seed), tint);
  } else if (q < 0.82) {   // a hatch
    K.box(m.plain, mid - 0.62, mid + 0.62, 0.3, 2.34, 0, 0.018, 0.016).box(D, mid - 0.54, mid + 0.54, 0.38, 2.26, 0.0, 0.028, 0.004).box(m.satin, mid - 0.52, mid + 0.52, 0.4, 2.24, 0.0, 0.041, 0.012).box(D, mid + 0.3, mid + 0.42, 1.2, 1.5, 0.03, 0.045, 0.004).pipe(S, 'v', 1.22, 1.48, mid + 0.36, 0.041, 0.009, 7); card(m.print, mid - 0.45, mid + 0.2, 1.85, 2.05, 0.043, FD_PIC.text(seed), tint);
    fdTube(at(mid - 0.5, 2.3, 0.032), at(mid + 0.5, 2.3, 0.032), z, { two: true, w: 0.02, lit: false, mirror: false });
  } else { card(m.print, mid - 0.6, mid + 0.1, 1.5, 1.72, 0.004, FD_PIC.text(seed), [0.14, 0.15, 0.22]); if (q > 0.92) { K.box(D, mid + 0.3, mid + 0.62, 1.25, 1.75, 0, 0.03, 0.02); card(m.screen, mid + 0.33, mid + 0.59, 1.5, 1.7, 0.032, FD_PIC.screen(seed)); } }
}
// The profile up a wall h high: a dark foot, the lower panel, a channel with the neon tube, the upper panel(s), a dark gap under the ceiling.
function fdWallProfile(h, belt) {
  const P = { foot: fdBand(-0.02, 0.14, -0.05), low: fdPanel(0.13, belt - 0.09, 0), channel: fdBand(belt - 0.1, belt + 0.1, -0.05), up: [], top: fdBand(h - 0.26, h, -0.05) }; let v = belt + 0.09; const end = h - 0.24, n = Math.max(1, Math.round((end - v) / 2.6)), s = (end - v) / n; for (let i = 0; i < n; i++) P.up.push(...fdPanel(v + i * s + (i ? 0.02 : 0), v + (i + 1) * s, 0)); P.up.push(...(n > 1 ? Array.from({ length: n - 1 }, (_, i) => fdBand(v + (i + 1) * s - 0.01, v + (i + 1) * s + 0.03, -0.05)).flat() : [])); return P;
}
const FD_HALL_Y = -1.25;   // the hall's floor; its high light lines run level all round, also above the gallery (measured from there they came out of the dome)
// Closes the end of a wall's panels, seen from both sides: beside a wall of another height you could look in behind them.
function fdEnd(K, mat, p, r, lo, hi, d, g = -0.1) { for (const k of [-1, 1]) { const at = (v, w) => [p.x + p.n[0] * w + r[0] * k * 0.001, v, p.z + p.n[1] * w + r[2] * k * 0.001]; fdPut(K, mat, k > 0 ? [at(lo, d), at(lo, g), at(hi, g), at(hi, d)] : [at(lo, g), at(lo, d), at(hi, d), at(hi, g)], Array(4).fill([r[0] * k, 0, r[2] * k]), [[0, lo], [0.1, lo], [0.1, hi], [0, hi]]); } }
function fdWall(K, X, b) {
  const m = fdMat(), F = new Map(), runs = fdRuns(b, s => { let f = fdFront(b, s);
    // Where two pieces of the round hall don't quite meet, a sliver of a side stays open: too narrow to look out of, but you could see through it.
    if (!f && b.round && s.l < 0.4) { const [ox, oz] = FD_AT(), X = s.mid[0] + s.n[0] * 0.02, Z = s.mid[1] + s.n[2] * 0.02; if (Math.hypot(X - ox, Z - oz) < FD_R.hall + 1.2) f = { x: Math.floor(MAP.gx(X)), y: Math.floor(MAP.gy(Z)), zone: 'cradle', lo: b.miny, roof: b.maxy }; }
    if (f) F.set(s, f); return !!f; }, b.round ? s => fdOpen(b, s) : undefined);
  for (const path of runs) {
    if (b.round) fdRound(path, -1);
    // Pieces of one run can stand on different floors (beside a ramp): each is swept by itself, with the run's normals.
    path.segs.forEach((s, i) => { const f = F.get(s), k = path.findIndex(p => !p.gap && Math.hypot(p.x - s.b[0], p.z - s.b[2]) < 1e-6 && true), e = path.filter((p, j) => j && !path[j].gap)[i], a = path[path.indexOf(e) - 1], piece = [{ ...a, gap: true }, e], hi = Math.min(b.maxy, f.roof), h = hi - f.lo, out = f.zone === 'yard', hall = f.zone === 'cradle', belt = hall ? 3 : 2.72;
      const P = (fdWallProfile.c ||= {})[h.toFixed(3) + belt] ||= fdWallProfile(h, Math.min(belt, h - 0.8)), q = fdRnd(b.cx * 2 + s.n[0], b.cy * 2 + s.n[2]), long = s.l > 2.4, o = [s.a[0], f.lo, s.a[2]];
      // Glass chambers with finished shells in the showroom, the hall and the loading bay; tanks in the paint shop; memory in the vault.
      const back = [s.mid[0] - s.n[0] * 1.6, s.mid[1] - s.n[2] * 1.6], thick = MAP.at(Math.floor(MAP.gx(back[0])), Math.floor(MAP.gy(back[1]))) === '#', own = themeNow().chamber, niche = long && thick && f.lo === MAP.toWorld(f.x, f.y).y && !fdDoorNear(f.x, f.y) && (!own || themeNow().niche(s)) && q < (own ? 1 : 0) + { showroom: 0.62, cradle: 0.5, loading: 0.22, dispatch: 0.3, vault: 0.75, paint: 0.5, parts: 0.4, spine: 0.25, casting: 0.2 }[f.zone];
      fdSweep(K, m.ink, piece, P.foot, f.lo); fdSweep(K, m.ink, piece, P.channel, f.lo); fdSweep(K, m.ink, piece, P.top, f.lo);
      if (niche) { const w = own ? 2.3 : f.zone === 'vault' ? 2.2 : 1.5, v0 = f.lo + 0.32, v1 = f.lo + 2.5, u = s.l / 2, split = (t0, t1, prof) => { const L = t => ({ x: a.x + (e.x - a.x) * t, z: a.z + (e.z - a.z) * t, n: [a.n[0] + (e.n[0] - a.n[0]) * t, a.n[1] + (e.n[1] - a.n[1]) * t], u: a.u + (e.u - a.u) * t }); fdSweep(K, m.plain, [{ ...L(t0), gap: true }, L(t1)], prof, f.lo); }, t0 = 0.5 - w / 2 / s.l, t1 = 0.5 + w / 2 / s.l;
        split(0, t0, P.low); split(t1, 1, P.low); split(t0, t1, fdPanel(0.13, 0.32, 0)); split(t0, t1, fdPanel(2.515, Math.min(belt, h - 0.8) - 0.09, 0));   // below and above the window
        const mid = [s.mid[0], 0, s.mid[1]]; (own || fdChamber)(K, mid, s.r, s.n, w, v0, v1, f.zone, q); K.at(o, s.r, s.n, 1, 1).frame(m.steel, u - w / 2 - 0.03, u + w / 2 + 0.03, 0.29, 2.53, 0.05, -0.04, 0.03);
      } else fdSweep(K, long ? m.plain : m.wall, piece, P.low, f.lo);
      fdSweep(K, h > 8 ? m.tall : m.wall, piece, P.up, f.lo);
      if (long && !niche && !hall) { K.at(o, s.r, s.n, 1, 1); fdFeature(K, X, f, h, fdRnd(b.cx * 2 + s.n[0], b.cy * 2 + s.n[2], 3), o, s.r, s.n, s.l); }
      if (long) { X.at(o, s.r, s.n, 1, 1); for (const u of [0.1, s.l - 0.1]) for (const v of [0.26, 1.4, Math.min(belt, h - 0.8) - 0.22]) X.bolt(m.steel, u, v, 0.001, 0.016, 0.006); }
      for (const [p, k] of [[a, -1], [e, 1]]) { const t = BLOCK_AT.get(Math.floor(MAP.gy(p.z + s.r[2] * k * 0.2 - s.n[2] * 0.2)) * MAP.w + Math.floor(MAP.gx(p.x + s.r[0] * k * 0.2 - s.n[0] * 0.2))); if (t && t !== b && Math.abs(t.maxy - b.maxy) > 0.05) fdEnd(K, m.ink, { ...p, x: p.x - s.r[0] * k * 0.012, z: p.z - s.r[2] * k * 0.012 }, s.r, f.lo, hi, 0); }
      const by = f.lo + Math.min(belt, h - 0.8); fdTubePath(piece, by, -0.02, f.zone, { two: hall ? false : fdRnd(b.cx, b.cy, 9) < 0.12, k: 22, reach: hall ? 14 : 10 });
      if (!FD_ZONE[f.zone].bright && !out && h > 4) fdTubePath(piece, hi - 0.13, -0.02, f.zone, { two: true, k: 20, reach: 10, w: 0.05 });
      if (hall) { fdTubePath(piece, FD_HALL_Y + 8.4, 0.02, 'cradle', { two: true, k: 26, reach: 16, w: 0.05, mirror: false }); fdTubePath(piece, FD_HALL_Y + 15.95, -0.02, 'cradle', { k: 30, reach: 16, w: 0.06, mirror: false }); }
    });
  }
}
// Next to a doorway? (no chambers there: their light would hide who comes through)
const fdDoorNear = (x, y) => DIRS4.some(([a, c]) => { const X = x + a, Y = y + c; return MAP.walkable(X, Y) && X >= 0 && fdZone(X, Y) !== fdZone(x, y); });
// What stands in a chamber.
function fdChamber(K, mid, r, n, w, v0, v1, zone, q) {
  const m = fdMat(), at = fdNiche(K, mid, r, n, w, v0, v1, zone), turn = Math.atan2(n[0], n[2]), up = (mat, u, d, rad, a, b, seg = 18, C = null) => { for (let i = 0; i < seg; i++) { const t0 = i / seg * Math.PI * 2, t1 = (i + 1) / seg * Math.PI * 2, P = (t, v) => at(u + Math.cos(t) * rad, v, d + Math.sin(t) * rad), N = t => [r[0] * Math.cos(t) + n[0] * Math.sin(t), 0, r[2] * Math.cos(t) + n[2] * Math.sin(t)]; fdPut(K, mat, [P(t0, a), P(t1, a), P(t1, b), P(t0, b)], [N(t0), N(t1), N(t1), N(t0)], [[i / seg * 2, a], [(i + 1) / seg * 2, a], [(i + 1) / seg * 2, b], [i / seg * 2, b]], C); } };
  if (zone === 'paint') { const c = [FD_PINK, NEON.violet, NEON.cyan][Math.floor(q * 31) % 3].clone().multiplyScalar(1.5).toArray(); for (const u of [-0.36, 0.36]) { up(m.steel, u, -0.55, 0.3, v0, v0 + 0.16); up(m.fluid, u, -0.55, 0.27, v0 + 0.16, v1 - 0.3, 18, c); up(m.steel, u, -0.55, 0.3, v1 - 0.3, v1 - 0.12); } }
  else if (zone === 'vault' || zone === 'parts' || zone === 'spine') { const rows = 5, cols = zone === 'vault' ? 4 : 3, s = w / cols; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const u = -w / 2 + s * (i + 0.5), v = v0 + 0.14 + j * (v1 - v0 - 0.2) / rows, h = (v1 - v0 - 0.2) / rows - 0.07, box = (mat, u0, u1, a, b, d0, d1) => { K.at(at(0, 0, 0).map((k, i) => i === 1 ? 0 : k), r, n, 1, 1).box(mat, u0, u1, a, b, d0, d1, 0.015); }; box(m.satin, u - s * 0.42, u + s * 0.42, v, v + h, -1, -0.5); box(m.ink, u - s * 0.34, u + s * 0.34, v + 0.05, v + h - 0.05, -0.55, -0.49); box(fdRnd(i, j, q * 99) < 0.7 ? m.glow[zone].neon : m.glow[zone].two, u - s * 0.28, u - s * 0.28 + s * 0.56 * (0.2 + 0.8 * fdRnd(i, j, q * 50)), v + h * 0.45, v + h * 0.45 + 0.02, -0.5, -0.48); } }
  else { const o = at(0, v0, -0.56); fdList.shells.push([o[0], o[1] + 0.05, o[2], 1, 1, 1, turn + Math.PI]); up(m.steel, 0, -0.56, 0.42, v0, v0 + 0.05, 24); fdLid(K, m.plain, Array.from({ length: 20 }, (_, i) => { const p = at(Math.cos(i / 10 * Math.PI) * 0.42, 0, -0.56 + Math.sin(i / 10 * Math.PI) * 0.42); return [p[0], p[2]]; }), v0 + 0.05); }
}

// ---- pillars, machines and cover: each a round or rounded body with rings, slots and a lid
const fdHidden = b => s => { const X = s.mid[0] + s.n[0] * 0.08, Z = s.mid[1] + s.n[2] * 0.08, c = BLOCK_AT.get(Math.floor(MAP.gy(Z)) * MAP.w + Math.floor(MAP.gx(X))); return !(c && c !== b && c.maxy >= b.maxy - 0.01 && X > c.minx && X < c.maxx && Z > c.minz && Z < c.maxz && !(c.cut || []).some(q => q[0] * X + q[2] * Z > q[3])); };
function fdPillar(K, X, b) {
  const m = fdMat(), z = fdZone(b.cx, b.cy), lo = b.miny, i = b.cy * MAP.w + b.cx, h = Math.min(b.maxy, MAP.T.roof[i]) - lo, [path] = fdRuns(b, () => true), top = h > 8.5;
  fdSweep(K, m.ink, path, fdBand(-0.02, h, -0.05), lo); fdSweep(K, m.plain, path, fdPanel(0.1, 1.5, 0.02, -0.05, 0.05), lo); fdSweep(K, m.satin, path, fdPanel(1.62, h - 1.2, 0, -0.05, 0.04), lo); fdSweep(K, m.plain, path, fdPanel(h - 1.08, h - 0.12, 0.03, -0.05, 0.05), lo);
  for (const v of [1.56, h - 1.14]) fdTubePath(path, lo + v, -0.01, z, { two: v > 2, k: 26, reach: 9, w: 0.045 });
  if (top) fdLid(K, m.plain, blockPoly(b), lo + h - 0.1);
}
function fdMachine(K, X, b) {   // 2.5 m: press, printer, power unit
  const m = fdMat(), z = fdZone(b.cx, b.cy), lo = b.miny, runs = fdRuns(b, fdHidden(b)), h = b.maxy - lo, q = fdRnd(Math.floor(b.cx / 2), Math.floor(b.cy / 2), 5);
  for (const path of runs) {
    fdSweep(K, m.ink, path, fdBand(-0.02, h - 0.04, -0.05), lo); fdSweep(K, m.plain, path, fdPanel(0.16, 0.86, 0, -0.05, 0.05), lo); fdSweep(K, q < 0.5 ? m.slats : m.satin, path, fdPanel(0.98, 1.72, -0.02, -0.05, 0.02), lo); fdSweep(K, m.plain, path, fdProfile([[1.84, -0.05], [1.84, 0.02, 0.05], [h, 0.02, 0.12], [h, -0.3]]), lo);
    fdTubePath(path, lo + 0.92, -0.01, z, { k: 22, reach: 7, w: 0.03 }); fdTubePath(path, lo + 1.78, -0.01, z, { two: true, k: 20, reach: 7, w: 0.03 });
    for (const s of path.segs) if (s.l > 1.4) { const o = [s.a[0], lo, s.a[2]], at = (u, v, d) => [o[0] + s.r[0] * u + s.n[0] * d, o[1] + v, o[2] + s.r[2] * u + s.n[2] * d], u = s.l / 2, p = FD_PIC.screen(Math.floor(fdRnd(b.cx, b.cy, s.n[0] * 3 + s.n[2]) * 8)); K.at(o, s.r, s.n, 1, 1).box(m.ink, u - 0.6, u + 0.6, 1.0, 1.7, -0.03, 0.03, 0.02); fdPut(K, m.screen, [at(u - 0.55, 1.05, 0.032), at(u + 0.55, 1.05, 0.032), at(u + 0.55, 1.65, 0.032), at(u - 0.55, 1.65, 0.032)], Array(4).fill(s.n), [[p[0], p[1]], [p[0] + p[2], p[1]], [p[0] + p[2], p[1] + p[3]], [p[0], p[1] + p[3]]]); for (const k of [0.3, 0.5]) K.pipe(m.steel, 'u', 0.2, s.l - 0.2, k, 0.004, 0.02, 7); }
  }
  fdLid(K, m.soft, blockPoly(b), b.maxy - 0.002);
}
function fdPod(K, X, b) {
  const m = fdMat(), z = fdZone(b.cx, b.cy), lo = b.miny, h = b.maxy - lo, runs = fdRuns(b, fdHidden(b)), Z = FD_ZONE[z], q = fdRnd(b.cx, b.cy, 6), round = b.corners?.[0]?.R > 1;
  for (const path of runs) {
    fdSweep(K, m.ink, path, fdBand(-0.02, h - 0.06, -0.05), lo);
    if (h > 1.5 && round) {   // a tank: glowing bath behind a glass belt
      const c = (q < 0.6 ? Z.neon : Z.two).clone().multiplyScalar(1.25); fdSweep(K, m.plain, path, fdPanel(0.12, 0.5, 0.02, -0.05, 0.05), lo); fdSweep(K, m.fluid, path, fdBand(0.5, 1.34, -0.03), lo, c.toArray()); fdSweep(K, m.pane, path, fdBand(0.5, 1.34, 0), lo); fdSweep(K, m.plain, path, fdProfile([[1.34, -0.05], [1.34, 0.02, 0.04], [h, 0.02, 0.2], [h, -0.42]]), lo); fdSweep(K, m.steel, path, fdBand(0.9, 0.94, 0.012), lo);
      const p = [...blockPoly(b)].reduce((s, v) => [s[0] + v[0], s[1] + v[1]], [0, 0]).map(v => v / blockPoly(b).length); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, d = (r, t) => [p[0] + Math.cos(t) * r, lo + 0.92, p[1] + Math.sin(t) * r]; emitLight(V3(...d(1.16, a)), V3(...d(1.16, a + 1.04)), V3(Math.cos(a + 0.5), 0, Math.sin(a + 0.5)), c, 0.7, 2.6, 7); }
    } else if (h > 1.5) {   // a cabinet
      fdSweep(K, m.plain, path, fdPanel(0.12, 0.62, 0, -0.05, 0.05), lo); fdSweep(K, m.satin, path, fdPanel(0.72, 1.36, -0.015, -0.05, 0.02), lo); fdSweep(K, m.plain, path, fdProfile([[1.46, -0.05], [1.46, 0.02, 0.04], [h, 0.02, 0.1], [h, -0.3]]), lo); fdTubePath(path, lo + 0.67, -0.01, z, { k: 20, reach: 7, w: 0.026 }); fdTubePath(path, lo + 1.41, -0.01, z, { two: true, lit: false, w: 0.022, mirror: false });
      for (const s of path.segs) if (s.l > 1) { const at = (u, v, d) => [s.a[0] + s.r[0] * u + s.n[0] * d, lo + v, s.a[2] + s.r[2] * u + s.n[2] * d], u = s.l / 2, p = FD_PIC.screen(Math.floor(q * 8 + s.n[0] * 2 + 3)); fdPut(K, m.screen, [at(u - 0.42, 0.78, -0.012), at(u + 0.42, 0.78, -0.012), at(u + 0.42, 1.3, -0.012), at(u - 0.42, 1.3, -0.012)], Array(4).fill(s.n), [[p[0], p[1]], [p[0] + p[2], p[1]], [p[0] + p[2], p[1] + p[3]], [p[0], p[1] + p[3]]]); }
    } else {   // low cover: a bench-high case with a dark work top
      fdSweep(K, m.plain, path, fdPanel(0.12, 0.74, 0.01, -0.05, 0.06), lo); fdSweep(K, m.plain, path, fdProfile([[0.86, -0.05], [0.86, 0.03, 0.04], [h, 0.03, 0.05], [h, -0.16]]), lo); fdTubePath(path, lo + 0.8, -0.01, z, { two: q > 0.75, k: 22, reach: 7, w: 0.03 });
      for (const s of path.segs) if (s.l > 1) { const at = (u, v, d) => [s.a[0] + s.r[0] * u + s.n[0] * d, lo + v, s.a[2] + s.r[2] * u + s.n[2] * d], p = FD_PIC.text(Math.floor(q * 8)); fdPut(K, m.print, [at(0.12, 0.28, 0.014), at(0.82, 0.28, 0.014), at(0.82, 0.5, 0.014), at(0.12, 0.5, 0.014)], Array(4).fill(s.n), [[p[0], p[1]], [p[0] + p[2], p[1]], [p[0] + p[2], p[1] + p[3]], [p[0], p[1] + p[3]]], [0.12, 0.13, 0.2]); }
    }
  }
  const poly = blockPoly(b); if (h > 1.5) { fdLid(K, m.soft, poly, b.maxy - 0.002); } else { fdLid(K, m.rubber, poly, b.maxy - 0.012, 0.05); }
}
// The stretches of a ring or hall block's side that no other one stands against.
function fdOpen(b, s) {
  const gone = []; for (const c of BLOCKS) { if (c === b || !(b.ring ? c.ring : !c.ring && c.maxy > b.maxy - 0.5)) continue; const px = s.o[0] + s.n[0] * 0.02, pz = s.o[2] + s.n[2] * 0.02; let t0 = 0, t1 = s.l;
    for (const [nx, nz, d] of [[1, 0, c.maxx], [-1, 0, -c.minx], [0, 1, c.maxz], [0, -1, -c.minz], ...(c.cut || []).map(q => [q[0], q[2], q[3]])]) { const at = nx * px + nz * pz - d, k = nx * s.r[0] + nz * s.r[2]; if (Math.abs(k) < 1e-6) { if (at > 0) t1 = -1; } else if (k > 0) t1 = Math.min(t1, -at / k); else t0 = Math.max(t0, -at / k); }
    if (t1 - t0 > 0.005) gone.push([t0, t1]); }
  const out = []; let t = 0; for (const [p, q] of [...gone.sort((x, y) => x[0] - y[0]), [s.l, s.l]]) { if (p - t > 0.02) out.push({ ...s, o: [s.o[0] + s.r[0] * t, 0, s.o[2] + s.r[2] * t], l: p - t }); t = Math.max(t, q); } return out;
}
// The ring machine. Outside white plates between three rings of light, with tall dark slots; inside a bright core.
function fdRing(K, X, b) {
  // Neighbours cover sides only in part: what stays open of each is drawn, to the centimetre (judging a side by its middle left 22 slits you could see through).
  const m = fdMat(), lo = b.miny, runs = fdRuns(b, () => true, s => fdOpen(b, s)), [ox, oz] = FD_AT();
  // The rim reaches 55 cm inwards: at a corner both sides are cut to meet, or its tip stands out of the other side (seen at the gates).
  const ends = runs.flatMap(path => path.flatMap((e, i) => { if (!i || e.gap) return []; const a = path[i - 1], L = Math.hypot(e.x - a.x, e.z - a.z) || 1, q = [(e.z - a.z) / L, -(e.x - a.x) / L], k = q[0] * (a.n[0] + e.n[0]) + q[1] * (a.n[1] + e.n[1]) < 0 ? -1 : 1, n = [q[0] * k, q[1] * k]; return [{ x: a.x, z: a.z, n }, { x: e.x, z: e.z, n }]; }));
  const mitre = p => { for (const q of ends) { const c = q.n[0] * p.n[0] + q.n[1] * p.n[1]; if (c < 0.9 && c > -0.8 && Math.hypot(q.x - p.x, q.z - p.z) < 0.03) return { ...p, n: [(q.n[0] + p.n[0]) / (1 + c), (q.n[1] + p.n[1]) / (1 + c)] }; } return p; };
  for (const path of runs) for (let i = 1; i < path.length; i++) { const e = path[i]; if (e.gap) continue; const a = path[i - 1], piece = [{ ...a, gap: true }, { ...e }], mx = (a.x + e.x) / 2 - ox, mz = (a.z + e.z) / 2 - oz, l = Math.hypot(mx, mz), nx = (a.n[0] + e.n[0]) / 2, nz = (a.n[1] + e.n[1]) / 2, dot = (nx * mx + nz * mz) / l, inner = dot < -0.7 && l < 7, outer = dot > 0.7; if (inner) fdRound(piece, -1); else if (outer && l > 9.9) fdRound(piece, 1);
    { const [p, q] = piece, L = Math.hypot(q.x - p.x, q.z - p.z), x = (q.x - p.x) / L * 0.004, z = (q.z - p.z) / L * 0.004; p.x -= x; p.z -= z; p.u -= 0.004; q.x += x; q.z += z; q.u += 0.004; }   // sections of the circle meet to a few mm only: a hair of overlap, or the joint shows as a broken line
    fdSweep(K, m.ink, piece, fdBand(-0.02, 8.9, -0.05), lo); fdSweep(K, m.wall, piece, fdPanel(0.16, 2.5, 0, -0.05, 0.08), lo); fdSweep(K, m.tall, piece, fdPanel(2.72, 3.5, 0.02, -0.05, 0.06), lo); fdSweep(K, m.tall, piece, fdPanel(5.9, 6.9, 0.02, -0.05, 0.06), lo);
    fdSweep(K, m.plain, piece.map(mitre), fdProfile([[7.1, -0.05], [7.1, 0.03, 0.06], [9, 0.03, 0.5], [9, -0.55], [8.4, -0.55]]), lo);
    { const L = Math.hypot(e.x - a.x, e.z - a.z), n = L < 0.36 ? 0 : Math.max(1, Math.round(L / 0.5)), R = [(e.x - a.x) / L, 0, (e.z - a.z) / L], N = [R[2] * (nx * R[2] - nz * R[0] > 0 ? 1 : -1), 0, -R[0] * (nx * R[2] - nz * R[0] > 0 ? 1 : -1)]; K.at([a.x, lo, a.z], R, N, 1, 1); if (!n) K.box(m.plain, 0, L, 3.5, 5.9, -0.05, 0.03, 0.02); for (let k = 0; k < n; k++) { const u0 = L * k / n, u1 = L * (k + 1) / n; K.box(m.plain, u0, u0 + 0.12, 3.5, 5.9, -0.05, 0.03, 0.02); K.box(outer ? m.glow.cradle.neon : m.glow.cradle.two, u0 + 0.22, u1 - 0.1, 3.66, 5.74, -0.05, -0.03, 0); } if (L > 0.6 && (inner || outer)) emitLight(V3(a.x + N[0] * 0.1, lo + 4.7, a.z + N[2] * 0.1), V3(e.x + N[0] * 0.1, lo + 4.7, e.z + N[2] * 0.1), V3(...N), inner ? FD_PINK : NEON.cyan, 1, inner ? 3 : 1.2, 15); }
    for (const [v, two] of [[2.61, false], [7, true]]) fdTubePath(piece, lo + v, 0, 'cradle', { two: inner ? !two : two, k: 26, reach: 15, w: 0.07 });
  }
  fdLid(K, m.soft, blockPoly(b), b.maxy - 0.55);   // whole, sunk behind the rim: pulled in from the edge, the pieces left open triangles between them
}

// ---- overhead, ledges, floor lines
function fdHang(K, mat, x0, x1, z0, z1, lo, hi) {   // a level bar under a ceiling: underside and four sides
  fdPut(K, mat, [[x0, lo, z0], [x1, lo, z0], [x1, lo, z1], [x0, lo, z1]], Array(4).fill([0, -1, 0]), [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  for (const [a, b, n] of [[[x0, z0], [x1, z0], [0, 0, -1]], [[x1, z0], [x1, z1], [1, 0, 0]], [[x1, z1], [x0, z1], [0, 0, 1]], [[x0, z1], [x0, z0], [-1, 0, 0]]]) { const u = a[0] + a[1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); fdPut(K, mat, [[a[0], lo, a[1]], [b[0], lo, b[1]], [b[0], hi, b[1]], [a[0], hi, a[1]]], Array(4).fill(n), [[u, lo], [u + l, lo], [u + l, hi], [u, hi]]); }
}
// Lamps in the rooms: [zone, first x, step, first y, step, long side (0 along x, 1 along y), length].
const FD_LAMPS = [['vault', 2.5, 3, 2, 3, 1, 3], ['parts', 17, 3, 2.5, 3, 0, 3.4], ['casting', 25.5, 4, 2, 2.6, 0, 5], ['paint', 2, 2.6, 12, 3, 1, 3.6], ['spine', 25, 2.6, 11.5, 3, 1, 4.6], ['loading', 3, 3.6, 30, 3, 0, 5.4], ['showroom', 17.5, 3.4, 30, 2.8, 0, 6.6], ['dispatch', 32, 3, 33, 2.6, 0, 4.6]];
function fdCeilings(K) {
  const m = fdMat(), T = MAP.T, W = MAP.w, open = (x, y) => MAP.hasFloor(x, y) && MAP.at(x, y) !== '#', R = (x, y) => T.roof[y * W + x];
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < W; x++) { const r = R(x, y), z = fdZone(x, y), p = MAP.toWorld(x, y), solid = !open(x, y); if (solid && !(MAP.hasFloor(x, y) && r < 1e3 && BLOCK_AT.get(y * W + x)?.cut)) continue;   // solid: a cut corner leaves part of its cell open
    // Beams every 3 m across, a cable tray down the middle of the long rooms.
    if (r < 10 && !solid) { if (R(x - 1, y) === r) fdHang(K, m.plain, p.x - 1.6, p.x - 1.4, p.z - 1.5, p.z + 1.5, r - 0.16, r); if ((y & 1) && R(x, y - 1) === r) fdHang(K, m.satin, p.x - 1.4, p.x + 1.4, p.z - 1.56, p.z - 1.44, r - 0.1, r); }
    // Over a doorway, where a high ceiling meets a low one: the wall goes on above it, with a lit edge.
    // A rounded wall corner under the hall's roof, but outside the hall: closed at the height of the room it stands in, or you look up past it into the hall.
    if (solid && r > 12) { const b = BLOCK_AT.get(y * W + x); if (!b.round && !b.ring) { let lo = 1e3; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) if (open(x + a, y + c)) lo = Math.min(lo, R(x + a, y + c)); if (lo < 12) { fdLid(K, m.plain, [[p.x - 1.5, p.z - 1.5], [p.x - 1.5, p.z + 1.5], [p.x + 1.5, p.z + 1.5], [p.x + 1.5, p.z - 1.5]].reverse(), lo, 0, -1); } } }
    for (const [dx, dy] of DIRS4) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= MAP.h) continue; const wall = !open(X, Y), q = wall ? Math.max(...BLOCKS.filter(b => b.cx === X && b.cy === Y).map(b => b.maxy)) : R(X, Y); if (wall && r > 1e3 || q > r - 0.05) continue; if (!(q < r - 0.05)) continue;
      const hi = r < 1e3 ? r : q + ROOF_T, edge = 0.02, n = [-dx, 0, -dy],   // edge: above an opening the wall stands in front of the lower roof's slab, outside and in the rooms; level with it the two flickered (Eliot, 2026-12-26)
         s = [n[2], 0, -n[0]], o = [p.x + dx * 1.5 - s[0] * 1.5, 0, p.z + dy * 1.5 - s[2] * 1.5], u = s[0] ? o[0] * s[0] : o[2] * s[2], path = [{ x: o[0], z: o[2], n: [n[0], n[2]], u, gap: true }, { x: o[0] + s[0] * 3, z: o[2] + s[2] * 3, n: [n[0], n[2]], u: u + 3 }];
      fdSweep(K, m.ink, path, fdBand(q, hi, -0.05)); fdSweep(K, hi - q > 3 ? m.tall : m.plain, path, fdPanel(q + 0.22, hi - (r < 1e3 ? 0.2 : 0), edge)); fdSweep(K, m.plain, path, fdPanel(q - 0.01, q + 0.12, 0.02 + edge, -0.05, 0.02)); fdHang(K, m.plain, ...[o[0], o[0] + s[0] * 3].sort((a, b) => a - b).map((v, i) => v + (dx ? (i ? 0.045 : -0.045) : 0)), ...[o[2], o[2] + s[2] * 3].sort((a, b) => a - b).map((v, i) => v + (dy ? (i ? 0.045 : -0.045) : 0)), q - 0.01, q + 0.05);
      if (!wall && !solid) fdTubePath(path, q + 0.17, edge, z, { k: 26, reach: 9, w: 0.04 }); }
  }
  for (const [z, x0, sx, y0, sy, axis, len] of FD_LAMPS) for (let y = y0; y < MAP.h; y += sy) for (let x = x0; x < W; x += sx) { const cx = Math.floor(x), cy = Math.floor(y), ok = (a, c) => fdZone(a, c) === z && open(a, c) && R(a, c) < 10 && R(a, c) === R(cx, cy); if (!ok(cx, cy) || !(axis ? ok(cx, Math.floor(y + len / 6.1)) && ok(cx, Math.floor(y - len / 6.1)) : ok(Math.floor(x + len / 6.1), cy) && ok(Math.floor(x - len / 6.1), cy))) continue;
    fdLamp(K, (x - W / 2) * CELL, R(cx, cy), (y - MAP.h / 2) * CELL, z === 'showroom' ? 0.9 : 0.5, len, z, 1, axis); }
}
// A short light running up a slope (the shared tubes are only level or upright).
function fdSlope(K, a, b, w, n, zone) { const Z = FD_ZONE[zone]; fdPut(K, fdMat().glow[zone].two, [[a[0], a[1] - w / 2, a[2]], [b[0], b[1] - w / 2, b[2]], [b[0], b[1] + w / 2, b[2]], [a[0], a[1] + w / 2, a[2]]], Array(4).fill(n), [[0, 0], [1, 0], [1, 1], [0, 1]]); emitLight(V3(...a), V3(...b), V3(...n), Z.two, 0.12, 26 * (Z.bright ? 0.3 : 0.62), 8); }
function fdLedges(K) {
  const m = fdMat(); eachLedge((r, n, o, lo, hi, x, y) => { const X = x + n[0], Y = y + n[2]; const full = (a, c) => MAP.at(a, c) === '#' && !BLOCK_AT.get(c * MAP.w + a)?.cut; if (full(x, y) || full(X, Y)) return;
    // Beside a ramp: the panel follows the slope, with its light under the edge.
    const T = MAP.T, i = y * MAP.w + x, j = Y * MAP.w + X; if (T.sx[i] || T.sz[i] || T.sx[j] || T.sz[j]) { const e = k => [o[0] + r[0] * CELL * k, o[2] + r[2] * CELL * k], P = [0, 1].map(k => { const [a, c] = e(k); return [a, c, planeAt(T, j, X, Y, a, c), planeAt(T, i, x, y, a, c)]; }), at = (p, v, d) => [p[0] + n[0] * d, v, p[1] + n[2] * d], q = (mat, f0, f1, d) => { const Q = [at(P[0], f0(P[0]), d), at(P[1], f0(P[1]), d), at(P[1], f1(P[1]), d), at(P[0], f1(P[0]), d)]; fdPut(K, mat, Q, Array(4).fill(n), Q.map(v => [v[0] * Math.abs(r[0]) + v[2] * Math.abs(r[2]), v[1]])); };
      q(m.plain, p => p[2], p => p[3], -0.01); q(m.ink, p => p[2], p => Math.min(p[3], p[2] + 0.12), 0); q(m.ink, p => Math.max(p[2], p[3] - 0.2), p => Math.max(p[2], p[3] - 0.1), 0); q(m.plain, p => Math.max(p[2], p[3] - 0.08), p => p[3], 0.02);
      const v = P.map(p => at(p, Math.max(p[2] + 0.03, p[3] - 0.15), 0.01)), z = fdZone(x, y); for (let k = 0; k < 4; k++) { const a = v[0].map((w, c) => w + (v[1][c] - w) * k / 4), b = v[0].map((w, c) => w + (v[1][c] - w) * (k + 1) / 4); fdSlope(K, a, b, 0.045, n, z); } return; }
    const u = r[0] ? o[0] * r[0] : o[2] * r[2], path = [{ x: o[0], z: o[2], n: [n[0], n[2]], u, gap: true }, { x: o[0] + r[0] * CELL, z: o[2] + r[2] * CELL, n: [n[0], n[2]], u: u + CELL }], z = fdZone(x, y), h = hi - lo;
    fdSweep(K, m.ink, path, fdBand(-0.02, h, -0.04), lo); fdSweep(K, m.wall, path, fdPanel(0.14, h - 0.2, 0, -0.04, 0.04), lo); fdSweep(K, m.plain, path, fdProfile([[h - 0.115, -0.04], [h - 0.115, 0.03, 0.02], [h + 0.012, 0.03, 0.03], [h + 0.012, -0.2], [h - 0.01, -0.2]]), lo); fdTubePath(path, hi - 0.15, 0.0, z, { two: true, k: 26, reach: 8, w: 0.045 }); });
}
// Lines of light set in the floor: round the ring and along the hall's wall, and the ways through the rooms. [zone, points in grid cells]
const FD_LINES = [['loading', [15, 30.5], [2, 30.5]], ['loading', [9.5, 38], [15, 38]], ['spine', [25.4, 11], [25.4, 28]], ['spine', [28.6, 12], [28.6, 27]], ['paint', [3.5, 11], [3.5, 28]], ['parts', [19.5, 1], [19.5, 10]], ['casting', [24, 5.5], [38, 5.5]], ['casting', [35, 5.5], [35, 9]], ['showroom', [16, 31.5], [29, 31.5]], ['showroom', [16, 38.5], [29, 38.5]], ['yard', [33, 10], [33, 30]], ['yard', [35.5, 24], [35.5, 31]], ['dispatch', [31, 34.5], [38, 34.5]], ['vault', [1, 5], [14, 5]]];
function fdInlay() {
  // A piece that starts on one floor and ends on another is cut shorter, never laid at one height across both: it hung in the air beside the gallery (Eliot, 2026-12-27).
  const put = (a, b, z, two, cut = 0, low = false) => { const at = k => MAP.floorAt(a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k), h = at(0); if ([0.25, 0.5, 0.75, 1].some(k => Math.abs(at(k) - h) > 0.02)) { if (cut < 5) { const m = a.map((v, i) => (v + b[i]) / 2); put(a, m, z, two, cut + 1, low); put(m, b, z, two, cut + 1, low); } return; } if (low && h > -1) return;   // the circles lie on the hall's own floor only
   
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), c = [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2], x = Math.floor(MAP.gx(c[0])), y = Math.floor(MAP.gy(c[2])), i = y * MAP.w + x; if (!MAP.walkable(x, y) || MAP.T.sx[i] || MAP.T.sz[i]) return; for (const b of blocksNear(c[0], c[2])) if (c[0] > b.minx - 0.3 && c[0] < b.maxx + 0.3 && c[2] > b.minz - 0.3 && c[2] < b.maxz + 0.3 && !(b.cut && cutClear(b, c[0], c[2], 0.3))) return;
    const f = MAP.floorAt(c[0], c[2]); (fdList.inlay[z + (two ? '2' : '')] ||= { zone: z, two, l: [] }).l.push([c[0], f + 0.004, c[2], L + 0.004, 0.012, 0.045, -Math.atan2(b[2] - a[2], b[0] - a[0])]); emitLight(V3(a[0], f, a[2]), V3(b[0], f, b[2]), null, two ? FD_ZONE[z].two : FD_ZONE[z].neon, 0.1, FD_ZONE[z].bright ? 2 : 7, 1.0, true); };
  const [ox, oz] = FD_AT(); for (const [R, two] of [[11.6, false], [21.6, false]]) { const n = Math.round(R * 6.2832 / 1.2); for (let i = 0; i < n; i++) { const p = k => [ox + Math.cos(k / n * Math.PI * 2) * R, 0, oz + Math.sin(k / n * Math.PI * 2) * R]; const a = p(i); if (MAP.floorAt(a[0], a[2]) < -1) put(a, p(i + 1), 'cradle', two, 0, true); } }
  for (const [z, a, b] of FD_LINES) { const A = [(a[0] - MAP.w / 2) * CELL, 0, (a[1] - MAP.h / 2) * CELL], B = [(b[0] - MAP.w / 2) * CELL, 0, (b[1] - MAP.h / 2) * CELL], L = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.round(L / 1.5), at = k => A.map((v, i) => v + (B[i] - v) * k / n), off = [(B[2] - A[2]) / L * 0.16, 0, (A[0] - B[0]) / L * 0.16]; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = v => v.map((w, j) => w + off[j] * s); put(q(at(i)), q(at(i + 1)), z, false); } }
}

// ---- the hall's roof and what hangs from it: the great half-built soldier over the ring, its halo, the arms, and a round rail of finished shells
function fdShellMat() { return giLit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.05, roughness: 0.22 }), { off: 0.15 }); }
function fdShellGeo(far) {   // a soldier's armour, all white and dark, no team colour and nothing lit: never to be taken for an enemy
  return (fdShellGeo.c ||= {})[far] ||= (() => { const s = androidGeo(0, far), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) if (s.attributes[k]) g.setAttribute(k, s.attributes[k]); if (s.index) g.setIndex(s.index);
    const c = s.attributes.color, n = c.count, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = [c.getX(i), c.getY(i), c.getZ(i)], hi = Math.max(...v), lo = Math.min(...v), paint = hi - lo > 0.3; const w = paint || hi > 0.25 ? 0.82 : 0.05; o[i * 3] = w * 0.97; o[i * 3 + 1] = w * 0.98; o[i * 3 + 2] = w; } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); return g; })();
}
const fdMove = { ring: null, big: null };
function fdHallTop() {
  const m = fdMat(), [ox, oz] = FD_AT(), top = 15, B = new TetherBin(), at = (r, a, y) => [ox + Math.cos(a) * r, y, oz + Math.sin(a) * r], G = m.glow.cradle, Z = FD_ZONE.cradle, tor = (mat, R, r, y, seg = PHONE ? 48 : 80, s2 = 10, flat = 1) => { const g = new THREE.TorusGeometry(R, r, s2, seg); g.rotateX(Math.PI / 2); g.scale(1, flat, 1); B.add(mat, g, new THREE.Matrix4().setPosition(ox, y, oz)); };
  // Ribs from the middle to the wall, two rings, and lamps between them.
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; B.beam(m.plain, at(8.4, a, top - 0.35), at(23.2, a, top - 0.35), 0.3, 0.7); B.beam(m.steel, at(9, a, top - 0.8), at(22.6, a, top - 0.8), 0.08, 0.08);
    const c = i / 16 * Math.PI * 2, L = 4.6, p = at(18.6, c, top - 0.14), t = [-Math.sin(c), 0, Math.cos(c)], turn = -Math.atan2(t[2], t[0]); B.box(m.plain, p[0], p[1], p[2], L + 0.3, 0.28, 1.5, turn); B.box(G.lamp, p[0], p[1] - 0.13, p[2], L, 0.06, 1.2, turn);
    emitLight(V3(p[0] - t[0] * L / 2, p[1] - 0.2, p[2] - t[2] * L / 2), V3(p[0] + t[0] * L / 2, p[1] - 0.2, p[2] + t[2] * L / 2), V3(0, -1, 0), Z.lamp, 1.2, Z.k * 2.1, 34); fdList.cards.push({ c: [p[0], p[1] - 0.17, p[2]], r: t, up: [Math.cos(c), 0, Math.sin(c)], n: [0, -1, 0], w: L, h: 1.2, col: Z.lamp.clone().multiplyScalar(1.7) }); }
  tor(m.plain, 23, 0.4, top - 0.4); tor(m.plain, 14.4, 0.22, top - 0.3); tor(m.plain, 8.4, 0.5, top - 0.5); tor(G.neon, 8.4, 0.06, top - 1.02, 80, 6);
  // The halo: a white ring with light on both edges, hung on eight rods, and six arms reaching in.
  const hy = 10.4; tor(m.plain, 7.4, 0.42, hy, 80, 12, 1.25); tor(G.neon, 6.93, 0.07, hy, 80, 6); tor(G.two, 7.86, 0.07, hy, 80, 6); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2; emitLight(V3(...at(7.9, a, hy)), V3(...at(7.9, b, hy)), null, i % 4 ? NEON.cyan : FD_PINK, 0.3, 4, 20); }
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; B.bar(m.steel, at(7.4, a, hy + 0.4), at(7.9, a, top - 0.5), 0.05, 8); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3, k = fdRnd(i, 3), s = at(7.4, a, hy + 0.45), e = at(5.2 - k, a + 0.28, hy + 2.2 - k * 3.4), h = at(2.7, a + 0.05, hy + 0.9 - k * 3), tip = at(1.75, a - 0.02, hy + 0.6 - k * 3); B.add(m.plain, new THREE.CylinderGeometry(0.34, 0.42, 0.5, 20), new THREE.Matrix4().setPosition(...s)); B.bar(m.plain, s, e, 0.2, 14, 0.15); B.bar(m.plain, e, h, 0.15, 14, 0.1); B.bar(m.steel, h, tip, 0.07, 10, 0.025); for (const [q, r] of [[e, 0.27], [h, 0.18]]) B.add(m.ink, new THREE.SphereGeometry(r, 16, 12), new THREE.Matrix4().setPosition(...q)); B.add(i % 2 ? G.two : G.neon, new THREE.SphereGeometry(0.07, 10, 8), new THREE.Matrix4().setPosition(...tip)); }
  // The column of light he hangs in: a lamp above and a bright well below.
  B.add(G.lamp, new THREE.CylinderGeometry(2.2, 2.2, 0.08, 40), new THREE.Matrix4().setPosition(ox, top - 0.1, oz)); B.add(m.plain, new THREE.CylinderGeometry(2.5, 2.8, 0.5, 40, 1, true), new THREE.Matrix4().setPosition(ox, top - 0.25, oz)); B.add(m.plain, new THREE.LatheGeometry([new THREE.Vector2(2.46, top), new THREE.Vector2(2.76, top - 0.5)], 40), new THREE.Matrix4().setPosition(ox, 0, oz));   // (its inside)
  emitLight(V3(ox - 1.5, top - 0.3, oz), V3(ox + 1.5, top - 0.3, oz), V3(0, -1, 0), Z.lamp, 2.4, 14, 30);
  tor(m.steel, 16.6, 0.07, 11.9); tor(m.steel, 16.9, 0.05, 12.1); for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; B.bar(m.steel, at(16.75, a, 12), at(16.75, a, top - 0.8), 0.035, 6); }
  for (const q of B.meshes()) mapAdd(q);
  const n = PHONE ? 10 : 18, list = [], rods = new TetherBin(), g = new THREE.Group(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, p = [Math.cos(a) * 16.75, 9.55, Math.sin(a) * 16.75]; list.push([...p, 1, 1, 1, -a - Math.PI / 2]); rods.bar(m.steel, [p[0], 11.36, p[2]], [p[0], 11.95, p[2]], 0.03, 6); rods.box(m.ink, p[0], 11.42, p[2], 0.34, 0.08, 0.16, -a - Math.PI / 2); rods.box(m.plain, p[0], 11.98, p[2], 0.3, 0.16, 0.42, -a); }
  const was = world.into; world.into = g; instanced(fdShellGeo(true), m.shell, list, false).frustumCulled = false; world.into = was; for (const q of rods.meshes()) g.add(q); g.position.set(ox, 0, oz); mapAdd(g); fdMove.ring = g;
  const big = new THREE.Mesh(fdShellGeo(PHONE), m.shell); big.scale.setScalar(3); big.position.set(ox, 7.9, oz); big.rotation.y = -Math.PI / 2 - 0.35; mapAdd(big); fdMove.big = big; const hold = new TetherBin(); hold.bar(m.steel, [ox, 13.4, oz], [ox, top - 0.3, oz], 0.09, 10).box(m.ink, ox, 13.35, oz, 1.1, 0.16, 0.5, 0.35); for (const q of hold.meshes()) mapAdd(q);
}

// ---- the mirror in the floor: every lamp and tube once more under the lacquer, sharp close to where it stands and softer further off, hidden by what stands in between
function fdMirrorMat(planeY) {
  giMats(); return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uP: { value: planeY }, tWear: { value: WEAR }, tFlr: GI.u.tFlr, tMap: GI.b.tMap, uDim: { value: new THREE.Vector2(MAP.w, MAP.h) } }, defines: { STEPS: PHONE ? 4 : 9 },
    vertexShader: `attribute vec3 aC, aR, aU, aCol; attribute vec2 aS; uniform float uP; varying vec3 vQ; flat varying vec3 vC, vR, vU, vCol; flat varying vec2 vS;
      void main() { vC = aC; vR = aR; vU = aU; vS = aS; vCol = aCol; float far = distance(cameraPosition, aC); vec2 g = aS * 0.5 + 0.10 + min(1.2, 0.05 * far); vec3 W = aC + aR * position.x * 2.0 * g.x + aU * position.y * 2.0 * g.y; W.y = min(uP * 2.0 - W.y, uP - 0.02);
        vec3 E = cameraPosition; float t = (E.y - uP) / (E.y - W.y); vQ = E + (W - E) * t; vQ.y = uP; gl_Position = E.y < uP + 0.05 || distance(E.xz, aC.xz) > 45.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vQ, 1.0); }`,
    fragmentShader: `precision highp float; uniform sampler2D tWear, tFlr, tMap; uniform vec2 uDim; uniform float uP; varying vec3 vQ; flat varying vec3 vC, vR, vU, vCol; flat varying vec2 vS;
      float edge(float x, float a, float s) { return 0.5 * (tanh(clamp((x + a) / s, -9.0, 9.0)) - tanh(clamp((x - a) / s, -9.0, 9.0))); }
      void main() { ivec2 c = ivec2(floor(vQ.xz / 3.0 + uDim * 0.5)); if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y)) discard; vec4 f = texelFetch(tFlr, c, 0); if (abs(f.x - uP) > 0.05 || abs(f.y) + abs(f.z) > 0.01) discard;
        vec3 d = normalize(vQ - cameraPosition); vec2 wv = (texture2D(tWear, vQ.xz * 0.6).ba - 0.5) * 0.03; vec3 R = normalize(vec3(d.x + wv.x, -d.y, d.z + wv.y)), n = cross(vR, vU); float dn = dot(R, n); if (abs(dn) < 0.01) discard; float t = dot(vC - vQ, n) / dn; if (t < 0.0) discard;
        vec3 H = vQ + R * t - vC; float s = 0.018 + 0.05 * t; vec2 e = vec2(edge(dot(H, vR), vS.x * 0.5, s), edge(dot(H, vU), vS.y * 0.5, s * 1.4)); float k = e.x * e.y; if (k < 0.004) discard;
        for (int i = 0; i < STEPS; i++) { float q = (float(i) + 0.5) / float(STEPS) * 0.94; vec3 g = vQ + R * t * q; ivec2 a = ivec2(floor(g.xz / 3.0 + uDim * 0.5)); if (a.x < 0 || a.y < 0 || a.x >= int(uDim.x) || a.y >= int(uDim.y)) continue; vec4 m = texelFetch(tMap, a, 0); if (m.a > 0.5 && m.a < 5.5 && g.y < m.b && all(lessThan(abs(g.xz - (vec2(a) + 0.5 - uDim * 0.5) * 3.0), m.rg - 0.12))) { k = 0.0; break; } }
        vec2 sm = abs(fract(vQ.xz / 1.5 + 0.5) - 0.5) * 1.5; k *= smoothstep(0.003, 0.02, min(sm.x, sm.y));
        gl_FragColor = vec4(vCol * k * (0.05 + 0.95 * pow(1.0 - clamp(-d.y, 0.0, 1.0), 4.0)) * smoothstep(45.0, 26.0, length(vC.xz - cameraPosition.xz)), 1.0); }` });
}
function fdMirrors() {
  world.fdMirror = []; for (const y of [0, -1.25, 1.25, 2.5]) { const near = fdList.cards.filter(q => { if (q.c[1] < y + 0.05) return false; const z = fdZone(Math.floor(MAP.gx(q.c[0] + q.n[0] * 0.2)), Math.floor(MAP.gy(q.c[2] + q.n[2] * 0.2))); return y === 0 ? z !== 'cradle' : y === 1.25 ? ['vault', 'showroom', 'yard'].includes(z) : z === 'cradle' || (z === 'spine' && y < 0); }); if (!near.length) continue;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (k, f, n) => g.setAttribute(k, new THREE.InstancedBufferAttribute(Float32Array.from(near.flatMap(f)), n));
    at('aC', q => q.c, 3); at('aR', q => q.r, 3); at('aU', q => q.up || [0, 1, 0], 3); at('aCol', q => q.col.toArray(), 3); at('aS', q => [q.w, q.h], 2); g.instanceCount = near.length; const mat = fdMirrorMat(y); mat.side = THREE.DoubleSide; const q = new THREE.Mesh(g, mat); q.frustumCulled = false; q.renderOrder = 1; q.userData.mirror = true; mapAdd(q); world.fdMirror.push(q); }
}

// ---- the whole map
// The lit edge of a roof at height q, over a wall.
function fdEave(K, path, s, q) { const m = fdMat(); fdSweep(K, m.ink, path, fdBand(q, q + ROOF_T, 0.005)); fdSweep(K, m.plain, path, fdPanel(q + 0.22, q + ROOF_T, 0.035)); fdSweep(K, m.plain, path, fdPanel(q - 0.01, q + 0.12, 0.04, -0.05, 0.02)); fdTubePath(path, q + 0.17, 0.02, 'yard', { lit: false, w: 0.04 }); for (const p of path) fdEnd(K, m.ink, p, s, q, q + ROOF_T, 0.02, -0.02); }
function fdModels(K, X, M) {
  for (const k of ['cards', 'lamps', 'shells']) fdList[k].length = 0; fdList.tubes = {}; fdList.inlay = {}; const m = fdMat();
  for (const b of BLOCKS) { const k = b.kind; if (b.ring) fdRing(K, X, b); else if (k === '#' || k === 'R') fdWall(K, X, b); else if (k === 'H') fdPillar(K, X, b); else if (k === 'P') fdMachine(K, X, b); }
  fdLedges(K); fdCeilings(K); fdInlay();
  for (const o of world.mapRoot.children) if (o.material === MAT.deck) o.material = m.floor;
  // Roofs (each cell's slab), the walls' tops, and the outside: only seen from the yard, the menu and the air.
  const slab = instanced(unitBox, m.under, roofSlabs().filter(q => q[1] < 15)); slab.userData.model = 'base'; slab.userData.roof = true;
  { const [ox, oz] = FD_AT(), g = new THREE.CylinderGeometry(30.45, 30.45, ROOF_T, 96); const disc = instanced(g, m.under, [[ox, 15 + ROOF_T / 2, oz, 1, 1, 1]]); disc.userData.model = 'base'; disc.userData.roof = true; }   // the hall's is round like the drum: the corners of square ones stuck out of it (Eliot, 2026-12-26)
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const i = y * M.w + x, p = M.toWorld(x, y), b = BLOCK_AT.get(i), top = MAP.T.roof[i] < 1e3 ? MAP.T.roof[i] + ROOF_T : b?.maxy ?? 0; if (b?.kind === '#' || MAP.T.roof[i] < 1e3) { const low = top; if (MAP.T.roof[i] > 1e3) fdLid(K, m.soft, blockPoly(b), b.maxy);
      // Beside a lower wall or roof the taller building's wall goes on up to its own roof: that bit was open.
      for (const [dx, dy] of DIRS4) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= M.w || Y >= M.h) continue; const R = MAP.T.roof[Y * M.w + X]; if (R > 12 || R <= low + 0.05) continue; const n = [-dx, -dy], s = [n[1], 0, -n[0]], o = [p.x + dx * 1.5 - s[0] * 1.5, 0, p.z + dy * 1.5 - s[2] * 1.5], u = s[0] ? o[0] * s[0] : o[2] * s[2]; const path = [{ x: o[0], z: o[2], n, u, gap: true }, { x: o[0] + s[0] * 3, z: o[2] + s[2] * 3, n, u: u + 3 }];
        // In line with a wall you see from the yard: the same panels go on. Else a dark band of slats up to the roof's edge.
        const yard = [-1, 1].some(k => { const a = X + s[0] * k, c = Y + s[2] * k; return M.at(a, c) === '#' && MAP.T.roof[(c + n[1]) * M.w + a + n[0]] > 1e3 && M.at(a + n[0], c + n[1]) !== '#'; });
        if (yard) { const P = fdWallProfile(R, 2.72); fdSweep(K, m.wall, path, P.up); fdSweep(K, m.ink, path, P.top); fdEave(K, path, s, R); } else { fdSweep(K, m.fins, path, fdBand(low - 0.05, R + ROOF_T - 0.03, 0.06)); const back = (p, k = p === path[1] ? 0.01 : -0.01) => ({ ...p, x: p.x + s[0] * k, z: p.z + s[2] * k, n: [-n[0], -n[1]] }); fdSweep(K, m.ink, [{ ...back(path[1]), gap: true }, { ...back(path[0]), gap: false }], fdBand(low - 0.05, R + ROOF_T - 0.03, -0.055)); }   // with an inside: hairlines between the room's panels showed the sky
        for (const p of path) fdEnd(K, m.ink, p, s, low - 0.05, R + (yard ? 0 : ROOF_T - 0.03), yard ? 0 : 0.06, yard ? -0.1 : 0.03); }
      // The lit roof edge runs on over the walls, not only over the openings.
      if (b?.kind === '#' && MAP.T.roof[i] < 12) for (const [dx, dy] of DIRS4) { const X = x + dx, Y = y + dy, q = MAP.T.roof[i]; if (X < 0 || Y < 0 || X >= M.w || Y >= M.h || MAP.T.roof[Y * M.w + X] < 1e3 || M.at(X, Y) === '#') continue; const n = [dx, dy], s = [dy, 0, -dx], o = [p.x + dx * 1.5 - s[0] * 1.5, 0, p.z + dy * 1.5 - s[2] * 1.5], u = s[0] ? o[0] * s[0] : o[2] * s[2], path = [{ x: o[0], z: o[2], n, u, gap: true }, { x: o[0] + s[0] * 3, z: o[2] + s[2] * 3, n, u: u + 3 }];
        fdEave(K, path, s, q); } }
    for (const [dx, dy] of DIRS4) { if (x + dx >= 0 && y + dy >= 0 && x + dx < M.w && y + dy < M.h) continue; const s = [dy, 0, -dx], o = [p.x + dx * 1.5 - s[0] * 1.5, 0, p.z + dy * 1.5 - s[2] * 1.5], u = s[0] ? o[0] * s[0] : o[2] * s[2], path = [{ x: o[0], z: o[2], n: [dx, dy], u, gap: true }, { x: o[0] + s[0] * 3, z: o[2] + s[2] * 3, n: [dx, dy], u: u + 3 }];
      fdSweep(K, m.ink, path, fdBand(-46, top, -0.06)); for (let v = top; v > -44; v -= 6) { fdSweep(K, m.tall, path, fdPanel(v - 3.9, v - 0.1, 0.03, -0.06, 0.08)); if (fdRnd(x + v, y, 8) < 0.55) fdSweep(K, fdRnd(x, y + v, 9) < 0.5 ? m.glow.loading.lamp : m.glow.paint.lamp, path, fdBand(v - 5.6, v - 4.4, -0.05)); (fdList.tubes[(x + y) % 40 < 20 ? 'loading' : 'casting'] ||= { zone: (x + y) % 40 < 20 ? 'loading' : 'casting', l: [] }).l.push([[path[0].x + dx * 0.02, v - 4.1, path[0].z + dy * 0.02], [path[1].x + dx * 0.02, v - 4.1, path[1].z + dy * 0.02], 0.09]); } } }
}
// The tubes as they are drawn, one mesh per colour; h: the lines in the floor.
function fdTubes(set, h) { for (const k in set) { const s = set[k], one = h ? s.l : s.l.map(([a, b, w]) => { const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d), up = Math.abs(d[1]) > L * 0.9; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, up ? w : L + 0.01, up ? L : w, w, up ? 0 : -Math.atan2(d[2], d[0])]; }); const q = instanced(unitBox, s.two ? fdMat().glow[s.zone].two : fdMat().glow[s.zone].neon, one, false); q.userData.model = 'base'; } }
function* fdScenery() {
  const m = fdMat(); buildCity(); yield; fdHallTop(); yield;
  // The drum over the hall and its shallow dome.
  const [ox, oz] = FD_AT(), B = new TetherBin(), r = 30.6, shellMat = new THREE.MeshStandardMaterial({ color: 0xb9bfd2, roughness: 0.35, metalness: 0.2, envMapIntensity: 0.5 });   // above the baked light's grid: lit by the sun and sky
  { // The drum's wall starts on top of whatever roof is beside it: lower, it would hang into the rooms.
    const P = [], N = [], n = 96, low = a => { let h = 5.6; for (const d of [-1.6, 0, 1.6]) for (const e of [0, 0.5, 1]) { const q = (a + e) / n * Math.PI * 2, f = MAP.roofAt(ox + Math.cos(q) * (r + d), oz + Math.sin(q) * (r + d)); if (f < 12) h = Math.max(h, f + 0.1); } return h; };
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, h = low(i), p = (q, y) => [ox + Math.cos(q) * r, y, oz + Math.sin(q) * r], m = q => [Math.cos(q), 0, Math.sin(q)]; for (const [q, y] of [[a, h], [a, 14.4], [b, 14.4], [a, h], [b, 14.4], [b, h]]) { P.push(...p(q, y)); N.push(...m(q)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); mapAdd(new THREE.Mesh(g, shellMat)); }
  B.turned(shellMat, [[r, 14.4], [r + 0.5, 14.6], [r + 0.5, 15.9], [r - 1, 16.3], [r * 0.8, 18.4], [r * 0.5, 20], [r * 0.2, 20.7], [0, 20.8]], ox, 0, oz, 72); for (const [R, y] of [[r + 0.08, 9.5], [r + 0.56, 15.3]]) { const g = new THREE.TorusGeometry(R, 0.09, 6, 96); g.rotateX(Math.PI / 2); B.add(y > 12 ? m.glow.cradle.neon : m.glow.cradle.two, g, new THREE.Matrix4().setPosition(ox, y, oz)); }
  { const line = [[r - 0.9, 16.33], [r * 0.8, 18.42], [r * 0.5, 20.02]]; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, at = ([q, y]) => [ox + Math.cos(a) * q, y, oz + Math.sin(a) * q]; for (let k = 0; k < 2; k++) B.beam(shellMat, at(line[k]), at(line[k + 1]), 0.3, 0.3); } }   // ribs along the dome's curve
  // Roof lights and air units.
  for (let y = 2; y < MAP.h - 1; y += 3) for (let x = 2; x < MAP.w - 1; x += 4) { const R = MAP.T.roof[y * MAP.w + x], p = MAP.toWorld(x, y); if (R > 9 || Math.hypot(p.x - ox, p.z - oz) > r + 2 === false || [-1, 1].some(d => MAP.T.roof[y * MAP.w + x + d] !== R)) continue; const t = R + ROOF_T; if (fdRnd(x, y, 12) < 0.55) { B.box(m.plain, p.x, t + 0.2, p.z, 4.4, 0.4, 1.6); B.box(m.glow[fdZone(x, y)].lamp, p.x, t + 0.42, p.z, 4, 0.06, 1.2); } else { B.box(m.soft, p.x, t + 0.7, p.z, 2.6, 1.4, 2.2); B.add(m.ink, new THREE.CylinderGeometry(0.8, 0.8, 0.1, 24), new THREE.Matrix4().setPosition(p.x, t + 1.43, p.z)); } }
  for (const q of B.meshes()) mapAdd(q); yield;
  fdTubes(fdList.tubes); fdTubes(fdList.inlay, true);
  if (fdList.shells.length) { const q = instanced(fdShellGeo(true), m.shell, fdList.shells, false); q.userData.model = 'base'; q.userData.roof = true; }
  fdMirrors(); if (PHONE) { fdGlossMap(); fdLampMap(); }
}
THEMES.foundry = {
  look: 'foundry', plain: true, trim: false, sky: true, models: fdModels, pod(K, X, b) { fdPod(K, X, b); }, scenery: fdScenery,
  signs() { const put = (t, sub, x, y, z, turn) => { const s = teamSign(TEAM_NAME[t], sub, TEAM_CSS[t], 7, 1.7, 0); s.position.set(x, y, z); s.rotation.y = turn; mapAdd(s); emitLight(V3(x - 3.4, y, z), V3(x + 3.4, y, z), V3(0, 0, Math.cos(turn)), t ? NEON.red : NEON.cyan, 1.4, SHINE.banner, 14); }; put(0, 'LOADING BAY', (5.5 - MAP.w / 2) * CELL, 4.5, (41 - MAP.h / 2) * CELL - 0.2, Math.PI); put(1, 'CASTING HALL', (33 - MAP.w / 2) * CELL, 4.5, (1 - MAP.h / 2) * CELL + 0.2, 0); },
  update(dt) { FD_T.value = (FD_T.value + dt) % 3600; if (fdMove.ring) fdMove.ring.rotation.y += dt * 0.035; if (fdMove.big) fdMove.big.rotation.y = -Math.PI / 2 - 0.35 + Math.sin(FD_T.value * 0.12) * 0.12; const on = settings.quality !== 'low'; for (const q of world.fdMirror || []) q.visible = on; },
  // Hard, smooth walls: short and bright in the rooms, a long clear ring in the great hall and under the open sky.
  room: { level: 0.7, slap: 1, slapHz: 4200,
    tight: { len: 0.55, low: 0.45, high: 0.42, pre: 0.002, seed: 101, early: [[0.005, 1.2], [0.01, 1], [0.017, 0.8], [0.027, 0.5]] },
    wide: { len: 2.4, low: 2, high: 0.8, pre: 0.02, seed: 103, early: [[0.026, 1.2], [0.047, 1], [0.076, 0.8], [0.12, 0.6], [0.18, 0.4]] } },
};

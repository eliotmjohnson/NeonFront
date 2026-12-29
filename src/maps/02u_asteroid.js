// =====================================================================  Asteroid: rock, tunnels, the mine's machines and the view
// The rock is one skin grown round the solid blocks (rockSkin): the same field gives walls, tunnel roofs, cliffs and the ground above them, eaten away a
// little everywhere by noise, never added to, so it stays behind what stops you. Loads before 03-07: later files only inside functions.
LOOKS.asteroid = { env: 'space', at: [7.5, 4, -22.5], envK: 1.5, hemi: [0x8a86d8, 0x2a1f4c, 1.2], sun: [0xfff1df, 3.2], rim: 0, bloom: 0.5, fog: 0, deck: [1, 0.42], metal: 1, lamp: 0, bounce: [0xfff1df, 1], fill: [0.42, 0.35, 0.66], planet: true, planetC: [0.6, 0.85, 1.5], void: [0.07, 0.06, 0.12] };
PALETTE.asteroid = { wall: 0x59607f, tower: 0x474f6b, plat: 0x666f92, cover: 0x5c647e }; GLOSS.asteroid = 0.25;
GRADES.asteroid = { exposure: 1.333, contrast: 1.13, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.012, shafts: 0.004 };
const AST = { G: PHONE ? 0.75 : 0.6, niches: [] };
const astSteel = z => ['pad', 'deck', 'depot', 'sorting', 'refinery', 'pumps', 'vault'].includes(z);   // floors of steel deck; everywhere else bare rock

// ---- rock: one texture (normal x, y; height; tone), laid on from three sides by position, so nothing stretches or lines up with the shape
function astRockTex() {
  return astRockTex.t ||= (() => {
    const n = 512, m = n - 1, h = new Float32Array(n * n), tone = new Float32Array(n * n);
    const layer = (N, seed, amp, crack) => { const r = seeded(seed), P = Array.from({ length: N * N }, () => [r(), r(), (r() - 0.5) * 2, (r() - 0.5) * 2, r()]);   // broken faces: every cell a flat piece tilted its own way
      for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k++) { const w = (PATCH[(((y * 2) & m) * n) + ((x * 2) & m)] - 0.5) * 0.35, fx = x / n * N + w, fy = y / n * N - w, cx = Math.floor(fx), cy = Math.floor(fy); let a = 9, b = 9, q = null, qx = 0, qy = 0;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = P[((cy + j + N) % N) * N + (cx + i + N) % N], dx = cx + i + c[0] - fx, dy = cy + j + c[1] - fy, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; q = c; qx = dx; qy = dy; } else if (d < b) b = d; }
        h[k] += amp * (q[4] * 0.9 - (qx * q[2] + qy * q[3]) * 0.9) - crack * Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) / 0.1); tone[k] += (q[4] - 0.5) * amp; } };
    layer(5, 3, 0.55, 0.14); layer(12, 4, 0.3, 0.07); layer(29, 5, 0.12, 0.03);
    const d = new Uint8Array(n * n * 4); let lo = 9, hi = -9; for (let i = 0; i < h.length; i++) { h[i] += PATCH[i] * 0.3 + GRIT[i] * 0.025; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const k = y * n + x, dx = (h[y * n + ((x - 1) & m)] - h[y * n + ((x + 1) & m)]) * 9, dy = (h[((y - 1) & m) * n + x] - h[((y + 1) & m) * n + x]) * 9, l = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      d[i] = 127.5 + dx * l; d[i + 1] = 127.5 + dy * l; d[i + 2] = 255 * (h[k] - lo) / (hi - lo); d[i + 3] = clamp(127 + tone[k] * 190 + (PATCH[(k + 7777) & (n * n - 1)] - 0.5) * 90 + (GRIT[k] - 0.5) * 34, 0, 255); }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  })();
}
// kind: 'wall' (with veins of crystal), 'floor' (dusty, trodden), 'far' (the ground outside, cheaper)
function astRock(kind) {
  const all = astRock.m ||= {}; if (all[kind]) return all[kind];
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.6 }), floor = kind === 'floor', far = kind === 'far';
  const side = (w, a, b, A, B, C) => `if (rW.${w} > 0.02) { vec4 a = textureGrad(tRock, vSP.${a} * ${far ? 0.083 : 0.21}, rX.${a} * ${far ? 0.083 : 0.21}, rY.${a} * ${far ? 0.083 : 0.21}); vec2 n = (a.xy - 0.5) * 2.0; float h = a.z, c = a.w; rT += rW.${w} * ${A};
      ${far ? `vec4 b = textureGrad(tRock, vSP.${b} * 0.017 + 0.3, rX.${b} * 0.017, rY.${b} * 0.017); n = (b.xy - 0.5) * 2.2; rT = rT * 0.7 + rW.${w} * ${B}; h = h * 0.4 + b.z * 0.6; c = c * 0.3 + b.w * 0.7;` : `vec4 b = textureGrad(tRock, vSP.${b} * 0.77 + 0.31, rX.${b} * 0.77, rY.${b} * 0.77); n = (b.xy - 0.5) * 1.5; rT += rW.${w} * ${B}; h = h * 0.65 + b.z * 0.35; c = c * 0.6 + b.w * 0.4;`} rH += rW.${w} * h; rC += rW.${w} * c; }`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, surfU, { tRock: { value: astRockTex() }, tFlr: GI.u.tFlr });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sP = vec4(transformed, 1.0); vec3 sN = objectNormal;
      #ifdef USE_INSTANCING
        sP = instanceMatrix * sP; sN = mat3(instanceMatrix) * sN;
      #endif
      vSP = (modelMatrix * sP).xyz; vSN = mat3(modelMatrix) * sN;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; uniform sampler2D tRock, tWear, tOcc, tFlr; uniform vec2 uOccS; vec3 rGlow = vec3(0.0);')
      .replace('#include <map_fragment>', `
      vec3 rN = normalize(vSN), rW = pow(abs(rN), vec3(5.0)), rX = dFdx(vSP), rY = dFdy(vSP), rT = vec3(0.0); rW /= rW.x + rW.y + rW.z; float rH = 0.0, rC = 0.0;
      ${side('x', 'zy', 'yz', 'vec3(0.0, n.y, n.x)', 'vec3(0.0, n.x, n.y)')} ${side('y', 'xz', 'zx', 'vec3(n.x, 0.0, n.y)', 'vec3(n.y, 0.0, n.x)')} ${side('z', 'xy', 'yx', 'vec3(n.x, n.y, 0.0)', 'vec3(n.y, n.x, 0.0)')}
      bvec2 rQ = bvec2(rW.y > 0.5, rW.x > rW.z); vec2 rU = rQ.x ? vSP.xz : rQ.y ? vSP.zy + 7.0 : vSP.xy, uX = rQ.x ? rX.xz : rQ.y ? rX.zy : rX.xy, uY = rQ.x ? rY.xz : rQ.y ? rY.zy : rY.xy; float rA = textureGrad(tWear, rU * 0.031, uX * 0.031, uY * 0.031).r, rB = textureGrad(tWear, rU * 0.11 + 0.4, uX * 0.11, uY * 0.11).g, rS = texture2D(tWear, vec2(vSP.y * 0.09 + dot(vSP.xz, vec2(0.011, 0.016)), 0.3)).r;
      vec3 rk = mix(vec3(0.055, 0.049, 0.072), vec3(0.300, 0.264, 0.335), clamp(rC * 0.95 + rH * 0.35 - 0.22 + (rB - 0.5) * 0.25, 0.0, 1.0));
      rk *= mix(vec3(0.72, 0.72, 0.86), vec3(1.22, 1.08, 1.12), rS) * (0.72 + 0.56 * rA); float rUp = rN.y + (rH - 0.5) * 0.5;
      rk = mix(rk, vec3(0.170, 0.150, 0.195) * (0.75 + 0.5 * rB), ${floor ? '0.55 * smoothstep(0.25, 0.75, rA * 0.6 + rB * 0.4)' : '0.55 * smoothstep(0.62, 0.95, rUp)'}); rk *= ${far ? '(0.5 + 0.72 * rH) * 0.62' : '0.5 + 0.72 * rH'};
      ${far ? '' : `{ vec2 oU = vSP.xz * uOccS + 0.5, oF = oU + rN.xz * 0.5 * uOccS, fs = vec2(textureSize(tFlr, 0)); vec4 ff = texture2D(tFlr, oF); vec2 fv = (fract(oF * fs) - 0.5) * 3.0; float wy = vSP.y - ff.x - ff.y * fv.x - ff.z * fv.y;
        ${floor ? 'rk *= mix(1.0, texture2D(tOcc, oU).r, 0.55);' : 'if (wy > -0.4 && rN.y < 0.6) { float g = clamp(wy / 1.4, 0.0, 1.0); rk *= mix(0.55, 1.0, g * (2.0 - g)); }'} }`}
      ${kind === 'wall' ? `{ float on = smoothstep(0.58, 0.74, textureGrad(tWear, rU * 0.0135 + 0.71, uX * 0.0135, uY * 0.0135).r + (rB - 0.5) * 0.25), ln = pow(1.0 - smoothstep(0.12, 0.36, rH), 2.0) * on;
        rGlow = mix(vec3(0.50, 0.14, 1.0), vec3(0.06, 0.72, 1.0), smoothstep(0.45, 0.6, texture2D(tWear, vSP.xz * 0.006 + 0.2).r)) * ln * 0.95; rk = mix(rk, vec3(0.02), ln * 0.8); }` : ''}
      diffuseColor.rgb = rk;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.98 - 0.42 * smoothstep(0.55, 0.9, rC) + (rB - 0.5) * 0.2, 0.4, 1.0);')
      .replace('#include <normal_fragment_maps>', `normal = normalize(mat3(viewMatrix) * normalize(rN + (rT - rN * dot(rT, rN)) * ${floor ? '0.62' : far ? '1.0' : '1.0'}));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += rGlow;');
  };
  mat.customProgramCacheKey = () => 'astrock' + kind;
  return all[kind] = giLit(mat, { world: true, floor, off: 0.3 });
}

// ---- noise for shapes
const AST_N = 32, astLat = () => astLat.v ||= Float32Array.from({ length: AST_N ** 3 }, seeded(77));
function astNoise(x, y, z) {
  const L = astLat(), X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const x0 = X & 31, x1 = (X + 1) & 31, y0 = (Y & 31) << 5, y1 = ((Y + 1) & 31) << 5, z0 = (Z & 31) << 10, z1 = ((Z + 1) & 31) << 10, m = (p, q, t) => p + (q - p) * t;
  return m(m(m(L[z0 + y0 + x0], L[z0 + y0 + x1], a), m(L[z0 + y1 + x0], L[z0 + y1 + x1], a), b), m(m(L[z1 + y0 + x0], L[z1 + y0 + x1], a), m(L[z1 + y1 + x0], L[z1 + y1 + x1], a), b), c);
}
// How deep the rock's surface lies behind the solid block there (m, before the tunnel arches).
// Little of it where people walk (bullet marks sit on the solid shape), more overhead. Niches are hollows with crystals growing in them.
const astEat = (x, y, z, up) => { for (const q of MAP_DEF.plugs) if (Math.abs(x - q.at[0]) + Math.abs(z - q.at[1]) < 1.6) return 0.03;
  const a = astNoise(x * 0.43 + 3, y * 0.5, z * 0.43), b = 1 - Math.abs(2 * astNoise(x * 0.9, y * 1.1 + 9, z * 0.9 + 4) - 1); let e = 0.05 + (0.17 * a * a + 0.13 * b * b * b) * (1 + 1.6 * up);
  for (const n of AST.niches) { const dx = x - n.x, dz = z - n.z, dy = (y - n.y) * 0.75; if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue; const u = Math.hypot(dx * n.nz - dz * n.nx, dy) / 1.15; if (u < 1 && dx * n.nx + dz * n.nz < 0.5) e = Math.max(e, 1.15 * (1 - u ** 3) + 0.05); } return e; };

// Every straight piece of rock wall that faces open space: fn({ o, r, n, l, cx, cy, fx, fy }): start, right, outward, length, its cell and the open cell in front.
function astWalls(fn) {
  const solid = (x, y) => (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h ? true : '#'.includes(MAP.at(x, y)) || (MAP.at(x, y) === 'H' && !astRig(x, y)));
  for (const b of BLOCKS) { if ((b.kind !== '#' && b.kind !== 'H') || astRig(b.cx, b.cy)) continue; const c = MAP.toWorld(b.cx, b.cy);
    for (const s of blockSegs(b)) { for (const { at: [px, pz] } of MAP_DEF.plugs) {   // what a filled corner covers
        if (Math.hypot(s.o[0] - px, s.o[2] - pz) < 0.01) { s.o = [s.o[0] + s.r[0] * AST_PLUG, s.o[1], s.o[2] + s.r[2] * AST_PLUG]; s.l -= AST_PLUG; } else if (Math.hypot(s.o[0] + s.r[0] * s.l - px, s.o[2] + s.r[2] * s.l - pz) < 0.01) s.l -= AST_PLUG; }
      if (s.l < 0.01) continue; const mx = s.o[0] + s.r[0] * s.l / 2 - c.x, mz = s.o[2] + s.r[2] * s.l / 2 - c.z, side = [[Math.sign(s.n[0]), 0], [0, Math.sign(s.n[2])]].filter(q => q[0] || q[1]);
      if ((Math.abs(mx) > 1.4999 && solid(b.cx + Math.sign(mx), b.cy)) || (Math.abs(mz) > 1.4999 && solid(b.cx, b.cy + Math.sign(mz)))) continue;   // shared with more rock
      if (Math.abs(s.n[2]) > Math.abs(s.n[0])) side.reverse(); const d = side.find(([a, e]) => !solid(b.cx + a, b.cy + e)); if (!d) continue;
      fn({ ...s, y: b.miny, b, cx: b.cx, cy: b.cy, fx: b.cx + d[0], fy: b.cy + d[1] }); } }
  for (const b of MAP_DEF.plugs) for (const s of blockSegs(b)) { const [fx, fy] = MAP.cellOf(V3(b.at[0] + s.n[0], 0, b.at[1] + s.n[2])); if (!solid(fx, fy)) fn({ ...s, y: b.miny, b, cx: b.cx, cy: b.cy, fx, fy }); }
}
// Distances to the rock on a grid of points G apart, one layer per roof height: how far inside the open space under a roof at least that high.
function astField() {
  const G = AST.G, pad = 6, NX = Math.round((MAP.w * CELL + pad * 2) / G) + 1, NZ = Math.round((MAP.h * CELL + pad * 2) / G) + 1, X0 = -MAP.w * CELL / 2, Z0 = -MAP.h * CELL / 2, x0 = X0 - pad, z0 = Z0 - pad, T = MAP.T, LV = [...new Set(Array.from(T.roof))].filter((r, i) => r < 1e3).sort((a, b) => a - b); LV.push(Infinity);
  const lev = (x, y) => { if (x < 0 || y < 0 || x >= MAP.w || y >= MAP.h) return -1; const c = MAP.at(x, y); if (c === '~') return LV.length - 1; if (c === '#' || (c === 'H' && !astRig(x, y))) return -1; const r = T.roof[y * MAP.w + x]; return r > 1e3 ? LV.length - 1 : LV.indexOf(r); };
  const D = LV.map(() => new Float32Array(NX * NZ).fill(9)), gap = new Float32Array(NX * NZ).fill(9), none = (x, y) => MAP.at(x, y) === '~';
  const splat = (d, ax, az, bx, bz) => { const R = 6, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / G)), i1 = Math.min(NX - 1, Math.ceil((Math.max(ax, bx) + R - x0) / G)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / G)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(az, bz) + R - z0) / G)), vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = x0 + i * G - ax, pz = z0 + j * G - az, t = clamp((px * vx + pz * vz) / l2, 0, 1), q = Math.hypot(px - vx * t, pz - vz * t), k = j * NX + i; if (q < d[k]) d[k] = q; } };
  astWalls(({ o, r, l, fx, fy }) => { const v = lev(fx, fy); for (let k = 0; k <= v; k++) splat(D[k], o[0], o[2], o[0] + r[0] * l, o[2] + r[2] * l); });
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const a = lev(x, y); if (a < 0) continue; for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = lev(x + dx, y + dy); if (b < 0 || a === b) continue; const gx = X0 + (x + dx) * CELL, gz = Z0 + (y + dy) * CELL; for (let k = Math.min(a, b) + 1; k <= Math.max(a, b); k++) splat(D[k], gx, gz, gx + dy * CELL, gz + dx * CELL); } }
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) if (none(x, y) !== none(x + dx, y + dy) && x + dx < MAP.w && y + dy < MAP.h) { const gx = X0 + (x + dx) * CELL, gz = Z0 + (y + dy) * CELL; splat(gap, gx, gz, gx + dy * CELL, gz + dx * CELL); }
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (none(x, y)) for (const [dx, dy] of DIRS4) if (lev(x + dx, y + dy) < 0 && (x + dx < 0 || y + dy < 0 || x + dx >= MAP.w || y + dy >= MAP.h)) { const gx = X0 + (x + (dx > 0)) * CELL, gz = Z0 + (y + (dy > 0)) * CELL; for (const d of D) splat(d, gx, gz, gx + Math.abs(dy) * CELL, gz + Math.abs(dx) * CELL); }   // the edge of the map over a gap
  // Which open space a point belongs to: its own cell's, or in the broken-off part of a wall the one in front of it.
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const px = x0 + i * G, pz = z0 + j * G, cx = Math.floor(MAP.gx(px)), cy = Math.floor(MAP.gy(pz)); let v = lev(cx, cy);
    if (v < 0) { const b = BLOCK_AT.get(cy * MAP.w + cx); if (b?.cut) for (const q of b.cut) if (!q[1] && q[0] * px + q[2] * pz - q[3] > 0) { const s = [lev(cx + Math.sign(Math.round(q[0] * 1.2)), cy), lev(cx, cy + Math.sign(Math.round(q[2] * 1.2)))]; v = Math.max(v, ...s); } }
    if (MAP_DEF.plugs.some(q => Math.abs(px - q.at[0]) + Math.abs(pz - q.at[1]) < AST_PLUG)) v = -1;
    if (!none(cx, cy)) gap[j * NX + i] *= -1; for (let k = 0; k < LV.length; k++) if (v < k) D[k][j * NX + i] *= -1; }
  return { G, NX, NZ, x0, z0, LV, D, gap, sky: D[LV.length - 1], cap: astCap() };
}

// ---- the ground: how high the rock reaches at x, z, over the mine and out to the horizon. Two basins open in front of the landing pads.
const AST_PITS = (() => { const r = seeded(31); return Array.from({ length: 34 }, () => { const a = r() * 6.283, d = 85 + 200 * r(); return [Math.cos(a) * d, Math.sin(a) * d, 5 + 24 * r() * r()]; }); })();
// The rock over each cell: at least 1.5 m on top of any roof next to it.
function astCap() {
  const T = MAP.T, W = MAP.w, H = MAP.h, out = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 7.2; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = T.roof[Y * W + X]; if (r < 1e3) m = Math.max(m, r + 1.5); } out[y * W + x] = m; } return out;
}
function astGround(x, z, F) {
  const hw = MAP.w * CELL / 2, hh = MAP.h * CELL / 2, out = Math.hypot(Math.max(0, Math.abs(x) - hw), Math.max(0, Math.abs(z) - hh)), n = (s, k) => astNoise(x * s + k, k * 1.7, z * s + k);
  const cap = () => { const T = F.cap, gx = clamp((x + hw) / CELL - 0.5, 0, MAP.w - 1.001), gy = clamp((z + hh) / CELL - 0.5, 0, MAP.h - 1.001), i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, at = (a, b) => T[b * MAP.w + a]; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  let y = cap() + 2.4 * n(0.12, 3) ** 2 + 0.9 * n(0.4, 8);
  if (out <= 0) return y;
  const far = astEase(out / 34), R = Math.hypot(x, z); y += far * (15 * (n(0.021, 40) - 0.38) + 9 * (n(0.05, 12) - 0.45) + 2.5 * (n(0.16, 5) - 0.5));
  for (const [px, pz, r] of AST_PITS) { const d = Math.hypot(x - px, z - pz) / r; if (d < 1.5) y += r * 0.2 * (d < 1 ? (d * d - 1) * 0.9 + 0.32 : 0.32 * (1 - astEase((d - 1) * 2))) * far; }
  for (const s of [1, -1]) {   // the basins
    const X = x * s, Z = z * s, q = Math.max(Math.min(X - 8, -51 - Z), Math.min(X - 45, -27 - Z)), d = Math.hypot(X - 66, Z + 78), m = astEase((q + 5) / 10) * (1 - astEase((d - 52) / 40));
    if (m > 0) y = lerp(y, -13.5 + 3 * n(0.07, 20) + 1.4 * n(0.25, 9) + 5 * astEase((d - 30) / 40), m); }
  return y - Math.max(0, R - 70) ** 2 / 2100;   // it's a small world: the ground falls away
}
const astEase = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---- the skin of the rock: surface nets over the field, split into squares for culling
function rockSkin(F) {
  const { G, NX, NZ, x0, z0, LV, D, sky, gap } = F, y0 = -15, NY = Math.round((14 - y0) / G), S = new Float32Array(NX * NZ * NY).fill(-1), fl = new Float32Array(NX * NZ), gr = new Float32Array(NX * NZ).fill(1e3), id = (i, k, j) => (k * NZ + j) * NX + i, d = new Float32Array(LV.length), n = LV.length;
  const deep = Math.floor((MAP.low - 1 - y0) / G);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = j * NX + i, x = x0 + i * G, z = z0 + j * G; let best = -9; for (let q = 0; q < n; q++) { d[q] = D[q][c]; if (d[q] > best) best = d[q]; }
    const top = d[n - 1], cx = clamp(Math.floor(MAP.gx(x)), 0, MAP.w - 1), cy = clamp(Math.floor(MAP.gy(z)), 0, MAP.h - 1), out = Math.abs(x) > MAP.w * CELL / 2 || Math.abs(z) > MAP.h * CELL / 2, edge = gap[c] > -4.5 || out, b = MAP.at(cx, cy) === '~' ? 0 : MAP.T.b[cy * MAP.w + cx]; fl[c] = edge ? -99 : b - 0.6;
    const g = top < -5.8 && !out ? 1e3 : astGround(x, z, F); gr[c] = g; if (best < -1.7 && g > 1e2 && !edge) continue;
    for (let k = edge ? 0 : deep; k < NY; k++) {
      const y = y0 + k * G; let f = -9, roof = false, dd = 0;
      if (out) { /* solid up to the ground */ } else if (edge && y < -0.3) { f = gap[c] - Math.max(0, -1.2 - y) * 0.24 - 0.25; dd = 9; if (Math.abs(f) < 1.7) f += 0.9 * (astNoise(x * 0.3, y * 0.3, z * 0.3) - 0.4) + 0.4 * (astNoise(x * 0.8, y * 0.8, z * 0.8) - 0.5); }
      else { for (let q = 0; q < n; q++) { const v = Math.min(d[q], LV[q] - y); if (v > f) { f = v; roof = LV[q] - y < d[q]; dd = d[q]; } }
        if (f > -1.75 && f < 0.3) { const up = astEase((y - b - 2.6) / 2); let a = astEat(x, y, z, up); if (roof) a = a * 1.1 + 0.55 * astEase(dd / 1.7) * (0.3 + astNoise(x * 0.5, 7, z * 0.5)); f += a; } }
      S[id(i, k, j)] = clamp(Math.max(f, y - g), -1, 1);
    }
  }
  const V = [], at = new Int32Array(NX * NZ * NY).fill(-1), Q = [], P = NX * NZ, s = new Float32Array(8);
  // How far a point stands out of the solid rock (more than 0: in the open).
  const outBy = (x, y, z) => { const u = clamp((x - x0) / G, 0, NX - 1.001), v = clamp((z - z0) / G, 0, NZ - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, c = j * NX + i; let f = -9; for (let q = 0; q < n; q++) { const e = D[q], w = lerp(lerp(e[c], e[c + 1], a), lerp(e[c + NX], e[c + NX + 1], a), b); f = Math.max(f, Math.min(w, LV[q] - y)); } return f; };
  for (let k = 0; k < NY - 1; k++) for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const c = id(i, k, j), h = S[c] > 0; if ((S[c + 1] > 0) === h && (S[c + NX] > 0) === h && (S[c + NX + 1] > 0) === h && (S[c + P] > 0) === h && (S[c + P + 1] > 0) === h && (S[c + P + NX] > 0) === h && (S[c + P + NX + 1] > 0) === h) continue;
    s[0] = S[c]; s[1] = S[c + 1]; s[2] = S[c + NX]; s[3] = S[c + NX + 1]; s[4] = S[c + P]; s[5] = S[c + P + 1]; s[6] = S[c + P + NX]; s[7] = S[c + P + NX + 1];
    let px = 0, py = 0, pz = 0, m = 0; for (const [a, b] of AST_EDGES) { if ((s[a] > 0) === (s[b] > 0)) continue; const t = s[a] / (s[a] - s[b]), L = bit => ((a >> bit) & 1) + (((b >> bit) & 1) - ((a >> bit) & 1)) * t; px += L(0); pz += L(1); py += L(2); m++; }
    let x = x0 + (i + px / m) * G, y = y0 + (k + py / m) * G, z = z0 + (j + pz / m) * G;
    if (y > (gap[j * NX + i] > -6 ? 0.1 : fl[j * NX + i] - 0.2) && y < MAP.T.top + 0.3) for (let t = 0; t < 3; t++) { const o = outBy(x, y, z); if (o < 0.02 || o > 0.5) break; const e = 0.12, gx = outBy(x + e, y, z) - outBy(x - e, y, z), gy = outBy(x, y + e, z) - outBy(x, y - e, z), gz = outBy(x, y, z + e) - outBy(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1, p = (o - 0.01) / l; x -= gx * p; y -= gy * p; z -= gz * p; }
    at[c] = V.length / 3; V.push(x, y, z);
  }
  const top = (c, y) => sky[c] < -4.6 && y > gr[c] - 0.75;   // the ground far from any opening is astTerrain's
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) Q.push(a, d, c, b); else Q.push(a, b, c, d); };
  for (let k = 1; k < NY - 1; k++) for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const c = id(i, k, j), s = S[c] > 0, y = y0 + k * G, f = fl[j * NX + i];
    const u = j * NX + i; if ((S[c + 1] > 0) !== s && y > f && !top(u, y) && !top(u + 1, y)) quad(at[c], at[c - NX], at[c - NX - NX * NZ], at[c - NX * NZ], !s);
    if ((S[c + NX] > 0) !== s && y > f && !top(u, y) && !top(u + NX, y)) quad(at[c], at[c - NX * NZ], at[c - NX * NZ - 1], at[c - 1], !s);
    if (k < NY - 1 && y > f && (S[c + NX * NZ] > 0) !== s) { if (S[c + P] > 0 && top(u, y)) continue; quad(at[c], at[c - 1], at[c - 1 - NX], at[c - NX], !s); }
  }
  return astChunks(V, Q);
}
const AST_EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
// Quads into meshes 24 m square, with smooth normals worked out before cutting (so no seams).
function astChunks(V, Q) {
  const n = new Float32Array(V.length), sets = new Map(), v = i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]];
  for (let q = 0; q < Q.length; q += 4) { const [a, b, c, d] = [0, 1, 2, 3].map(i => Q[q + i]), A = v(a), B = v(b), C = v(c), E = v(d), x = C[0] - A[0], y = C[1] - A[1], z = C[2] - A[2], X = E[0] - B[0], Y = E[1] - B[1], Z = E[2] - B[2], N = [y * Z - z * Y, z * X - x * Z, x * Y - y * X]; for (const i of [a, b, c, d]) for (let k = 0; k < 3; k++) n[i * 3 + k] += N[k];
    const key = Math.floor((A[0] + C[0]) / 48) * 64 + Math.floor((A[2] + C[2]) / 48); let s = sets.get(key); if (!s) sets.set(key, s = { m: new Map(), p: [], n: [], i: [] }); const at = [a, b, c, d].map(i => { let k = s.m.get(i); if (k === undefined) { k = s.m.size; s.m.set(i, k); } return k; }); const tri = (p, q, r) => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; return (u[1] * v[2] - u[2] * v[1]) * N[0] + (u[2] * v[0] - u[0] * v[2]) * N[1] + (u[0] * v[1] - u[1] * v[0]) * N[2]; };
    if (Math.min(tri(A, B, C), tri(A, C, E)) >= Math.min(tri(A, B, E), tri(B, C, E))) s.i.push(at[0], at[1], at[2], at[0], at[2], at[3]); else s.i.push(at[0], at[1], at[3], at[1], at[2], at[3]); }
  return [...sets.values()].map(s => { const p = new Float32Array(s.m.size * 3), N = new Float32Array(s.m.size * 3); for (const [i, k] of s.m) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; for (let q = 0; q < 3; q++) { p[k * 3 + q] = V[i * 3 + q]; N[k * 3 + q] = n[i * 3 + q] / l; } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(s.i); return g; });
}
const astAdd = (g, mat, o = {}) => { const m = new THREE.Mesh(g, mat); m.userData.model = 'base'; m.receiveShadow = true; Object.assign(m, o); mapAdd(m); return m; };
// The ground outside and over the mine, in one mesh that gets coarser with distance.
function astTerrain(F) {
  const line = h => { const v = []; for (let a = -h - 4; a <= h + 4; a += 2) v.push(a); let s = 2.4, a = h + 4; while (a < 330) { a += s; v.push(a); v.unshift(-a); s *= 1.13; } return v; }, X = line(MAP.w * CELL / 2), Z = line(MAP.h * CELL / 2), n = X.length, V = [], ok = [], Q = [], hw = MAP.w * CELL / 2, hh = MAP.h * CELL / 2;
  for (const z of Z) for (const x of X) {
    let state = 1, low = 0; if (Math.abs(x) <= hw + 5.9 && Math.abs(z) <= hh + 5.9) { const c = Math.round((z - F.z0) / F.G) * F.NX + Math.round((x - F.x0) / F.G), cx = clamp(Math.floor(MAP.gx(x)), 0, MAP.w - 1), cy = clamp(Math.floor(MAP.gy(z)), 0, MAP.h - 1); if (Math.abs(x) <= hw && Math.abs(z) <= hh && MAP.at(cx, cy) === '~' && F.sky[c] >= -0.01) state = 2; else if (F.sky[c] > -2.4) state = 0; else if (F.sky[c] > -5.5) low = 0.2; }
    ok.push(state); V.push(x, (state === 2 ? Math.min(-12.2, astGround(x + Math.sign(x) * 14, z + Math.sign(z) * 14, F)) : astGround(x, z, F)) - low, z);
  }
  for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i + 1 < n; i++) { const q = [j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1]; if (q.every(k => ok[k])) Q.push(...q); }
  for (const g of astChunksBig(V, Q)) astAdd(g, astRock('far'), { receiveShadow: false }).userData.roof = true;
}
function astChunksBig(V, Q) { const g = new THREE.BufferGeometry(), ix = []; for (let q = 0; q < Q.length; q += 4) ix.push(Q[q], Q[q + 1], Q[q + 2], Q[q], Q[q + 2], Q[q + 3]); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(ix); g.computeVertexNormals(); return [g]; }

// ---- floors: bare rock (a gently uneven skin over the level cells, ramps and ledges); the halls, pads and decks keep the steel deck
const astFloorOf = (x, y) => MAP.at(x, y) !== '#' && (astSteel(astZone(x, y)) || MAP.T.b[y * MAP.w + x] > 1.3 || (MAP.T.b[y * MAP.w + x] > 0.1 && !!(MAP.T.sx[y * MAP.w + x] || MAP.T.sz[y * MAP.w + x]))) ? 'steel' : 'rock';
// Smooth patches collected per 24 m square: fn(u, v) gives points for u, v in 0..1.
class AstPatches {
  constructor() { this.b = new Map(); }
  add(mat, nu, nv, fn, up = null) {
    const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv)); const m = P[P.length >> 1], key = Math.floor(m[0] / 24) * 64 + Math.floor(m[2] / 24); let set = this.b.get(mat); if (!set) this.b.set(mat, set = new Map()); let d = set.get(key); if (!d) set.set(key, d = { p: [], n: [], i: [] });
    const base = d.p.length / 3, w = nu + 1, N = P.map(() => [0, 0, 0]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, q = [a, a + 1, a + w + 1, a + w], [A, B, C, D] = q.map(k => P[k]), u = C.map((v, k) => v - A[k]), v = D.map((t, k) => t - B[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const k of q) for (let t = 0; t < 3; t++) N[k][t] += n[t]; d.i.push(base + q[0], base + q[1], base + q[2], base + q[0], base + q[2], base + q[3]); }
    P.forEach((p, k) => { const l = Math.hypot(...N[k]) || 1; d.p.push(...p); d.n.push(...(up || N[k].map(v => v / l))); }); return this;
  }
  done(o = {}) { for (const [mat, set] of this.b) for (const d of set.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setIndex(d.i); astAdd(g, mat, o); } }
}
function astFloors() {
  const T = MAP.T, W = MAP.w, H = MAP.h, R = astRock('floor'), wall = astRock('stone'), A = new AstPatches(), h = CELL / 2, bump = (x, z) => 0.05 * (astNoise(x * 0.7, 3, z * 0.7) - 0.75);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!MAP.hasFloor(x, y) || astFloorOf(x, y) !== 'rock') continue; const i = y * W + x, c = MAP.toWorld(x, y), at = (a, b) => planeAt(T, i, x, y, a, b);
    A.add(R, 3, 3, (u, v) => { const X = c.x - h + v * CELL, Z = c.z - h + u * CELL; return [X, at(X, Z) + bump(X, Z), Z]; });
    for (const [dx, dy] of DIRS4) {   // where a wall of rounded rock leaves the side of a step open: a plain face down to the lowest floor around
      if (MAP.at(x + dx, y + dy) !== '#') continue; let low = 1e3; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = (y + b) * W + x + a; if (MAP.hasFloor(x + a, y + b) && MAP.at(x + a, y + b) !== '#') low = Math.min(low, T.b[k] - (T.sx[k] || T.sz[k] ? 0.65 : 0)); }
      const q = u => [c.x + dx * h + dy * (u - 0.5) * 3.2, c.z + dy * h - dx * (u - 0.5) * 3.2], top = u => at(c.x + dx * h + dy * (clamp(u, 0.03, 0.97) - 0.5) * CELL, c.z + dy * h - dx * (clamp(u, 0.03, 0.97) - 0.5) * CELL); if (Math.max(top(0), top(1)) - low < 0.05) continue;
      A.add(wall, 4, 3, (u, v) => { const g = q(u), t = top(u) - 0.01, Y1 = Math.min(low - 0.05, t) + (t - Math.min(low - 0.05, t)) * v, e = 0.05 + 0.1 * astNoise(g[0] * 1.1, Y1 * 1.3, g[1] * 1.1) * (1 - v); return [g[0] - dx * e, Y1, g[1] - dy * e]; });
    }
    for (const [dx, dy] of DIRS4) {   // the sides that show: ledges down to the next floor, and a lip under a wall that starts lower
      const X = x + dx, Y = y + dy; if (!MAP.hasFloor(X, Y)) continue; const n = [dx, dy], r = [dy, -dx], j = Y * W + X, P = u => [c.x + n[0] * h + r[0] * (u - 0.5) * CELL, c.z + n[1] * h + r[1] * (u - 0.5) * CELL], lo = u => { const q = P(u); return planeAt(T, j, X, Y, ...q); }, hi = u => at(...P(u)), drop = Math.max(hi(0) - lo(0), hi(1) - lo(1)); if (drop < 0.02) continue;
      if (MAP.at(X, Y) === '#') { A.add(R, 1, 1, (u, v) => { const q = P(u); return [q[0] + n[0] * (1 - v) * 1.2, hi(u) - 0.02, q[1] + n[1] * (1 - v) * 1.2]; }, [0, 1, 0]); continue; }
      // In an inner corner, or against a wall, the face runs on into the rock: faces that stand back don't meet by themselves.
      const on = s => { const a = X + r[0] * s, b = Y + r[1] * s, q = P(s > 0 ? 1 : 0); return MAP.at(a, b) === '#' || (MAP.hasFloor(a, b) && planeAt(T, b * W + a, a, b, ...q) > lo(s > 0 ? 1 : 0) + 0.02) ? 0.12 : 0; }, u0 = -on(-1), u1 = 1 + on(1), U = u => u0 + (u1 - u0) * u, cu = u => clamp(U(u), 0, 1);
      // At an outer corner the two faces come forward to meet; anywhere else they stand back.
      const out = s => { const a = x + r[0] * s, b = y + r[1] * s, q = P(s > 0 ? 1 : 0); return !on(s) && MAP.at(a, b) !== '#' && (!MAP.hasFloor(a, b) || planeAt(T, b * W + a, a, b, ...q) < hi(s > 0 ? 1 : 0) - 0.02); }, cA = out(-1), cB = out(1), back = u => (cA && u < 0.01) || (cB && u > 0.99) ? 0 : 1;
      A.add(R, 3, 1, (u, v) => { const q = P(U(u)); u = cu(u); return [q[0] - n[0] * v * 0.3, Math.min(lo(u) + bump(...q), hi(u) - 0.03), q[1] - n[1] * v * 0.3]; }, [0, 1, 0]);   // the rock stands back a little: the lower floor goes on under it, or space shines through
      A.add(wall, 6, Math.max(2, Math.round(drop / 0.35)), (u, v) => { const q = P(U(u)); u = cu(u); const a = hi(u), b = Math.min(a, lo(u) - 0.05), Y1 = b + (a - b) * v, e = !back(u) ? 0.01 : v > 0.99 ? 0.03 : 0.04 + 0.16 * astNoise(q[0] * 1.1, Y1 * 1.3, q[1] * 1.1) * Math.sin(Math.min(1, (1 - v) * 3) * 1.57); return [q[0] - n[0] * e, Y1 + (v > 0.99 ? bump(...q) : 0), q[1] - n[1] * e]; });
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MAP.hasFloor(x, y) && astFloorOf(x, y) === 'steel') for (const [dx, dy] of DIRS4) { const X = x + dx, Y = y + dy; if (MAP.at(X, Y) !== '#' || X < 0 || Y < 0 || X >= W || Y >= H || T.b[y * W + x] - T.b[Y * W + X] < 0.1) continue; const c = MAP.toWorld(x, y), f = planeAt(T, y * W + x, x, y, c.x + dx * h, c.z + dy * h); A.add(R, 1, 1, (u, v) => [c.x + dx * h + dy * (u - 0.5) * CELL + dx * (1 - v) * 1.2, f - 0.02, c.z + dy * h - dx * (u - 0.5) * CELL + dy * (1 - v) * 1.2], [0, 1, 0]); }
  A.done({ castShadow: false });
}
// Of the ramps only the steel ones stay (30 corners a cell); returns how many corners are left.
function astRamps(o) {
  const g = o.geometry, P = g.attributes.position, ix = []; for (let i = 0; i < P.count; i += 30) { let x = 0, z = 0; for (let k = 0; k < 6; k++) { x += P.getX(i + k) / 6; z += P.getZ(i + k) / 6; } if (astFloorOf(Math.floor(MAP.gx(x)), Math.floor(MAP.gy(z))) === 'steel') for (let k = 0; k < 30; k++) ix.push(i + k); } g.setIndex(ix); return ix.length;
}
// Takes out what a map of steel gets by itself and rock has no use for: light strips round walls, floor lines and deck slabs on rock.
function astStrip() {
  const near = (c, d) => { const a = Math.max(c.r, c.g, c.b), b = Math.max(d.r, d.g, d.b); return Math.abs(c.r / a - d.r / b) + Math.abs(c.g / a - d.g / b) + Math.abs(c.b / a - d.b / b) < 0.02; }, m = new THREE.Matrix4(), p = V3(), bare = (x, z) => astFloorOf(clamp(Math.floor(MAP.gx(x)), 0, MAP.w - 1), clamp(Math.floor(MAP.gy(z)), 0, MAP.h - 1)) === 'rock';
  for (const o of [...world.mapRoot.children]) {
    if (o.geometry !== unitBox && o.material !== MAT.deck) continue; const c = o.material.isMeshBasicMaterial && o.material.colorWrite ? o.material.color : null;
    if (o.material === MAT.chrome || (c && (near(c, NEON.red) || near(c, NEON.cyan))) || (o.material === MAT.deck && !o.isInstancedMesh && !astRamps(o))) { world.mapRoot.remove(o); o.dispose?.(); continue; }
    if (!o.isInstancedMesh || !(o.material === MAT.deck || (c && near(c, NEON.violet)))) continue;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m); const lens = o.material !== MAT.deck && p.y > 1 && m.elements[5] > 0.025 && m.elements[0] < 2 && m.elements[10] < 2; if (!lens && (bare(p.x, p.z) || (m.elements[0] > 2 && bare(p.x, p.z - 0.1)) || (m.elements[10] > 2 && bare(p.x - 0.1, p.z)))) { m.makeScale(0, 0, 0); o.setMatrixAt(i, m); } }
    o.instanceMatrix.needsUpdate = true;
  }
  GI.emit = GI.emit.filter(e => { const c = { r: e.c.r, g: e.c.g, b: e.c.b }; return !(near(c, NEON.red) || near(c, NEON.cyan) || (e.near && near(c, NEON.violet) && bare((e.a.x + e.b.x) / 2 - 0.05, (e.a.z + e.b.z) / 2 - 0.05))); });
}

// What casts the rock's shadows: its open faces, set back behind the skin (the solid blocks themselves stand out of it a little and drew their joints on it), and the roofs.
function astShade() {
  const mat = modelMat().solid, rock = b => b.kind === '#' || (b.kind === 'H' && !astRig(b.cx, b.cy)), v = [], quad = (a, b, y0, y1) => v.push(a[0], y0, a[1], a[0], y1, a[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], b[0], y0, b[1]);
  for (const o of [...world.mapRoot.children]) { if (o.material !== mat || o.userData.model !== 'solid') continue;
    if (!o.isInstancedMesh) { world.mapRoot.remove(o); o.geometry.dispose(); continue; }
    const m = new THREE.Matrix4(); BLOCKS.filter(b => b.kind !== 'W' && b.kind !== 'L' && !(b.cut && !b.sloped)).forEach((b, i) => { if (rock(b)) o.setMatrixAt(i, m.makeScale(0, 0, 0)); }); }
  for (const b of BLOCKS) if (b.cut && !b.sloped && !rock(b)) { const P = blockPoly(b); P.forEach((p, i) => { quad(p, P[(i + 1) % P.length], b.miny, b.maxy); if (i > 1) v.push(P[0][0], b.maxy, P[0][1], ...[p[0], b.maxy, p[1]], P[i - 1][0], b.maxy, P[i - 1][1]); }); }
  astWalls(({ o, r, n, l, b }) => { const q = 0.42, e = 0.2, A = [o[0] - r[0] * e - n[0] * q, o[2] - r[2] * e - n[2] * q], B = [o[0] + r[0] * (l + e) - n[0] * q, o[2] + r[2] * (l + e) - n[2] * q], out = (B[0] - A[0]) * -n[2] + (B[1] - A[1]) * n[0] < 0; quad(...(out ? [B, A] : [A, B]), Math.min(b.miny, 0) - 0.3, b.maxy + 0.6); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([...Array(v.length / 3).keys()]); const q = new THREE.Mesh(g, astShade.m ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); q.castShadow = true; q.userData.model = 'solid'; mapAdd(q);
  const T = MAP.T, slabs = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const R = T.roof[y * MAP.w + x]; if (R > 1e3 || MAP.at(x, y) === '#') continue; const p = MAP.toWorld(x, y); slabs.push([p.x, R + 0.5, p.z, CELL + 0.9, 0.4, CELL + 0.9]); }
  const k = instanced(unitBox, mat, slabs); k.receiveShadow = false; k.userData.model = 'solid';
}
// ---- steelwork, drawn with the map's part kit. half(z): which half a thing is in; the north is lit pink, the south cyan.
const astTint = (x, z) => (z < -0.01 || (Math.abs(z) <= 0.01 && x < 0) ? NEON.red : NEON.cyan);
function astMats() {
  return astMats.m ||= (() => { const std = (o, off = 0.2) => giLit(new THREE.MeshStandardMaterial(o), { off });
    const plate = giLit(worn(new THREE.MeshStandardMaterial({ ...SURF.tower, metalness: 1, roughness: 1 }), { paint: 'tower', turn: 'mirror' }), { world: true });
    return { plate, paint: layer(std({ color: 0x8a5a2c, metalness: 0.45, roughness: 0.55, normalMap: MODEL_MAPS.s_steel_n, normalScale: new THREE.Vector2(0.4, 0.4) }), 1), belt: std({ color: 0x17161b, metalness: 0.1, roughness: 0.85 }), rail: std({ color: 0x8b8a94, metalness: 0.9, roughness: 0.32 }),
      cv: astCrystal(NEON.violet), cc: astCrystal(new THREE.Color(0.06, 0.62, 1)), white: neonMat(new THREE.Color(1, 0.9, 0.78), 5), pink: neonMat(NEON.red, 4), cyan: neonMat(NEON.cyan, 4) }; })();
}
function astCrystal(c) {   // glows from inside: cloudy, darker where it grows out of the rock, bright along the edges
  const m = new THREE.MeshPhysicalMaterial({ color: c.clone().lerp(new THREE.Color(1, 1, 1), 0.2).multiplyScalar(0.22), metalness: 0, roughness: 0.16, emissive: c, emissiveIntensity: 1, envMapIntensity: 1.8, specularIntensity: 1 });
  m.onBeforeCompile = sh => { sh.uniforms.tWear = surfU.tWear; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCr = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCr; uniform sampler2D tWear;').replace('#include <emissivemap_fragment>', `vec3 cV = normalize(vViewPosition); float cF = 1.0 - abs(dot(normal, cV)); vec3 cP = vGP - inverseTransformDirection(cV, viewMatrix) * 0.35;
      float cA = texture2D(tWear, cP.xy * 0.31 + cP.z * 0.17).r, cB = texture2D(tWear, cP.zy * 0.83 + cP.x * 0.3).g, cE = 1.0 - smoothstep(0.0, 0.06, min(vCr.x, 1.0 - vCr.x)); totalEmissiveRadiance *= (0.05 + 0.75 * cA * cA * cB * 1.6 + 0.35 * cF * cF * cF) * mix(0.25, 1.0, vCr.y) + 0.22 * cE;`); };
  m.customProgramCacheKey = () => 'astcrystal'; return giLit(m, { off: 0.3 });
}
// Every roofed tunnel cell row between two walls: fn(from, right, length, roof, floor).
function astSpans(fn) {
  const T = MAP.T, wall = (x, y) => MAP.at(x, y) === '#', ok = (x, y) => !wall(x, y) && MAP.hasFloor(x, y) && T.roof[y * MAP.w + x] < 1e3;
  for (const [ax, ay] of [[1, 0], [0, 1]]) { const N = ax ? MAP.h : MAP.w, M = ax ? MAP.w : MAP.h; for (let k = 1; k < N - 1; k++) { if (Math.min(k, N - 1 - k) % 3 !== 1) continue; let i = 0; while (i < M) { const at = j => (ax ? [j, k] : [k, j]); if (!ok(...at(i))) { i++; continue; } let e = i; while (e < M && ok(...at(e))) e++;
    const n = e - i, c = at(i), roof = T.roof[c[1] * MAP.w + c[0]], same = Array.from({ length: n }, (_, q) => at(i + q)).every(([x, y]) => T.roof[y * MAP.w + x] === roof), ends = wall(...at(i - 1)) && wall(...at(e)); if (same && ends && n <= (roof > 6 ? 8 : 4)) { const p = MAP.toWorld(...c), q = MAP.toWorld(...at(e - 1)); fn([p.x - ax * 1.5, p.z - ay * 1.5], [ax, 0, ay], n * CELL, roof, Math.min(p.y, q.y), p.y, q.y); } i = e; } } }
}
function astSteelwork(K, X) {
  const m = modelMat(), S = m.steel, D = m.dark, W = MAT.wall, G = astMats(), T = G.plate, line = (x, z, a, b, v, t = 0.05) => { K.box(astTint(x, z) === NEON.red ? G.pink : G.cyan, a, b, v - t / 2, v + t / 2, 0, 0.035, 0.008); const { o, r, n } = K, p = u => V3(o[0] + r[0] * u + n[0] * 0.04, o[1] + v, o[2] + r[2] * u + n[2] * 0.04); emitLight(p(a), p(b), V3(...n), astTint(x, z), 0.14, SHINE.strip); };
  // Tunnel sets: a post on either side, set into the rock, and a beam under the roof
  astSpans((o, r, l, roof, f, fa, fb) => { const n = [-r[2], 0, r[0]], b = roof > 6 ? 0.2 : 0.14, w = roof - 0.045;
    for (const q of [1, -1]) { K.at([o[0] + n[0] * b * q, 0, o[1] + n[2] * b * q], r, n.map(v => v * q), 3, 5);
      K.put(T, [[-0.6, w, 0], [l + 0.6, w, 0], [l + 0.6, w + 0.34, 0], [-0.6, w + 0.34, 0]], [0, 0, 1]).put(D, [[-0.6, w, 0.03], [l + 0.6, w, 0.03], [l + 0.6, w + 0.05, 0.03], [-0.6, w + 0.05, 0.03]], [0, 0, 1]); }
    K.at([o[0], 0, o[1]], r, n, 3, 5); K.put(D, [[-0.6, w, -b - 0.03], [l + 0.6, w, -b - 0.03], [l + 0.6, w, b + 0.03], [-0.6, w, b + 0.03]], [0, -1, 0]);
    for (const [u, y, s] of [[0.04, fa, 1], [l - 0.04, fb, -1]]) { const nn = r.map(v => v * s), rr = [nn[2], 0, -nn[0]]; X.at([o[0] + r[0] * u, 0, o[1] + r[2] * u], rr, nn, 3, 5); K.at([o[0] + r[0] * u, 0, o[1] + r[2] * u], rr, nn, 3, 5).box(T, -b, b, y, w, -0.3, 0, 0.02).box(D, -b - 0.08, b + 0.08, y, y + 0.22, -0.3, 0.004, 0.01); for (let v = y + 0.5; v < w - 0.2; v += 1.1) for (const q of [-b + 0.05, b - 0.05]) X.bolt(S, q, v, 0, 0.018); } });
  // Halls: the walls are lined with steel up to 2.6 m. Refinery and pumps also carry pipes.
  // Where the lining stops, a steel plate closes its end: the panels are thin and the rock behind them is worn back, so you could look in behind (Eliot, 2026-12-26).
  const lined = []; astWalls(w => { const i = w.fy * MAP.w + w.fx; if (['refinery', 'pumps', 'depot', 'sorting'].includes(astZone(w.fx, w.fy)) && MAP.T.roof[i] < 1e3 && w.l >= 0.05 && !MAP.T.sx[i] && !MAP.T.sz[i]) lined.push({ ...w, f: MAP.toWorld(w.fx, w.fy).y, ends: [[w.o[0], w.o[2]], [w.o[0] + w.r[0] * w.l, w.o[2] + w.r[2] * w.l]] }); });
  lined.forEach(own => { const { o, r, n, l, fx, fy, f } = own, z = astZone(fx, fy);
    own.ends.forEach((e, i) => { if (lined.some(q => q !== own && Math.abs(q.f - f) < 0.1 && q.ends.some(v => Math.hypot(v[0] - e[0], v[1] - e[1]) < 0.05))) return; K.at([o[0], f, o[2]], r, n, 3, 5); const u = i ? l - 0.06 : 0; K.box(D, u, u + 0.06, 0, 2.6, -0.55, 0.035, 0.01); });
    const h = 2.6; for (const k of [K, X]) k.at([o[0], f, o[2]], r, n, 3, 5); K.box(D, 0, l, 0, 0.18, -0.5, 0.03, 0.01).box(D, 0, l, h - 0.1, h, -0.7, 0.04, 0.02).top(D, 0, l, -0.7, 0.03, h).flat(W, 0, l, 0.18, h - 0.1, -0.05);
    const c = Math.max(1, Math.round(l / 1.1)), w = l / c; for (let k = 0; k < c; k++) { K.box(W, k * w + 0.012, (k + 1) * w - 0.012, 0.2, 1.28, -0.05, 0.004); if (k % 3 === 1 && z !== 'depot') K.louvre(W, k * w + 0.05, (k + 1) * w - 0.05, 1.33, h - 0.14, -0.045, 0.004, 9); else K.box(W, k * w + 0.012, (k + 1) * w - 0.012, 1.31, h - 0.13, -0.05, 0.004); for (const u of [k * w + 0.07, (k + 1) * w - 0.07]) for (const v of [0.27, 1.2, 1.4, 2.38]) X.bolt(S, u, v, 0.004); }
    if (z === 'refinery' || z === 'pumps') { K.pipe(G.paint, 'u', -0.02, l + 0.02, 3.0, -0.05, 0.09, 10).pipe(S, 'u', -0.02, l + 0.02, 3.3, -0.03, 0.06, 9).pipe(S, 'u', -0.02, l + 0.02, 3.5, -0.03, 0.045, 8); if (l > 1.2) K.box(D, l / 2 - 0.05, l / 2 + 0.05, 2.85, 3.6, -0.6, 0.045, 0.01); } });
  // Ledges: a steel edge along the rim of every step; full height decks stand on a steel frame
  eachLedge((r, n, o, lo, hi, x, y) => { const c = MAP.toWorld(x, y), i = y * MAP.w + x, slope = MAP.T.sx[i] || MAP.T.sz[i], Xn = x + n[0], Yn = y + n[2], j = Yn * MAP.w + Xn, low = MAP.T.sx[j] || MAP.T.sz[j]; if (slope || MAP.at(Xn, Yn) === '#' || MAP.at(x, y) === '#') return; const h = hi - lo;
    if (!low && Math.abs(h - 2.5) < 0.05 && astFloorOf(x, y) === 'steel') { for (const k of [K, X]) k.at(o, r, n, 3, 2.5); platSide(K, X, x, y, true, true); line(c.x, c.z, 0, CELL, 2.44); return; }
    K.at([o[0], c.y, o[2]], r, n, 3, 3).box(D, 0, CELL, -0.16, 0.012, -0.12, 0.03, 0.01).top(G.paint, 0, CELL, -0.16, -0.02, 0.016); });
  // The rim of the landing pads: a deep steel fascia with ribs, over the rock below
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.hasFloor(x, y) && MAP.at(x, y) !== '#') for (const [dx, dy] of DIRS4) { if (MAP.at(x + dx, y + dy) !== '~') continue; const r = [dy, 0, -dx], n = [dx, 0, dy], p = MAP.toWorld(x, y);
    K.at([p.x + (n[0] - r[0]) * 1.5, p.y - 2.2, p.z + (n[2] - r[2]) * 1.5], r, n).box(D, 0, CELL, 1.92, 2.17, -0.01, 0.035, 0.015).box(W, 0, 1.49, 0.9, 1.89, -0.01, 0.02).box(W, 1.51, CELL, 0.9, 1.89, -0.01, 0.02).box(D, 0, CELL, 0.6, 0.86, -0.4, 0.045, 0.02).pipe(S, 'u', 0, CELL, 0.4, 0.02, 0.07, 9); for (const u of [0.1, 1.45, 2.8]) K.box(D, u, u + 0.12, 0, 0.6, -0.5, 0.05, 0.03); }
  // The crawler on the pad, and the drill rig's house
  eachSide(MAP, 'P', c => c !== 'P', (x, y, r, n, o, L, R, out, A, B) => { for (const k of [K, X]) k.at(o, r, n, 3, 2.5); platSide(K, X, x, y, L, R, A, B); line(o[0], o[2], A, B, 2.44); });
  eachSide(MAP, 'H', c => c !== 'H', (x, y, r, n, o, L, R, out, A, B) => { if (!astRig(x, y)) return; for (const k of [K, X]) k.at(o, r, n, 3, 9); towerSide(K, X, x, y, L, R, A, B); for (const v of [3.2, 8.82]) line(o[0] + r[0] * 1.5, o[2] + r[2] * 1.5, A, B, v); });
  for (const b of BLOCKS) if (b.kind === 'P' || (b.kind === 'H' && astRig(b.cx, b.cy))) { const p = MAP.toWorld(b.cx, b.cy), h = HEIGHTS[b.kind], t = b.kind === 'P' ? MAT.plat : MAT.tower; K.at([p.x - 1.5, p.y, p.z - 1.5], [1, 0, 0], [0, 0, 1], 3, 3).put(t, blockPoly(b).map(q => [q[0] - p.x + 1.5, h, q[1] - p.z + 1.5]), [0, 1, 0], [0]); eachFacet(b, (o, r, n, l) => { K.at([o[0], p.y, o[1]], r, n, 3, h); plainSide(K, b.kind, 0, l); for (const v of b.kind === 'P' ? [2.44] : [3.2, 8.82]) line(o[0], o[1], 0, l, v); }); }
}
// ---- a list of [geometry, matrix] as one mesh per 24 m square
function astMerge(list, mat, o = {}) {
  const sets = new Map(), v = V3(), n = V3(), N = new THREE.Matrix3(); for (const [g, m] of list) { const k = o.whole ? 0 : Math.floor(m.elements[12] / 24) * 64 + Math.floor(m.elements[14] / 24); let s = sets.get(k); if (!s) sets.set(k, s = { p: [], n: [], u: [] }); N.getNormalMatrix(m); const P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); s.p.push(v.x, v.y, v.z); s.n.push(n.x, n.y, n.z); s.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); } }
  return [...sets.values()].map(s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); return astAdd(g, mat, o.mesh); });
}
const astAt = (x, y, z, sx, sy, sz, dir = null, spin = 0) => { const q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), spin); if (dir) q.premultiply(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir)); return new THREE.Matrix4().compose(V3(x, y, z), q, V3(sx, sy, sz)); };
function astShard(k) { return (astShard.g ||= [0, 1, 2].map(i => { const r = seeded(60 + i), n = 6, ring = (y, s) => Array.from({ length: n }, (_, a) => [Math.cos(a * Math.PI / 3) * s * (0.86 + 0.2 * r()), y, Math.sin(a * Math.PI / 3) * s * (0.86 + 0.2 * r())]), A = ring(0, 0.8), B = ring(0.66 + 0.1 * r(), 1), C = [0.25 * (r() - 0.5), 1, 0.25 * (r() - 0.5)], p = []; const t = []; for (let a = 0; a < n; a++) { const b = (a + 1) % n; t.push(0, 0, 0, 0.7, 1, 0.7, 0, 0, 1, 0.7, 1, 0, 0, 0.7, 0.5, 1, 1, 0.7); p.push(...A[a], ...B[a], ...B[b], ...A[a], ...B[b], ...A[b], ...B[a], ...C, ...B[b]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.computeVertexNormals(); return g; }))[k % 3]; }
// The planes round a crystal, for shots: one through each of its faces, pushed out as far as its furthest corner on that side.
function astPlanes(g, at) {
  const P = g.attributes.position, v = Array.from({ length: P.count }, (_, i) => V3().fromBufferAttribute(P, i).applyMatrix4(at)), out = [], c = V3(); for (const q of v) c.addScaledVector(q, 1 / v.length);
  for (let i = 0; i < v.length; i += 3) { const n = v[i + 1].clone().sub(v[i]).cross(v[i + 2].clone().sub(v[i])).normalize(); if (n.dot(V3().subVectors(v[i], c)) < 0) n.negate(); out.push([n.x, n.y, n.z, Math.max(...v.map(q => q.dot(n)))]); }
  return out;
}
// A cluster growing at a point along dir. size: how long the longest is; flat: nothing passes this far out along dir.
function astCluster(list, r, x, y, z, dir, size, count, spread = 0.55, max = Infinity) {
  for (let i = 0; i < count; i++) { const a = r() * 6.283, t = spread * Math.sqrt(r()) * (i ? 1 : 0.2), side = Math.abs(dir.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0), u = side.clone().cross(dir).normalize(), w = dir.clone().cross(u), d = dir.clone().addScaledVector(u, Math.cos(a) * t).addScaledVector(w, Math.sin(a) * t).normalize(); let l = size * (i ? 0.35 + 0.5 * r() : 1); const o = size * 0.22 * t / spread; l = Math.min(l, max / Math.max(0.3, d.dot(dir)));
    list.push([astShard(i), astAt(x + u.x * Math.cos(a) * o + w.x * Math.sin(a) * o, y + u.y * Math.cos(a) * o + w.y * Math.sin(a) * o, z + u.z * Math.cos(a) * o + w.z * Math.sin(a) * o, l * 0.15 + 0.03, l, l * 0.15 + 0.03, d, r() * 6)]); }
}

// ---- boulders, crystals, carts and tanks: each fills the solid shape it stands for
function astBoulder(b, fine = 5) {   // a rough skin just inside the planes that cut the block
  const c = V3((b.minx + b.maxx) / 2, b.miny + (b.maxy - b.miny) * 0.4, (b.minz + b.maxz) / 2), g = astBoulder.g ||= (() => { const q = new THREE.IcosahedronGeometry(1, PHONE ? 3 : fine), P = q.attributes.position, m = new Map(), v = [], ix = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(t => t.toFixed(4)).join(); let j = m.get(k); if (j === undefined) { j = v.length / 3; m.set(k, j); v.push(P.getX(i), P.getY(i), P.getZ(i)); } ix.push(j); } return { v, ix }; })();
  const pl = [...(b.cut || []), [1, 0, 0, b.maxx], [-1, 0, 0, -b.minx], [0, 0, 1, b.maxz], [0, 0, -1, -b.minz], [0, 1, 0, b.maxy], [0, -1, 0, -b.miny + 0.3]], p = [], d = V3();
  for (let i = 0; i < g.v.length; i += 3) { d.set(g.v[i], g.v[i + 1], g.v[i + 2]); let t = 9; for (const q of pl) { const e = q[0] * d.x + q[1] * d.y + q[2] * d.z; if (e > 1e-6) t = Math.min(t, (q[3] - q[0] * c.x - q[1] * c.y - q[2] * c.z) / e); } const x = c.x + d.x * t, y = c.y + d.y * t, z = c.z + d.z * t, a = astNoise(x * 1.3 + 5, y * 1.3, z * 1.3), f = astNoise(x * 3.1, y * 3.1 + 2, z * 3.1); t -= 0.01 + 0.12 * a * a + 0.07 * f * f; p.push(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(g.ix); q.computeVertexNormals(); return q.toNonIndexed();
}
function astProps() {
  const m = modelMat(), S = m.steel, D = m.dark, G = astMats(), I = new THREE.Matrix4(), rocks = [], cv = [], cc = [], carts = [], tanks = [], K = new PartKit(), glow = [];
  const lamp = (x, y, z, c, s, reach = 9) => glow.push([x, y, z, c, s, reach]);
  for (const b of BLOCKS) { const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, south = cz > 0.01 || (Math.abs(cz) <= 0.01 && cx > 0), z = astZone(b.cx, b.cy), r = seeded(1 + Math.floor(astRnd(b.cx, b.cy, 50) * 1e6)), col = z === 'cavern' ? (astRnd(b.cx, b.cy, 6) < 0.6 ? cv : cc) : south ? cc : cv, C = col === cv ? NEON.violet : NEON.cyan;
    if (b.kind === 'H' && !astRig(b.cx, b.cy)) continue;
    if (b.cover === 'boulder' || (b.cover === 'bench' && z === 'cavern')) { rocks.push([astBoulder(b), I]); }
    else if (b.cover === 'tank' && z === 'cavern') {   // seven crystals side by side; shots go through the gaps between their tips (Eliot, 2026-12-26: there was an invisible wall), people don't
      b.parts = [];
      for (let i = 0; i < 7; i++) { const a = i * Math.PI / 3 + 0.3, d = i ? 0.74 : 0, h = i ? 1.35 + 0.55 * r() : 1.93; const at = astAt(cx + Math.cos(a) * d, b.miny - 0.1, cz + Math.sin(a) * d, 0.46, h, 0.46, V3(Math.cos(a) * d * 0.04, 1, Math.sin(a) * d * 0.04).normalize(), r() * 6); col.push([astShard(i), at]); b.parts.push(astPlanes(astShard(i), at)); } lamp(cx, b.miny + 1.3, cz, C, 6, 14); }
    else if (b.cover === 'tank') tanks.push([cx, b.miny + 0.95, cz, 1, 1, 1, 0]);
    else if (b.cover === 'cart') carts.push(b);
    else if (b.cover === 'bench') podParts(K, K, { ...b, kind: 'c', cut: b.cut }, 'space');
  }
  if (rocks.length) astMerge(rocks, astRock('stone'), { mesh: { castShadow: false } });
  if (tanks.length) for (const [mat, g] of tankParts()) { const q = instanced(g, mat, tanks); q.castShadow = false; q.userData.model = 'base'; }
  // Ore carts: a tub between two end frames, four wheels, ore on top
  const ore = [], wheel = new THREE.CylinderGeometry(0.21, 0.21, 0.09, 18).toNonIndexed(), wheels = [], hub = [];
  for (const b of carts) { const w = b.maxx - b.minx, d = b.maxz - b.minz, y = b.miny; for (const [r, n, a, e] of [[[1, 0, 0], [0, 0, 1], w, d], [[-1, 0, 0], [0, 0, -1], w, d], [[0, 0, -1], [1, 0, 0], d, w], [[0, 0, 1], [-1, 0, 0], d, w]]) {
      const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2; K.at([cx - r[0] * a / 2 + n[0] * e / 2, y, cz - r[2] * a / 2 + n[2] * e / 2], r, n, 3, 2.5);
      K.box(MAT.cover, 0.05, a - 0.05, 0.42, 0.93, -0.12, -0.035).box(D, 0, a, 0.93, 1.05, -0.12, 0.02, 0.02).box(D, 0, a, 0.3, 0.42, -0.2, 0, 0.02).flat(m.gap, 0.1, a - 0.1, 0, 0.3, -0.3); K.put(D, [[0, 1.05, -0.12], [a, 1.05, -0.12], [a, 1.05, 0], [0, 1.05, 0]], [0, 1, 0]);
      for (let u = 0.12; u < a - 0.1; u += (a - 0.36) / Math.round(a / 0.6)) K.box(G.paint, u, u + 0.12, 0.435, 0.915, -0.06, 0.006, 0.015);
      if (a > 2) for (const u of [0.55, a - 0.55]) { const p = [K.o[0] + r[0] * u - n[0] * 0.06, y + 0.22, K.o[2] + r[2] * u - n[2] * 0.06]; wheels.push([wheel, astAt(...p, 1, 1, 1, V3(...n))]); hub.push([wheel, astAt(...p, 0.4, 1.35, 0.4, V3(...n))]); } }
    const cx = (b.minx + b.maxx) / 2, cz = (b.minz + b.maxz) / 2, A = new AstPatches(); A.add(astRock('stone'), 10, 14, (u, v) => { const X = cx + (v - 0.5) * (w - 0.2), Z = cz + (u - 0.5) * (d - 0.2), k = 1 - Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return [X, y + 0.86 + 0.18 * Math.min(1, k * 2) * (0.35 + 0.75 * astNoise(X * 4, 1, Z * 4)), Z]; }); A.done({ castShadow: false });
    const r = seeded(9 + b.cx); for (let i = 0; i < 6; i++) (b.cz > 0 || cz > 0 ? cc : cv).push([astShard(i), astAt(cx + (r() - 0.5) * 1.7, y + 0.82, cz + (r() - 0.5) * 0.9, 0.07, 0.23, 0.07, V3(r() - 0.5, 1.6, r() - 0.5).normalize())]); lamp(cx, y + 1.1, cz, cz > 0 ? NEON.cyan : NEON.violet, 0.5, 5); }
  if (wheels.length) { astMerge(wheels, D); astMerge(hub, S); }
  // Crystals in the hollows of the rock, and hanging from the cavern's roof
  for (const n of AST.niches) { const r = seeded(200 + Math.floor(astRnd(MAP.gx(n.x), MAP.gy(n.z), 9) * 1e5)), dir = V3(n.nx, 0.25, n.nz).normalize(); astCluster(n.v ? cv : cc, r, n.x - n.nx * 1.1, n.y - 0.3, n.z - n.nz * 1.1, dir, 1.15, 11, 0.85, 1.13); lamp(n.x + n.nx * 0.3, n.y, n.z + n.nz * 0.3, n.v ? NEON.violet : NEON.cyan, 2.6, 12); }
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { if (astZone(x, y) !== 'cavern' || MAP.at(x, y) === '#') continue; const R = MAP.T.roof[y * MAP.w + x], q = astRnd(x, y, 21); if (R < 6 || q > 0.3) continue; const p = MAP.toWorld(x, y), v = q < 0.19, r = seeded(300 + x * 40 + y), s = 1 + 0.9 * r(); astCluster(v ? cv : cc, r, p.x + (r() - 0.5), R + 0.55, p.z + (r() - 0.5), V3(0, -1, 0), s, 7, 0.6); lamp(p.x, R - 0.6, p.z, v ? NEON.violet : NEON.cyan, 3.4 * s, 15); }
  if (cv.length) astMerge(cv, G.cv); if (cc.length) astMerge(cc, G.cc);
  for (const [x, y, z, c, s, reach] of glow) emitLight(V3(x - 0.3, y, z), V3(x + 0.3, y, z), null, c, 0.3 * s, SHINE.strip, reach);
  for (const [mat, g] of K.geometries()) astAdd(g, mat);
}
// Everything built in pieces, joined: one mesh per material and 36 m square.
function astPack() {
  const sets = new Map(); for (const o of world.mapRoot.children) { if (!o.isMesh || o.isInstancedMesh || o.userData.model !== 'base' || o.position.lengthSq() || !o.geometry.attributes.uv || o.material.transparent) continue; const p = o.geometry.attributes.position, k = o.material.uuid + Math.floor(p.getX(0) / 36 + 0.5) + ',' + Math.floor(p.getZ(0) / 36 + 0.5) + o.castShadow + o.receiveShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); }
  for (const l of sets.values()) { if (l.length < 2) continue; let v = 0, n = 0; for (const o of l) { v += o.geometry.attributes.position.count; n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; } const P = new Float32Array(v * 3), N = new Float32Array(v * 3), U = new Float32Array(v * 2), I = new Uint32Array(n); v = n = 0;
    for (const o of l) { const g = o.geometry, c = g.attributes.position.count, ix = g.index?.array; P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); U.set(g.attributes.uv.array, v * 2); for (let i = 0, m = ix ? ix.length : c; i < m; i++) I[n++] = v + (ix ? ix[i] : i); v += c; world.mapRoot.remove(o); g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); const m = astAdd(g, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; }
}
function astNiches() {   // where crystals grow out of the walls: spread out, the same in both halves except where a hall is lined with steel
  const all = AST.niches = [], cand = []; astWalls(({ o, r, n, l, fx, fy }) => { const z = astZone(fx, fy), Z = o[2] + r[2] * l / 2, X = o[0] + r[0] * l / 2; if (l < 1.3 || !['tunnel', 'cavern', 'rim', 'pit'].includes(z)) return; if (MAP.T.sx[fy * MAP.w + fx] || MAP.T.sz[fy * MAP.w + fx]) return; const bx = Math.floor(MAP.gx(X - n[0] * 3.6)), by = Math.floor(MAP.gy(Z - n[2] * 3.6)), sx = Math.floor(MAP.gx(X - n[0] * 2)), sy = Math.floor(MAP.gy(Z - n[2] * 2)); if (MAP.at(bx, by) !== '#' || MAP.at(sx, sy) !== '#' || [2, -2].some(q => MAP.at(Math.floor(MAP.gx(X - n[0] * 1.2 + r[0] * q)), Math.floor(MAP.gy(Z - n[2] * 1.2 + r[2] * q))) !== '#')) return;   /* only in rock thick enough */
    const f = MAP.toWorld(fx, fy).y; cand.push({ x: X, y: f + 0.7 + 1.5 * astRnd(fx, fy, 31), z: Z, nx: n[0], nz: n[2], c: z === 'cavern', k: astRnd(fx, fy, 32), v: z === 'cavern' ? astRnd(fx, fy, 6) < 0.6 : Z < 0 }); });
  for (const q of cand.sort((a, b) => a.k - b.k || a.z - b.z)) if (all.every(p => Math.hypot(p.x - q.x, p.z - q.z) > (q.c && p.c ? 5 : 11))) all.push(q);
}

// ---- lamps: tubes on the tunnel walls and over the pit, hanging lamps in the halls
function astLamps() {
  const G = astMats(), m = modelMat(), K = new PartKit(), kept = [], cand = [], tube = { box: [], w: [] };
  astWalls(({ o, r, n, l, fx, fy }) => { if (l < 1.35) return; const z = astZone(fx, fy); if (['refinery', 'cavern'].includes(z) && MAP.T.roof[fy * MAP.w + fx] > 6) { if (z === 'cavern') return; } const X = o[0] + r[0] * l / 2, Z = o[2] + r[2] * l / 2, f = MAP.floorAt(X + n[0] * 0.3, Z + n[2] * 0.3); cand.push({ X, Z, r, n, f, k: astRnd(fx, fy, 41) + (Math.abs(n[0]) + Math.abs(n[2]) > 1.1 ? 0.3 : 0), z, sky: MAP.T.roof[fy * MAP.w + fx] > 1e3 }); });
  for (const q of cand.sort((a, b) => a.k - b.k)) { if (kept.some(p => Math.hypot(p.X - q.X, p.Z - q.Z) < (q.sky ? 7 : 5.6)) || AST.niches.some(p => Math.hypot(p.x - q.X, p.z - q.Z) < 2)) continue; kept.push(q);
    const c = astTint(q.X, q.Z), y = q.f + 3.05, w = 0.5; K.at([q.X, y, q.Z], q.r, q.n, 3, 5).box(m.dark, -w - 0.09, w + 0.09, -0.11, 0.11, -0.45, 0.005, 0.02).box(m.steel, -w - 0.09, -w, -0.09, 0.09, 0, 0.045, 0.01).box(m.steel, w, w + 0.09, -0.09, 0.09, 0, 0.045, 0.01).box(m.dark, -0.03, 0.03, -0.09, 0.09, 0, 0.045, 0.01); K.box(c === NEON.red ? G.pink : G.cyan, -w, w, -0.045, 0.045, 0, 0.032, 0.012);
    const P = V3(q.X, y, q.Z), t = V3(...q.r).multiplyScalar(w), o = V3(...q.n).multiplyScalar(0.05); emitLight(P.clone().sub(t).add(o), P.clone().add(t).add(o), V3(...q.n), c, 0.34, SHINE.strip * 3.5, 16); }
  // Hanging lamps: a wide shade on a rod, over the middle of the halls and, small and flush, in the vaults
  const shades = [], discs = [], rods = []; for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) { const R = MAP.T.roof[y * MAP.w + x], z = astZone(x, y), s = y > 18, X = s ? 35 - x : x, Y = s ? 37 - y : y; if (MAP.at(x, y) === '#' || R > 1e3 || z === 'cavern') continue; if (R > 6 ? (X % 3 !== 1 || Y % 3 !== 0) : ((X + Y) % 4 !== 0 || X % 2 !== 0)) continue;
    const p = MAP.toWorld(x, y); if (R > 6) { const h = 6.15; shades.push([p.x, h + 0.16, p.z, 1, 1, 1]); discs.push([p.x, h + 0.015, p.z, 1, 1, 1]); rods.push([p.x, (h + 0.3 + R + 0.5) / 2, p.z, 0.05, R + 0.2 - h, 0.05]); emitLight(V3(p.x - 0.4, h, p.z), V3(p.x + 0.4, h, p.z), V3(0, -1, 0), new THREE.Color(1, 0.88, 0.76), 1.1, SHINE.lamp, 18); }
    else { K.at([p.x, R, p.z], [1, 0, 0], [0, 0, 1], 3, 3); const b = [[p.x, R + 0.06, p.z, 1.1, 0.2, 0.34]]; tube.box.push(...b); tube.w.push([p.x, R - 0.045, p.z, 0.96, 0.02, 0.2]); emitLight(V3(p.x - 0.5, R - 0.06, p.z), V3(p.x + 0.5, R - 0.06, p.z), V3(0, -1, 0), new THREE.Color(1, 0.88, 0.76), 0.6, SHINE.lamp, 13); } }
  const put = (g, mat, l) => { if (!l?.length) return; const q = instanced(g, mat, l, false); q.receiveShadow = false; q.userData.model = 'base'; };
  put(new THREE.LatheGeometry([[0.08, 0.3], [0.1, 0.16], [0.3, 0.06], [0.56, -0.15], [0.58, -0.17], [0.55, -0.17], [0.28, 0.02], [0, 0.04]].map(q => new THREE.Vector2(...q)), 24), G.paint, shades); put(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24), G.white, discs); put(unitBox, m.dark, rods); put(unitBox, m.dark, tube.box); put(unitBox, G.white, tube.w);
  for (const [mat, g] of K.geometries()) astAdd(g, mat);
}

// ---- the drill rig's derrick, the ore gallery over the pit, rails, conveyors and the pads' markings
const astBox = () => astBox.g ||= new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
function astBar(list, a, b, w, h = w) { const A = V3(...a), d = V3(...b).sub(A), l = d.length(); list.push([astBox(), astAt(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2, w, l, h, d.normalize())]); }
const astMarks = {};   // the pads' numbers, painted once
function astMachines() {
  const m = modelMat(), G = astMats(), st = [], dk = [], pt = [], wh = [], pk = [], cy = [], belt = [], y0 = 6.5, y1 = 25, at = t => lerp(2.1, 0.62, t), Y = t => lerp(y0, y1, t);
  const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], N = 7; for (const [a, b] of C) astBar(pt, [a * at(0), y0, b * at(0)], [a * at(1), y1, b * at(1)], 0.26);
  for (let k = 0; k <= N; k++) { const t = k / N, u = (k + 1) / N; C.forEach(([a, b], i) => { const [c, d] = C[(i + 1) % 4], q = at(t); astBar(st, [a * q, Y(t), b * q], [c * q, Y(t), d * q], 0.12); if (k === N) return; const v = at(u); astBar(st, [a * q, Y(t), b * q], [c * v, Y(u), d * v], 0.08); astBar(st, [c * q, Y(t), d * q], [a * v, Y(u), b * v], 0.08); }); }
  dk.push([astBox(), astAt(0, y1 + 0.3, 0, 1.9, 0.6, 1.9)], [astBox(), astAt(0, 7.2, 0, 2.6, 1.4, 2.6)], [astBox(), astAt(1.7, 7, -1.7, 1.2, 1, 1.2)], [astBox(), astAt(-1.7, 7, 1.7, 1.2, 1, 1.2)]); pt.push([astBox(), astAt(0, 14, 0, 1.1, 1.7, 0.8)]);
  const pipe = new THREE.CylinderGeometry(0.2, 0.2, 1, 14).toNonIndexed(); st.push([pipe, astAt(0, 15.5, 0, 1, 18, 1)]); for (const x of [-0.3, 0.3]) st.push([pipe, astAt(x, 20, 0, 0.12, 10, 0.12)]);
  for (const [k, t] of [[0, 0.15], [1, 0.43], [0, 0.72]]) C.forEach(([a, b], i) => { if ((i + k) % 2) return; const q = at(t) + 0.12; wh.push([astBox(), astAt(a * q, Y(t), b * q, 0.24, 0.24, 0.24)]); });
  for (const s of [1, -1]) { const L = s > 0 ? cy : pk; for (const b of [1, -1]) { const q = at(0) + 0.15, v = at(1) + 0.15; astBar(L, [s * q, y0 + 0.3, b * q], [s * v, y1, b * v], 0.05); } }
  emitLight(V3(0.1, 7, 1), V3(0.1, 22, 1), V3(0, 0, 1), NEON.cyan, 0.2, SHINE.strip, 16); emitLight(V3(-0.1, 7, -1), V3(-0.1, 22, -1), V3(0, 0, -1), NEON.red, 0.2, SHINE.strip, 16);
  for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) emitLight(V3(x * 2.2, 8.4, z * 2.2), V3(x * 2.4, 8.4, z * 2.4), null, new THREE.Color(1, 0.88, 0.76), 0.6, SHINE.lamp, 18);
  // Ore galleries from the rig up to the rim, east and west: a lattice girder with a covered belt, high over the pit
  for (const s of [1, -1]) { const A = [s * 2.6, 6.9], B = [s * 27, 9.3], P = t => [lerp(A[0], B[0], t), lerp(A[1], B[1], t)], n = 12; for (const z of [-0.8, 0.8]) for (const h of [0, 1.5]) astBar(st, [A[0], A[1] + h, z], [B[0], B[1] + h, z], 0.12);
    astBar(belt, [A[0], A[1] + 0.35, 0], [B[0], B[1] + 0.35, 0], 0.12, 1.1); astBar(pt, [A[0], A[1] + 1.62, 0], [B[0], B[1] + 1.62, 0], 0.08, 1.9); for (let k = 0; k <= n; k++) { const [x, y] = P(k / n); for (const z of [-0.8, 0.8]) { astBar(st, [x, y, z], [x, y + 1.5, z], 0.08); if (k < n) { const [X, V] = P((k + 1) / n); astBar(st, [x, y + (k % 2) * 1.5, z], [X, V + ((k + 1) % 2) * 1.5, z], 0.06); } } astBar(st, [x, y, -0.8], [x, y, 0.8], 0.08); }
    const L = s > 0 ? cy : pk; for (const z of [-0.9, 0.9]) astBar(L, [A[0], A[1] - 0.09, z], [B[0], B[1] - 0.09, z], 0.05); emitLight(V3(A[0], A[1] - 0.1, 0), V3(B[0], B[1] - 0.1, 0), V3(0, -1, 0), s > 0 ? NEON.cyan : NEON.red, 0.2, SHINE.strip, 14); }
  // Conveyors hung from the roofs of the two halls
  for (const s of [1, -1]) { const x = s * 37.5, z0 = s * -13.5, z1 = s * 10.5, y = 5.35; for (const d of [-0.55, 0.55]) { astBar(st, [x + d, y, z0], [x + d, y, z1], 0.1, 0.22); astBar(st, [x + d, y + 0.35, z0], [x + d, y + 0.35, z1], 0.05); } astBar(belt, [x, y + 0.06, z0], [x, y + 0.06, z1], 1, 0.05);
    for (let k = 0; k <= 12; k++) { const z = lerp(z0, z1, k / 12); st.push([pipe, astAt(x, y - 0.04, z, 0.3, 1.05, 0.3, V3(1, 0, 0))]); if (k % 3 === 1) for (const d of [-0.62, 0.62]) astBar(dk, [x + d, y, z], [x + d, 7.6, z], 0.06); } }
  // Rails, in pieces that follow the ramps; nothing higher than 5 cm
  for (const [row, a, b] of [[17, 7.3, 15.9], [15, 26.3, 32.9], [18, 28.2, 32.9]]) for (const s of [1, -1]) { const X = v => (v - 18) * CELL * s, Z = (row - 18.5) * CELL * s, F = v => MAP.floorAt(X(v), Z); const cuts = [a]; for (let v = Math.ceil(a * 2) / 2; v < b; v += 0.5) if (v > a) cuts.push(v); cuts.push(b);
    for (let i = 0; i + 1 < cuts.length; i++) { const u = cuts[i], v = cuts[i + 1], f0 = F(u + 0.004), f1 = F(v - 0.004); if (Math.abs(f0 - f1) > 0.9) continue; for (const d of [-0.62, 0.62]) { astBar(cyRail, [X(u), f0 + 0.018, Z + d], [X(v), f1 + 0.018, Z + d], 0.06, 0.07); } }
    for (let v = a + 0.05; v < b; v += 0.22) { const e = 0.02, h0 = F(v - e), h1 = F(v + e); astBar(dk, [X(v - 0.035), h0 + 0.002, Z], [X(v + 0.035), h1 + 0.002, Z], 0.03, 1.7); } }
  for (const [l, mat] of [[st, m.steel], [dk, m.dark], [pt, G.paint], [wh, G.white], [pk, G.pink], [cy, G.cyan], [belt, G.belt], [cyRail, G.rail]]) if (l.length) astMerge(l, mat, { whole: l === wh || l === pk || l === cy }); cyRail.length = 0;
  // Landing pads: a painted ring with the pad's number, small lights in the deck
  const mark = n => astMarks[n] ||= canvasTex(512, (g, s) => { g.clearRect(0, 0, s, s); g.strokeStyle = 'rgba(214,204,232,.42)'; g.lineWidth = 12; g.beginPath(); g.arc(s / 2, s / 2, 236, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(s / 2, s / 2, 212, 0, 7); g.stroke(); g.setLineDash([22, 14]); g.lineWidth = 10; g.beginPath(); g.moveTo(s / 2, 60); g.lineTo(s / 2, 130); g.moveTo(s / 2, s - 60); g.lineTo(s / 2, s - 130); g.moveTo(60, s / 2); g.lineTo(130, s / 2); g.moveTo(s - 60, s / 2); g.lineTo(s - 130, s / 2); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(214,204,232,.42)'; g.font = '700 150px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, s / 2, s / 2 + 8);
    g.globalCompositeOperation = 'destination-out'; const r = seeded(8); for (let i = 0; i < 900; i++) { g.globalAlpha = r() * 0.5; g.fillRect(r() * s, r() * s, 2 + r() * 12, 1 + r() * 3); } });
  for (const s of [1, -1]) { const x = 31.5 * s, z = -40.5 * s, q = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), giLit(new THREE.MeshStandardMaterial({ map: mark(s > 0 ? '02' : '01'), transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))); q.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI : 0); q.position.set(x, 0.012, z); q.receiveShadow = true; q.userData.model = 'base'; mapAdd(q);
    const c = s > 0 ? NEON.red : NEON.cyan, l = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8 + 0.2; return [x + Math.cos(a) * 5.6, 0.008, z + Math.sin(a) * 5.6, 0.16, 0.024, 0.16, -a]; }).filter(q => MAP.walkable(...MAP.cellOf({ x: q[0], z: q[2] }))); const k = instanced(unitBox, s > 0 ? G.pink : G.cyan, l, false); k.userData.model = 'base'; for (const q of l) if (Math.abs(q[0]) > 0) emitLight(V3(q[0] - 0.1, 0.05, q[2]), V3(q[0] + 0.1, 0.05, q[2]), V3(0, 1, 0), c, 0.12, SHINE.strip, 4); }
}
const cyRail = [];
function astSigns() {
  for (const s of [1, -1]) { const t = s > 0 ? 1 : 0, w = 4.6, h = 1.45, g = teamSign(TEAM_NAME[t], t ? 'LANDING PAD 02' : 'LANDING PAD 01', TEAM_CSS[t], w, h, 0); g.position.set(24 * s, 6.1, -33.12 * s); g.rotation.y = s > 0 ? Math.PI : 0; mapAdd(g); emitLight(V3(24 * s - w / 2, 6.1, -33.2 * s), V3(24 * s + w / 2, 6.1, -33.2 * s), V3(0, 0, -s), t ? NEON.red : NEON.cyan, h, SHINE.banner, 16); }
}

// ---- outside: the asteroid's own ground, boulders and outposts on it, Zenith and its warship close by
function astOutside(F) {
  astTerrain(F); const r = seeded(17), at = [], g = new THREE.IcosahedronGeometry(1, PHONE ? 2 : 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.62 + 0.55 * astNoise(x * 1.7 + 9, y * 1.7 + 9, z * 1.7 + 9) + 0.14 * astNoise(x * 5 + 9, y * 5 + 9, z * 5 + 9); P.setXYZ(i, x * k, y * k * 0.8, z * k); } g.computeVertexNormals();
  for (let i = 0; i < (PHONE ? 60 : 150); i++) { const a = r() * 6.283, d = 62 + 190 * r() ** 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.4 + 3 * r() ** 4; if (Math.abs(x) < 58 && Math.abs(z) < 61) continue; at.push([x, astGround(x, z, F) + s * 0.15, z, s, s * (0.7 + 0.5 * r()), s, r() * 6]); }
  const b = instanced(g, astRock('far'), at, false); b.userData.model = 'base';
  // Outposts of the mine: domes, masts and lamps out on the surface
  const dome = [], base = [], mast = [], warm = [], tips = [], m = modelMat(); for (const [x, z, s] of [[112, -40, 1], [-112, 40, 1], [96, -104, 1.4], [-96, 104, 1.4], [40, -130, 1.1], [-40, 130, 1.1]]) {
    const y = astGround(x, z, F), k = Math.atan2(-x, -z); for (const [dx, dz, w] of [[0, 0, 5], [8, 3, 3.2], [-7, 4, 3.6]]) { const X = x + dx * s, Z = z + dz * s, Y = Math.max(y, astGround(X, Z, F)); base.push([X, Y + 0.4 * s, Z, w * s * 1.06, 2.4 * s, w * s * 1.06]); dome.push([X, Y + 1.5 * s, Z, w * s, w * s * 0.7, w * s]); warm.push([X, Y + 1.15 * s, Z, w * s * 1.075, 0.22 * s, w * s * 1.075]); }
    mast.push([x + 5 * s, y + 7 * s, z - 6 * s, 0.35 * s, 16 * s, 0.35 * s]); tips.push([x + 5 * s, y + 15 * s, z - 6 * s, 0.8 * s, 0.35 * s, 0.8 * s, k]); }
  const put = (g, mat, l) => { const q = instanced(g, mat, l, false); q.userData.model = 'base'; return q; }; put(new THREE.SphereGeometry(1, 22, 10, 0, 6.2832, 0, 1.5708), roofWhite(), dome); put(new THREE.CylinderGeometry(1, 1.06, 1, 22), m.steel, base); put(new THREE.CylinderGeometry(1, 1, 1, 22, 1, true), neonMat(new THREE.Color(1, 0.72, 0.42), 1.6), warm); put(unitBox, m.dark, mast); put(unitBox, astMats().white, tips);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(98, 48, 32), layer(new THREE.MeshStandardMaterial({ map: astMoonTex(), roughness: 1, metalness: 0, fog: false, envMapIntensity: 0 }), 6)); moon.position.set(1150, 640, 1300); mapAdd(moon);   // a shell with craters round the plain moon all maps in space share
  // Zenith, north-east over the pads' edge, with a warship at anchor
  const v = zenithVista(); v.position.set(120, 38, -330); v.rotation.set(0.42, 0.5, 0.06); v.scale.setScalar(1.15); v.updateMatrixWorld(true);
  const ship = (x, y, z, yaw, s) => { const q = new THREE.Group(); for (const c of space.ship.children) if (!c.material.transparent) q.add(new THREE.Mesh(c.geometry, c.material).copy(c)); q.position.set(x, y, z); q.rotation.y = yaw; q.scale.setScalar(s); mapAdd(q); }; ship(-20, 105, -420, 1.15, 0.75);
}
function astMoonTex() {
  return astMoonTex.t ||= (() => {
    const w = 384, h = 192, d = new Uint8Array(w * h * 4), r = seeded(41), C = Array.from({ length: 70 }, () => { const y = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a), 0.04 + 0.2 * r() ** 4]; });
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) { const t = (j + 0.5) / h * Math.PI - Math.PI / 2, a = k / w * 6.2832, x = Math.cos(t) * Math.cos(a), y = Math.sin(t), z = Math.cos(t) * Math.sin(a);
      const sea = astNoise(x * 1.6 + 9, y * 1.6 + 9, z * 1.6 + 9), fine = astNoise(x * 7 + 20, y * 7 + 20, z * 7 + 20); let v = 0.44 - 0.2 * astEase(clamp((sea - 0.42) * 5, 0, 1)) + 0.14 * (fine - 0.5);
      for (const c of C) { const e = Math.hypot(x - c[0], y - c[1], z - c[2]) / c[3]; if (e < 1.35) v += e < 0.85 ? -0.09 : 0.1 * (1 - Math.abs(e - 1) / 0.35); }
      v = clamp(v, 0.08, 0.7) * 255; d[i] = v * 0.98; d[i + 1] = v * 0.94; d[i + 2] = v * 1.06; d[i + 3] = 255; }
    const t = new THREE.DataTexture(d, w, h); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
}
// Seen from Zenith: the asteroid far off, with the lamps of the mine on it. Uses no shared random numbers, so nothing else on Zenith moves.
function farAsteroid() {
  const was = Math.random; Math.random = seeded(5); try {
    const G = new THREE.Group(), q = new THREE.IcosahedronGeometry(1, 24), P = q.attributes.position, d = V3(), r = seeded(23), pits = Array.from({ length: 26 }, () => [V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.08 + 0.3 * r() * r()]);
    const at = v => { let k = 0.7 + 0.42 * astNoise(v.x * 1.3 + 9, v.y * 1.3 + 9, v.z * 1.3 + 9) + 0.13 * astNoise(v.x * 4 + 9, v.y * 4 + 9, v.z * 4 + 9) + 0.05 * astNoise(v.x * 11 + 19, v.y * 11 + 19, v.z * 11 + 19); for (const [c, w] of pits) { const e = v.distanceTo(c) / w; if (e < 1.4) k += w * 0.22 * (e < 1 ? e * e - 0.75 : 0.25 * (1.4 - e) / 0.4); } return V3(v.x * k * 1.25, v.y * k * 0.85, v.z * k); };
    for (let i = 0; i < P.count; i++) { const p = at(d.fromBufferAttribute(P, i).normalize()); P.setXYZ(i, p.x, p.y, p.z); } const g = mergeSame(q); g.computeVertexNormals();
    G.add(new THREE.Mesh(g, astRock('far')));
    const lamps = [[], [], []]; for (let i = 0; i < 46; i++) { const a = i < 34 ? V3(0.62 + (r() - 0.5) * 0.34, 0.45 + (r() - 0.5) * 0.3, -0.62 + (r() - 0.5) * 0.5) : V3(r() - 0.2, r() - 0.4, -r()); const p = at(a.normalize()).multiplyScalar(1.004); lamps[i % 5 === 0 ? 1 : i % 7 === 0 ? 2 : 0].push(p); }
    [[1, 0.78, 0.5, 2.6], [1, 0.12, 0.35, 3], [0.1, 0.8, 1, 3]].forEach(([a, b, c, k], i) => { const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.0085), new THREE.MeshBasicMaterial({ color: new THREE.Color(a * k, b * k, c * k), fog: false }), lamps[i].length); lamps[i].forEach((p, j) => m.setMatrixAt(j, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z))); m.frustumCulled = false; G.add(m); });
    G.position.set(-430, 70, 520); G.scale.setScalar(74); return G;
  } finally { Math.random = was; }
}
function mergeSame(q) { const P = q.attributes.position, m = new Map(), v = [], ix = []; for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(4) + P.getY(i).toFixed(4) + P.getZ(i).toFixed(4); let j = m.get(k); if (j === undefined) { j = v.length / 3; m.set(k, j); v.push(P.getX(i), P.getY(i), P.getZ(i)); } ix.push(j); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g; }
THEMES.asteroid = {
  markDeep: 0.36,   // the rock is drawn up to 30 cm behind the solid block: bullet holes have to reach that far in
  models(K, X) {
    astNiches(); astSteelwork(K, X);
  },
  pod: () => true,   // boulders, crystals, carts and tanks: astProps
  signs() {},
  * scenery() { astStrip(); astShade(); const F = astField(); yield; const skin = rockSkin(F); for (const g of skin) astAdd(g, astRock('wall')); yield; astFloors(); yield; astProps(); yield; astLamps(); astMachines(); astPack(); yield; astSigns(); astOutside(F); },
  update() { if (!space.root || !MAP_DEF.space) return; for (const s of space.shuttles) s.g.visible = false; space.wreck.count = 0; },   // their loops would cut through the ground
  // Tunnels: close, dark walls that swallow the top. Outside there is only rock underfoot: next to nothing comes back.
  room: { level: 0.7, slap: 0.5, slapHz: 1700,
    tight: { len: 0.7, low: 0.62, high: 0.16, pre: 0.003, seed: 61, early: [[0.006, 1.3], [0.011, 1.1], [0.018, 0.9], [0.029, 0.7], [0.044, 0.45]] },
    wide: { len: 0.9, low: 0.7, high: 0.18, pre: 0.03, seed: 67, early: [[0.05, 0.7], [0.11, 0.4], [0.2, 0.22]] } },
};

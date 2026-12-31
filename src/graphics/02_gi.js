// =====================================================================  light that travels: neon, lamps, sky, and what bounces off the walls
// (loads before 02_render.js). When a map is built, the graphics chip follows rays through the map grid, the way light really
// spreads, and keeps the result. Nothing of it is worked out again per frame: a pixel just looks up its light.
//   tGI0-2   a 3D grid of points 0.75 m apart: how much light arrives there (x) and from which side (yzw), one texture each
//            for red, green and blue. Lights walls, crates, soldiers, your gun and the haze.
//   tFloorL  the floor's light in finer detail, seen from above.
// Anything that glows adds itself with `emitLight` while the map is built; the sun and sky come from the map's LOOKS entry.
const GI_S = 0.75, GI_F = 8;   // metres between points; floor texels per metre
const GI = {
  emit: [], ms: 0,
  u: { tGI0: { value: null }, tGI1: { value: null }, tGI2: { value: null }, uGIs: { value: V3(1, 1, 1) }, tFloorL: { value: null }, uFloorS: { value: new THREE.Vector2(1, 1) },
    uGIp0: { value: new THREE.Vector4(1, 0, 0, 0) }, uGIp1: { value: new THREE.Vector4(1, 0, 0, 0) }, uGIp2: { value: new THREE.Vector4(1, 0, 0, 0) },   // the light where the map's reflections were captured
    uGIy: { value: 0 }, uGIt: { value: 0 }, tFlr: { value: null },   // maps with height: lowest floor, 1, and per cell its floor (height in the middle, slopes) and roof
    uGIm: { value: new THREE.Matrix4() } },   // from the space a thing is drawn in to the world (only your gun needs one)
};
// A glowing line from a to b, `width` metres wide. n: the way it faces (none = all round). k: how strongly it lights things.
// near: only lights what's right next to it (lines in the floor).
function emitLight(a, b, n, color, width, k, reach = 14, near = false) { GI.emit.push({ a, b, n: n || V3(), c: color.clone().multiplyScalar(width * k), reach, near }); }

// The dusk sky over the city, without its clouds and stars. Also what lights the maps under it.
const SKY_GLSL = `
  vec3 skyBase(vec3 d, vec3 sun) {
    float h = d.y, up = max(h, 0.0), sd = max(dot(d, sun), 0.0), side = dot(normalize(d.xz + vec2(1e-5)), normalize(sun.xz)) * 0.5 + 0.5; side *= side;
    vec3 hor = mix(vec3(0.42, 0.13, 0.44), vec3(1.15, 0.36, 0.32), side), mid = mix(vec3(0.13, 0.045, 0.30), vec3(0.27, 0.07, 0.36), side), zen = vec3(0.018, 0.011, 0.058);
    vec3 c = mix(mix(hor, mid, smoothstep(0.0, 0.24, up)), zen, smoothstep(0.17, 0.78, up));
    c += vec3(1.5, 0.55, 0.32) * pow(sd, 12.0) * 0.55;
    return mix(c, vec3(0.05, 0.02, 0.09), smoothstep(0.03, -0.22, h));
  }`;
// Reading the light back. giShade: light arriving at a surface facing n, from the amount and main direction stored per colour.
const GI_GLSL = `
  uniform highp sampler3D tGI0, tGI1, tGI2; uniform vec3 uGIs; uniform float uGIy, uGIt;
  void giAt(vec3 p, out vec4 r, out vec4 g, out vec4 b) {
    vec3 q = vec3(p.xz * uGIs.xy + 0.5, (p.y - uGIy) * uGIs.z);
    if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) q = vec3(clamp(q.xy, 0.0, 1.0), 1.0);   // off the map: open sky
    r = textureLod(tGI0, q, 0.0); g = textureLod(tGI1, q, 0.0); b = textureLod(tGI2, q, 0.0);
  }
  vec3 giShade(vec4 r, vec4 g, vec4 b, vec3 n) {
    vec3 R0 = max(vec3(r.x, g.x, b.x), vec3(1e-4)), L = vec3(length(r.yzw), length(g.yzw), length(b.yzw)) + 1e-5;
    vec3 k = min(L / R0, vec3(1.0)), q = clamp(0.5 + 0.5 * vec3(dot(r.yzw, n), dot(g.yzw, n), dot(b.yzw, n)) / L, 0.0, 1.0), p = 1.0 + 2.0 * k, a = (1.0 - k) / (1.0 + k);
    return R0 * (a + (1.0 - a) * (p + 1.0) * pow(q, p));
  }`;
// Following a ray through the map: from cell to cell, testing the one box a cell can hold, the floor and the ceiling.
const GI_TRACE = `
  precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
  uniform sampler2D tMap, tFlr; uniform vec3 uDim; uniform float uTop, uTerr;   // tFlr, uTerr: maps with height or their own roofs; uTop: above this nothing stands   // tMap per cell: half its box's width and depth, height, kind; uDim: cells across and deep, ceiling (0 = none)
  struct Hit { float t; int kind; vec3 n; };    // kind: 0 nothing (sky), 1-5 wall, tower, platform, tall crate, low crate, 9 floor, 10 ceiling, 11 the void
  vec4 flr(ivec2 c) { return texelFetch(tFlr, c, 0); }
  float planeY(vec4 f, ivec2 c, vec2 xz) { vec2 v = xz - (vec2(c) + 0.5 - uDim.xy * 0.5) * 3.0; return f.x + f.y * v.x + f.z * v.y; }
  float floorY(vec2 xz) { if (uTerr < 0.5) return 0.0; ivec2 c = ivec2(floor(xz / 3.0 + uDim.xy * 0.5)); if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y)) return 0.0; return planeY(flr(c), c, xz); }
  Hit trace(vec3 o, vec3 d, float far) {
    vec3 sg = vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0), id = sg / (abs(d) + 1e-6);
    vec2 g = o.xz / 3.0 + uDim.xy * 0.5, dt = abs(id.xz) * 3.0; ivec2 c = ivec2(floor(g)), s = ivec2(sg.xz); bool lastX = false; float R0 = 1e4;
    vec2 side = vec2(s.x > 0 ? 1.0 - fract(g.x) : fract(g.x), s.y > 0 ? 1.0 - fract(g.y) : fract(g.y)) * dt;
    float tf = uTerr < 0.5 && d.y < 0.0 ? -o.y * id.y : 1e9, tc = uDim.z > 0.0 && d.y > 0.0 ? (uDim.z - o.y) * id.y : 1e9, at = 0.0;
    for (int i = 0; i < 80; i++) {
      if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y) || at > far || (d.y >= 0.0 && o.y + d.y * at > uTop)) break;
      vec4 m = texelFetch(tMap, c, 0); float end = min(side.x, side.y);
      if (uTerr > 0.5) {   // this cell's own floor, ledge and roof
        vec4 f = flr(c); float e = min(end, far), ya = o.y + d.y * at, yb = o.y + d.y * e, ga = ya - planeY(f, c, o.xz + d.xz * at), gb = yb - planeY(f, c, o.xz + d.xz * e); vec3 sideN = lastX ? vec3(-sg.x, 0.0, 0.0) : vec3(0.0, 0.0, -sg.z);
        if (i > 0 && ga < -1e-3) return Hit(at, 9, sideN);
        tf = gb < 0.0 && ga > -0.05 ? at + (e - at) * max(ga, 0.0) / (max(ga, 0.0) - gb) : 1e9; tc = 1e9;
        if (f.w < 1e3) {
          if (i > 0 && ya > f.w && (ya < f.w + 0.6 || R0 < 1e3)) return Hit(at, 10, sideN);
          if (ya <= f.w && yb > f.w) tc = (f.w - o.y) / d.y; else if (ya >= f.w + 0.6 && yb < f.w + 0.6) { float t = (f.w + 0.6 - o.y) / d.y; return Hit(t, 10, vec3(0.0, 1.0, 0.0)); }
        }
        R0 = f.w;
      }
      if (m.a > 0.5 && m.a < 5.5) {
        vec2 k = (vec2(c) + 0.5 - uDim.xy * 0.5) * 3.0; vec3 a = (vec3(k.x - m.r, uTerr > 0.5 ? flr(c).x - 0.5 : -9.0, k.y - m.g) - o) * id, b = (vec3(k.x + m.r, m.b, k.y + m.g) - o) * id, lo = min(a, b), hi = max(a, b);
        float t0 = max(lo.x, max(lo.y, lo.z)), t1 = min(hi.x, min(hi.y, hi.z));
        if (t1 > t0 && t0 > 0.0 && t0 < far && t0 < tf) return Hit(t0, int(m.a + 0.5), t0 == lo.y ? vec3(0.0, 1.0, 0.0) : t0 == lo.x ? vec3(-sg.x, 0.0, 0.0) : vec3(0.0, 0.0, -sg.z));
      }
      if (tf < end) { if (tf >= far) break; return Hit(tf, m.a < 7.5 ? 9 : 11, vec3(0.0, 1.0, 0.0)); }
      if (tc < end) { if (tc >= far) break; return Hit(tc, 10, vec3(0.0, -1.0, 0.0)); }
      at = end; lastX = side.x < side.y; if (side.x < side.y) { side.x += dt.x; c.x += s.x; } else { side.y += dt.y; c.y += s.y; }
    }
    return Hit(far, 0, vec3(0.0));
  }
  bool clearTo(vec3 p, vec3 q) { vec3 v = q - p; float l = length(v); return trace(p, v / l, l - 0.05).kind == 0; }
  vec4 cellAt(vec2 xz, out vec2 mid) { ivec2 c = ivec2(floor(xz / 3.0 + uDim.xy * 0.5)); mid = (vec2(c) + 0.5 - uDim.xy * 0.5) * 3.0; if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y)) return vec4(0.0, 0.0, 0.0, 8.0); return texelFetch(tMap, c, 0); }
  // In the roof itself, or close above it: takes its light from below, so the sky doesn't leak through.
  bool inRoof(vec3 p) { if (uTerr < 0.5) return false; ivec2 c = ivec2(floor(p.xz / 3.0 + uDim.xy * 0.5)); if (c.x < 0 || c.y < 0 || c.x >= int(uDim.x) || c.y >= int(uDim.y)) return false; float R = flr(c).w; return p.y > R && p.y < R + 1.5; }
  bool inside(vec3 p) { vec2 k; vec4 m = cellAt(p.xz, k); if (uTerr > 0.5 && ((m.a < 7.5 && p.y < floorY(p.xz) - 0.01) || inRoof(p))) return true; return m.a > 0.5 && m.a < 5.5 && p.y < m.b && abs(p.x - k.x) < m.r && abs(p.z - k.y) < m.g; }`;
// What a ray brings back: sky, or the light leaving whatever it hit (sun, plus what was already worked out for that spot).
const GI_LOOK = `
  uniform vec3 uSunD, uSunC, uSkySun, uVoid, uFill; uniform float uSkyK; uniform vec4 uPlanet; uniform vec3 uPlanetC; uniform vec3 uAlb[12];
  vec3 skyL(vec3 d) { return uPlanet.w > 0.0 ? mix(uFill, uPlanetC, smoothstep(uPlanet.w - 0.02, uPlanet.w + 0.02, dot(d, uPlanet.xyz))) : skyBase(d, uSkySun) * uSkyK + uFill; }
  vec3 look(vec3 o, vec3 d) {
    Hit h = trace(o, d, 1e3); if (h.kind == 0) return skyL(d); if (h.kind == 11) return uVoid;
    vec3 q = o + d * h.t; vec4 r, g, b; giAt(q + h.n * 0.375, r, g, b); vec3 E = giShade(r, g, b, h.n); float c = dot(h.n, uSunD);
    if (c > 0.0 && uSunC.r > 0.0 && trace(q + h.n * 0.02, uSunD, 1e3).kind == 0) E += uSunC * c;
    return uAlb[h.kind] * E * 0.31831;
  }`;
const GI_VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const GI_POS = `uniform ivec3 uN; uniform float uY0; const float S = ${GI_S.toFixed(2)};
  vec3 pointAt(ivec3 c) { return vec3((float(c.x) + 0.5) * S - uDim.x * 1.5, (float(c.z) + 0.5) * S + uY0, (float(c.y) + 0.5) * S - uDim.y * 1.5); }`;   // c: x, z, layer
const giMat = (uniforms, vertexShader, fragmentShader, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, ...o });
const GI_ADD = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
function giMats() {
  if (GI.m) return GI.m;
  const U = GI.b = { tFlr: GI.u.tFlr, uTerr: GI.u.uGIt, uY0: GI.u.uGIy, uGIy: GI.u.uGIy, uGIt: GI.u.uGIt, uTop: { value: 9.1 }, tMap: { value: null }, uDim: { value: V3() }, uN: { value: V3() }, uLayer: { value: 0 }, uRays: { value: 64 }, uTurn: { value: 0 }, uF: { value: new THREE.Vector3() }, uWhich: { value: 0 }, uNear: { value: 0 },
    tD0: { value: null }, tD1: { value: null }, tD2: { value: null }, tA: { value: null }, tB: { value: null }, tC: { value: null },
    uSunD: { value: V3() }, uSunC: { value: new THREE.Color() }, uSkySun: { value: V3() }, uSkyK: { value: 1 }, uVoid: { value: new THREE.Color() }, uFill: { value: new THREE.Color() }, uPlanet: { value: new THREE.Vector4() }, uPlanetC: { value: new THREE.Color() },
    uAlb: { value: Array.from({ length: 12 }, () => new THREE.Color()) }, tGI0: GI.u.tGI0, tGI1: GI.u.tGI1, tGI2: GI.u.tGI2, uGIs: GI.u.uGIs };
  // Glowing lines are added one by one, each only to the points within its reach, with a check for what stands in between.
  const lineV = `in vec3 iA, iB, iN; in vec4 iC; flat out vec3 A, B, N; flat out vec4 C; uniform vec3 uDim, uF; uniform ivec3 uN; uniform int uLayer;
    void main() { A = iA; B = iB; N = iN; C = iC; vec2 o = uDim.xy * 1.5, lo = min(iA.xz, iB.xz) - iC.a + o, hi = max(iA.xz, iB.xz) + iC.a + o, p = clamp(mix(lo, hi, position.xy * 0.5 + 0.5), vec2(0.0), uDim.xy * 3.0);
      vec2 q = p / (uDim.xy * 3.0); if (uLayer >= 0) q.y = (q.y + float(uLayer)) / float(uN.z); gl_Position = vec4(q * 2.0 - 1.0, 0.0, 1.0); }`;
  const line = `flat in vec3 A, B, N; flat in vec4 C;
    float lineI(vec3 p, vec3 q, out vec3 w) { vec3 v = q - p; float r2 = dot(v, v), r = sqrt(r2), f = r / C.a; w = v / r; f *= f; f *= f; float c = dot(N, N) < 0.1 ? 1.0 : max((dot(N, -w) + 0.18) / 1.18, 0.0); return f >= 1.0 ? 0.0 : c / (r2 + 0.03) * (1.0 - f) * (1.0 - f); }`;
  GI.m = {
    lines: giMat(U, lineV, `${GI_TRACE} ${GI_POS} ${line} layout(location = 0) out vec4 oR; layout(location = 1) out vec4 oG; layout(location = 2) out vec4 oB;
      void main() { ivec2 f = ivec2(gl_FragCoord.xy); int l = f.y / uN.y; vec3 p = pointAt(ivec3(f.x, f.y - l * uN.y, l)), w; vec4 s = vec4(0.0); if (inside(p)) discard; float len = max(distance(A, B), 0.3);
        for (int i = 0; i < 3; i++) { vec3 q = mix(A, B, (float(i) + 0.5) / 3.0) + N * 0.07; float I = lineI(p, q, w) * len / 3.0; if (I > 1e-4 && clearTo(p, q)) s += I * vec4(1.0, w); }
        s *= 0.25; oR = s * C.r; oG = s * C.g; oB = s * C.b; }`, GI_ADD),
    rays: giMat(U, GI_VERT, `${GI_TRACE} ${GI_POS} ${SKY_GLSL} ${GI_GLSL} ${GI_LOOK} layout(location = 0) out vec4 oR; layout(location = 1) out vec4 oG; layout(location = 2) out vec4 oB; uniform sampler2D tD0, tD1, tD2; uniform int uRays; uniform float uTurn;
      void main() { ivec2 f = ivec2(gl_FragCoord.xy); int l = f.y / uN.y; vec3 p = pointAt(ivec3(f.x, f.y - l * uN.y, l)); oR = texelFetch(tD0, f, 0); oG = texelFetch(tD1, f, 0); oB = texelFetch(tD2, f, 0); if (inside(p)) return;
        vec3 a = vec3(0.0), x = a, y = a, z = a; float n = float(uRays);
        for (int i = 0; i < uRays; i++) { float h = 1.0 - (2.0 * float(i) + 1.0) / n, s = sqrt(1.0 - h * h), t = float(i) * 2.3999632 + uTurn; vec3 d = vec3(cos(t) * s, h, sin(t) * s), L = min(look(p, d), vec3(12.0)); a += L; x += L * d.x; y += L * d.y; z += L * d.z; }
        float k = 3.14159 / n; oR += k * vec4(a.r, x.r, y.r, z.r); oG += k * vec4(a.g, x.g, y.g, z.g); oB += k * vec4(a.b, x.b, y.b, z.b); }`),
    // Into the 3D textures, layer by layer. Points inside a wall take the light of their open neighbours, so walls don't go dark at their edges.
    store: giMat(U, GI_VERT, `${GI_TRACE} ${GI_POS} out vec4 o; uniform sampler2D tA; uniform int uLayer;
      vec4 at(ivec3 c, out float w) { w = 0.0; if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= uN.x || c.y >= uN.y || c.z >= uN.z || inside(pointAt(c))) return vec4(0.0); w = 1.0; return texelFetch(tA, ivec2(c.x, c.y + c.z * uN.y), 0); }
      void main() { ivec3 c = ivec3(ivec2(gl_FragCoord.xy), uLayer); float w; o = at(c, w); if (w > 0.0) return; float n = 0.0;
        for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (z > 0 && inRoof(pointAt(c))) continue; vec4 v = at(c + ivec3(x, y, z), w); w *= 1.0 / float(x * x + y * y + z * z + 1); o += v * w; n += w; } if (n > 0.0) o /= n; }`),
    // The floor from above: glowing lines, then sky and bounces, then both together.
    floorLines: giMat(U, lineV, `${GI_TRACE} ${line} out vec4 o; uniform vec3 uF; uniform int uNear;
      void main() { vec3 p = vec3(gl_FragCoord.x / uF.z - uDim.x * 1.5, 0.02, gl_FragCoord.y / uF.z - uDim.y * 1.5), w; p.y += floorY(p.xz); float len = max(distance(A, B), 0.3), s = 0.0;
        if (uNear > 0) {   // a line set in the floor: what it spreads over the few centimetres around it
          vec3 ab = B - A; float t = clamp(dot(p - A, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0), r = length(p.xz - (A + ab * t).xz), f = clamp(1.0 - r / C.a, 0.0, 1.0); o = vec4(C.rgb * f * f / (0.02 + r * r) * 0.10, 0.0); return; }
        if (inside(p + vec3(0.0, 0.1, 0.0))) discard;
        for (int i = 0; i < 4; i++) { vec3 q = mix(A, B, (float(i) + 0.5) / 4.0) + N * 0.07; float I = lineI(p, q, w) * max(w.y, 0.0) * len / 4.0; if (I > 1e-4 && clearTo(p, q)) s += I; }
        o = vec4(C.rgb * s, 0.0); }`, GI_ADD),
    floorRays: giMat(U, GI_VERT, `${GI_TRACE} ${SKY_GLSL} ${GI_GLSL} ${GI_LOOK} out vec4 o; uniform vec3 uF; uniform int uRays;
      void main() { vec3 p = vec3(gl_FragCoord.x / uF.z - uDim.x * 1.5, 0.03, gl_FragCoord.y / uF.z - uDim.y * 1.5); vec2 k; vec4 m = cellAt(p.xz, k); p.y += floorY(p.xz);
        if (m.a > 0.5 && m.a < 5.5) { vec2 v = p.xz - k, e = vec2(m.r, m.g) - abs(v); if (min(e.x, e.y) > 0.0) { if (min(e.x, e.y) > 0.8) { o = vec4(0.0); return; } if (e.x < e.y) p.x = k.x + sign(v.x) * (m.r + 0.05); else p.z = k.y + sign(v.y) * (m.g + 0.05); } }   // under a wall: the light just outside it
        vec3 s = vec3(0.0); float n = float(uRays); for (int i = 0; i < uRays; i++) { float u = (float(i) + 0.5) / n, r = sqrt(u), t = float(i) * 2.3999632; s += min(look(p, vec3(cos(t) * r, sqrt(1.0 - u), sin(t) * r)), vec3(12.0)); }
        o = vec4(s * 3.14159 / n, 1.0); }`),
    floorSum: giMat(U, GI_VERT, `precision highp float; out vec4 o; uniform sampler2D tA, tB, tC; uniform vec3 uF;
      void main() { vec2 q = gl_FragCoord.xy / uF.xy, e = 1.0 / vec2(textureSize(tB, 0)); vec3 s = vec3(0.0); float w = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 v = texture(tB, q + vec2(x, y) * e * 0.8); float k = v.a * (x == 0 && y == 0 ? 2.0 : 1.0); s += v.rgb * k; w += k; }
        o = vec4(texture(tA, q).rgb + s / max(w, 1e-3) + texture(tC, q).rgb, 1.0); }`),
  };
  return GI.m;
}
// L: the map's LOOKS entry; albedo: how much light each kind of surface gives back (linear colours by kind, see GI_TRACE).
// In small pieces: whoever runs it may let the screen draw at every `yield` (the loading screen does), or run straight through.
function* bakeGI(L, albedo, sunDir, skySun, probe) {
  const t0 = performance.now(), M = giMats(), U = GI.b, W = MAP.w, H = MAP.h, best = settings.quality === 'ultra' || settings.quality === 'high', NX = W * 4, NZ = H * 4, NY = MAP_DEF.indoor ? 7 : MAP.T ? Math.ceil((Math.max(9.75, MAP.T.top + 1, ...BLOCKS.map(b => b.maxy + 0.75)) - MAP.low) / GI_S) : 13, r = renderer;
  const KIND = { '#': [1.5, 1.5, 5, 1], H: [1.5, 1.5, 9, 2], P: [1.5, 1.5, 2.5, 3], m: [1.2, 1.2, 1.9, 4], c: [1.275, 0.825, 1.05, 5], L: [0, 0, 0, 6], W: [0, 0, 0, 7], '~': [0, 0, 0, 8] }, md = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) md.set(KIND[MAP.at(x, y)] || [0, 0, 0, 0], (y * W + x) * 4);
  const FT = MAP.T, fd = new Float32Array(W * H * 4); GI.u.uGIt.value = FT ? L.solid ? 2 : 1 : 0; GI.u.uGIy.value = MAP.low; U.uTop.value = 9.1;
  if (FT) { for (let i = 0; i < W * H; i++) fd.set([MAP.rows[(i / W) | 0][i % W] === '~' ? MAP.low - 4 : FT.b[i], FT.sx[i], FT.sz[i], Math.min(FT.roof[i], 1e4)], i * 4); for (const b of BLOCKS) { md[(b.cy * W + b.cx) * 4 + 2] = b.maxy; U.uTop.value = Math.max(U.uTop.value, b.maxy + 0.1, FT.top + 0.1); } }
  GI.u.tFlr.value?.dispose(); { const t = GI.u.tFlr.value = new THREE.DataTexture(fd, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; }
  for (const b of BLOCKS) if (b.barrier) md[(b.cy * W + b.cx) * 4 + 1] = (b.maxz - b.minz) / 2;
  for (const b of BLOCKS) if (b.slim) md[(b.cy * W + b.cx) * 4] = md[(b.cy * W + b.cx) * 4 + 1] = b.slim;   // set by a map's shape(): a block that loses so much that its new face lies deep inside the old box, where it would stay black
  U.tMap.value?.dispose(); const tm = U.tMap.value = new THREE.DataTexture(md, W, H, THREE.RGBAFormat, THREE.FloatType); tm.needsUpdate = true;
  U.uDim.value.set(W, H, MAP_DEF.indoor ? MAP.ceiling : 0); U.uN.value.set(NX, NZ, NY); U.uSunD.value.copy(sunDir); U.uSkySun.value.copy(skySun);
  U.uSunC.value.set(L.sun[0]).multiplyScalar(L.sun[1]); U.uSkyK.value = L.skyK ?? 1; U.uVoid.value.setRGB(...(L.void || [0.05, 0.02, 0.09])); U.uFill.value.setRGB(...(L.fill || [0, 0, 0])); U.uPlanet.value.set(...(L.planet || [0, 0, 0, 0])); U.uPlanetC.value.setRGB(...(L.planetC || [0, 0, 0]));
  albedo.forEach((c, i) => c && U.uAlb.value[i].copy(c));
  const half = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }, near = { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, soft = { ...half, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const D = new THREE.WebGLRenderTarget(NX, NZ * NY, { ...near, count: 3 }), T = new THREE.WebGLRenderTarget(NX, NZ * NY, { ...near, count: 3 });
  GI.vol?.forEach(v => v.dispose()); GI.vol = [0, 1, 2].map(i => { const v = new THREE.WebGL3DRenderTarget(NX, NZ, NY, soft); v.texture.wrapR = THREE.ClampToEdgeWrapping; GI.u['tGI' + i].value = v.texture; return v; });
  GI.u.uGIs.value.set(1 / (W * CELL), 1 / (H * CELL), 1 / (NY * GI_S));
  const quad = GI.quad ||= new FullScreenQuad(null), auto = r.autoClear, was = r.getRenderTarget(), cam = new THREE.Camera(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
  const full = (mat, to, layer = 0) => { quad.material = mat; r.setRenderTarget(to, layer); quad.render(r); };
  const strips = function* (mat, to, rows, step) { to.scissorTest = true; for (let y = 0; y < rows; y += step) { to.scissor.set(0, y, to.width, Math.min(step, rows - y)); full(mat, to); yield; } to.scissorTest = false; to.scissor.set(0, 0, to.width, to.height); };
  const linesGeo = list => { const g = new THREE.InstancedBufferGeometry(), at = (n, f, k) => g.setAttribute(n, new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(f)), k)); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    at('iA', e => e.a.toArray(), 3); at('iB', e => e.b.toArray(), 3); at('iN', e => e.n.toArray(), 3); at('iC', e => [e.c.r, e.c.g, e.c.b, e.reach], 4); g.instanceCount = list.length; return g; };
  const far = GI.emit.filter(e => !e.near), close = GI.emit.filter(e => e.near), sc = new THREE.Scene(), draw = (list, mat, to) => { if (!list.length) return; const m = new THREE.Mesh(linesGeo(list), mat); m.frustumCulled = false; sc.add(m); r.setRenderTarget(to); r.autoClear = false; r.render(sc, cam); sc.remove(m); m.geometry.dispose(); };
  const wipe = t => { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(true, false, false); }, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
  const store = from => { for (let i = 0; i < 3; i++) { U.tA.value = from.textures[i]; for (let l = 0; l < NY; l++) { U.uLayer.value = l; full(M.store, GI.vol[i], l); } } U.tA.value = null; };
  wipe(D); for (let l = 0; l < NY; l++) { U.uLayer.value = l; draw(far, M.lines, D); if (l % 3 === 2) yield; }
  store(D); r.autoClear = false; yield;
  [U.tD0.value, U.tD1.value, U.tD2.value] = D.textures; U.uRays.value = best ? 96 : 48;
  for (let i = 0; i < 3; i++) { U.uTurn.value = i * 1.7; yield* strips(M.rays, T, NZ * NY, NZ * 2); store(T); yield; }
  // The floor
  const FX = Math.min(2048, W * CELL * GI_F), FY = Math.min(2048, H * CELL * GI_F), a = new THREE.WebGLRenderTarget(W * 12, H * 12, soft), b = new THREE.WebGLRenderTarget(W * 8, H * 8, soft), c = new THREE.WebGLRenderTarget(FX, FY, soft);
  U.uLayer.value = -1; U.uF.value.set(W * 12, H * 12, 4); U.uNear.value = 0; wipe(a); draw(far, M.floorLines, a); yield;
  U.uF.value.set(FX, FY, FX / (W * CELL)); U.uNear.value = 1; wipe(c); draw(close, M.floorLines, c);
  U.uF.value.set(W * 8, H * 8, 8 / 3); U.uRays.value = best ? 128 : 64; yield* strips(M.floorRays, b, H * 8, H * 2);
  GI.floor?.dispose(); GI.floor = new THREE.WebGLRenderTarget(FX, FY, soft); U.uF.value.set(FX, FY, 1); U.tA.value = a.texture; U.tB.value = b.texture; U.tC.value = c.texture; full(M.floorSum, GI.floor);
  GI.u.tFloorL.value = GI.floor.texture; GI.u.uFloorS.value.set(1 / (W * CELL), 1 / (H * CELL));
  // The light at the spot the reflections are captured from: reflections elsewhere are scaled by how much darker or brighter it is there.
  const pyl = MAP.low; const px = Math.floor((probe.x / CELL + W / 2) * 4), pz = Math.floor((probe.z / CELL + H / 2) * 4), pl = clamp(Math.floor((probe.y - pyl) / GI_S), 0, NY - 1), buf = new Uint16Array(4);
  for (let i = 0; i < 3; i++) { r.readRenderTargetPixels(T, px, pz + pl * NZ, 1, 1, buf, undefined, i); GI.u['uGIp' + i].value.set(...Array.from(buf, v => THREE.DataUtils.fromHalfFloat(v))); }
  for (const t of [D, T, a, b, c]) t.dispose(); for (const k of ['tA', 'tB', 'tC', 'tD0', 'tD1', 'tD2']) U[k].value = null;
  r.setRenderTarget(was); r.setClearColor(cc, ca); r.autoClear = auto; r.shadowMap.autoUpdate = sh; GI.ms = performance.now() - t0;
}

// Makes a standard material take its light from the bake instead of three.js's lamps, sky dome and blurred surroundings.
//   gun: also drawn in your hands (its own little scene); floor: use the fine floor picture; strip: a wall that may carry a neon strip.
const stripU = { uStripN: { value: new THREE.Color() }, uStripS: { value: new THREE.Color() } };   // light a strip throws along its own wall (north, south)
const SOLDIER_K = { value: 0 };   // LOOKS.<map>.soldier: a faint light edge on soldiers, so nobody disappears against the walls of a dark map
const GUN_UP = { value: 0 };   // LOOKS.<map>.gun: extra soft light on your own gun and hands (not on the guns others carry), for a dark map
const GUN_SHOW = { value: 0 };   // 1 on the loadout screen: guns stand in neutral studio light there, not in the map's
function giLit(mat, { world = false, gun = false, floor = false, strip = null, soldier = false, polish = false, off = 0.375 } = {}) {
  const was = mat.onBeforeCompile, key = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, r) => {
    const lite = phoneLow(); was?.call(mat, sh, r); Object.assign(sh.uniforms, GI.u, stripU, { uShow: GUN_SHOW, uGunUp: GUN_UP, uSold: SOLDIER_K });
    const P = world ? 'vSP' : 'vGP', N = world ? 'vSN' : 'vGN';
    if (!world) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP; varying vec3 vGN; uniform mat4 uGIm;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 gP = vec4(transformed, 1.0); vec3 gN = objectNormal;
      #ifdef USE_INSTANCING
        gP = instanceMatrix * gP; gN = mat3(instanceMatrix) * gN;
      #endif
      mat4 gM = uGIm * modelMatrix; vGP = (gM * gP).xyz; vGN = mat3(gM) * gN; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${world ? '' : 'varying vec3 vGP; varying vec3 vGN; uniform mat4 uGIm;'} uniform vec4 uGIp0, uGIp1, uGIp2; uniform vec3 uStripN, uStripS; uniform sampler2D tFloorL; uniform vec2 uFloorS; ${gun ? 'uniform float uShow, uGunUp;' : ''} ${soldier ? 'uniform float uSold;' : ''} ${/uniform[^;]*\btFlr\b/.test(sh.fragmentShader + GI_GLSL) ? '' : 'uniform sampler2D tFlr;'} ${GI_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 nX = dFdx(normal), nY = dFdy(normal); roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.2, 0.35 * (dot(nX, nX) + dot(nY, nY))))); }   // bumps too fine to see blur the shine, or it sparkles`)
      // Without shadows (Low) the sun would shine through every roof: on a bright white map that turned the rooms orange (Eliot's phone Low, 2026-12-26). There (uGIt 2) the roof's height, kept per cell, stops it.
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `$&
        #ifndef USE_SHADOWMAP
          if (uGIt > 1.5) { vec3 rP = ${P} + normalize(${N}) * 0.1; ivec2 rN = textureSize(tFlr, 0), rC = ivec2(floor(rP.xz / 3.0 + vec2(rN) * 0.5)); if (rC.x >= 0 && rC.y >= 0 && rC.x < rN.x && rC.y < rN.y) { float rH = texelFetch(tFlr, rC, 0).w; if (rH < 1e3 && rP.y < rH) directLight.color = vec3(0.0); } }
        #endif`))
      .replace('#include <lights_fragment_maps>', `{
        vec3 gG = normalize(${N}), gW = inverseTransformDirection(geometryNormal, viewMatrix), gV = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
        ${gun ? 'gW = mat3(uGIm) * gW; gV = mat3(uGIm) * gV;' : ''}
        vec4 gA, gB, gC; giAt(${P} + gG * ${off.toFixed(3)}, gA, gB, gC); vec3 gE = giShade(gA, gB, gC, gW);
        ${floor ? `if (gG.y > 0.6 && (uGIt > 0.5 || (${P}.y < 0.3 && ${P}.y > -0.5))) gE *= texture2D(tFloorL, ${P}.xz * uFloorS + 0.5).rgb / max(giShade(gA, gB, gC, vec3(0.0, 1.0, 0.0)), vec3(1e-3));` : ''}
        ${gun ? 'gE = mix(gE * 1.7 + 0.12 + uGunUp * vec3(0.84, 0.88, 1.0) * (0.75 + 0.45 * gW.y), vec3(0.94, 0.96, 1.0) * (2.3 + 1.1 * gW.y), uShow);' : ''} irradiance = vec3(0.0); iblIrradiance = gE;
        ${soldier ? 'reflectedLight.indirectDiffuse += uSold * vec3(0.62, 0.68, 1.0) * (0.05 + 0.6 * pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 2.0));' : ''}
        // Reflections: the map's captured surroundings, as bright as it is around here.
        vec3 gK = clamp(giShade(gA, gB, gC, gV) / max(giShade(uGIp0, uGIp1, uGIp2, gV), vec3(1e-3)), 0.4, 2.5); float gL = dot(gK, vec3(0.3, 0.5, 0.2)); gK = mix(vec3(gL), gK, 0.6);${gun ? ' gK = mix(gK, vec3(1.0), uShow);' : ''}
        ${polish ? `// A polished floor: the light that really comes from that side, without any shapes. Never the map's one captured picture: its lamps and windows stand elsewhere. What stands there is mirrored later, out of the finished picture (CornerShadePass).
        radiance += giShade(gA, gB, gC, gV) * 0.31831 * envMapIntensity;` : `
        #ifdef USE_ENVMAP
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * gK;
          ${gun ? 'radiance += uGunUp * vec3(0.84, 0.88, 1.0) * (0.12 + 0.5 * smoothstep(-0.1, 0.9, gV.y));   /* metal shows reflections, hardly any soft light */' : ''}
        #endif`}
        ${lite || polish ? '' : `// A sheen from the side most light comes from, which the blurred surroundings can't give.
        vec3 gD = gA.yzw * 0.3 + gB.yzw * 0.5 + gC.yzw * 0.2; float gM = length(gD) + 1e-5; gD /= gM;
        float gS = clamp(gM / max(gA.x * 0.3 + gB.x * 0.5 + gC.x * 0.2, 1e-4), 0.0, 1.0);
        vec3 gT = ${gun ? 'transpose(mat3(uGIm)) * gD' : 'gD'}; gT = normalize((viewMatrix * vec4(gT, 0.0)).xyz);
        reflectedLight.directSpecular += clamp(dot(geometryNormal, gT), 0.0, 1.0) * vec3(gA.x, gB.x, gC.x) * 4.0 * gS * gS ${gun ? '* (1.0 - uShow) ' : ''}* BRDF_GGX(gT, geometryViewDir, geometryNormal, material);`}
        ${strip ? `
        // The strip on this wall washes light up and down the wall itself.
        if (abs(gG.y) < 0.5) {
          float sA = ${strip[0].toFixed(2)} - ${P}.y, sB = ${(strip[1] ?? strip[0]).toFixed(2)} - ${P}.y, sD = abs(sA) < abs(sB) ? sA : sB, sR = sqrt(sD * sD + 0.0324);
          directLight.direction = normalize((viewMatrix * vec4(normalize(vec3(gG.x, 0.0, gG.z)) * 0.18 + vec3(0.0, sD, 0.0), 0.0)).xyz);
          directLight.color = (${P}.z < 0.0 ? uStripN : uStripS) / sR * exp(-sR * 0.35); directLight.visible = true;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }` : ''}
      }`);
  };
  mat.customProgramCacheKey = () => `${key}|gi${+world}${+gun}${+floor}${strip || ''}|${off}${phoneLow() ? '|lite' : ''}${polish ? '|polish' : ''}`;
  return mat;
}

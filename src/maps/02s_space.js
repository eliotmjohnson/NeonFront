// =====================================================================  space scenery (Zenith Station)
// Everything outside the station on maps with `space: true`: stars, the planet below, the warship, fighters, shuttles,
// the space elevator, asteroids and the station's outer hull. None of it has collision and all of it is out of reach
// (a sprint + double jump covers about 15 m). Built once on first use, then attached to the map root when needed.
const SPACE_SUN = V3(-0.52, 0.5, -0.69).normalize();
// The planet sits tilted to the east: its edge climbs a little above eye level there and drops away in the west, so you
// see it from the decks, not only by looking over a ledge. Its size is limited by the camera's 3 km view distance.
const PLANET_R = 6000, PLANET_ALT = 220, PLANET_TILT = 0.36, PLANET_CAP = 0.58;   // CAP: width of the painted cap (radius 1 sphere)
const PLANET_POS = V3(Math.sin(PLANET_TILT), -Math.cos(PLANET_TILT), 0).multiplyScalar(PLANET_R + PLANET_ALT);
const space = { root: null, t: 0, ship: null, squads: [], shuttles: [], rocks: null, rockList: [], climbers: null, blink: [] };

const GLSL_NOISE = `
  float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }`;

// The planet Skydock and Tether stand on, as it looks from orbit: a strange violet world in their colours, nothing built on it (Eliot, 2026-12-30: no Earth, no city).
// One recipe for every map that shows it: Zenith, Asteroid and Dreadnought see a piece of it from close by, Eden the whole ball. p: a place on the ball, times how much of the world fits in the picture.
// Colours are stored as square roots, or 8 bits would show steps in the dark ones. Clouds' picture: r cloud, g pink glow, b cyan glow.
const PLANET_GLSL = `
  vec3 pWarp(vec3 p, float s) { return vec3(fbm(p + s, 4), fbm(p + s + 9.0, 4), fbm(p + s + 23.0, 4)) - 0.47; }
  float pLine(float f, float w) { return exp(-abs(f - 0.47) / w); }   // a thin curve where a slow noise crosses its middle
  vec3 pSwirl(vec3 n, vec3 c, float r, float turn) { c = normalize(c); float a = turn * exp(-dot(n - c, n - c) / (r * r)), s = sin(a), k = cos(a); return n * k + cross(c, n) * s + c * dot(c, n) * (1.0 - k); }
  float pHeight(vec3 p) { return fbm(p + 2.6 * pWarp(p * 0.9, 3.0) + 7.3, 9) + 0.05 * (fbm(p * 5.0 + 3.0, 5) - 0.47); }
  vec4 planetSurf(vec3 p) {   // soft: a coast as wide as the dots it is painted with, or it gets saw teeth
    float e = pHeight(p), soft = max(0.005, fwidth(e) * 1.6), land = smoothstep(0.492 - soft, 0.492 + soft, e), age = fbm(p * 1.7 + 40.0, 5), fine = fbm(p * 13.0, 6);
    float shelf = smoothstep(0.405, 0.492, e), flow = pLine(fbm(p * vec3(1.6) + 3.2 * pWarp(p * 1.3, 61.0), 6), 0.022) * smoothstep(0.42, 0.56, age);
    vec3 sea = mix(vec3(0.005, 0.005, 0.030), vec3(0.012, 0.016, 0.085), smoothstep(0.30, 0.44, e));
    sea = mix(sea, vec3(0.008, 0.095, 0.165), pow(shelf, 5.0)) + vec3(0.015, 0.24, 0.29) * pow(shelf, 26.0) + vec3(0.012, 0.055, 0.105) * flow;
    vec3 ground = mix(vec3(0.034, 0.014, 0.085), vec3(0.098, 0.022, 0.120), smoothstep(0.36, 0.60, age));
    ground = mix(ground, vec3(0.175, 0.070, 0.195), smoothstep(0.545, 0.62, e)); ground = mix(ground, vec3(0.40, 0.32, 0.56), smoothstep(0.63, 0.71, e + (fine - 0.47) * 0.10));
    float sl = pHeight(p + vec3(0.035, 0.0, 0.02)) - e; ground *= clamp(1.0 + sl * 16.0, 0.45, 1.7) * (0.62 + 0.8 * fine);
    return vec4(sqrt(mix(sea, ground, land)), 1.0 - land);
  }
  vec4 planetSky(vec3 p, vec3 c) {   // c: the same place, pressed together across the winds
    vec3 w = c * 1.5 + 1.5 * pWarp(p * 1.1, 17.0); float broad = fbm(p * 0.8 + 60.0, 3), k = fbm(w, 9) + (broad - 0.47) * 0.75 + (fbm(p * 24.0, 4) - 0.47) * 0.10, cloud = smoothstep(0.53, 0.86, k);
    float e = pHeight(p), land = smoothstep(0.492, 0.515, e), age = fbm(p * 1.7 + 40.0, 5); vec3 q = p + 0.9 * pWarp(p * 2.0, 31.0);
    float big = pLine(fbm(q * 2.1 + 5.0, 4), 0.0075), small = pLine(fbm(q * 5.2 + 15.0, 4), 0.009) * smoothstep(0.10, 0.0, abs(fbm(q * 2.1 + 5.0, 4) - 0.47));
    float pink = (big + 0.55 * small) * land * smoothstep(0.40, 0.56, age), cyan = (big * 0.5 + 0.45 * small) * land * smoothstep(0.50, 0.38, age) + pLine(fbm(p * 1.6 + 3.2 * pWarp(p * 1.3, 61.0), 6), 0.012) * (1.0 - land) * smoothstep(0.44, 0.58, age) * 0.6;
    return vec4(cloud, clamp(pink, 0.0, 1.0), clamp(cyan, 0.0, 1.0), cloud);
  }
  const vec3 P_CLOUD = vec3(0.40, 0.33, 0.68), P_ROSE = vec3(0.66, 0.30, 0.56), P_CORAL = vec3(1.0, 0.32, 0.26), P_PINK = vec3(1.0, 0.10, 0.50), P_CYAN = vec3(0.06, 0.75, 1.0);
  // Sunlight on it. nl: how high the sun stands there, day: how light it is, sh: a cloud's shadow.
  vec3 planetLit(vec4 s, vec4 k, float sh, float day, float nl, float sp) {
    vec3 col = s.rgb * s.rgb * (1.0 - sh * 0.45) * day * 1.25 + vec3(0.75, 0.60, 1.0) * sp * s.a * (1.0 - k.a);
    float low = exp(-pow((nl - 0.10) * 4.5, 2.0)); col += (P_PINK * k.g + P_CYAN * k.b) * mix(0.70, 0.22, day) * (1.0 - k.a * 0.85);
    vec3 c = mix(mix(P_CLOUD, P_ROSE, 0.30 + 0.30 * k.a * (1.0 - sh)), P_CORAL, low * 0.75) * (0.75 + 0.35 * k.a - 0.30 * sh); return mix(col, c * (0.025 + 0.62 * day), k.a * 0.86);
  }`;

// The visible cap of the planet, painted once into two textures (surface; clouds and glow), so each frame only reads them.
function bakePlanet(frag) {
  const t = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  t.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; ${GLSL_NOISE} ${PLANET_GLSL}
      void main(){ vec2 q = (vUv - 0.5) * ${PLANET_CAP}; vec3 n = vec3(q.x, sqrt(max(0.0, 1.0 - dot(q, q))), q.y) * 2.0; ${frag} }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(prev);
  quad.geometry.dispose(); mat.dispose();
  return t.texture;
}
function buildPlanet() {
  // Where on the world you are: turned until a coast with some land and open sea lies under the eastern edge.
  const surf = bakePlanet('gl_FragColor = planetSurf(n * 6.4 + vec3(3.6, 0.0, 1.4));');
  const cloud = bakePlanet('vec3 u = normalize(n); u = pSwirl(u, vec3(0.20, 1.0, -0.07), 0.055, 4.5); u = pSwirl(u, vec3(0.10, 1.0, 0.16), 0.045, -4.0); gl_FragColor = planetSky(n * 6.4 + vec3(3.6, 0.0, 1.4), u * 12.0 * vec3(2.3, 1.0, 1.0) + 3.0);');
  const planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 192, 48, 0, Math.PI * 2, 0, 0.42), new THREE.ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SPACE_SUN }, uSurf: { value: surf }, uCloud: { value: cloud }, uDrift: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vL; varying vec3 vV; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * position); vec4 wp = modelMatrix * vec4(position, 1.0); vV = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `
      uniform vec3 uSun; uniform sampler2D uSurf; uniform sampler2D uCloud; uniform float uDrift; varying vec3 vN; varying vec3 vL; varying vec3 vV; ${GLSL_NOISE} ${PLANET_GLSL}
      vec2 cap(vec3 n){ return n.xz / ${PLANET_CAP} + 0.5; }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        vec3 l = normalize(vL); vec4 s = texture2D(uSurf, cap(l));
        vec2 d = vec2(uDrift, uDrift * 0.4);
        vec4 k = texture2D(uCloud, cap(l)); k.ra = texture2D(uCloud, cap(l) + d).aa; float sh = texture2D(uCloud, cap(l + uSun * 0.003) + d).a;   // clouds drift, the glow stays in the ground
        float nl = dot(n, uSun), sun = clamp(nl * 1.5 + 0.12, 0.0, 1.0), spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 40.0);
        k.gb *= 1.9; vec3 col = planetLit(s, k, sh, sun, nl, spec * 0.4) * 0.62;   // so near it fills half the sky: darker, or it outshines whoever stands in front of it
        float rim = pow(1.0 - max(dot(n, v), 0.0), 5.0);
        col = mix(col, mix(vec3(0.30, 0.11, 0.72), vec3(0.22, 0.46, 1.0), rim) * (0.2 + 0.7 * sun) * 0.7, clamp(rim * 0.7, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  planet.position.copy(PLANET_POS); planet.rotation.z = PLANET_TILT; space.planet = planet;
  // Atmosphere: a thin glowing shell seen just past the planet's edge.
  const air = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R * 1.02, 192, 48, 0, Math.PI * 2, 0, 0.5), new THREE.ShaderMaterial({
    fog: false, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSun: { value: SPACE_SUN }, uC: { value: PLANET_POS }, uR: { value: PLANET_R } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `
      uniform vec3 uSun; uniform vec3 uC; uniform float uR; varying vec3 vW;
      void main(){
        vec3 d = normalize(vW - cameraPosition), oc = uC - cameraPosition; float t = dot(oc, d);
        vec3 p = cameraPosition + d * t; float h = (length(p - uC) - uR) / (uR * 0.02);   // how high above the surface this line of sight passes
        float a = exp(-max(h, 0.0) * 5.0) * smoothstep(1.0, 0.6, h);
        float sun = clamp(dot(normalize(p - uC), uSun) * 1.4 + 0.35, 0.0, 1.0);
        gl_FragColor = vec4(mix(vec3(0.42, 0.10, 0.90), vec3(0.42, 0.72, 1.10), a) * a * sun * 0.85, 1.0);
      }`,
  }));
  air.position.copy(PLANET_POS); air.rotation.z = PLANET_TILT;
  return [planet, air];
}

function buildStars() {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2700, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uSun: { value: SPACE_SUN } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uSun; varying vec3 vD; ${GLSL_NOISE}
      void main(){
        vec3 d = normalize(vD); float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.62, 0.7))) * 2.6, 2.0));
        float a = fbm(d * 3.0 + 5.0, 4), b = fbm(d * 6.0 + 20.0, 4);
        vec3 c = vec3(0.002, 0.003, 0.008) + band * (vec3(0.10, 0.035, 0.16) * smoothstep(0.35, 0.75, a) + vec3(0.02, 0.07, 0.13) * smoothstep(0.4, 0.8, b));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.92, 0.8) * (pow(s, 6000.0) * 30.0 + pow(s, 500.0) * 0.7 + pow(s, 40.0) * 0.06);
        gl_FragColor = vec4(c, 1.0);
      }` }));
  dome.renderOrder = -10;
  const N = 5200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), v = V3(), c = new THREE.Color(), axis = V3(0.35, 0.62, 0.7).normalize();
  for (let i = 0; i < N; i++) {
    do v.set(gaussish(), gaussish(), gaussish()).normalize(); while (i % 2 && Math.abs(v.dot(axis)) > 0.3);   // half of them along the galaxy's band
    pos.set([v.x * 2600, v.y * 2600, v.z * 2600], i * 3);
    const b = 0.18 + Math.pow(Math.random(), 9) * 1.8; c.setHSL(Math.random() < 0.7 ? 0.6 : 0.08, 0.3 * Math.random(), 0.8).multiplyScalar(b); col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
  stars.renderOrder = -9; stars.frustumCulled = false;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(95, 48, 32), new THREE.MeshStandardMaterial({ color: 0x8c8a93, roughness: 1, metalness: 0, fog: false, envMapIntensity: 0 }));
  moon.position.set(1150, 640, 1300);
  return [dome, stars, moon];
}
const gaussish = () => Math.random() + Math.random() + Math.random() - 1.5;

// Ship hulls: panel lines, lit windows and simple sun + planet light, all in the ship's own space so nothing crawls as it moves.
function hullMat(base, win = new THREE.Color(1.5, 1.05, 0.6), density = 0.35) {
  return new THREE.ShaderMaterial({ fog: false, uniforms: { uSun: { value: SPACE_SUN }, uBase: { value: new THREE.Color(base) }, uWin: { value: win }, uDen: { value: density }, tScan: { value: MODEL_MAPS.s_steel_d } },
    vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vW; varying vec3 vP; void main(){ mat4 m = modelMatrix;\n#ifdef USE_INSTANCING\n m = m * instanceMatrix;\n#endif\n vL = position; vN = normal; vW = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform vec3 uSun; uniform vec3 uBase; uniform vec3 uWin; uniform float uDen; uniform sampler2D tScan; varying vec3 vL; varying vec3 vN; varying vec3 vW; varying vec3 vP;
      ${GLSL_NOISE}
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // Plates in a grid whose cells are each split their own way (never in staggered rows: that reads as brick). x: 1 on the plate, 0 in the joint; y, z: random per plate.
      vec3 plate(vec2 uv, vec2 size, float joint, float seed){
        vec2 q = uv / size, c = floor(q), f = q - c, lo = vec2(0.0), hi = vec2(1.0); float r = h2(c + seed), s = 0.3 + 0.4 * h2(c + seed + 9.0);
        if (r < 0.62) { if (f.x < s) hi.x = s; else lo.x = s; } if (r > 0.38) { float t = 0.3 + 0.4 * h2(c + seed + 5.0 + lo.x); if (f.y < t) hi.y = t; else lo.y = t; }
        vec2 e = min(f - lo, hi - f) * size, px = fwidth(uv) + 1e-4; vec2 l = smoothstep(vec2(joint), joint + px * 1.2, e); float fade = clamp(joint * 3.0 / max(px.x, px.y), 0.0, 1.0);
        return vec3(mix(1.0, l.x * l.y, fade), h2(c * 3.0 + lo * 7.0 + seed), h2(c * 5.0 + hi * 3.0 + seed)); }
      void main(){
        vec3 a = abs(vN); vec2 uv = a.y > a.x && a.y > a.z ? vL.zx : a.x > a.z ? vL.zy : vL.xy;
        vec3 p1 = plate(uv, vec2(26.0, 13.0), 0.09, 1.0), p2 = plate(uv, vec2(7.0, 3.4), 0.035, 4.0);   // armour sections, plates
        vec3 n = normalize(normalize(vW) + (vec3(p1.y, p1.z, p2.y) - 0.5) * 0.07 + (vec3(p2.z, p2.y, p2.z) - 0.5) * 0.04), v = normalize(cameraPosition - vP);
        float scan = texture2D(tScan, uv * 0.085).r * 0.6 + texture2D(tScan, uv.yx * 0.023).r * 0.4, streak = fbm(vL * vec3(0.5, 0.5, 0.05), 4);
        float tone = (0.8 + 0.26 * p1.y) * (0.9 + 0.17 * p2.y) * (0.42 + 1.05 * scan) * (0.58 + 0.78 * streak);
        float d = max(dot(n, uSun), 0.0), sp = pow(max(dot(n, normalize(uSun + v)), 0.0), 26.0) * (0.3 + 0.5 * scan), rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 light = vec3(1.0, 0.96, 0.90) * d * 2.1 + vec3(0.13, 0.18, 0.25) * (0.62 - 0.5 * n.y) + vec3(0.035, 0.025, 0.05);   // hard sun, soft light from the planet below, a little of the nebula
        vec3 col = uBase * tone * mix(0.5, 1.0, p1.x) * mix(0.8, 1.0, p2.x) * light + vec3(1.0, 0.95, 0.88) * sp * d * 0.7 + vec3(0.10, 0.09, 0.17) * rim * 0.5;
        // Portholes: small, only on some decks, in groups, and only on the sides.
        vec2 g = uv / vec2(1.15, 3.1), c = floor(g), f = fract(g); float px = max(fwidth(g).x, fwidth(g).y);
        float row = step(0.72, h2(vec2(c.y, 3.0))), grp = step(1.0 - uDen, h2(vec2(floor(c.x / 9.0), c.y) + 5.0)), on = step(0.35, h2(c + 8.0));
        float w = mix(step(0.3, f.x) * step(f.x, 0.7) * step(0.44, f.y) * step(f.y, 0.58), 0.056, clamp(px * 1.5, 0.0, 1.0));
        col += uWin * w * row * grp * on * step(a.y, 0.5);
        gl_FragColor = vec4(col, 1.0);
      }` });
}
// A box that can taper toward its nose (-z): [width, height] at the tail and at the nose.
function taper(w0, h0, w1, h1, len, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const nose = p.getZ(i) < 0; p.setXYZ(i, p.getX(i) * (nose ? w1 : w0) + x, p.getY(i) * (nose ? h1 : h0) + y, p.getZ(i) * len + z); }
  return g;
}
function mergeGeo(list) {
  const parts = list.map(g => g.toNonIndexed()), n = parts.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeVertexNormals(); return out;
}
const glowMat = (color, k) => layer(new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), fog: false }), 7);
const ENGINE = new THREE.Color(0.55, 0.78, 1);

// A body through a row of outlines: rings = [[x, y, z] ...] each, the same number of points, tail (+z) to nose (-z); closed at both ends.
function loft(rings) {
  const n = rings[0].length, p = rings.flat(2), ix = []; for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n + i, b = k * n + j, c = a + n, d = b + n; ix.push(a, d, b, a, c, d); }
  for (let i = 1; i + 1 < n; i++) { const e = (rings.length - 1) * n; ix.push(0, i, i + 1, e, e + i + 1, e + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
// Outlines (x, y within +-0.5, anticlockwise): the hull's wedge with a flat belly, and a box with cut corners.
const HULL_RING = [[0.5, -0.1], [0.5, 0.12], [0.33, 0.5], [-0.33, 0.5], [-0.5, 0.12], [-0.5, -0.1], [-0.27, -0.5], [0.27, -0.5]], CUT_RING = [[0.5, -0.28], [0.5, 0.28], [0.3, 0.5], [-0.3, 0.5], [-0.5, 0.28], [-0.5, -0.28], [-0.3, -0.5], [0.3, -0.5]];
const body = (ring, secs) => loft(secs.map(([z, w, h, x = 0, y = 0]) => ring.map(([a, b]) => [a * w + x, b * h + y, z])));

// A capital ship, nose toward -z, about 330 m long.
function buildWarship() {
  const ship = new THREE.Group(), G = [], dark = [], glow = [], lamps = [], warm = [], T = taper;
  const HULL = [[150, 42, 26], [138, 50, 32], [60, 47, 30], [48, 41, 26], [-30, 34, 21], [-40, 29, 17], [-118, 17, 10], [-150, 9, 5.5], [-172, 2.5, 1.6]];
  const at = z => { let k = 0; while (k < HULL.length - 2 && z < HULL[k + 1][0]) k++; const [z0, w0, h0] = HULL[k], [z1, w1, h1] = HULL[k + 1], t = clamp((z0 - z) / (z0 - z1), 0, 1); return [lerp(w0, w1, t), lerp(h0, h1, t)]; };
  G.push(body(HULL_RING, HULL));
  // Armour belts standing off the hull, with deep gaps between them.
  for (const [a, b] of [[132, 104], [100, 66], [42, 16], [12, -26], [-46, -74], [-78, -108]]) { const [w0, h0] = at(a), [w1, h1] = at(b), g = 1.7; G.push(body(HULL_RING, [[a, w0 + g, h0 + g], [a - 1.6, w0 + g + 1.4, h0 + g + 1.2], [b + 1.6, w1 + g + 1.4, h1 + g + 1.2], [b, w1 + g, h1 + g]])); }
  // Superstructure: stepped decks, the bridge with its lit window line, sensor masts.
  G.push(body(CUT_RING, [[126, 20, 9, 0, 18], [118, 22, 11, 0, 19], [52, 17, 8, 0, 17], [34, 9, 4, 0, 14.5]]), body(CUT_RING, [[116, 13, 14, 0, 28], [108, 14, 15, 0, 28], [82, 10, 11, 0, 26], [74, 6, 7, 0, 24]]), body(CUT_RING, [[112, 24, 5, 0, 37], [104, 27, 5.6, 0, 37], [94, 20, 3.6, 0, 37.4]]));
  G.push(T(1.6, 18, 0.8, 16, 5, 0, 48, 106), T(9, 0.7, 7, 0.6, 1.4, 0, 50, 106), T(6, 0.6, 5, 0.5, 1.2, 0, 53.5, 106)); lamps.push(T(21, 0.5, 20.2, 0.5, 0.6, 0, 37.6, 93.8), T(0.8, 0.8, 0.8, 0.8, 0.8, 0, 57.4, 106));
  // Under the belly: two keels with the open hangar between them, its ribs, and light along both inner edges.
  for (const s of [-1, 1]) { G.push(body(CUT_RING, [[118, 5, 7, s * 8.6, -17], [108, 6, 8.4, s * 8.6, -18], [18, 5, 7, s * 8, -15], [4, 2.5, 3, s * 7, -12.5]])); warm.push(T(0.35, 0.5, 0.35, 0.5, 72, s * 5.4, -18.4, 66)); }
  dark.push(T(11.6, 0.6, 11.2, 0.6, 84, 0, -16.6, 64)); for (let z = 28; z <= 104; z += 9.5) dark.push(T(11.4, 1.5, 11.4, 1.5, 1.6, 0, -17.6, z)); G.push(T(14, 5, 13, 5, 4, 0, -18, 108), T(13, 4.4, 11, 3.4, 5, 0, -17, 20));
  for (let z = 33; z < 104; z += 9.5) warm.push(T(3.4, 0.2, 3.4, 0.2, 0.7, 0, -17, z));
  // Engines: two long pods on pylons and three nozzles in the stern, each a dark bell with the fire set back inside.
  const ring = (x, y, r, z, l) => { const o = new THREE.CylinderGeometry(r, r * 0.84, l, 20, 1, true), i = new THREE.CylinderGeometry(r * 0.93, r * 0.62, l, 20, 1, true), e = new THREE.RingGeometry(r * 0.93, r, 20); for (const g of [o, i]) { g.rotateX(Math.PI / 2); g.translate(x, y, z + l / 2); } i.index.array.reverse(); e.translate(x, y, z + l); dark.push(o, i, e); const c = new THREE.CircleGeometry(r * 0.66, 20); c.translate(x, y, z + 0.6); glow.push(c); };
  for (const s of [-1, 1]) {
    G.push(body(CUT_RING, [[148, 14, 15, s * 38, -1], [140, 18, 20, s * 38, -1], [84, 18, 20, s * 37, -1], [76, 15, 17, s * 37, -1], [48, 11, 12, s * 36, -1], [30, 4, 4, s * 35, -1]]), body(CUT_RING, [[128, 19.4, 21.4, s * 38, -1], [94, 19.4, 21.4, s * 37.3, -1]]), T(18, 6, 14, 4, 52, s * 26, 0, 106));
    ring(s * 38, 4, 5.2, 147.5, 7); ring(s * 38, -6, 5.2, 147.5, 7);
    G.push(loft([[[s * 46, 1.2, 136], [s * 46, -1.2, 136], [s * 74, -7.6, 146], [s * 74, -6.6, 146]], [[s * 46, 1.2, 84], [s * 46, -1.2, 84], [s * 74, -7.6, 124], [s * 74, -6.6, 124]]].map(r => s > 0 ? r : [...r].reverse())), T(1.4, 9, 1.2, 4, 26, s * 74, -7, 136)); lamps.push(T(0.8, 0.8, 0.8, 0.8, 0.8, s * 74, -11.8, 143));
    // Gun turrets in a row along each shoulder: a low house, a collar and two long barrels.
    for (let k = 0; k < 5; k++) { const z = 40 - k * 31, [w, h] = at(z), x = s * w * 0.3, y = h * 0.5 + 1.6, q = 1 - k * 0.1; G.push(body(CUT_RING, [[z + 5 * q, 5 * q, 2.4 * q, x, y + 1], [z + 2 * q, 7 * q, 3.8 * q, x, y + 1.3], [z - 4 * q, 5.4 * q, 2.4 * q, x, y + 0.8]])); for (const o of [-1.1, 1.1]) { const b = new THREE.CylinderGeometry(0.42 * q, 0.55 * q, 13 * q, 8); b.rotateX(-Math.PI / 2); b.translate(x + o * q, y + 1.4 * q, z - 9 * q); dark.push(b); } }
    // A thin line of light along the hull's edge, in lengths.
    for (const [a, b] of [[98, 70], [40, 20], [8, -22], [-50, -70], [-82, -104]]) { const [w0, h0] = at(a), [w1, h1] = at(b), e = (w, h, z) => [[0, -0.14], [0.25, -0.14], [0.25, 0.14], [0, 0.14]].map(([u, v]) => [s * (w / 2 + 1.5 + u), h * 0.02 + v, z]), r = [e(w0, h0, a), e(w1, h1, b)]; lamps.push(loft(s > 0 ? r : r.map(q => q.reverse()))); }
  }
  ring(-11, 3, 6.4, 149, 8); ring(11, 3, 6.4, 149, 8); ring(0, -7, 4.6, 149, 6);
  // Equipment, laid out like someone designed it: the same on both sides, in rows that follow the hull.
  const rnd = seeded(505), rr = (a, b) => a + rnd() * (b - a);
  for (let z = 134; z > -112; z -= 4.6) { const [w, h] = at(z);
    for (let c = 0; c < 3; c++) { if (rnd() < 0.42) continue; const x = (0.06 + c * 0.085) * w, l = rr(2.6, 7.5), t = rr(0.7, 1.9), d = rr(0.4, 1.2), under = z < 2 || z > 122; for (const s of [-1, 1]) { if (under) dark.push(T(t, d, t * 0.8, d * 0.8, l, s * x, -h / 2 - 1.6, z)); if (c && rnd() < 0.6) G.push(T(t, d, t * 0.8, d * 0.8, l, s * (0.12 + c * 0.07) * w, h / 2 + 1.5, z)); } }
    if (rnd() < 0.55) { const l = rr(1.5, 4), d = rr(0.8, 2.2); for (const s of [-1, 1]) dark.push(T(0.9, d, 0.8, d * 0.8, l, s * (w / 2 + 1.7), h * 0.02 + rr(-1, -0.4) * 1.2 - 0.8, z)); } }
  for (const s of [-1, 1]) for (const [a, b, x] of [[0, -100, 0.09], [-4, -70, 0.17]]) { const [w0, h0] = at(a), [w1, h1] = at(b), r = 0.45; dark.push(loft([[w0, h0, a], [w1, h1, b]].map(([w, h, z]) => [[r, -r], [r, r], [-r, r], [-r, -r]].map(([u, v]) => [s * w * x + u, -h / 2 - 1.8 + v, z])))); }   // pipe runs
  ship.add(new THREE.Mesh(mergeGeo(G), hullMat(0x7d828a, new THREE.Color(1.5, 1.15, 0.75), 0.3)));
  ship.add(new THREE.Mesh(mergeGeo(dark), layer(hullMat(0x5a5e66, new THREE.Color(0, 0, 0), 0), 3)));
  ship.add(new THREE.Mesh(mergeGeo(glow), glowMat(ENGINE, 2.2)));
  ship.add(new THREE.Mesh(mergeGeo(lamps), glowMat(ENGINE, 1.5)));
  ship.add(new THREE.Mesh(mergeGeo(warm), glowMat(new THREE.Color(1, 0.8, 0.55), 1.5)));
  const flame = new THREE.MeshBasicMaterial({ map: TEX.glow, color: ENGINE.clone().multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  for (const [x, y, w] of [[-38, -1, 24], [38, -1, 24], [0, 0, 36]]) for (const r of [0, Math.PI / 2]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(120, w), flame); m.rotation.set(0, Math.PI / 2, 0); m.rotateX(r); m.position.set(x, y, 166); ship.add(m);
  }
  return ship;
}
const FIGHTER_GEO = () => mergeGeo([taper(1.6, 1.3, 0.5, 0.4, 8), taper(1.0, 0.7, 0.7, 0.4, 2.5, 0, 0.8, 0.6), taper(9, 0.25, 2.4, 0.2, 4, 0, 0, 1.8), taper(1.1, 1.1, 0.9, 0.9, 3.4, -1.7, 0, 2.6), taper(1.1, 1.1, 0.9, 0.9, 3.4, 1.7, 0, 2.6), taper(0.2, 2.2, 0.2, 0.8, 2, -3.6, 0.7, 2.8), taper(0.2, 2.2, 0.2, 0.8, 2, 3.6, 0.7, 2.8)]);
const SHUTTLE_GEO = () => mergeGeo([taper(4.4, 3.4, 4, 3, 11), taper(4, 3, 1.8, 1.4, 4, 0, -0.2, -7.5), taper(9, 0.4, 5, 0.3, 4, 0, 1, 3), taper(1.6, 1.6, 1.4, 1.4, 5, -3, -0.6, 4), taper(1.6, 1.6, 1.4, 1.4, 5, 3, -0.6, 4)]);

function buildSpaceRoot() {
  const root = space.root = new THREE.Group();
  root.add(...buildStars(), ...buildPlanet());

  // Warships: one that comes over the station, and two holding formation far out.
  space.ship = buildWarship(); root.add(space.ship);
  space.escorts = [[-620, 130, -760, 0.7], [700, 190, -560, -0.5]].map(([x, y, z, yaw]) => { const s = new THREE.Group(); for (const c of space.ship.children) s.add(new THREE.Mesh(c.geometry, c.material).copy(c)); s.position.set(x, y, z); s.rotation.y = yaw; s.scale.setScalar(0.8); root.add(s); return s; });

  // Fighters: squads of three that cross the sky with a bright trail. Shuttles: slow loops round the station.
  const fg = FIGHTER_GEO(), fm = hullMat(0x8f98ab, new THREE.Color(0, 0, 0), 0), trailMat = new THREE.MeshBasicMaterial({ map: TEX.glow, color: ENGINE.clone().multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const fGlow = new THREE.Mesh(mergeGeo([taper(0.9, 0.9, 0.9, 0.9, 0.3, -1.7, 0, 4.4), taper(0.9, 0.9, 0.9, 0.9, 0.3, 1.7, 0, 4.4)]), glowMat(ENGINE, 3));
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.visible = false;
    for (const [x, y, z] of [[0, 0, 0], [-13, -2, 11], [13, -2, 11]]) {
      const f = new THREE.Group(); f.add(new THREE.Mesh(fg, fm), fGlow.clone());
      for (const r of [0, Math.PI / 2]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(34, 1.2), trailMat); t.rotation.y = Math.PI / 2; t.rotateX(r); t.position.z = 15; f.add(t); }
      f.position.set(x, y, z); g.add(f);
    }
    root.add(g); space.squads.push({ g, t: 0, dur: 0, wait: 3 + i * 6, a: V3(), b: V3(), bow: 0 });
  }
  const sg = SHUTTLE_GEO(), sm = hullMat(0x9a8f7a, new THREE.Color(1.6, 1.2, 0.7), 0.5), sGlow = mergeGeo([taper(1.3, 1.3, 1.3, 1.3, 0.3, -3, -0.6, 6.6), taper(1.3, 1.3, 1.3, 1.3, 0.3, 3, -0.6, 6.6)]), sgm = glowMat(new THREE.Color(1, 0.7, 0.45), 2);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(sg, sm), new THREE.Mesh(sGlow, sgm)); root.add(g);
    space.shuttles.push({ g, rx: rand(95, 210), rz: rand(100, 220), y: rand(-45, 45), bob: rand(6, 22), a: i * 1.05, s: rand(9, 16) * (i % 2 ? 1 : -1) });
  }

  // The station's own works (elevator, wings, masts) in a group apart from the sky: other maps in space hide it, or show it with zenithVista().
  const st = space.station = new THREE.Group(); root.add(st); let into = st;

  // The space elevator: a glowing cable from the reactor down to the planet, with climber cars on it.
  const DROP = PLANET_ALT + 60, steel = layer(new THREE.MeshStandardMaterial({ color: 0x59616f, metalness: 0.8, roughness: 0.4, envMapIntensity: 0.5, fog: false }), 0);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(13, 4, 26, 8, 1), steel); bell.position.y = -17; bell.rotation.y = Math.PI / 8; st.add(bell);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, DROP, 10, 1, true), glowMat(NEON.cyan, 1.3)); cable.position.y = -28 - DROP / 2; st.add(cable);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3, rail = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.12, DROP, 6, 1, true), steel); rail.position.set(Math.cos(a) * 3.4, -28 - DROP / 2, Math.sin(a) * 3.4); st.add(rail); }
  const O = new THREE.Object3D(), inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, sx, sy, sz, ry = 0, rx = 0], i) => { O.position.set(x, y, z); O.scale.set(sx, sy, sz); O.rotation.set(rx, ry, 0); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.frustumCulled = false; into.add(m); return m; };
  inst(new THREE.TorusGeometry(3.6, 0.22, 6, 24), glowMat(NEON.cyan, 1.6), Array.from({ length: 14 }, (_, i) => [0, -36 - i * 17, 0, 1, 1, 1, 0, Math.PI / 2]));
  space.climbers = inst(new THREE.CylinderGeometry(3, 3, 7, 8), hullMat(0x9aa3b5, new THREE.Color(1.8, 1.3, 0.7), 0.9), Array.from({ length: 4 }, () => [0, -60, 0, 1, 1, 1]));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 26, 10, 1, true), new THREE.MeshBasicMaterial({ map: SKY_FADE(), color: NEON.cyan.clone().multiplyScalar(0.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 22; st.add(beam);   // the reactor's exhaust: marks the middle of the map from anywhere

  // The station's outer works: solar wings on booms, truss spars, antenna masts. At least 16 m from any ledge.
  const panels = [], spars = [], frames = [];
  for (const s of [-1, 1]) {
    for (const z of [-33, 0, 33]) {
      spars.push([s * 74, -3.2, z, 52, 0.7, 0.7]);
      for (const dz of [-6, 6]) { panels.push([s * 84, -3, z + dz, 38, 0.5, 10]); frames.push([s * 84, -3, z + dz, 38.8, 0.18, 10.6]); }
    }
    spars.push([0, -3.4, s * 74, 0.9, 0.9, 40], [s * 10, 3, s * 90, 0.5, 22, 0.5], [0, -3.4, s * 92, 26, 0.9, 0.9], [-s * 10, 0, s * 90, 0.4, 14, 0.4]);
  }
  const cellTex = canvasTex(256, (g, s) => { g.fillStyle = '#2b2d31'; g.fillRect(0, 0, s, s); g.fillStyle = '#0d1220'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillRect(x * s / 4 + 3, y * s / 4 + 3, s / 4 - 6, s / 4 - 6); g.fillStyle = '#3a404a55'; for (let x = 0; x < 16; x++) g.fillRect(x * s / 16, 0, 1, s); }, 8, 2);
  inst(unitBox, new THREE.MeshStandardMaterial({ map: cellTex, metalness: 0.6, roughness: 0.25, fog: false }), panels);
  inst(unitBox, steel, [...spars, ...frames]);
  for (const s of [-1, 1]) { const dish = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 10, 0, Math.PI * 2, 0, 0.9), new THREE.MeshStandardMaterial({ color: 0xaab2c0, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide, fog: false })); dish.position.set(-s * 10, 6, s * 90); dish.rotation.set(s * 2.2, 0, 0.4); st.add(dish); }
  for (const [x, y, z] of [[10, 14.4, 90], [-10, 14.4, -90], [-100, -2, 0], [100, -2, 0], [-100, -2, 33], [100, -2, -33]]) {
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(2.4, 0.25, 0.18), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); b.position.set(x, y, z); b.scale.setScalar(1.6); st.add(b); space.blink.push(b);
  }

  into = root;
  // Asteroids and wreckage, tumbling slowly in a wide belt; never over the arena or close to it.
  const rockGeo = new THREE.IcosahedronGeometry(1, 3), rp = rockGeo.attributes.position, v = V3();
  for (let i = 0; i < rp.count; i++) { v.fromBufferAttribute(rp, i); const k = 0.72 + 0.2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + 0.13 * Math.sin(v.z * 6.3 + v.x * 4) + 0.06 * Math.sin(v.y * 13 + v.z * 9); rp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k * 1.15); }
  rockGeo.computeVertexNormals();
  const NR = 44, NW = 26; space.rockMax = NR; space.wreckMax = NW;
  const orbit = (min, max, size) => { const a = rand(0, Math.PI * 2), d = min + Math.pow(Math.random(), 1.5) * (max - min); return { a, d, y: rand(-0.32, 0.38) * d, s: size, w: V3(rand(-0.15, 0.15), rand(-0.15, 0.15), 0), r: V3(rand(0, 6), rand(0, 6), 0), drift: rand(0.0008, 0.003) }; };
  space.rockList = Array.from({ length: NR }, () => { const o = orbit(320, 1100, 0); const s = rand(0.004, 0.018) * o.d; o.s = V3(s, s, s); return o; });
  space.wreckList = Array.from({ length: NW }, () => orbit(190, 520, V3(rand(0.6, 5), rand(0.2, 0.8), rand(1, 7))));
  space.rocks = inst(rockGeo, new THREE.MeshStandardMaterial({ color: 0x4a423d, roughness: 0.95, metalness: 0.05, envMapIntensity: 0.15, fog: false }), space.rockList.map(() => [0, 0, 0, 1, 1, 1]));
  space.wreck = inst(unitBox, steel, space.wreckList.map(() => [0, 0, 0, 1, 1, 1]));
}
// Zenith seen from another map: the station itself with its elevator and wings, in a group to place, turn and scale (only on maps with `space`).
function zenithVista() { const g = buildVista('zenith'); g.add(space.station); space.station.visible = true; return g; }
function SKY_FADE() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildSpace() { if (!space.root) buildSpaceRoot(); space.root.add(space.station); space.station.visible = !MAP_DEF.theme; mapAdd(space.root); if (MAP_ID === 'zenith') mapAdd(space.mine ||= farAsteroid()); spaceQuality(); updateSpace(0); }
function spaceQuality() {
  if (!space.root) return; const k = settings.quality === 'low' ? 0.4 : settings.quality === 'medium' ? 0.7 : 1;
  space.rocks.count = Math.round(space.rockMax * k); space.wreck.count = Math.round(space.wreckMax * k);
  space.shuttles.forEach((s, i) => { s.g.visible = i < 6 * k; }); for (const e of space.escorts) e.visible = k > 0.5;
}
// Where the warship is: drops out of warp, cruises right over the station for three and a half minutes, warps out.
const SHIP = { cruise: 210, gap: 14, warp: 1.6, from: -430, to: 430, y: 118 };
const _spO = new THREE.Object3D(), _spA = V3(), _spB = V3();
function updateSpace(dt) {
  themeNow()?.update?.(dt);
  if (!MAP_DEF.space || !space.root) return;
  const t = space.t += dt;
  space.planet.material.uniforms.uDrift.value = Math.sin(t * 0.0006) * 0.02;
  // Warship (starts a third of the way in, so it's already coming over when the match begins)
  const S = SHIP, cyc = S.warp * 2 + S.cruise + S.gap, u = (t + S.cruise * 0.28) % cyc; let z, stretch = 1, vis = true;
  if (u < S.warp) { const k = 1 - u / S.warp; z = S.from - 2300 * k * k * k; stretch = 1 + 5 * k * k; }
  else if (u < S.warp + S.cruise) z = lerp(S.from, S.to, (u - S.warp) / S.cruise);
  else if (u < S.warp * 2 + S.cruise) { const k = (u - S.warp - S.cruise) / S.warp; z = S.to + 2300 * k * k * k; stretch = 1 + 5 * k * k; }
  else { vis = false; z = 0; }
  const yaw = 0.42; space.ship.visible = vis && !themeNow()?.aboard; space.ship.rotation.set(0, yaw + Math.PI, Math.sin(t * 0.07) * 0.02); space.ship.scale.set(1, 1, stretch);
  space.ship.position.set(Math.sin(yaw) * z, S.y + Math.sin(t * 0.11) * 1.5, Math.cos(yaw) * z);
  space.escorts.forEach((e, i) => { e.position.y += Math.sin(t * 0.09 + i * 2) * 0.4 * dt; });
  // Fighter squads: a fast pass on a gentle curve, then a pause, then another from a new direction.
  for (const q of space.squads) {
    if (q.wait > 0) { q.wait -= dt; q.g.visible = false; if (q.wait <= 0) { const a = rand(0, Math.PI * 2), off = rand(-90, 90), y = rand(26, 85); q.a.set(Math.cos(a) * 900 - Math.sin(a) * off, y + rand(-60, 120), Math.sin(a) * 900 + Math.cos(a) * off); q.b.set(-Math.cos(a) * 900 - Math.sin(a) * off, y + rand(-20, 160), -Math.sin(a) * 900 + Math.cos(a) * off); q.low = y; q.t = 0; q.dur = rand(9, 13); } continue; }
    q.t += dt; const k = q.t / q.dur; if (k >= 1) { q.wait = rand(5, 16); q.g.visible = false; continue; }
    const at = (k, o) => { o.lerpVectors(q.a, q.b, k); o.y = lerp(o.y, q.low, Math.sin(k * Math.PI)); return o; };
    at(k, _spA); at(Math.min(1, k + 0.01), _spB); q.g.visible = true; q.g.position.copy(_spA); q.g.lookAt(_spB); q.g.rotateY(Math.PI); q.g.rotateZ(Math.sin(k * 7 + q.dur) * 0.5);
  }
  for (const s of space.shuttles) {
    s.a += s.s * dt / Math.max(s.rx, s.rz); const f = s.s > 0 ? 0.02 : -0.02;
    s.g.position.set(Math.cos(s.a) * s.rx, s.y + Math.sin(s.a * 2) * s.bob, Math.sin(s.a) * s.rz);
    _spB.set(Math.cos(s.a + f) * s.rx, s.y + Math.sin((s.a + f) * 2) * s.bob, Math.sin(s.a + f) * s.rz); s.g.lookAt(_spB); s.g.rotateY(Math.PI);
  }
  // Climbers: two going up, two going down.
  for (let i = 0; i < 4; i++) { const k = (t * 0.035 + i / 4) % 1; _spO.position.set(0, -36 - (i % 2 ? k : 1 - k) * 200, 0); _spO.rotation.set(0, t * 0.1, 0); _spO.scale.setScalar(1); _spO.updateMatrix(); space.climbers.setMatrixAt(i, _spO.matrix); }
  space.climbers.instanceMatrix.needsUpdate = true;
  for (const [mesh, list] of [[space.rocks, space.rockList], [space.wreck, space.wreckList]]) {
    for (let i = 0; i < mesh.count; i++) { const o = list[i]; _spO.position.set(Math.cos(o.a + t * o.drift) * o.d, o.y, Math.sin(o.a + t * o.drift) * o.d); _spO.rotation.set(o.r.x + o.w.x * t, o.r.y + o.w.y * t, 0); _spO.scale.copy(o.s); _spO.updateMatrix(); mesh.setMatrixAt(i, _spO.matrix); }
    mesh.instanceMatrix.needsUpdate = true;
  }
  const on = t % 1.6 < 0.18; for (const b of space.blink) b.material.opacity = on ? 1 : 0.12;
}

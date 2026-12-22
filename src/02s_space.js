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

// The visible cap of the planet, painted once into two textures (surface; clouds), so each frame only reads them.
function bakePlanet(frag) {
  const t = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  t.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; ${GLSL_NOISE}
      void main(){ vec2 q = (vUv - 0.5) * ${PLANET_CAP}; vec3 n = vec3(q.x, sqrt(max(0.0, 1.0 - dot(q, q))), q.y) * 2.0; ${frag} }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(prev);
  quad.geometry.dispose(); mat.dispose();
  return t.texture;
}
function buildPlanet() {
  const surf = bakePlanet(`
    vec3 w = n * 5.0 + 1.6 * vec3(fbm(n * 6.0, 4), fbm(n * 6.0 + 9.0, 4), fbm(n * 6.0 + 23.0, 4));
    float e = fbm(w + 3.1, 9), land = smoothstep(0.495, 0.512, e), wet = fbm(n * 9.0 + 40.0, 6);
    vec3 sea = mix(vec3(0.010, 0.060, 0.150), vec3(0.030, 0.230, 0.300), smoothstep(0.42, 0.505, e));
    vec3 low = mix(vec3(0.34, 0.24, 0.13), vec3(0.08, 0.17, 0.07), smoothstep(0.42, 0.56, wet));
    vec3 ground = mix(low, vec3(0.30, 0.25, 0.22), smoothstep(0.56, 0.66, e)); ground = mix(ground, vec3(0.85), smoothstep(0.67, 0.73, e));
    ground *= 0.75 + 0.5 * fbm(n * 70.0, 5);
    gl_FragColor = vec4(mix(sea, ground, land), 1.0 - land);`);
  const cloud = bakePlanet(`
    vec3 w = n * 11.0 + 1.5 * vec3(fbm(n * 5.0 + 2.0, 4), 0.0, fbm(n * 5.0 + 31.0, 4));
    float c = fbm(w * vec3(1.0, 1.0, 1.7), 9), m = fbm(n * 3.0 + 60.0, 3);
    float a = smoothstep(0.545, 0.70, c + (m - 0.5) * 0.55);
    gl_FragColor = vec4(vec3(a), a);`);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 192, 48, 0, Math.PI * 2, 0, 0.42), new THREE.ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SPACE_SUN }, uSurf: { value: surf }, uCloud: { value: cloud }, uDrift: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vL; varying vec3 vV; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * position); vec4 wp = modelMatrix * vec4(position, 1.0); vV = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `
      uniform vec3 uSun; uniform sampler2D uSurf; uniform sampler2D uCloud; uniform float uDrift; varying vec3 vN; varying vec3 vL; varying vec3 vV;
      vec2 cap(vec3 n){ return n.xz / ${PLANET_CAP} + 0.5; }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        vec3 l = normalize(vL); vec4 s = texture2D(uSurf, cap(l));
        vec2 d = vec2(uDrift, uDrift * 0.4);
        float c = texture2D(uCloud, cap(l) + d).a, sh = texture2D(uCloud, cap(l + uSun * 0.003) + d).a;
        float sun = clamp(dot(n, uSun) * 1.5 + 0.12, 0.0, 1.0);
        float spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 40.0) * s.a * (1.0 - c);
        vec3 col = s.rgb * (1.0 - sh * 0.45) * sun * 1.15 + vec3(1.0, 0.85, 0.65) * spec * 0.7;
        col = mix(col, vec3(0.80, 0.86, 0.96) * (0.05 + sun * 0.9), c * 0.92);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 5.0);
        col = mix(col, vec3(0.18, 0.48, 1.05) * (0.25 + sun), clamp(rim * 0.95, 0.0, 1.0));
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
        gl_FragColor = vec4(mix(vec3(0.12, 0.35, 1.0), vec3(0.45, 0.8, 1.2), a) * a * sun * 1.5, 1.0);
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
    const b = 0.18 + Math.pow(Math.random(), 7) * 2.6; c.setHSL(Math.random() < 0.7 ? 0.6 : 0.08, 0.5 * Math.random(), 0.8).multiplyScalar(b); col.set([c.r, c.g, c.b], i * 3);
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
  return new THREE.ShaderMaterial({ fog: false, uniforms: { uSun: { value: SPACE_SUN }, uBase: { value: new THREE.Color(base) }, uWin: { value: win }, uDen: { value: density } },
    vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vW; void main(){ vL = position; vN = normal; vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uSun; uniform vec3 uBase; uniform vec3 uWin; uniform float uDen; varying vec3 vL; varying vec3 vN; varying vec3 vW;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 a = abs(vN); vec2 uv = a.y > a.x && a.y > a.z ? vL.xz : a.x > a.z ? vL.zy : vL.xy;
        vec2 pg = uv / vec2(9.0, 6.0), pc = floor(pg), pf = fract(pg);
        float seam = step(0.03, pf.x) * step(0.04, pf.y), tone = 0.72 + 0.4 * h2(pc);
        vec3 n = normalize(vW);
        vec3 light = vec3(1.0, 0.95, 0.88) * max(dot(n, uSun), 0.0) * 1.7 + vec3(0.12, 0.22, 0.40) * (0.5 - 0.5 * n.y) + 0.05;
        vec3 col = uBase * tone * mix(0.45, 1.0, seam) * light;
        vec2 g = uv / vec2(1.7, 2.6), c = floor(g), f = fract(g);
        float row = step(0.62, h2(vec2(c.y, 3.0))), w = step(0.2, f.x) * step(f.x, 0.8) * step(0.35, f.y) * step(f.y, 0.65);
        col += uWin * w * row * step(1.0 - uDen, h2(c + 5.0));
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
const glowMat = (color, k) => new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k), fog: false });
const ENGINE = new THREE.Color(0.25, 0.65, 1);

// A capital ship, nose toward -z, about 330 m long.
function buildWarship() {
  const ship = new THREE.Group(), G = [], glow = [], T = taper;
  G.push(T(46, 30, 30, 20, 150, 0, 0, 70), T(30, 20, 12, 7, 130, 0, -1, -70), T(12, 7, 3, 2, 30, 0, -1, -150));   // main hull
  G.push(T(20, 12, 13, 8, 90, 0, 20, 70), T(12, 14, 9, 8, 34, 0, 31, 88), T(22, 4, 18, 3, 12, 0, 39, 88), T(3, 16, 2, 12, 5, 0, 48, 92));   // superstructure, bridge, mast
  G.push(T(16, 9, 10, 5, 170, 0, -17, 50));                                                                          // keel
  for (const s of [-1, 1]) {
    G.push(T(18, 20, 12, 12, 100, s * 36, -2, 95), T(9, 5, 7, 4, 120, s * 24, 9, 0));                                 // engine blocks, shoulder armour
    G.push(T(26, 2.2, 8, 1.4, 60, s * 56, -4, 108));                                                                 // wings
    for (let i = 0; i < 5; i++) G.push(T(6, 4, 5, 3, 7, s * (18 - i * 1.6), 13 - i * 0.8, 30 - i * 34), T(0.8, 0.8, 0.6, 0.6, 16, s * (18 - i * 1.6), 14.5 - i * 0.8, 20 - i * 34));   // turrets
    for (let i = 0; i < 4; i++) G.push(T(4, 7, 4, 7, 14, s * 24, -9, 20 + i * 24));                                   // ribs
    for (const y of [-7, 4]) glow.push(T(11, 7, 11, 7, 1.5, s * 36, y, 145.6));
    glow.push(T(0.5, 0.7, 0.5, 0.7, 150, s * 23.3, 1, 70));                                                          // running light strips
  }
  for (const [x, y] of [[-12, 4], [12, 4], [0, -7]]) glow.push(T(13, 9, 13, 9, 1.5, x, y, 145.6));
  ship.add(new THREE.Mesh(mergeGeo(G), hullMat(0x596377)));
  ship.add(new THREE.Mesh(mergeGeo(glow), glowMat(ENGINE, 5)));
  // The open hangar underneath, facing the arena.
  ship.add(new THREE.Mesh(mergeGeo([T(9, 0.6, 9, 0.6, 46, 0, -22.4, 60)]), glowMat(new THREE.Color(1, 0.55, 0.2), 2.6)));
  const flame = new THREE.MeshBasicMaterial({ map: TEX.glow, color: ENGINE.clone().multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  for (const [x, y, w] of [[-36, -1, 26], [36, -1, 26], [0, 0, 40]]) for (const r of [0, Math.PI / 2]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(120, w), flame); m.rotation.set(0, Math.PI / 2, 0); m.rotateX(r); m.position.set(x, y, 160); ship.add(m);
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
  const fg = FIGHTER_GEO(), fm = hullMat(0x8f98ab, new THREE.Color(0, 0, 0), 0), trailMat = new THREE.MeshBasicMaterial({ map: TEX.glow, color: ENGINE.clone().multiplyScalar(2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const fGlow = new THREE.Mesh(mergeGeo([taper(0.9, 0.9, 0.9, 0.9, 0.3, -1.7, 0, 4.4), taper(0.9, 0.9, 0.9, 0.9, 0.3, 1.7, 0, 4.4)]), glowMat(ENGINE, 6));
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.visible = false;
    for (const [x, y, z] of [[0, 0, 0], [-13, -2, 11], [13, -2, 11]]) {
      const f = new THREE.Group(); f.add(new THREE.Mesh(fg, fm), fGlow.clone());
      for (const r of [0, Math.PI / 2]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(64, 1.8), trailMat); t.rotation.y = Math.PI / 2; t.rotateX(r); t.position.z = 26; f.add(t); }
      f.position.set(x, y, z); g.add(f);
    }
    root.add(g); space.squads.push({ g, t: 0, dur: 0, wait: 3 + i * 6, a: V3(), b: V3(), bow: 0 });
  }
  const sg = SHUTTLE_GEO(), sm = hullMat(0x9a8f7a, new THREE.Color(1.6, 1.2, 0.7), 0.5), sGlow = mergeGeo([taper(1.3, 1.3, 1.3, 1.3, 0.3, -3, -0.6, 6.6), taper(1.3, 1.3, 1.3, 1.3, 0.3, 3, -0.6, 6.6)]), sgm = glowMat(NEON.orange, 4);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(sg, sm), new THREE.Mesh(sGlow, sgm)); root.add(g);
    space.shuttles.push({ g, rx: rand(95, 210), rz: rand(100, 220), y: rand(-45, 45), bob: rand(6, 22), a: i * 1.05, s: rand(9, 16) * (i % 2 ? 1 : -1) });
  }

  // The space elevator: a glowing cable from the reactor down to the planet, with climber cars on it.
  const DROP = PLANET_ALT + 60, steel = new THREE.MeshStandardMaterial({ color: 0x59616f, metalness: 0.8, roughness: 0.4, envMapIntensity: 0.5, fog: false });
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(13, 4, 26, 8, 1), steel); bell.position.y = -17; bell.rotation.y = Math.PI / 8; root.add(bell);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, DROP, 10, 1, true), glowMat(NEON.cyan, 3.2)); cable.position.y = -28 - DROP / 2; root.add(cable);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3, rail = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.12, DROP, 6, 1, true), steel); rail.position.set(Math.cos(a) * 3.4, -28 - DROP / 2, Math.sin(a) * 3.4); root.add(rail); }
  const O = new THREE.Object3D(), inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, sx, sy, sz, ry = 0, rx = 0], i) => { O.position.set(x, y, z); O.scale.set(sx, sy, sz); O.rotation.set(rx, ry, 0); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }); m.frustumCulled = false; root.add(m); return m; };
  inst(new THREE.TorusGeometry(3.6, 0.22, 6, 24), glowMat(NEON.cyan, 1.6), Array.from({ length: 14 }, (_, i) => [0, -36 - i * 17, 0, 1, 1, 1, 0, Math.PI / 2]));
  space.climbers = inst(new THREE.CylinderGeometry(3, 3, 7, 8), hullMat(0x9aa3b5, new THREE.Color(1.8, 1.3, 0.7), 0.9), Array.from({ length: 4 }, () => [0, -60, 0, 1, 1, 1]));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 26, 12, 1, true), new THREE.MeshBasicMaterial({ map: SKY_FADE(), color: NEON.cyan.clone().multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 22; root.add(beam);   // the reactor's exhaust: marks the middle of the map from anywhere

  // The station's outer works: solar wings on booms, truss spars, antenna masts. At least 16 m from any ledge.
  const panels = [], spars = [], frames = [];
  for (const s of [-1, 1]) {
    for (const z of [-33, 0, 33]) {
      spars.push([s * 74, -3.2, z, 52, 0.7, 0.7]);
      for (const dz of [-6, 6]) { panels.push([s * 84, -3, z + dz, 38, 0.25, 10]); frames.push([s * 84, -3.05, z + dz, 38.8, 0.18, 10.6]); }
    }
    spars.push([0, -3.4, s * 74, 0.9, 0.9, 40], [s * 10, 3, s * 90, 0.5, 22, 0.5], [0, -3.4, s * 92, 26, 0.9, 0.9], [-s * 10, 0, s * 90, 0.4, 14, 0.4]);
  }
  const cellTex = canvasTex(256, (g, s) => { g.fillStyle = '#0a1638'; g.fillRect(0, 0, s, s); g.fillStyle = '#16306e'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) g.fillRect(x * s / 4 + 3, y * s / 4 + 3, s / 4 - 6, s / 4 - 6); g.fillStyle = '#7f94c855'; for (let x = 0; x < 16; x++) g.fillRect(x * s / 16, 0, 1, s); }, 8, 2);
  inst(unitBox, new THREE.MeshStandardMaterial({ map: cellTex, metalness: 0.6, roughness: 0.25, emissive: 0x0a1a44, emissiveIntensity: 0.5, fog: false }), panels);
  inst(unitBox, steel, [...spars, ...frames]);
  for (const s of [-1, 1]) { const dish = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 10, 0, Math.PI * 2, 0, 0.9), new THREE.MeshStandardMaterial({ color: 0xaab2c0, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide, fog: false })); dish.position.set(-s * 10, 6, s * 90); dish.rotation.set(s * 2.2, 0, 0.4); root.add(dish); }
  for (const [x, y, z] of [[10, 14.4, 90], [-10, 14.4, -90], [-100, -2, 0], [100, -2, 0], [-100, -2, 33], [100, -2, -33]]) {
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(5, 0.5, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); b.position.set(x, y, z); b.scale.setScalar(3); root.add(b); space.blink.push(b);
  }

  // Asteroids and wreckage, tumbling slowly in a wide belt; never over the arena or close to it.
  const rockGeo = new THREE.IcosahedronGeometry(1, 3), rp = rockGeo.attributes.position, v = V3();
  for (let i = 0; i < rp.count; i++) { v.fromBufferAttribute(rp, i); const k = 0.72 + 0.2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + 0.13 * Math.sin(v.z * 6.3 + v.x * 4) + 0.06 * Math.sin(v.y * 13 + v.z * 9); rp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k * 1.15); }
  rockGeo.computeVertexNormals();
  const NR = 90, NW = 60; space.rockMax = NR; space.wreckMax = NW;
  const orbit = (min, max, size) => { const a = rand(0, Math.PI * 2), d = min + Math.pow(Math.random(), 1.5) * (max - min); return { a, d, y: rand(-0.32, 0.38) * d, s: size, w: V3(rand(-0.15, 0.15), rand(-0.15, 0.15), 0), r: V3(rand(0, 6), rand(0, 6), 0), drift: rand(0.0008, 0.003) }; };
  space.rockList = Array.from({ length: NR }, () => { const o = orbit(170, 1000, 0); const s = rand(0.008, 0.032) * o.d; o.s = V3(s, s, s); return o; });
  space.wreckList = Array.from({ length: NW }, () => orbit(125, 420, V3(rand(0.6, 5), rand(0.2, 0.8), rand(1, 7))));
  space.rocks = inst(rockGeo, new THREE.MeshStandardMaterial({ color: 0x4a423d, roughness: 0.95, metalness: 0.05, envMapIntensity: 0.15, fog: false }), space.rockList.map(() => [0, 0, 0, 1, 1, 1]));
  space.wreck = inst(unitBox, steel, space.wreckList.map(() => [0, 0, 0, 1, 1, 1]));
}
function SKY_FADE() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildSpace() { if (!space.root) buildSpaceRoot(); mapAdd(space.root); spaceQuality(); updateSpace(0); }
function spaceQuality() {
  if (!space.root) return; const k = settings.quality === 'low' ? 0.4 : settings.quality === 'medium' ? 0.7 : 1;
  space.rocks.count = Math.round(space.rockMax * k); space.wreck.count = Math.round(space.wreckMax * k);
  space.shuttles.forEach((s, i) => { s.g.visible = i < 6 * k; }); for (const e of space.escorts) e.visible = k > 0.5;
}
// Where the warship is: drops out of warp, cruises right over the station for three and a half minutes, warps out.
const SHIP = { cruise: 210, gap: 14, warp: 1.6, from: -430, to: 430, y: 118 };
const _spO = new THREE.Object3D(), _spA = V3(), _spB = V3();
function updateSpace(dt) {
  if (!MAP_DEF.space || !space.root) return;
  const t = space.t += dt;
  space.planet.material.uniforms.uDrift.value = Math.sin(t * 0.0006) * 0.02;
  // Warship (starts a third of the way in, so it's already coming over when the match begins)
  const S = SHIP, cyc = S.warp * 2 + S.cruise + S.gap, u = (t + S.cruise * 0.28) % cyc; let z, stretch = 1, vis = true;
  if (u < S.warp) { const k = 1 - u / S.warp; z = S.from - 2300 * k * k * k; stretch = 1 + 5 * k * k; }
  else if (u < S.warp + S.cruise) z = lerp(S.from, S.to, (u - S.warp) / S.cruise);
  else if (u < S.warp * 2 + S.cruise) { const k = (u - S.warp - S.cruise) / S.warp; z = S.to + 2300 * k * k * k; stretch = 1 + 5 * k * k; }
  else { vis = false; z = 0; }
  const yaw = 0.42; space.ship.visible = vis; space.ship.rotation.set(0, yaw + Math.PI, Math.sin(t * 0.07) * 0.02); space.ship.scale.set(1, 1, stretch);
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

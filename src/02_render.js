
// =====================================================================  renderer, scenes, post
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1b0c33, 0.0042);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 3000);
camera.rotation.order = 'YXZ';
scene.add(camera);

const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);

const pmrem = new THREE.PMREMGenerator(renderer);
// What shiny things reflect: a small scene per map (sky, sun or light panels, neon), baked once each.
//   top / mid / low: colours overhead, at the horizon and below; lights: [x, y, z, width, height, colour, strength]
const ENVS = {
  city: { top: 0x6a5f96, mid: 0xb08a9c, low: 0x5a5a70, k: 2.1, lights: [[-11, 6, -15, 6, 6, 0xffb48c, 14], [14, 4, 2, 1, 16, 0x7fdcff, 8], [-4, 4, 15, 16, 1, 0xff86a4, 6], [5, 14, 0, 9, 4, 0xc4bcff, 8]] },
  office: { top: 0x8a8494, mid: 0x968c98, low: 0x5c5862, k: 2.1, lights: [[-6, 12, -8, 3, 9, 0xfff0dc, 12], [-6, 12, 7, 3, 9, 0xfff0dc, 12], [6, 12, -8, 3, 9, 0xfff0dc, 12], [6, 12, 7, 3, 9, 0xfff0dc, 12], [-17, 4, 0, 26, 6, 0xffb48c, 4]] },
  space: { top: 0x55596a, mid: 0x7d8394, low: 0x6f86a4, k: 2.1, lights: [[9, 11, 9, 4, 4, 0xfff4e4, 40], [-14, 4, 0, 1, 18, 0x7fdcff, 8], [2, 4, -15, 18, 1, 0xff9cb0, 5], [-6, 13, -7, 10, 4, 0xc4d2f4, 10]] },
};
const envCache = {};
function envFor(name) {
  if (envCache[name]) return envCache[name];
  const E = ENVS[name], s = new THREE.Scene(), c = h => new THREE.Color(h).multiplyScalar(E.k);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: c(E.top) }, b: { value: c(E.mid) }, d: { value: c(E.low) } },
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 v; uniform vec3 a, b, d; void main(){ float y = normalize(v).y; gl_FragColor = vec4(y > 0.0 ? mix(b, a, pow(y, 0.55)) : mix(b, d, pow(-y, 0.45)), 1.0); }' })));
  for (const [x, y, z, w, h, col, k] of E.lights) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
  const t = pmrem.fromScene(s, 0.02).texture; s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return envCache[name] = t;
}

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const mainPass = new RenderPass(scene, camera);
const vmPass = new RenderPass(vmScene, vmCamera);
vmPass.clear = false;
vmPass.clearDepth = true;
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.5, 0.92);
composer.addPass(mainPass);
composer.addPass(vmPass);
composer.addPass(bloom);
// Damage screen: the hurter you are, the more the view desaturates, closes in with dark red at the edges,
// splits colour and blurs a little; a fresh hit flashes the edges. Clears as you heal.
const hurtPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, uHit: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uHurt, uHit, uPulse, uTime, uAspect; varying vec2 vUv;
    float hash(float n) { return fract(sin(n) * 43758.5453); }
    float noise1(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
    void main() {
      vec2 c = vUv - 0.5; c.x *= uAspect;
      float r = length(c), ang = atan(c.y, c.x);
      float h = uHurt;
      // Chromatic split and a light radial blur that grow with damage.
      vec2 dir = (vUv - 0.5) * (0.010 * h * h + 0.004 * uHit);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + dir).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - dir).b;
      vec3 blur = (texture2D(tDiffuse, vUv + dir * 2.5).rgb + texture2D(tDiffuse, vUv - dir * 2.5).rgb) * 0.5;
      col = mix(col, blur, 0.35 * h * h);
      // Drain the colour.
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l), 0.7 * h);
      // Ragged blood vignette that creeps inward with damage and throbs with the heartbeat.
      float ragged = noise1(ang * 3.0 + 1.7) * 0.5 + noise1(ang * 7.0 + uTime * 0.05) * 0.3 + noise1(ang * 15.0) * 0.2;
      float reach = mix(0.95, 0.38, h) - ragged * 0.12 * h - uPulse * 0.05 * h;
      float edge = smoothstep(reach, reach + 0.32, r);
      vec3 blood = vec3(0.11, 0.0, 0.006);
      col = mix(col, blood * (0.6 + 0.4 * l), clamp(edge * (0.35 + 0.65 * h) * step(0.001, h), 0.0, 0.95));
      // Hit flash at the edges.
      col += vec3(0.55, 0.02, 0.04) * uHit * smoothstep(0.4, 1.0, r);
      // Overall darkening near death.
      col *= 1.0 - 0.35 * h * h - 0.1 * uPulse * h;
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(hurtPass);
composer.addPass(new OutputPass());

let baseHFov = 100;
// FOV settings are horizontal degrees on a 16:9 screen. The vertical angle is derived from that once, so
// resizing the window never zooms the view in or out: a wider window just shows more at the sides (Hor+).
const FOV_ASPECT = 16 / 9;
function vfov(hfovDeg, aspect = FOV_ASPECT) { return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfovDeg) / 2) / aspect)); }
// Dynamic resolution: drops render scale if the frame rate sags, raises it again when there is headroom.
const perf = { scale: 1, frames: 0, time: 0, worst: [], slow: 0, fast: 0, cooldownUntil: 0, ceiling: 1, lastDrop: 0 };
// Dynamic resolution. Changing it reallocates every render target, which costs a visible hitch, so it is
// rare and deliberate: it only drops after sustained slow frames, only climbs back with real headroom, never
// retries a resolution that was too slow for a while, and never switches mid aim-transition or while firing.
function trackPerf(rawDt, busy) {
  perf.frames++; perf.time += rawDt;
  if (rawDt > 0 && rawDt < 0.25) perf.worst.push(rawDt);
  if (perf.time < 1.5) return;
  const fps = perf.frames / perf.time, T = performance.now() / 1000;
  perf.worst.sort((a, b) => a - b);
  const p90 = perf.worst[Math.floor(perf.worst.length * 0.9)] || rawDt;
  perf.frames = 0; perf.time = 0; perf.worst.length = 0;
  perf.slow = fps < 50 ? perf.slow + 1 : 0;
  perf.fast = fps > 58 && p90 < 1 / 50 ? perf.fast + 1 : 0;
  if (busy || T < perf.cooldownUntil) return;
  const old = perf.scale;
  // The ceiling remembers the lowest resolution that ran too slow and creeps back up only very slowly.
  if (T - perf.lastDrop > 90 && perf.ceiling < 1) { perf.ceiling = Math.min(1, perf.ceiling + 0.03); perf.lastDrop = T; }
  if ((perf.slow >= 2 || fps < 36) && perf.scale > 0.55) {
    perf.ceiling = Math.min(perf.ceiling, perf.scale - 0.05); perf.lastDrop = T;
    perf.scale = Math.max(0.55, perf.scale - (fps < 36 ? 0.2 : 0.1));
  } else if (perf.fast >= 4 && perf.scale < perf.ceiling - 0.005) {
    perf.scale = Math.min(perf.ceiling, perf.scale + 0.1);
  }
  if (old !== perf.scale) { perf.slow = perf.fast = 0; perf.cooldownUntil = T + 8; resize(); }
}
function resize() {
  const w = innerWidth, h = innerHeight, q = QUALITY[settings.quality];
  const budget = Math.sqrt(q.mp * 1e6 / Math.max(1, w * h));   // pixel-ratio cap from the megapixel budget
  const pr = Math.max(0.5, Math.min(devicePixelRatio || 1, q.pr, budget) * perf.scale);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = vmCamera.aspect = w / h; hurtPass.uniforms.uAspect.value = w / h;
  camera.updateProjectionMatrix(); vmCamera.updateProjectionMatrix();
  hud.resize();
}

// =====================================================================  procedural textures
function canvasTex(size, draw, repeatX = 1, repeatY = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noiseFill(g, s, base, amount) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const img = g.getImageData(0, 0, s, s), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}
function panels(g, s, n, seam, light) {
  const step = s / n;
  g.strokeStyle = seam; g.lineWidth = Math.max(2, s / 200);
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, s); g.stroke(); g.beginPath(); g.moveTo(0, i * step); g.lineTo(s, i * step); g.stroke(); }
  g.strokeStyle = light; g.lineWidth = 1;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * step + 2, 0); g.lineTo(i * step + 2, s); g.stroke(); g.beginPath(); g.moveTo(0, i * step + 2); g.lineTo(s, i * step + 2); g.stroke(); }
  g.fillStyle = seam;
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (const [ox, oy] of [[6, 6], [step - 6, 6], [6, step - 6], [step - 6, step - 6]]) { g.beginPath(); g.arc(x * step + ox, y * step + oy, s / 256, 0, 7); g.fill(); }
}
const TEX = {   // (map surfaces: 01t_surfaces.js)
  glow: canvasTex(128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, '#ffffffaa'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }),
};
function bannerTex(text, color) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#05030c'; g.fillRect(0, 0, 1024, 256);
  const gr = g.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, color + '00'); gr.addColorStop(0.5, color + '55'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#ffffff'; g.font = '700 128px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 30; g.fillText(text, 512, 132);
  g.fillStyle = color; for (let y = 0; y < 256; y += 6) { g.globalAlpha = 0.12; g.fillRect(0, y, 1024, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// =====================================================================  materials
const MAT = {
  deck: worn(new THREE.MeshStandardMaterial({ ...SURF.deck, metalness: 0.75, roughness: 0.67 })),
  wall: worn(new THREE.MeshStandardMaterial({ ...SURF.wall, metalness: 0.6, roughness: 0.88 })),
  tower: worn(new THREE.MeshStandardMaterial({ ...SURF.tower, metalness: 0.9, roughness: 0.44 })),
  plat: worn(new THREE.MeshStandardMaterial({ ...SURF.plat, metalness: 0.55, roughness: 0.79 })),
  cover: worn(new THREE.MeshStandardMaterial({ ...SURF.cover, metalness: 0.5, roughness: 0.88 })),
  chrome: new THREE.MeshStandardMaterial({ color: 0x15161c, metalness: 1, roughness: 0.18, envMapIntensity: 1.2 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9cc8ff, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.4, transparent: true, opacity: 0.13, depthWrite: false }),
  ceiling: new THREE.MeshStandardMaterial({ map: SURF.wall.map, normalMap: SURF.wall.normalMap, color: 0x8a8f9c, metalness: 0.3, roughness: 0.7, envMapIntensity: 0.2 }),
};
function neonMat(color, k) { return new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k) }); }
const NEON = { cyan: new THREE.Color(0.05, 0.8, 1), red: new THREE.Color(1, 0.08, 0.3), orange: new THREE.Color(1, 0.38, 0.04), green: new THREE.Color(0.2, 1, 0.45), violet: new THREE.Color(0.55, 0.2, 1) };

// =====================================================================  lights
const hemi = new THREE.HemisphereLight(0x7a5cff, 0x0c0e16, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xff9b7d, 2.6);
const SUN_DIR = V3(-0.55, 0.32, -0.77).normalize();
sun.position.copy(SUN_DIR).multiplyScalar(80);
sun.shadow.camera.left = sun.shadow.camera.bottom = -48;
sun.shadow.camera.right = sun.shadow.camera.top = 48;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 220;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x6f8cff, 0.6);
rim.position.set(40, 60, 50);
scene.add(rim);

const FLASHES = [];
for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 14, 2); scene.add(l); FLASHES.push({ light: l, t: 0, life: 1, peak: 0 }); }
let flashIdx = 0;
// Through a scope a glow made for the normal view fills the screen (a kill's is 5 m wide), so glows shrink and dim as you zoom.
function zoomK() { return clamp(Math.tan(camera.fov * Math.PI / 360) / 0.6 * 1.3, 0.3, 1); }
function flash(pos, color, peak = 40, life = 0.12, dist = 14) {
  peak *= zoomK();
  const f = FLASHES[flashIdx++ % FLASHES.length];
  f.light.position.copy(pos); f.light.color.copy(color); f.light.distance = dist; f.peak = peak; f.life = life; f.t = 0;
}

function applyQuality() {
  const q = QUALITY[settings.quality];
  const shadowsOn = q.shadows > 0;
  if (renderer.shadowMap.enabled !== shadowsOn || sun.shadow.mapSize.x !== q.shadows) {
    renderer.shadowMap.enabled = shadowsOn;
    sun.castShadow = shadowsOn;
    if (shadowsOn) sun.shadow.mapSize.set(q.shadows, q.shadows);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
  }
  bloom.enabled = q.bloom;
  spaceQuality();
  if (world.city) world.city.count = world.caps.count = Math.min(q.city, world.cityMax);
  resize();
}

// =====================================================================  arena geometry
const world = { city: null, caps: null, cityMax: 0, traffic: null, cars: [], pylons: [], pads: [], beacons: [] };
// Everything that belongs to the current map lives under mapRoot, so switching maps can clear and rebuild it.
world.mapRoot = new THREE.Group(); scene.add(world.mapRoot);
function mapAdd(...objs) { world.mapRoot.add(...objs); }
const unitBox = new THREE.BoxGeometry(1, 1, 1);
function instanced(geo, mat, list, shadows = true) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const o = new THREE.Object3D();
  list.forEach((b, i) => { o.position.set(b[0], b[1], b[2]); o.scale.set(b[3], b[4], b[5]); o.rotation.set(0, b[6] || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.count = list.length;
  m.castShadow = m.receiveShadow = shadows;
  mapAdd(m);
  return m;
}

// A read-only view of any map's rows, so the same builder can draw the playable map or, for indoor maps,
// a decorative copy of another map out of the window (offset in the world, no collision, no lights).
function mapView(rows) {
  const w = rows[0].length, h = rows.length;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '#' : rows[y][x]);
  return { w, h, at, walkable: (x, y) => '.abj'.includes(at(x, y)), hasFloor: (x, y) => at(x, y) !== '~' && x >= 0 && y >= 0 && x < w && y < h,
    toWorld: (x, y, hh = 0, out = V3()) => out.set((x - w / 2 + 0.5) * CELL, hh, (y - h / 2 + 0.5) * CELL) };
}
function buildArena(M = MAP, off = V3(), decor = false) {
  const deck = [], walls = [], towers = [], plats = [], cover = [], pylons = [];
  const nNorth = [], nSouth = [], nVoid = [], nSeams = [], rings = [], pads = [];
  const T = 0.06;
  const strips = (x, y, z, h, isExposed) => {
    const arr = y < M.h / 2 ? nNorth : nSouth, p = M.toWorld(x, y).add(off);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!isExposed(M.at(x + dx, y + dy)) || x + dx < 0 || y + dy < 0 || x + dx >= M.w || y + dy >= M.h) continue;
      arr.push([p.x + dx * (CELL / 2 + T / 2), z, p.z + dy * (CELL / 2 + T / 2), dx ? T : CELL, h, dx ? CELL : T]);
    }
  };
  const windows = [], mullions = [];
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const c = M.at(x, y), p = M.toWorld(x, y).add(off);
    if (!M.hasFloor(x, y)) continue;
    deck.push([p.x, p.y - 2, p.z, CELL, 4, CELL]);
    if (c === '#') { walls.push([p.x, p.y + 2.5, p.z, CELL, 5, CELL]); strips(x, y, p.y + 4.4, 0.14, n => n !== '#' && n !== 'W'); }
    if (c === 'W') {   // floor-to-ceiling glass: a thin pane in the middle of the cell, framed at each cell edge
      const outer = x === 0 || y === 0 || x === M.w - 1 || y === M.h - 1;
      const alongZ = x === 0 || x === M.w - 1;
      if (!outer) {   // a window inside the map: a solid block of armoured glass, the same size as what stops you
        windows.push([p.x, p.y + 2.5, p.z, CELL - 0.02, 5, CELL - 0.02]);
        mullions.push([p.x, p.y + 0.15, p.z, CELL + 0.06, 0.3, CELL + 0.06], [p.x, p.y + 4.85, p.z, CELL + 0.06, 0.3, CELL + 0.06]);
        continue;
      }
      windows.push([p.x, p.y + 2.5, p.z, alongZ ? 0.06 : CELL, 5, alongZ ? CELL : 0.06]);
      mullions.push([p.x + (alongZ ? 0 : -CELL / 2), p.y + 2.5, p.z + (alongZ ? -CELL / 2 : 0), 0.18, 5, 0.18]);
      mullions.push([p.x, p.y + 0.08, p.z, alongZ ? 0.3 : CELL, 0.16, alongZ ? CELL : 0.3]);
    }
    if (c === 'H') { towers.push([p.x, p.y + 4.5, p.z, CELL, 9, CELL]); strips(x, y, p.y + 3.2, 0.1, n => n !== 'H'); strips(x, y, p.y + 8.82, 0.18, n => n !== 'H'); }
    if (c === 'P') { plats.push([p.x, p.y + 1.25, p.z, CELL, 2.5, CELL]); strips(x, y, p.y + 2.44, 0.12, n => n !== 'P'); }
    if (c === 'm') { cover.push([p.x, p.y + 0.95, p.z, CELL * 0.8, 1.9, CELL * 0.8]); }
    if (c === 'c') { cover.push([p.x, p.y + 0.525, p.z, CELL * 0.85, 1.05, CELL * 0.55]); (y < M.h / 2 ? nNorth : nSouth).push([p.x, p.y + 1.07, p.z, CELL * 0.86, 0.04, 0.06]); }
    if (c === 'L') {
      pylons.push([p.x, p.y + 3.25, p.z, 0.7, 6.5, 0.7]);
      for (let ry = 0.9; ry < 6.5; ry += 1.1) rings.push([p.x, p.y + ry, p.z, 0.84, 0.1, 0.84]);
      if (!decor) { const l = new THREE.PointLight(NEON.violet, 26, 22, 2); l.position.set(p.x, 6.1, p.z); mapAdd(l); world.pylons.push(l); }
    }
    if (c === 'j') { pads.push([p.x, p.y + 0.04, p.z, 2.2, 0.08, 2.2]); if (!decor) world.pads.push(p.clone()); }
    if (M.walkable(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (M.at(x + dx, y + dy) === '~') nVoid.push([p.x + dx * (CELL / 2 - 0.05), p.y + 0.02, p.z + dy * (CELL / 2 - 0.05), dx ? 0.1 : CELL, 0.04, dx ? CELL : 0.1]);
    }
  }
  for (let line = 4; line < M.w; line += 4) for (let r = 0; r < M.h; r++) {
    if (M.walkable(line - 1, r) && M.walkable(line, r)) { const p = M.toWorld(line, r).add(off); nSeams.push([p.x - CELL / 2, p.y + 0.01, p.z, 0.05, 0.02, CELL]); }
    if (M.walkable(r, line - 1) && M.walkable(r, line)) { const p = M.toWorld(r, line).add(off); nSeams.push([p.x, p.y + 0.01, p.z - CELL / 2, CELL, 0.02, 0.05]); }
  }
  instanced(unitBox, MAT.deck, deck);
  instanced(unitBox, MAT.wall, walls);
  if (windows.length) { instanced(unitBox, MAT.glass, windows, false); instanced(unitBox, MAT.chrome, mullions); }
  instanced(unitBox, MAT.tower, towers);
  instanced(unitBox, MAT.plat, plats);
  instanced(unitBox, MAT.cover, cover);
  instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 20), MAT.chrome, pylons);
  instanced(unitBox, neonMat(NEON.red, 2.6), nNorth, false);
  instanced(unitBox, neonMat(NEON.cyan, 2.6), nSouth, false);
  instanced(unitBox, neonMat(NEON.orange, 4), nVoid, false);
  instanced(unitBox, neonMat(NEON.violet, 1.6), nSeams, false);
  instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), neonMat(NEON.violet, 4), rings, false);
  const padMesh = instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), neonMat(NEON.green, 1.5), pads, false);

  if (decor) return;
  world.padMesh = padMesh;
  // Team banners over the end walls.
  const B = MAP_DEF.banners;
  for (const [team, z, rotY] of [[1, -MAP.h / 2 * CELL + CELL + 0.2, 0], [0, MAP.h / 2 * CELL - CELL - 0.2, Math.PI]]) {
    for (const x of B.xs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(B.w, B.h), new THREE.MeshBasicMaterial({ map: bannerTex(TEAM_NAME[team], TEAM_CSS[team]), color: new THREE.Color(2.2, 2.2, 2.2), transparent: true }));
      m.position.set(x, B.y, z); m.rotation.y = rotY; mapAdd(m);
    }
  }
  if (MAP_DEF.indoor) buildInterior();
}

// =====================================================================  megacity, sky, planet
const cityMat = new THREE.ShaderMaterial({
  fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uBase: { value: new THREE.Color(0.012, 0.012, 0.022) }, uWin: { value: new THREE.Color(1.6, 0.95, 0.55) }, uWin2: { value: new THREE.Color(0.4, 1.1, 2.0) } }]),
  vertexShader: `
    varying vec3 vWP; varying vec3 vN;
    #include <fog_pars_vertex>
    void main(){
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWP = wp.xyz; vN = mat3(modelMatrix * instanceMatrix) * normal;
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform vec3 uBase; uniform vec3 uWin; uniform vec3 uWin2;
    varying vec3 vWP; varying vec3 vN;
    #include <fog_pars_fragment>
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 n = normalize(vN);
      vec3 col = uBase * (0.6 + 0.4 * max(n.y, 0.0));
      if (abs(n.y) < 0.5) {
        vec2 uv = abs(n.x) > 0.5 ? vWP.zy : vWP.xy;
        vec2 g = uv / vec2(2.4, 3.4);
        vec2 cell = floor(g), f = fract(g);
        float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.72);
        float h = hash(cell + floor(vWP.xz * 0.013) * 17.0);
        float lit = step(0.58, h);
        vec3 wc = h > 0.93 ? uWin2 : uWin;
        col += wc * win * lit * (0.45 + 0.9 * hash(cell + 7.3));
      }
      gl_FragColor = vec4(col, 1.0);
      #include <fog_fragment>
    }`,
});

// Indoor maps: a ceiling with light panels, the tower's floor slab and facade around the glass, warmer
// interior fill light, and Skydock 9 hanging in the sky out of the west windows.
const SKYDOCK_VIEW = V3(-128, -17, 6);
function buildInterior() {
  const Wd = MAP.w * CELL, Dp = MAP.h * CELL, C = MAP.ceiling;
  const ceil = new THREE.Mesh(unitBox, MAT.ceiling); ceil.scale.set(Wd, 0.4, Dp); ceil.position.set(0, C + 0.2, 0); ceil.receiveShadow = true; mapAdd(ceil);
  // Light panels in a grid over the walkable floor, plus a glowing trim where ceiling meets glass.
  const panels = [];
  for (let y = 1; y < MAP.h - 1; y += 2) for (let x = 1; x < MAP.w - 1; x += 3) if (MAP.walkable(x, y)) { const p = MAP.toWorld(x, y); panels.push([p.x, C - 0.02, p.z, 1.6, 0.04, 0.5]); }
  instanced(unitBox, neonMat(new THREE.Color(1, 0.93, 0.82), 2.2), panels, false);
  instanced(unitBox, neonMat(NEON.cyan, 2.2), [[-Wd / 2 + 0.3, C - 0.15, 0, 0.08, 0.08, Dp], [Wd / 2 - 0.3, C - 0.15, 0, 0.08, 0.08, Dp]], false);
  // Outside: the tower keeps going above and below this floor (dark facade with lit window bands).
  const facade = [];
  for (const sx of [-1, 1]) {
    facade.push([sx * (Wd / 2 + 0.6), -60, 0, 1, 118, Dp + 2]);       // below
    facade.push([sx * (Wd / 2 + 0.6), C + 40, 0, 1, 79, Dp + 2]);     // above
  }
  facade.push([0, -60, -(Dp / 2 + 0.6), Wd + 2, 238, 1], [0, -60, Dp / 2 + 0.6, Wd + 2, 238, 1]);
  instanced(unitBox, cityMat, facade);
  const fill = new THREE.DirectionalLight(0xffe2c4, 0.55); fill.position.set(20, 40, 30); mapAdd(fill);
  // Skydock 9, seen through the west windows: the real map's layout, rebuilt as scenery.
  buildArena(mapView(MAPS.skydock.rows), SKYDOCK_VIEW, true);
  // A big holo sign over it, facing the tower, so you know what you're looking at.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(46, 9), new THREE.MeshBasicMaterial({ map: bannerTex('SKYDOCK 9', '#22d3ff'), color: new THREE.Color(2.4, 2.4, 2.4), transparent: true, depthWrite: false }));
  sign.position.set(SKYDOCK_VIEW.x + 20, SKYDOCK_VIEW.y + 24, SKYDOCK_VIEW.z); sign.rotation.y = Math.PI / 2; mapAdd(sign);
}

function buildCity() {
  const N = 260;
  world.cityMax = N;
  const city = new THREE.InstancedMesh(unitBox, cityMat, N);
  const caps = new THREE.InstancedMesh(unitBox, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4) }), N);
  const o = new THREE.Object3D(), col = new THREE.Color();
  const arenaR = MAP.w * CELL * 0.8;
  for (let i = 0; i < N; i++) {
    let a, d, x, z, tries = 0;
    do {
      a = Math.random() * Math.PI * 2; d = arenaR + 12 + Math.pow(Math.random(), 1.4) * 520; x = Math.cos(a) * d; z = Math.sin(a) * d;
      // Indoors: keep towers out of the view of Skydock 9 from the west windows.
    } while (MAP_DEF.indoor && ++tries < 30 && ((Math.hypot(x - SKYDOCK_VIEW.x, z - SKYDOCK_VIEW.z) < 95) || (x < -30 && x > SKYDOCK_VIEW.x - 60 && Math.abs(z - SKYDOCK_VIEW.z * (x / SKYDOCK_VIEW.x)) < 70)));
    const w = rand(8, 30), dd = rand(8, 30), top = rand(-70, 60) + (d < 150 ? -25 : 0), bottom = -260;
    o.position.set(x, (top + bottom) / 2, z); o.scale.set(w, top - bottom, dd); o.rotation.set(0, 0, 0); o.updateMatrix(); city.setMatrixAt(i, o.matrix);
    o.position.set(x, top - 0.6, z); o.scale.set(w + 0.3, 0.5, dd + 0.3); o.updateMatrix(); caps.setMatrixAt(i, o.matrix);
    col.copy([NEON.cyan, NEON.red, NEON.violet, NEON.orange][i % 4]); caps.setColorAt(i, col);
  }
  mapAdd(city, caps);
  world.city = city; world.caps = caps;

  // Flying traffic lanes.
  const C = 90;
  world.traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.5, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) }), C);
  for (let i = 0; i < C; i++) {
    world.cars.push({ r: rand(70, 340), y: rand(-40, 45), a: rand(0, Math.PI * 2), s: rand(0.03, 0.09) * (Math.random() < 0.5 ? -1 : 1) });
    world.traffic.setColorAt(i, Math.random() < 0.6 ? new THREE.Color(1, 0.9, 0.75) : NEON.red.clone().multiplyScalar(0.9));
  }
  mapAdd(world.traffic);
}
const carObj = new THREE.Object3D();
function updateTraffic(dt) {
  if (!world.traffic) return;
  world.cars.forEach((c, i) => {
    c.a += c.s * dt * 3;
    carObj.position.set(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r);
    carObj.rotation.set(0, -c.a + (c.s > 0 ? 0 : Math.PI), 0);
    carObj.updateMatrix(); world.traffic.setMatrixAt(i, carObj.matrix);
  });
  world.traffic.instanceMatrix.needsUpdate = true;
}

function buildSky() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uSun; varying vec3 vD;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){
        float h = vD.y;
        vec3 zenith = vec3(0.02, 0.012, 0.06), mid = vec3(0.22, 0.06, 0.36), horizon = vec3(1.05, 0.32, 0.30), below = vec3(0.05, 0.02, 0.09);
        vec3 c = h > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0, 0.22, h)), zenith, smoothstep(0.18, 0.75, h)) : mix(horizon * 0.6, below, smoothstep(0.0, -0.25, h));
        float sd = max(dot(normalize(vD), uSun), 0.0);
        c += vec3(1.6, 0.6, 0.35) * pow(sd, 18.0) * 0.8 + vec3(4.0, 2.2, 1.4) * pow(sd, 900.0);
        vec3 sp = floor(vD * 420.0);
        float st = step(0.9965, hash(sp)) * smoothstep(0.12, 0.5, h);
        c += vec3(0.9, 0.9, 1.2) * st * (0.5 + hash(sp + 1.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky); world.skies = [sky];

  const planetPos = V3(-760, 420, -1150);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(300, 64, 32), new THREE.ShaderMaterial({
    fog: false, uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uSun; varying vec3 vN; varying vec3 vP;
      void main(){
        float lat = vP.y / 300.0;
        float bands = sin(lat * 22.0 + sin(vP.x * 0.02) * 1.5) * 0.5 + 0.5;
        vec3 base = mix(vec3(0.32, 0.12, 0.55), vec3(0.85, 0.45, 0.6), bands * 0.7);
        vec3 wn = normalize(vP);
        float light = clamp(dot(wn, uSun) * 1.2 + 0.15, 0.0, 1.0);
        float rimv = pow(1.0 - abs(vN.z), 3.0);
        vec3 c = base * light * 1.2 + vec3(0.6, 0.3, 1.0) * rimv * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  planet.position.copy(planetPos);
  scene.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(380, 610, 128, 1), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec2 vL;
      void main(){
        float r = length(vL);
        float t = (r - 380.0) / 230.0;
        float b = 0.5 + 0.5 * sin(r * 0.22) * sin(r * 0.051 + 1.3);
        float a = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.85, t) * (0.25 + 0.6 * b);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.95) * (0.9 + b), a * 0.75);
      }`,
  }));
  ring.position.copy(planetPos);
  ring.rotation.set(-1.15, 0.25, 0.4);
  scene.add(ring);
  world.skies.push(planet, ring); for (const o of world.skies) o.visible = !MAP_DEF.space;
}

// =====================================================================  effects pools
const FX = { tracers: [], sprites: [], spi: 0, tri: 0 };
const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
for (let i = 0; i < 64; i++) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.visible = false; m.frustumCulled = false; scene.add(m);
  FX.tracers.push({ mesh: m, t: 0, life: 0.07, w: 0.02, col: new THREE.Color() });
}
for (let i = 0; i < 64; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.visible = false; scene.add(s);
  FX.sprites.push({ s, t: 0, life: 0.15, size: 1, col: new THREE.Color() });
}
const SPARKS = 700;
const sparkGeo = new THREE.BufferGeometry();
const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3);
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparkPts = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, map: TEX.glow }));
sparkPts.frustumCulled = false; scene.add(sparkPts);
const sparks = Array.from({ length: SPARKS }, () => ({ p: V3(0, -999, 0), v: V3(), t: 1, life: 1, c: new THREE.Color() }));
let sparkIdx = 0;

function tracer(a, b, color, width = 0.02, life = 0.07) {
  const t = FX.tracers[FX.tri++ % FX.tracers.length];
  const len = a.distanceTo(b);
  t.mesh.position.lerpVectors(a, b, 0.5);
  t.mesh.lookAt(b);
  t.mesh.scale.set(width, width, len);
  t.col.copy(color).multiplyScalar(6);
  t.mesh.material.color.copy(t.col);
  t.mesh.visible = true; t.t = 0; t.life = life; t.w = width;
}
function glowAt(pos, color, size = 0.6, life = 0.14, k = 4) {
  const g = FX.sprites[FX.spi++ % FX.sprites.length];
  const z = zoomK(); size *= z; k *= Math.sqrt(z);
  g.s.position.copy(pos); g.col.copy(color).multiplyScalar(k); g.s.material.color.copy(g.col);
  g.s.scale.setScalar(size); g.s.visible = true; g.t = 0; g.life = life; g.size = size;
}
function burst(pos, color, n = 12, speed = 6, life = 0.5) {
  for (let i = 0; i < n; i++) {
    const s = sparks[sparkIdx++ % SPARKS];
    s.p.copy(pos); s.v.set(rand(-1, 1), rand(-0.2, 1.2), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1.2));
    s.t = 0; s.life = life * rand(0.6, 1.2); s.c.copy(color).multiplyScalar(3);
  }
}
function explosionFx(pos, color, scale = 1) {
  if (typeof player !== 'undefined' && !player.dead) { const d = pos.distanceTo(player.pos); if (d < 30) padRumble(0.35, clamp(1.2 - d / 25, 0, 1), clamp(1 - d / 30, 0, 1)); }
  glowAt(pos, color, 6 * scale, 0.45, 5);
  glowAt(pos, new THREE.Color(1, 0.9, 0.7), 3 * scale, 0.25, 6);
  burst(pos, color, 50 * scale, 12 * scale, 0.9);
  flash(pos, color, 160 * scale, 0.4, 26 * scale);
}
function updateFx(dt) {
  for (const t of FX.tracers) if (t.mesh.visible) {
    t.t += dt; const a = 1 - t.t / t.life;
    if (a <= 0) { t.mesh.visible = false; continue; }
    t.mesh.material.color.copy(t.col).multiplyScalar(a);
    t.mesh.scale.x = t.mesh.scale.y = t.w * (0.4 + 0.6 * a);
  }
  for (const g of FX.sprites) if (g.s.visible) {
    g.t += dt; const a = 1 - g.t / g.life;
    if (a <= 0) { g.s.visible = false; continue; }
    g.s.material.color.copy(g.col).multiplyScalar(a);
    g.s.scale.setScalar(g.size * (1 + (1 - a) * 0.8));
  }
  for (let i = 0; i < SPARKS; i++) {
    const s = sparks[i];
    if (s.t < s.life) {
      s.t += dt; s.v.y -= 12 * dt; s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.02 && MAP.floorUnder(s.p.x, s.p.z) && s.p.y > -0.5) { s.p.y = 0.02; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
      const a = Math.max(0, 1 - s.t / s.life);
      const k = i * 3; sparkPos[k] = s.p.x; sparkPos[k + 1] = s.p.y; sparkPos[k + 2] = s.p.z; sparkCol[k] = s.c.r * a; sparkCol[k + 1] = s.c.g * a; sparkCol[k + 2] = s.c.b * a;
    } else if (sparkPos[i * 3 + 1] !== -999) { sparkPos[i * 3 + 1] = -999; sparkCol.set([0, 0, 0], i * 3); }
  }
  sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true;
  for (const f of FLASHES) { f.t += dt; f.light.intensity = f.t < f.life ? f.peak * (1 - f.t / f.life) : 0; }
}

// Per-map lighting and material look. Outdoor values are captured once so switching back restores them.
const LOOK0 = { sunC: sun.color.getHex(), rimI: rim.intensity,  hemiI: hemi.intensity, hemiC: hemi.color.getHex(), hemiG: hemi.groundColor.getHex(), sunI: sun.intensity, bloom: bloom.strength, deckM: MAT.deck.metalness, deckR: MAT.deck.roughness, fog: scene.fog ? scene.fog.density : 0 };
function applyMapLook() {
  scene.environment = vmScene.environment = envFor(MAP_DEF.space ? 'space' : MAP_DEF.indoor ? 'office' : 'city');
  hemi.intensity = LOOK0.hemiI; hemi.color.setHex(LOOK0.hemiC); hemi.groundColor.setHex(LOOK0.hemiG);
  sun.intensity = LOOK0.sunI; bloom.strength = LOOK0.bloom; MAT.deck.metalness = LOOK0.deckM; MAT.deck.roughness = LOOK0.deckR;
  if (scene.fog) scene.fog.density = LOOK0.fog;
  sun.color.setHex(LOOK0.sunC); sun.position.copy(MAP_DEF.space ? SPACE_SUN : SUN_DIR).multiplyScalar(80); rim.intensity = LOOK0.rimI;
  const sc = sun.shadow.camera, sr = MAP_DEF.shadow || 48;   // half-width of the area that gets shadows
  if (sc.right !== sr) { sc.left = sc.bottom = -sr; sc.right = sc.top = sr; sc.updateProjectionMatrix(); }
  for (const o of world.skies || []) o.visible = !MAP_DEF.space;
  if (MAP_DEF.space) {   // hard white sun, blue light coming up from the planet, no haze
    hemi.intensity = 0.7; hemi.color.set(0x8a93c8); hemi.groundColor.set(0x16335c);
    sun.color.set(0xfff1df); sun.intensity = 2.5; rim.intensity = 0.45; bloom.strength = 0.5;
    MAT.deck.metalness = 0.5; MAT.deck.roughness = 0.9;   // the hard sun glares on polished floor
    if (scene.fog) scene.fog.density = 0;
    return;
  }
  if (!MAP_DEF.indoor) return;
  hemi.intensity = 0.8; hemi.color.set(0xb6a4ff); hemi.groundColor.set(0x2a2230);   // warm office fill
  sun.intensity = 0.85;                 // low dusk sun through the west glass, not a floodlight
  bloom.strength = 0.45;                // light panels and neon in a closed room glow less
  MAT.deck.metalness = 0.35; MAT.deck.roughness = 1.05;   // office flooring: less mirror-like sun glare
  if (scene.fog) scene.fog.density = LOOK0.fog * 0.35;
}
// Tear down the current map's scenery and build the active one.
function rebuildWorld() {
  for (const o of [...world.mapRoot.children]) { world.mapRoot.remove(o); if (o.isInstancedMesh) o.dispose?.(); }
  world.pylons = []; world.pads = []; world.cars = []; world.padMesh = null; world.city = world.caps = world.traffic = null;
  bakeCorners(); buildArena(); if (MAP_DEF.space) buildSpace(); else buildCity(); applyMapLook();
}

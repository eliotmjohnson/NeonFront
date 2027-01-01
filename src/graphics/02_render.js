
// =====================================================================  renderer, scenes, post
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping;   // the final shader does it (02_post.js)
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1b0c33, 0.0042);
const camera = new THREE.PerspectiveCamera(70, 1, 0.12, 3000);   // near plane: depths are told apart to about distance squared / (near x 17 million); at 0.05 panels 4 mm apart flickered from 60 m
camera.rotation.order = 'YXZ';
scene.add(camera);

const vmScene = new THREE.Scene();
vmScene.onBeforeRender = () => { GI.u.uGIm.value.copy(camera.matrixWorld); GUN_UP.value = lookNow().gun || 0; }; vmScene.onAfterRender = () => { GI.u.uGIm.value.identity(); GUN_UP.value = 0; };   // your gun stands in the light of where you are
const vmCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);

const pmrem = new THREE.PMREMGenerator(renderer);
// What shiny things reflect: a small scene per map (sky, sun or light panels, neon), baked once each.
//   top / mid / low: colours overhead, at the horizon and below; lights: [x, y, z, width, height, colour, strength]
const ENVS = {
  city: { top: 0x64809f, mid: 0xb5a795, low: 0x5c564f, k: 1.9, lights: [[-16, 7.5, 3, 6, 6, 0xffcf9c, 22], [9, 13, -3, 12, 8, 0xb4cbe8, 4]] },
  office: { top: 0x96928a, mid: 0x9a968f, low: 0x66615a, k: 2.1, lights: [[-6, 12, -8, 3, 9, 0xfff0dc, 12], [-6, 12, 7, 3, 9, 0xfff0dc, 12], [6, 12, -8, 3, 9, 0xfff0dc, 12], [6, 12, 7, 3, 9, 0xfff0dc, 12], [-17, 4, 0, 26, 6, 0xffd2a8, 4]] },
  foundry: { top: 0x3c4152, mid: 0x9da5bb, low: 0x7d8499, k: 1.5, lights: [[-6, 12, -9, 1.6, 16, 0xeaf0ff, 34], [6, 12, -6, 1.6, 16, 0xeaf0ff, 34], [-1, 13, 9, 14, 1.6, 0xeaf0ff, 30], [-17, 2.5, 0, 34, 0.5, 0x40d0ff, 26], [17, 2.5, 0, 34, 0.5, 0xff3f8e, 26], [0, 2.5, 17, 34, 0.5, 0xa46bff, 22], [0, 2.5, -17, 34, 0.5, 0x40d0ff, 22]] },
  space: { top: 0x494c55, mid: 0x767c88, low: 0x6f86a4, k: 2.1, lights: [[9, 11, 9, 4, 4, 0xfff4e4, 40], [-14, 3, 0, 3, 18, 0x9cc0e8, 4], [-6, 13, -7, 10, 4, 0xdfe6f4, 9]] },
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

// The picture chain; the passes and the per-map colour grades are in 02_post.js.
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
const composer = new EffectComposer(renderer, rt);
const mainPass = new RenderPass(scene, camera);
const aoPass = new CornerShadePass(camera);
const vmPass = new RenderPass(vmScene, vmCamera);
vmPass.clear = false; aoPass.gun = vmPass;
// Only the corner shading reads the picture's depth, so depth is merged once, right after the world, and not again with every later step.
{ const draw = mainPass.render; mainPass.render = function (r, w, into, ...a) { into.resolveDepthBuffer = aoPass.enabled; draw.call(this, r, w, into, ...a); into.resolveDepthBuffer = false; }; }
vmPass.clearDepth = true;
const dofPass = new SightBlurPass(vmPass);
{ const draw = vmPass.render; vmPass.render = function (r, w, into, ...a) { into.resolveDepthBuffer = dofPass.on; draw.call(this, r, w, into, ...a); into.resolveDepthBuffer = false; }; }   // the gun's own depth, only while it's needed
const bloom = new LightBloomPass(0.5);
const finalPass = new FinalPass(bloom);
for (const p of [mainPass, aoPass, vmPass, dofPass, bloom, finalPass]) composer.addPass(p);
const hurtPass = { uniforms: finalPass.uniforms, enabled: true };   // the damage screen is part of the final shader

let baseHFov = 100;
// FOV settings are horizontal degrees on a 16:9 screen. The vertical angle is derived from that once, so
// resizing the window never zooms the view in or out: a wider window just shows more at the sides (Hor+).
const FOV_ASPECT = 16 / 9;
// The setting is the angle across, whatever the window's shape (Eliot): a lower window only trims top and bottom, however low. Phones keep the 16:9 rule; only tall, narrow windows stop at a limit.
const viewAspect = () => (PHONE ? FOV_ASPECT : Math.max(1.25, innerWidth / Math.max(1, innerHeight)));
function vfov(hfovDeg, aspect = viewAspect()) { return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfovDeg) / 2) / aspect)); }
// Dynamic resolution: drops render scale if the frame rate sags, raises it again when there is headroom.
const perf = { scale: 1, frames: 0, time: 0, worst: [], slow: 0, fast: 0, cooldownUntil: 0, ceiling: 1, lastDrop: 0, hz: Infinity, checked: -1e9, probe: null, ts: 0, beats: 0, quick: 0, want: 0 };   // beats: the screen's, drawn or not; quick: those of 60 Hz or faster; want: since when a change is due
// Some screens can't go faster (30 a second on an iPhone in Low Power Mode, 48 or 50 on some monitors): fewer pixels don't help there and only blur the picture.
// So before the resolution drops, a few beats go by without drawing: if the empty ones are just as slow, it's the screen. hz: its limit, Infinity = fast enough.
function beatProbe(ts) {   // true: still measuring
  const q = perf.probe; if (q.ts >= 0) q.d.push(ts - q.ts); q.ts = ts; if (q.d.length < 4) return true;
  const ms = Math.min(...q.d.slice(1)); perf.probe = null; perf.hz = ms > 17.6 && ms < 100 ? 1000 / ms : Infinity; return false;   // the first beat may still be waiting for the last picture
}
// Dynamic resolution. Changing it reallocates every render target, which costs a visible hitch, so it is
// rare and deliberate: it only drops after sustained slow frames, only climbs back with real headroom, never
// retries a resolution that was too slow for a while, and never switches mid aim-transition or while firing. Unless the game really crawls it waits
// for a moment when nobody minds (`calm`: you're down), 30 s at most, and it climbs only for a gain worth the hitch (Eliot saw still pictures, 2026-12-25).
const LEAST = PHONE ? 0.8 : 0.55;   // a phone slowed down by heat hardly gets faster with fewer pixels, it only looks horrible (Eliot, 2026-12-25)
function trackPerf(rawDt, busy, calm = false) {
  perf.frames++; perf.time += rawDt;
  if (rawDt > 0 && rawDt < 0.25) perf.worst.push(rawDt);
  if (perf.time < 1.5) return;
  const fps = perf.frames / perf.time, T = performance.now() / 1000;
  perf.worst.sort((a, b) => a - b);
  const p90 = perf.worst[Math.floor(perf.worst.length * 0.9)] || rawDt;
  perf.frames = 0; perf.time = 0; perf.worst.length = 0; const quick = perf.quick > perf.beats * 0.1; perf.beats = perf.quick = 0;
  if (quick || fps > perf.hz * 1.1) perf.hz = Infinity;   // the screen is faster again
  const hz = perf.hz, low = Math.min(36, hz * 0.8);
  perf.slow = fps < Math.min(QUALITY[settings.quality].floor || 50, hz * 0.92) ? perf.slow + 1 : 0;
  perf.fast = fps > Math.min(58, hz * 0.96) && p90 < 1 / Math.min(50, hz * 0.85) ? perf.fast + 1 : 0;
  if (busy || T < perf.cooldownUntil) return;
  const old = perf.scale;
  // The ceiling remembers the lowest resolution that ran too slow and creeps back up only very slowly.
  if (T - perf.lastDrop > 90 && perf.ceiling < 1) { perf.ceiling = Math.min(1, perf.ceiling + 0.03); perf.lastDrop = T; }
  const drop = (perf.slow >= 2 || fps < low) && perf.scale > LEAST + 0.005, climb = !drop && perf.fast >= 4 && perf.scale < perf.ceiling - 0.095;
  if (!drop && !climb) { perf.want = 0; return; }
  perf.want ||= T; if (!calm && !(drop && fps < low) && T - perf.want < 30) return;
  if (drop) {
    if (!quick && T - perf.checked > 60) { perf.checked = T; perf.probe = { ts: -1, d: [] }; return; }
    perf.ceiling = Math.min(perf.ceiling, perf.scale - 0.05); perf.lastDrop = T;
    perf.scale = Math.max(LEAST, perf.scale - (fps < low ? 0.2 : 0.1));
  } else {
    perf.scale = Math.min(perf.ceiling, perf.scale + 0.1);
  }
  if (old !== perf.scale) { perf.slow = perf.fast = perf.want = 0; perf.cooldownUntil = T + 8; resize(); }
}
// The further away the near plane, the finer depth is measured: the wide showcase views see furthest and have nothing close by.
const setNear = n => { if (camera.near !== n) { camera.near = n; camera.updateProjectionMatrix(); } };
function resize() {
  const w = innerWidth, h = innerHeight, q = QUALITY[settings.quality];
  const budget = Math.sqrt(q.mp * 1e6 / Math.max(1, w * h));   // pixel-ratio cap from the megapixel budget
  const pr = Math.max(0.5, Math.min(devicePixelRatio || 1, q.pr, budget) * perf.scale);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false); PIX.value = 1 / Math.max(1, h * pr);
  // Whole pixels, as the canvas has: three.js would hand on 2214.4 x 1387.6, and the corner shading, half a pixel out at one place, drew a faint dark T over the screen.
  composer.setPixelRatio(1); composer.setSize(Math.floor(w * pr), Math.floor(h * pr));
  camera.aspect = vmCamera.aspect = w / h; hurtPass.uniforms.uAspect.value = w / h;
  vmCamera.fov = 2 * Math.atan(Math.tan(29 * Math.PI / 180) * FOV_ASPECT / viewAspect()) * 180 / Math.PI;   // your gun keeps its size too (58 at 16:9)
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

// =====================================================================  materials
const MAT = {
  // Roughness and metal come from the maps; these only scale them.
  deck: worn(new THREE.MeshStandardMaterial({ ...SURF.deck, metalness: 1, roughness: 1 }), { paint: 'deck', turn: 'any', scan: 'floor' }),
  wall: worn(new THREE.MeshStandardMaterial({ ...SURF.wall, metalness: 1, roughness: 1 }), { paint: 'wall', turn: 'mirror' }),
  tower: worn(new THREE.MeshStandardMaterial({ ...SURF.tower, metalness: 1, roughness: 1 }), { paint: 'tower', turn: 'mirror' }),
  plat: worn(new THREE.MeshStandardMaterial({ ...SURF.plat, metalness: 1, roughness: 1 }), { paint: 'plat' }),
  cover: worn(new THREE.MeshStandardMaterial({ ...SURF.cover, metalness: 1, roughness: 1 }), { paint: 'cover' }),
  chrome: new THREE.MeshStandardMaterial({ color: 0x15161c, metalness: 1, roughness: 0.18, envMapIntensity: 1.2 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9cc8ff, metalness: 0.9, roughness: 0.04, envMapIntensity: 1.4, transparent: true, opacity: 0.13, depthWrite: false }),
  fixture: new THREE.MeshStandardMaterial({ color: 0x5c5f63, metalness: 0.35, roughness: 0.55 }),
  ceiling: new THREE.MeshStandardMaterial({ map: canvasTex(256, (g, s) => {   // painted ceiling tiles, two per cell
    noiseFill(g, s, '#c3c4c4', 14); g.fillStyle = 'rgba(60,58,54,.35)'; for (let i = 0; i < 500; i++) g.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
    g.strokeStyle = '#6d6c69'; g.lineWidth = 5; g.strokeRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.5; g.strokeRect(4, 4, s - 8, s - 8);
  }), color: 0x4c505e, metalness: 0, roughness: 0.95 }),
};
function lampCells() { const out = []; for (let y = 1; y < MAP.h - 1; y += 2) for (let x = 1; x < MAP.w - 1; x += 3) if (MAP.walkable(x, y)) out.push([x, y]); return out; }
for (const [k, h] of [['deck'], ['wall', [4.4]], ['tower', [3.2, 8.82]], ['plat', [2.44]], ['cover']]) giLit(MAT[k], { world: true, floor: k === 'deck', strip: h });
for (const k of ['fixture', 'ceiling', 'chrome']) giLit(MAT[k]);
layer(MAT.deck, -7); layer(MAT.wall, -3); layer(MAT.chrome, 2); layer(MAT.tower, 0); layer(MAT.plat, 0);   // three steps apart: two still flickered (2026-12-26)
// How strongly glowing things light what's around them (their own brightness is GLOW: to a camera a lamp is far brighter than it looks).
const SHINE = { strip: 32, edge: 14, seam: 3, ring: 22, pad: 1.4, banner: 1.4, lamp: 85 };
// Surfaces that lie in the same place flicker unless one of them always wins. `layer(material, n)`: drawn as if n tiny steps nearer (below 0: further away), far too little to see.
// A few fixed steps are not enough up close: the graphics chip rounds positions by a share of the distance, worth 3-30 steps there. That was the flicker Eliot kept finding (measured 2026-12-27).
// So each step also moves the surface 0.02 mm per metre towards you (LAYER, in the vertex shader). Not by polygonOffsetFactor: that grows with the slant, and what lies behind an edge then peeks past it as dots.
// Still keep things that share a place 3 steps apart, or better, leave a real gap of 1 cm. tests/zfight.py and tests/coplanar.py check.
// The order everywhere: floor blocks -4, walls and plates 0, trim 3-5, light strips 7.
THREE.ShaderChunk.project_vertex += '\n#ifdef LAYER\n  gl_Position.z += projectionMatrix[ 3 ][ 2 ] * LAYER;\n#endif';
// Values of its own for one mesh although the material is shared: set() puts them into the uniforms just before it is drawn. three.js only sends uniforms when the material or the
// program changes (`uniformsNeedUpdate` works on shader materials only), so the program is let go first. Every mesh that shares the material needs one, or it gets the last one's values.
function ownValues(mesh, set) { mesh.onBeforeRender = () => { set(); renderer.state.useProgram(null); }; }
function layer(mat, n) { mat.polygonOffset = true; mat.polygonOffsetUnits = -n; if (!mat.isShaderMaterial) (mat.defines ||= {}).LAYER = `( ${(n * 2e-5).toFixed(7)} )`; return mat; }
// Light strips far away are thinner than a pixel and break up into dancing dashes: repeated ones never get thinner than 1.5 pixels, and as much dimmer as they got thicker.
const PIX = { value: 1 / 900 };   // one over the picture's height in pixels
function neonMat(color, k) {
  const m = layer(new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(k) }), 7);
  m.onBeforeCompile = sh => {
    sh.uniforms.uPix = PIX;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPix; varying float vThin;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vThin = 1.0;
      #ifdef USE_INSTANCING
        vec3 tS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        float tP = 3.0 * uPix / projectionMatrix[1][1] * max(0.0, -(modelViewMatrix * instanceMatrix * vec4(position, 1.0)).z);
        vec3 tK = tS / max(tS, vec3(tP)); transformed /= max(tK, vec3(1e-3)); vThin = max(min(tK.x, tK.y), min(max(tK.x, tK.y), tK.z));
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vThin;');
  };
  m.customProgramCacheKey = () => 'neon'; return m;
}
const NEON = { cyan: new THREE.Color(0.05, 0.8, 1), red: new THREE.Color(1, 0.08, 0.3), orange: new THREE.Color(1, 0.38, 0.04), green: new THREE.Color(0.2, 1, 0.45), violet: new THREE.Color(0.55, 0.2, 1) };

// =====================================================================  lights
const hemi = new THREE.HemisphereLight(0x9db9e2, 0x6e5b48, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc794, 4.2);
const SUN_SIZE = 0.03;   // width of the sun for soft shadows (real: 0.009; larger shows better at this scale)
// Shadow edges sharp at the contact, softer the further the thing casting them is (Ultra: shadow radius below zero).
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment
  .replace('float getShadow( sampler2D shadowMap', `float softShadow( sampler2D map, vec2 size, float spread, vec3 c ) {
    float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853, n = 0.0, z = 0.0, lit = 0.0, far = min( spread * 0.1, 0.012 );
    for ( int i = 0; i < 8; i ++ ) { float f = float( i ), q = sqrt( ( f + 0.5 ) / 8.0 ), t = f * 2.3999632 + a; float d = unpackRGBAToDepth( texture2D( map, c.xy + vec2( cos( t ), sin( t ) ) * q * far ) ); if ( d < c.z ) { n += 1.0; z += d; } }
    if ( n < 0.5 ) return 1.0;
    float w = clamp( ( c.z - z / n ) * spread, 1.1 / size.x, far );
    for ( int i = 0; i < 14; i ++ ) { float f = float( i ), q = sqrt( ( f + 0.5 ) / 14.0 ), t = f * 2.3999632 + a; lit += step( c.z, unpackRGBAToDepth( texture2D( map, c.xy + vec2( cos( t ), sin( t ) ) * q * w ) ) ); }
    return lit / 14.0;
  }
  float getShadow( sampler2D shadowMap`)
  .replace('if ( frustumTest ) {', 'if ( frustumTest && shadowRadius < 0.0 ) shadow = softShadow( shadowMap, shadowMapSize, - shadowRadius, shadowCoord.xyz ); else if ( frustumTest ) {');
// Lamps that are off (muzzle flashes, the intro's key light) are skipped: every pixel used to work out all five of them, all the time (~1 ms).
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replace(/(pointLight = pointLights\[ i \];)([\s\S]*?)(\n\t\}\n\t#pragma unroll_loop_end)/, (all, get, work, end) => `${get}\nif ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.0 ) {${work}\n}${end}`);
const SUN_DIR = V3(-0.55, 0.32, -0.77).normalize();
sun.position.copy(SUN_DIR).multiplyScalar(80);
sun.shadow.camera.left = sun.shadow.camera.bottom = -48;
sun.shadow.camera.right = sun.shadow.camera.top = 48;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 220;
sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xa6bde0, 0.4);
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

function shadowQuality(q) {
  const shadowsOn = q.shadows > 0;
  if (renderer.shadowMap.enabled !== shadowsOn || sun.shadow.mapSize.x !== q.shadows) {
    renderer.shadowMap.enabled = shadowsOn;
    sun.castShadow = shadowsOn;
    if (shadowsOn) sun.shadow.mapSize.set(q.shadows, q.shadows);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
  }
}
// A polished floor (LOOKS.<map>.polish) mirrors the picture from High up; phones never.
const polished = () => !PHONE && !!lookNow().polish && ['high', 'ultra'].includes(settings.quality);
function applyQuality() {
  const q = QUALITY[settings.quality]; shadowQuality(q);
  if (PHONE) { const n = phoneLow() ? 0 : 4; for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); } finalPass.smooth(!n); }
  dofPass.enabled = !PHONE && settings.quality !== 'low'; bloom.enabled = q.bloom; aoPass.setQuality(q.ao, q.fine, q.extra, polished());
  spaceQuality(); surfaceQuality(); lightQuality(); themeNow()?.quality?.();
  if (world.city) world.city.count = world.caps.count = Math.min(q.city, world.cityMax);
  resize(); if (!envShot) captureEnv();
}

// =====================================================================  arena geometry
const world = { city: null, caps: null, cityMax: 0, traffic: null, cars: [], pylons: [], pads: [], beacons: [] };
// Everything that belongs to the current map lives under mapRoot, so switching maps can clear and rebuild it.
world.mapRoot = new THREE.Group(); scene.add(world.mapRoot);
function mapAdd(...objs) { if (objs.length) (world.into || world.mapRoot).add(...objs); }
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
// How bright each kind of glowing strip is. Accents only: the sun and the lamps light the maps, not these.
// `edge` marks a deadly drop and `pad` a jump pad, so those stay the easiest to see.
const GLOW = { trim: 4, edge: 4, seam: 1.6, ring: 4, pad: 1.5 }, SEAM = NEON.violet;
// Ramps: the sloped floor with its sides closed. One mesh, textured like the deck (a cell per repeat).
function rampMeshes(mat) {
  const T = MAP.T, p = [], n = [], u = [], out = []; if (!T) return out;
  const face = (a, b, c, d, N, uv) => { for (const [q, w] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { p.push(...q); n.push(...N); u.push(...uv[w]); } }, U = [[0, 1], [0, 0], [1, 0], [1, 1]];
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const i = y * MAP.w + x; if ((!T.sx[i] && !T.sz[i]) || !MAP.hasFloor(x, y)) continue;
    const c = MAP.toWorld(x, y), h = CELL / 2, q = (sx, sz) => [c.x + sx * h, planeAt(T, i, x, y, c.x + sx * h, c.z + sz * h), c.z + sz * h], low = MAP.low - 0.5, dn = v => [v[0], low, v[2]], N = V3(-T.sx[i], 1, -T.sz[i]).normalize().toArray(), A = q(-1, -1), B = q(-1, 1), C = q(1, 1), D = q(1, -1);
    face(A, B, C, D, N, U);
    // The sides stand 3 cm in, so a theme's own panels in front of them never flicker. A metre of side is a metre of the picture.
    for (const [a, b, m] of [[A, B, [-1, 0, 0]], [C, D, [1, 0, 0]], [D, A, [0, 0, -1]], [B, C, [0, 0, 1]]]) { const s = v => [v[0] - m[0] * 0.03, v[1], v[2] - m[2] * 0.03], t = (v, k) => [k, (v - low) / CELL]; face(s(a), dn(s(a)), dn(s(b)), s(b), m, [t(a[1], 0), t(low, 0), t(low, 1), t(b[1], 1)]); } }
  if (!p.length) return out;
  const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex([...Array(p.length / 3).keys()]);
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.userData.model = 'base'; return [m];
}
// Every ledge between floors: fn(right, normal, corner, lo, hi, x, y): a face CELL wide from height lo up to hi, seen from the lower side (corner: at lo).
function eachLedge(fn) {
  const T = MAP.T; if (!T) return;
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.hasFloor(x, y)) for (const [dx, dy] of DIRS4) { const X = x + dx, Y = y + dy; if (!MAP.hasFloor(X, Y) || X < 0 || Y < 0 || X >= MAP.w || Y >= MAP.h) continue;
    const c = MAP.toWorld(x, y), ex = c.x + dx * CELL / 2, ez = c.z + dy * CELL / 2, hi = planeAt(T, y * MAP.w + x, x, y, ex, ez), lo = planeAt(T, Y * MAP.w + X, X, Y, ex, ez); if (hi - lo < 0.3) continue;
    const r = [dy, 0, -dx], n = [dx, 0, dy]; fn(r, n, [ex - r[0] * CELL / 2, lo, ez - r[2] * CELL / 2], lo, hi, x, y); }
}
// Roofs as plain slabs, cells of one height joined into rows: [x, y, z, sx, sy, sz] for `instanced`. grow: how much longer each end is.
function roofSlabs(thick = ROOF_T) {
  const T = MAP.T, out = []; if (!T) return out;
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const R = T.roof[y * MAP.w + x]; if (R > 1e3) continue; let n = 1; while (x + n < MAP.w && T.roof[y * MAP.w + x + n] === R) n++; const a = MAP.toWorld(x, y); out.push([a.x + (n - 1) * CELL / 2, R + thick / 2, a.z, n * CELL, thick, CELL]); x += n - 1; }
  return out;
}
// Another map as scenery (looks only), as Skydock hangs outside Spire's windows: returns a group you can place, turn and scale.
function buildVista(id) {
  const g = new THREE.Group(), was = world.into; world.into = g; try { buildArena(mapView(MAPS[id].rows), V3(), true); } finally { world.into = was; } mapAdd(g); return g;
}
function buildArena(M = MAP, off = V3(), decor = false) {
  const deck = [], walls = [], towers = [], plats = [], cover = [], pylons = [];
  const channels = [], heads = [], lenses = [], nNorth = [], nSouth = [], nVoid = [], nSeams = [], rings = [], pads = [];
  const T = 0.04;
  const plain = !decor && themeNow()?.plain;
  const strips = (x, y, z, h, isExposed) => {
    if (plain) return;
    if (M === MAP && themeNow()?.trim === false) return;   // a theme with wall lights of its own
    const B = M === MAP ? BLOCK_AT.get(y * M.w + x) : null, cut = (sx, sz) => B?.corners?.find(c => c.sx === sx && c.sz === sz)?.R || 0;
    if (B && (B.bare || B.maxy < z)) return;   // a map's shape() can leave a block without strips, or make it lower than they are
    const arr = y < M.h / 2 ? nNorth : nSouth, p = M.toWorld(x, y).add(off);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!isExposed(M.at(x + dx, y + dy)) || x + dx < 0 || y + dy < 0 || x + dx >= M.w || y + dy >= M.h) continue;
      const c0 = dx ? cut(dx, -1) : cut(-1, dy), c1 = dx ? cut(dx, 1) : cut(1, dy), len = CELL - c0 - c1, sh = (c0 - c1) / 2;   // shorter where a corner is cut off
      channels.push([p.x + dx * (CELL / 2 + 0.015) + (dx ? 0 : sh), z, p.z + dy * (CELL / 2 + 0.015) + (dx ? sh : 0), dx ? 0.03 : len, h + 0.09, dx ? len : 0.03]);   // dark metal channel the strip sits in
      if (!decor) { const o = V3(p.x + dx * CELL / 2, z, p.z + dy * CELL / 2), t = V3(dy, 0, dx).multiplyScalar(CELL / 2); emitLight(o.clone().sub(t), o.clone().add(t), V3(dx, 0, dy), arr === nNorth ? NEON.red : NEON.cyan, 0.14, SHINE.strip); }
      arr.push([p.x + dx * (CELL / 2 + T / 2) + (dx ? 0 : sh), z, p.z + dy * (CELL / 2 + T / 2) + (dx ? sh : 0), dx ? T : len, h, dx ? len : T]);
    }
    if (B?.corners) eachFacet(B, (o, r, n, l) => { const X = o[0] + r[0] * l / 2, Z = o[1] + r[2] * l / 2, turn = Math.atan2(-n[2], n[0]); channels.push([X + n[0] * 0.015, z, Z + n[2] * 0.015, 0.03, h + 0.09, l + 0.01, turn]); arr.push([X + n[0] * T / 2, z, Z + n[2] * T / 2, T, h, l + 0.02, turn]); });
  };
  const windows = [], mullions = [];
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const c = M.at(x, y), p = M.toWorld(x, y).add(off);
    if (!M.hasFloor(x, y)) continue;
    if (M === MAP && MAP.T) { const i = y * M.w + x, down = MAP.high - MAP.low + 4; if (!MAP.T.sx[i] && !MAP.T.sz[i]) {   // a thin slab on a block that stands 7 cm back where the floor drops, behind the panels of the step
        const b = (dx, dy) => { const X = x + dx, Y = y + dy, j = Y * M.w + X; return (M.at(X, Y) !== '#' || BLOCK_AT.get(j)?.round) && (!M.hasFloor(X, Y) || MAP.T.b[j] < MAP.T.b[i] - 0.01 || MAP.T.sx[j] || MAP.T.sz[j]) ? 0.07 : 0; }, l = b(-1, 0), e = b(1, 0), n = b(0, -1), t = b(0, 1), k = c === '#' || c === 'H' ? 1 : 0;   // inside a wall the slab stands back too: its edge lay in the wall's face
        deck.push([p.x + (l - e) / 2 * k, p.y - 0.05, p.z + (n - t) / 2 * k, CELL - (l + e) * k, 0.1, CELL - (n + t) * k]);
        deck.push([p.x + (l - e) / 2, p.y - 0.1 - down / 2, p.z + (n - t) / 2, CELL - l - e, down, CELL - n - t]);
      } }
    else deck.push([p.x, p.y - 2, p.z, CELL, 4, CELL]);
    if (c === '#') { walls.push([p.x, p.y + 2.5, p.z, CELL, 5, CELL]); strips(x, y, p.y + 4.4, 0.05, n => n !== '#' && n !== 'W'); }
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
    if (c === 'H') { towers.push([p.x, p.y + 4.5, p.z, CELL, 9, CELL]); strips(x, y, p.y + 3.2, 0.04, n => n !== 'H'); strips(x, y, p.y + 8.82, 0.06, n => n !== 'H'); }
    if (c === 'P') { plats.push([p.x, p.y + 1.25, p.z, CELL, 2.5, CELL]); strips(x, y, p.y + 2.44, 0.05, n => n !== 'P'); }
    if (c === 'm') { cover.push([p.x, p.y + 0.95, p.z, CELL * 0.8, 1.9, CELL * 0.8]); }
    if (c === 'c') { cover.push([p.x, p.y + 0.525, p.z, CELL * 0.85, 1.05, CELL * 0.55]); const B = M === MAP ? BLOCK_AT.get(y * M.w + x) : null, arr = y < M.h / 2 ? nNorth : nSouth;
      if (plain) continue;
      if (B?.pod && themeNow()?.trim === false) { /* the theme lights its own */ } else if (B?.pod && !B.sloped) for (const { o, r, n, l } of blockSegs(B)) arr.push([o[0] + r[0] * l / 2 - n[0] * 0.03, 0.915, o[2] + r[2] * l / 2 - n[2] * 0.03, 0.022, 0.022, l + 0.01, Math.atan2(-n[2], n[0])]);   // a desk glows under its top
      else arr.push([p.x, p.y + (B?.barrier ? 0.975 : 1.07), p.z, B?.pod ? CELL * 0.85 - SLOPE * 2 - 0.2 : CELL * 0.86, 0.02, 0.022]); }
    if (c === 'L') {
      pylons.push([p.x, p.y + 3.25, p.z, 0.46, 6.5, 0.46]);
      for (let r = 0.9; r < 6; r += 1.1) rings.push([p.x, p.y + r, p.z, 0.8, 0.06, 0.8]);
      heads.push([p.x, p.y + 0.15, p.z, 0.74, 0.3, 0.74], [p.x, p.y + 6.5, p.z, 1.5, 0.14, 1.5], [p.x, p.y + 6.62, p.z, 1.1, 0.1, 1.1]); lenses.push([p.x, p.y + 6.42, p.z, 1.3, 0.03, 1.3]);   // foot plate, lamp head, lens
      if (!decor) emitLight(V3(p.x, 0.9, p.z), V3(p.x, 6.4, p.z), null, NEON.violet, 0.14, SHINE.ring);
    }
    if (c === 'j') { pads.push([p.x, p.y + 0.04, p.z, 2.2, 0.08, 2.2]); if (!decor) { world.pads.push(p.clone()); emitLight(V3(p.x - 1, 0.1, p.z), V3(p.x + 1, 0.1, p.z), V3(0, 1, 0), NEON.green, 1.8, SHINE.pad, 7); } }
    if (M.walkable(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (M.at(x + dx, y + dy) === '~') {
        if (!decor) { const o = V3(p.x + dx * 1.45, 0.1, p.z + dy * 1.45), t = V3(dy, 0, dx).multiplyScalar(1.5), A = o.clone().sub(t), B = o.clone().add(t); emitLight(A, B, null, NEON.orange, 0.1, SHINE.edge, 6); emitLight(A, B, null, NEON.orange, 0.1, SHINE.edge, 1.2, true); }
        nVoid.push([p.x + dx * (CELL / 2 - 0.05), p.y + 0.02, p.z + dy * (CELL / 2 - 0.05), dx ? 0.1 : CELL, 0.04, dx ? CELL : 0.1]); }
    }
  }
  const level = (x, y, X, Y) => !MAP.T || (MAP.toWorld(x, y).y === MAP.toWorld(X, Y).y && ![[x, y], [X, Y]].some(([a, b]) => MAP.T.sx[b * MAP.w + a] || MAP.T.sz[b * MAP.w + a]));
  if (!plain) for (let line = 4; line < M.w; line += 4) for (let r = 0; r < M.h; r++) {
    if (M.walkable(line - 1, r) && M.walkable(line, r) && (M !== MAP || level(line - 1, r, line, r))) { const p = M.toWorld(line, r).add(off); nSeams.push([p.x - CELL / 2, p.y + 0.01, p.z, 0.03, 0.02, CELL]); if (!decor) emitLight(V3(p.x - 1.5, 0, p.z - 1.5), V3(p.x - 1.5, 0, p.z + 1.5), null, NEON.violet, 0.1, SHINE.seam, 0.9, true); }
    if (M.walkable(r, line - 1) && M.walkable(r, line) && (M !== MAP || level(r, line - 1, r, line))) { const p = M.toWorld(r, line).add(off); nSeams.push([p.x, p.y + 0.01, p.z - CELL / 2, CELL, 0.02, 0.03]); if (!decor) emitLight(V3(p.x - 1.5, 0, p.z - 1.5), V3(p.x + 1.5, 0, p.z - 1.5), null, NEON.violet, 0.1, SHINE.seam, 0.9, true); }
  }
  instanced(unitBox, MAT.deck, deck); if (M === MAP && MAP.T) mapAdd(...rampMeshes(MAT.deck));
  if (decor) { instanced(unitBox, MAT.wall, walls); instanced(unitBox, MAT.tower, towers); instanced(unitBox, MAT.plat, plats); instanced(unitBox, MAT.cover, cover); }
  else buildModels(M);   // the playable map: 02m_models.js
  if (windows.length) { instanced(unitBox, MAT.glass, windows, false); instanced(unitBox, MAT.chrome, mullions); }
  instanced(new THREE.CylinderGeometry(0.42, 0.5, 1, 20), MAT.fixture, pylons);
  instanced(unitBox, neonMat(NEON.red, GLOW.trim), nNorth, false);
  instanced(unitBox, neonMat(NEON.cyan, GLOW.trim), nSouth, false);
  instanced(unitBox, neonMat(NEON.orange, GLOW.edge), nVoid, false);
  instanced(unitBox, neonMat(SEAM, GLOW.seam), nSeams, false);
  instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), neonMat(NEON.violet, GLOW.ring), rings, false);
  instanced(unitBox, MAT.chrome, channels, false); if (heads.length) { instanced(unitBox, MAT.fixture, heads); instanced(unitBox, neonMat(NEON.violet, 4), lenses, false); }
  const padMesh = instanced(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), neonMat(NEON.green, GLOW.pad), pads, false);

  if (decor) return;
  world.padMesh = padMesh;
  if (themeNow()?.signs) themeNow().signs(); else {
  // Team banners over the end walls.
  const B = MAP_DEF.banners;
  for (const [team, z, rotY] of [[1, -MAP.h / 2 * CELL + CELL + 0.2, 0], [0, MAP.h / 2 * CELL - CELL - 0.2, Math.PI]]) {
    for (const x of B.xs) {
      const m = teamSign(TEAM_NAME[team], team ? 'NORTH TERMINAL' : 'SOUTH TERMINAL', TEAM_CSS[team], B.w * 0.8, B.h * 0.8, B.y > 5 ? B.y - B.h * 0.4 - 5 : 0);
      m.position.set(x, B.y, z); m.rotation.y = rotY; mapAdd(m); emitLight(V3(x - B.w / 2, B.y, z), V3(x + B.w / 2, B.y, z), V3(0, 0, team ? 1 : -1), team ? NEON.red : NEON.cyan, B.h, SHINE.banner, 16);
    }
  } }
  if (MAP_DEF.indoor) buildInterior();
}

// =====================================================================  megacity, sky, planet
const cityMat = new THREE.ShaderMaterial({
  fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uBase: { value: new THREE.Color(0.012, 0.012, 0.022) }, uWin: { value: new THREE.Color(1.6, 0.95, 0.55) }, uWin2: { value: new THREE.Color(0.4, 1.1, 2.0) } }]),
  vertexShader: `
    varying vec3 vWP; flat varying vec3 vN;
    #include <fog_pars_vertex>
    void main(){
      vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWP = wp.xyz; mat3 cM = mat3(modelMatrix * instanceMatrix); vN = cM * (normal / vec3(dot(cM[0], cM[0]), dot(cM[1], cM[1]), dot(cM[2], cM[2])));
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform vec3 uBase; uniform vec3 uWin; uniform vec3 uWin2;
    varying vec3 vWP; flat varying vec3 vN;
    #include <fog_pars_fragment>
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 n = normalize(vN);   // the wall's own direction, one per face: worked out from the picture it shook, and every window edge with it
      vec3 col = uBase * (0.6 + 0.4 * max(n.y, 0.0));
      if (abs(n.y) < 0.5) {
        vec2 uv = vec2(dot(vWP.xz, normalize(vec2(n.z, -n.x))), vWP.y);   // along the face, whichever way it's turned
        vec2 g = uv / vec2(1.5, 3.3), wd = fwidth(g); float far = clamp(max(wd.x, wd.y) * 1.6 - 0.3, 0.0, 1.0);
        vec2 cell = floor(g), f = fract(g);
        vec2 e = max(wd, vec2(1e-4)) * 0.75, a = smoothstep(vec2(0.16, 0.22) - e, vec2(0.16, 0.22) + e, f) * (1.0 - smoothstep(vec2(0.84, 0.72) - e, vec2(0.84, 0.72) + e, f));   // edges one pixel soft, or they jump
        float win = a.x * a.y;
        float h = hash(cell + floor(vWP.xz * 0.013) * 17.0);
        float flr = hash(vec2(cell.y, floor(vWP.x * 0.013 + vWP.z * 0.017))), grp = hash(vec2(floor(cell.x / 5.0), cell.y)), lit = step(0.62, h * 0.45 + grp * 0.35 + flr * 0.35);
        vec3 wc = h > 0.93 ? uWin2 : uWin;
        col += mix(wc * win * lit * (0.25 + 1.3 * pow(hash(cell + 7.3), 2.0)) * (0.7 + 0.5 * f.y), uWin * 0.09, far);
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
  const ceil = new THREE.Mesh(unitBox, MAT.ceiling); MAT.ceiling.map.repeat.set(MAP.w * 2, MAP.h * 2); ceil.scale.set(Wd, 0.4, Dp); ceil.position.set(0, C + MODEL.coffer + 0.2, 0); ceil.receiveShadow = false; ceil.castShadow = true; mapAdd(ceil);
  // Light panels in a grid over the walkable floor, plus a glowing trim where ceiling meets glass.
  const panels = lampCells().map(([x, y]) => { const p = MAP.toWorld(x, y); emitLight(V3(p.x - 0.9, C - 0.05, p.z), V3(p.x + 0.9, C - 0.05, p.z), V3(0, -1, 0), new THREE.Color(1, 0.9, 0.78), 0.6, SHINE.lamp, 16); return [p.x, C - 0.02, p.z, 1.8, 0.04, 0.6]; });
  instanced(unitBox, neonMat(new THREE.Color(1, 0.94, 0.85), 5), panels.map(q => [q[0], q[1] - 0.005, q[2], 1.68, 0.03, 0.48]), false);
  // Each lamp: a pressed-steel frame standing just proud of the tiles, with two slim blades across the diffuser.
  const frames = panels.flatMap(([x, y, z]) => [[x, y - 0.015, z - 0.28, 1.84, 0.07, 0.08], [x, y - 0.015, z + 0.28, 1.84, 0.07, 0.08], [x - 0.88, y - 0.015, z, 0.08, 0.07, 0.48], [x + 0.88, y - 0.015, z, 0.08, 0.07, 0.48], [x - 0.28, y - 0.02, z, 0.02, 0.05, 0.48], [x + 0.28, y - 0.02, z, 0.02, 0.05, 0.48]]);
  instanced(unitBox, new THREE.MeshStandardMaterial({ color: 0xc9c8c4, metalness: 0.1, roughness: 0.6, emissive: 0xfff4e6, emissiveIntensity: 0.12 }), frames, false);
  instanced(unitBox, neonMat(NEON.cyan, 3), [[-Wd / 2 + 0.3, C - 0.15, 0, 0.08, 0.08, Dp], [Wd / 2 - 0.3, C - 0.15, 0, 0.08, 0.08, Dp]], false);
  // Outside: the tower keeps going above and below this floor (dark facade with lit window bands).
  const facade = [];
  for (const sx of [-1, 1]) {
    facade.push([sx * (Wd / 2 + 0.6), -60, 0, 1, 118, Dp + 2]);       // below
    facade.push([sx * (Wd / 2 + 0.6), C + 40, 0, 1, 79, Dp + 2]);     // above
  }
  facade.push([0, -60, -(Dp / 2 + 0.6), Wd + 2, 238, 1], [0, -60, Dp / 2 + 0.6, Wd + 2, 238, 1]);
  instanced(unitBox, cityMat, facade);
  const fill = new THREE.DirectionalLight(0xffecd8, 0.3); fill.position.set(20, 40, 30); mapAdd(fill);
  // Skydock 9, seen through the west windows: the real map's layout, rebuilt as scenery.
  buildArena(mapView(MAPS.skydock.rows), SKYDOCK_VIEW, true);
}

// Distant neon rings are thinner than a pixel; at full brightness they blinked with every step you took. Far away they get
// taller (never under ~2 pixels) and less bright by the same measure, so the light stays about the same but steady.
const cityGlow = () => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4), polygonOffset: true, polygonOffsetUnits: -6 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uPxA = CITY_PX; sh.vertexShader = 'attribute float mid; uniform float uPxA; varying float vThin;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float tall = 0.004 * length(instanceMatrix[1].xyz), d = length((modelViewMatrix * instanceMatrix * vec4(position, 1.0)).xyz), k = max(1.0, 2.2 * d * uPxA / tall); vThin = 1.0 / k; transformed.y = mid + (position.y - mid) * k; }`);
    sh.fragmentShader = 'varying float vThin;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= max(0.3, vThin);');
  }; return m; };
const _pxSize = new THREE.Vector2(), CITY_PX = { value: 0.001 };   // how wide one pixel is, one metre away
function buildCity() {
  const N = 260;
  world.cityMax = N;
  // Eight kinds of tower, dealt out in turn; `count` still sets how many there are in all (quality settings).
  const A = CITY_KINDS.length, glowMat = cityGlow(), set = (k, mat) => { const l = CITY_KINDS.map(c => new THREE.InstancedMesh(c[k], mat, Math.ceil(N / A))); return { l, set count(n) { l.forEach((m, i) => { m.count = Math.floor((n - i + A - 1) / A); }); } }; };
  const city = set('body', cityMat), caps = set('glow', glowMat);
  const o = new THREE.Object3D(), col = new THREE.Color();
  const arenaR = MAP.w * CELL * 0.8;
  for (let i = 0; i < N; i++) {
    let a, d, x, z, tries = 0;
    do {
      a = Math.random() * Math.PI * 2; d = arenaR + 12 + Math.pow(Math.random(), 1.4) * 520; x = Math.cos(a) * d; z = Math.sin(a) * d;
      // Indoors: keep towers out of the view of Skydock 9 from the west windows.
    } while (MAP_DEF.indoor && ++tries < 30 && ((Math.hypot(x - SKYDOCK_VIEW.x, z - SKYDOCK_VIEW.z) < 95) || (x < -30 && x > SKYDOCK_VIEW.x - 60 && Math.abs(z - SKYDOCK_VIEW.z * (x / SKYDOCK_VIEW.x)) < 70)));
    const w = rand(8, 30), dd = rand(8, 30), top = rand(-70, 60) + (d < 150 ? -25 : 0), bottom = -260;
    const k = i % A, j = Math.floor(i / A), round = k === 1 || k === 2 || k === 5 || k === 7, sw = round ? (w + dd) / 1.7 : w; o.position.set(x, bottom, z); o.scale.set(sw, top - bottom, round ? sw : dd); o.rotation.set(0, Math.random() < 0.5 ? 0 : rand(-0.6, 0.6), 0); o.updateMatrix(); city.l[k].setMatrixAt(j, o.matrix); caps.l[k].setMatrixAt(j, o.matrix);
    col.copy([NEON.cyan, NEON.red, NEON.violet, NEON.orange][i % 4]); caps.l[k].setColorAt(j, col);
  }
  city.count = caps.count = N; mapAdd(...city.l, ...caps.l);
  for (const m of caps.l) m.onBeforeRender = (r, sc, cam) => { CITY_PX.value = 2 / (cam.projectionMatrix.elements[5] * r.getDrawingBufferSize(_pxSize).y); };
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
  // Clouds: thin bands high up, painted once into a texture that lies over the whole sky like a ceiling (r: how thick, g: how thick a little nearer the sun).
  const ct = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }), pen = new FullScreenQuad(postMat({ uSun: { value: SUN_DIR } }, `varying vec2 vUv; uniform vec3 uSun; ${GLSL_NOISE}
    float cl(vec2 p) { vec2 q = mat2(0.86, 0.51, -0.51, 0.86) * p; float w = fbm(vec3(q * vec2(2.2, 3.0), 4.0), 4), a = fbm(vec3(q * vec2(5.0, 17.0) + w * 5.0, 1.0), 7), m = fbm(vec3(p * 2.6, 9.0), 3); return smoothstep(0.50, 0.80, a * 0.72 + m * 0.42 + w * 0.10 - 0.04); }
    void main() { vec2 p = (vUv - 0.5) * 6.0; gl_FragColor = vec4(cl(p), cl(p + normalize(uSun.xz) * 0.10), 0.0, 1.0); }`));
  ct.texture.anisotropy = 8; const was = renderer.getRenderTarget(); drawQuad(renderer, pen, pen.material, ct); renderer.setRenderTarget(was); pen.material.dispose(); pen.dispose();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, tCloud: { value: ct.texture }, uDrift: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 uSun; uniform sampler2D tCloud; uniform float uDrift; varying vec3 vD;
      vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      // One star in some of the cells, each at its own spot, size and tint; never smaller than a pixel, or it would twinkle as you turn.
      vec3 stars(vec3 d, float n, float share, float px) {
        vec3 p = d * n, c = floor(p), h = h33(c + 7.0); if (h.x > share) return vec3(0.0);
        vec3 g = h33(c + 71.0); float mag = 0.25 + 1.5 * g.x * g.x * g.x, r = 0.0011 * n * (0.55 + 0.5 * mag), R = max(r, px * n * 0.9), l = length(p - c - 0.3 - 0.4 * g.zxy);
        return mix(vec3(0.75, 0.85, 1.3), vec3(1.3, 0.92, 0.85), h.y) * mag * (r * r) / (R * R) * smoothstep(R, R * 0.35, l);
      }
      void main(){
        vec3 d = normalize(vD); float h = d.y, px = length(fwidth(d));
        vec3 zenith = vec3(0.02, 0.012, 0.06), mid = vec3(0.22, 0.06, 0.36), horizon = vec3(1.05, 0.32, 0.30), below = vec3(0.05, 0.02, 0.09);
        vec3 c = h > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0, 0.22, h)), zenith, smoothstep(0.18, 0.75, h)) : mix(horizon * 0.6, below, smoothstep(0.0, -0.25, h));
        float sd = max(dot(d, uSun), 0.0);
        c += vec3(1.6, 0.6, 0.35) * pow(sd, 18.0) * 0.8 + vec3(4.0, 2.2, 1.4) * pow(sd, 900.0);
        if (h > 0.0) {
          vec2 k = texture2D(tCloud, d.xz / (h + 0.16) * 0.075 + 0.5 + vec2(uDrift, uDrift * 0.4)).rg; float a = k.r * smoothstep(0.015, 0.16, h);
          if (h > 0.1 && a < 0.9) c += (stars(d, 90.0, 0.35, px) * 1.3 + stars(d, 230.0, 0.09, px)) * smoothstep(0.1, 0.45, h) * (1.0 - a) * (1.0 - a);
          float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), rim = clamp((k.r - k.g) * 1.6 + 0.35, 0.0, 1.0), low = smoothstep(0.75, 0.05, h);   // lit from below, most on the side of the sun
          vec3 lit = mix(vec3(0.34, 0.10, 0.50), vec3(1.45, 0.42, 0.40), side * low), shade = mix(vec3(0.05, 0.02, 0.12), vec3(0.24, 0.06, 0.28), side * low);
          c = mix(c, mix(shade, lit, rim) + vec3(1.2, 0.5, 0.3) * pow(sd, 10.0) * rim, a * 0.72);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.onBeforeRender = () => { sky.material.uniforms.uDrift.value = 0.02 * Math.sin(performance.now() * 5e-6); };   // hardly moves: a few degrees in ten minutes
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
  world.skies.push(planet, ring); setSkies();
}

// =====================================================================  effects pools
const FX = { tracers: [], sprites: [], spi: 0, tri: 0 };
// A sprite fades out where it touches the surface it came from (floor or wall), so there's no hard cut line. plane: that surface, as a uniform.
function softFoot(mat, plane, dense = { value: 0 }) {   // dense: 1 = a fuller glow, for a bright white map, whose glare drowns anything half see-through
  mat.onBeforeCompile = sh => {
    sh.uniforms.uPlane = plane; sh.uniforms.uDense = dense;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWP = (inverse(viewMatrix) * mvPosition).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec4 uPlane; uniform float uDense;').replace('#include <map_fragment>', '#include <map_fragment>\nif (uDense > 0.5) diffuseColor.a = 1.0 - pow(1.0 - min(1.0, diffuseColor.a), 3.0);\ndiffuseColor.a *= smoothstep(0.0, 0.3, dot(uPlane.xyz, vWP) + uPlane.w);');
  };
  mat.customProgramCacheKey = () => 'softfoot';
}
// On a bright white map light added to light can't be seen, so there (LOOKS.<map>.solid) tracers, sparks and markers are drawn as solid, strong colour instead.
const BRIGHTMAP = { on: false, u: { value: 0 }, mats: [] };
const solidMat = m => { BRIGHTMAP.mats.push(m); m.blending = BRIGHTMAP.on ? THREE.NormalBlending : THREE.AdditiveBlending; return m; };
function setSolid(on) { BRIGHTMAP.on = on; BRIGHTMAP.u.value = on ? 1 : 0; for (const m of BRIGHTMAP.mats) m.blending = on ? THREE.NormalBlending : THREE.AdditiveBlending; }
const solidCol = (c, k) => { const m = Math.max(c.r, c.g, c.b, 1e-4), l = Math.min(c.r, c.g, c.b) * 0.7; return c.setRGB((c.r - l) / (m - l) * k, (c.g - l) / (m - l) * k, (c.b - l) / (m - l) * k); };   // purer and no brighter than k
const tracerGeo = new THREE.BoxGeometry(1, 1, 1);
for (let i = 0; i < 64; i++) {
  const m = new THREE.Mesh(tracerGeo, solidMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })));
  m.visible = false; m.frustumCulled = false; scene.add(m);
  FX.tracers.push({ mesh: m, t: 0, life: 0.07, w: 0.02, col: new THREE.Color() });
}
for (let i = 0; i < 64; i++) {
  const s = new THREE.Sprite(solidMat(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffffff, depthWrite: false, transparent: true })));
  const plane = { value: new THREE.Vector4(0, 1, 0, 1e4) }; softFoot(s.material, plane, BRIGHTMAP.u); s.visible = false; scene.add(s);
  FX.sprites.push({ s, plane: plane.value, t: 0, life: 0.15, size: 1, col: new THREE.Color() });
}
// Smoke and dust: soft grey, fading as it spreads. Thin on purpose: it must never hide anyone.
const HOT = new THREE.Color(1, 0.66, 0.32);   // burning gas and hot metal
const FX_HI = { value: 0 };   // 1 on Ultra: shared by the gun, glove and soldier materials (`used`), so switching needs no rebuild
const SMOKE = [];
{
  const tex = canvasTex(128, (g, s) => { const rnd = seeded(29), c = s / 2; for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, d = c * 0.52 * Math.sqrt(rnd()), r = c * (0.16 + 0.28 * rnd()), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } });
  for (let i = 0; i < 40; i++) { const plane = { value: new THREE.Vector4(0, 1, 0, 99) }, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    softFoot(s.material, plane);  s.visible = false; scene.add(s); SMOKE.push({ s, plane: plane.value, t: 0, life: 1, a: 0, b: 1, k: 0, v: V3() }); }
}
let smokeIdx = 0; const _floor = V3();
function puff(pos, from, to, life, alpha, dir = null, shade = 0.34, base = null) {   // base: a point on the surface it rises from; dir is the way that faces
  const p = SMOKE[smokeIdx++ % SMOKE.length], n = dir || V3(0, 1, 0); if (base) p.plane.set(n.x, n.y, n.z, 0.06 - n.dot(base)); else p.plane.set(0, 1, 0, 1e4); p.s.position.copy(pos); p.v.set(rand(-0.15, 0.15), rand(0.15, 0.4), rand(-0.15, 0.15)); if (dir) p.v.addScaledVector(dir, 0.9);
  p.s.material.rotation = rand(0, 6.28); p.s.material.color.setRGB(shade, shade * 0.97, shade * 0.93); p.t = 0; p.life = life * rand(0.8, 1.2); p.a = from; p.b = to; p.k = alpha; p.s.material.opacity = 0; p.s.visible = true; p.lit = null; p.shade = shade; return p;
}
const SPARKS = 700;
// Sparks are streaks along the way they fly, white-hot at first; never thinner than ~1.4 pixels, or they'd twinkle.
const sparkGeo = new THREE.InstancedBufferGeometry(), sparkPos = new Float32Array(SPARKS * 3).fill(-999), sparkVel = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3);
{ const q = new THREE.PlaneGeometry(1, 1); sparkGeo.index = q.index; sparkGeo.setAttribute('position', q.attributes.position); }
for (const [k, a] of [['aP', sparkPos], ['aV', sparkVel], ['aCol', sparkCol]]) sparkGeo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
sparkGeo.instanceCount = SPARKS;
const sparkPts = new THREE.Mesh(sparkGeo, solidMat(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uPix: PIX, uSolid: BRIGHTMAP.u },
  vertexShader: `attribute vec3 aP, aV, aCol; uniform float uPix; varying vec3 vC; varying vec2 vQ;
    void main() {
      vQ = position.xy * 2.0; vec4 p = viewMatrix * vec4(aP, 1.0); if (aP.y < -900.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 v = mat3(viewMatrix) * aV; float l = length(v.xy); vec2 a = l > 1e-3 ? v.xy / l : vec2(1.0, 0.0);
      float w = 0.016, W = max(w, 2.8 * uPix / projectionMatrix[1][1] * -p.z); vC = aCol * (w / W);
      p.xy += a * (position.x * (W + l * 0.026) - l * 0.013) + vec2(-a.y, a.x) * position.y * W; gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: 'uniform float uSolid; varying vec3 vC; varying vec2 vQ; void main() { float k = max(0.0, 1.0 - vQ.y * vQ.y) * smoothstep(-1.0, 0.7, vQ.x) * (1.0 - smoothstep(0.8, 1.0, vQ.x)); float m = max(vC.r, max(vC.g, vC.b)); gl_FragColor = uSolid > 0.5 ? vec4(vC / max(m, 1e-3) * vec3(1.0, 0.62, 0.62), min(1.0, m * k)) : vec4(vC * k, 1.0); }' })));
sparkPts.frustumCulled = false; scene.add(sparkPts);
const sparks = Array.from({ length: SPARKS }, () => ({ p: V3(0, -999, 0), v: V3(), t: 1, life: 1, c: new THREE.Color() }));
let sparkIdx = 0;

// own: a shot from the gun on your screen; its beam keeps starting at the muzzle while you move and the gun kicks.
function tracer(a, b, color, width = 0.02, life = 0.06, own = null) {
  const t = FX.tracers[FX.tri++ % FX.tracers.length];
  const len = a.distanceTo(b);
  t.own = own; if (own) t.end = b.clone();
  t.mesh.position.lerpVectors(a, b, 0.5);
  t.mesh.lookAt(b);
  width *= 0.8; t.mesh.scale.set(width, width, len);
  t.col.copy(color); if (BRIGHTMAP.on) { solidCol(t.col, 0.55); width *= 2; } else t.col.multiplyScalar(5);
  t.mesh.material.color.copy(t.col);
  t.mesh.visible = true; t.t = 0; t.life = life; t.w = width;
}
function glowAt(pos, color, size = 0.6, life = 0.14, k = 4) {
  const g = FX.sprites[FX.spi++ % FX.sprites.length];
  const z = zoomK(); size *= z; k *= Math.sqrt(z);
  g.s.position.copy(pos); g.col.copy(color); if (BRIGHTMAP.on) solidCol(g.col, 0.8); else g.col.multiplyScalar(k); g.s.material.color.copy(g.col); g.s.material.opacity = 1;
  g.s.scale.setScalar(size); g.s.visible = true; g.t = 0; g.life = life; g.size = size; g.plane.set(0, 1, 0, 1e4); return g;
}
function burst(pos, color, n = 12, speed = 6, life = 0.5, out = null) {   // out: the way the surface faces, sparks fly off it
  for (let i = 0; i < n; i++) {
    const s = sparks[sparkIdx++ % SPARKS];
    s.p.copy(pos); s.v.set(rand(-1, 1), rand(-0.2, 1.2), rand(-1, 1)).normalize(); if (out) s.v.addScaledVector(out, 0.9); s.v.multiplyScalar(speed * rand(0.4, 1.2));
    s.t = 0; s.life = life * rand(0.6, 1.2); s.c.copy(color).multiplyScalar(4);
  }
}
function explosionFx(pos, color, scale = 1) {
  if (typeof player !== 'undefined' && !player.dead) { const d = pos.distanceTo(player.pos); if (d < 30) padRumble(0.35, clamp(1.2 - d / 25, 0, 1), clamp(1 - d / 30, 0, 1)); }
  const fire = HOT.clone().lerp(color, 0.45);
  const foot = 0.02 - MAP.floorAt(pos.x, pos.z), big = Math.abs(pos.y + foot) < 3;   // the fireball fades into the floor it stands on
  const G = [glowAt(pos, fire, 3.6 * scale, 0.2, 4), glowAt(pos, new THREE.Color(1, 0.9, 0.7), 2 * scale, 0.11, 6)]; if (BRIGHTMAP.on) { G[0].col.setRGB(1.3, 0.3, 0.03); G[1].col.setRGB(2.4, 1.5, 0.5); }
  for (const g of G) { g.s.material.color.copy(g.col); if (big) g.plane.w = foot; }
  burst(pos, fire, 55 * scale, 14 * scale, 0.6);
  _floor.set(pos.x, MAP.floorAt(pos.x, pos.z), pos.z); for (let i = 0; i < (FX_HI.value ? 9 : 6); i++) puff(V3(pos.x + rand(-0.5, 0.5) * scale, pos.y + rand(0, 0.6) * scale, pos.z + rand(-0.5, 0.5) * scale), 0.8 * scale, rand(1.8, 2.8) * scale, 0.9, BRIGHTMAP.on ? 0.4 : 0.24, null, 0.13, _floor).lit = fire;
  blast(pos, fire, scale);
  flash(pos, fire, (BRIGHTMAP.on ? 35 : 120) * scale, 0.22, 24 * scale);
}
// What an explosion does to the ground: a burn, a shockwave racing out over the floor and pieces thrown up that bounce. (No Math.random: see 02_marks.js.)
const BLAST = { rings: [], ri: 0, bits: [], bi: 0, rnd: seeded(41), o: new THREE.Object3D(), live: false };
scene.add(MARKS.flat);
{
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uQ: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vP; uniform vec3 uC; uniform float uQ; void main() { float r = length(vP), w = mix(0.22, 0.05, uQ); gl_FragColor = vec4(uC * smoothstep(1.0 - w, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r)) * (1.0 - uQ) * (1.0 - uQ), 1.0); }' })); m.visible = false; layer(m.material, 6); scene.add(m); BLAST.rings.push({ m, t: 0, size: 5 }); }
  const N = PHONE ? 24 : 72, geo = new THREE.IcosahedronGeometry(1, 0); geo.scale(1, 0.45, 0.7);
  BLAST.mesh = new THREE.InstancedMesh(geo, giLit(new THREE.MeshStandardMaterial({ color: 0x2c2c36, metalness: 0.55, roughness: 0.6, flatShading: true })), N); BLAST.mesh.frustumCulled = false; BLAST.mesh.visible = false; scene.add(BLAST.mesh);
  for (let i = 0; i < N; i++) BLAST.bits.push({ p: V3(), v: V3(), r: V3(), s: 0, t: 9, life: 1 });
}
function blast(pos, color, scale) {
  const R = BLAST.rnd, down = V3(0, -1, 0), from = V3(pos.x, pos.y + 0.1, pos.z), t = rayWorld(from, down, 2.2);
  if (t !== Infinity) {
    const at = from.clone().addScaledVector(down, t), n = hitNormal(from, down, t); addMark(at, n, 1.75 * scale, 1);
    const q = BLAST.rings[BLAST.ri++ % BLAST.rings.length]; q.t = 0; q.size = 3.4 * scale; q.m.position.copy(at).addScaledVector(n, 0.04); q.m.quaternion.setFromUnitVectors(V3(0, 1, 0), n); q.m.scale.setScalar(0.01); q.m.material.uniforms.uC.value.copy(color).multiplyScalar(0.8); q.m.visible = true;
  }
  for (let i = 0; i < 12; i++) { const b = BLAST.bits[BLAST.bi++ % BLAST.bits.length], a = R() * 6.283, k = (2.5 + 6 * R()) * scale; b.p.copy(from); b.v.set(Math.cos(a) * k, 3 + 6 * R(), Math.sin(a) * k); b.r.set(R() * 6, R() * 6, 6 + 14 * R()); b.s = 0.025 + 0.05 * R() * R(); b.t = 0; b.life = 1.2 + 0.9 * R(); }
  BLAST.live = true;
}
function updateBlasts(dt) {
  if (!BLAST.live) return; let any = false; const o = BLAST.o;
  for (const q of BLAST.rings) if (q.m.visible) { q.t += dt; const a = q.t / 0.3; if (a >= 1) { q.m.visible = false; continue; } any = true; q.m.material.uniforms.uQ.value = a; q.m.scale.setScalar(q.size * (1 - (1 - a) ** 3)); }
  BLAST.bits.forEach((b, i) => {
    b.t += dt; const on = b.t < b.life; if (on) {
      any = true; b.v.y -= 16 * dt; b.p.addScaledVector(b.v, dt); const f = MAP.floorAt(b.p.x, b.p.z) + b.s * 0.5;
      if (b.p.y < f && b.p.y > f - 0.6 && MAP.floorUnder(b.p.x, b.p.z)) { b.p.y = f; b.v.y *= -0.38; if (b.v.y < 0.6) b.v.y = 0; b.v.x *= 0.6; b.v.z *= 0.6; b.r.z *= 0.55; }
    }
    o.position.copy(b.p); o.rotation.set(b.r.x + b.r.z * b.t, b.r.y, b.r.z * b.t * 0.7); o.scale.setScalar(on ? b.s * Math.min(1, (b.life - b.t) * 4) : 0); o.updateMatrix(); BLAST.mesh.setMatrixAt(i, o.matrix);
  });
  BLAST.mesh.instanceMatrix.needsUpdate = true; BLAST.mesh.visible = BLAST.live = any;
}
// Dust hanging in the air around you, seen mostly against the sun; never close to your eyes. Not in space, not in Undercity's rain, not on phones.
const DUST = { on: { skydock: 0.8, spire: 1, tether: 0.7, asteroid: 1 }, u: { uT: { value: 0 }, uPix: PIX, uSunD: { value: V3() }, uK: { value: 1 } } };
if (!PHONE) {
  const r = seeded(5), g = new THREE.BufferGeometry(), a = new Float32Array(320 * 3).map(() => r()); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  DUST.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: DUST.u,
    vertexShader: `uniform float uT, uPix, uK; uniform vec3 uSunD; varying float vA;
      void main() {
        vec3 L = vec3(18.0, 9.0, 18.0), o = position * 6.283, w = position * L + vec3(uT * 0.10 + sin(uT * 0.31 + o.y) * 0.4, sin(uT * 0.23 + o.x) * 0.3 - uT * 0.03, uT * 0.05 + cos(uT * 0.27 + o.z) * 0.4);
        w = mod(w - cameraPosition, L) - L * 0.5; float d = length(w); vec3 e = abs(w) / (L * 0.5);
        vec4 p = viewMatrix * vec4(w + cameraPosition, 1.0); gl_Position = projectionMatrix * p;
        float s = (0.007 + 0.010 * position.x) * projectionMatrix[1][1] / (2.0 * uPix * max(0.1, -p.z)), S = max(s, 2.6);
        gl_PointSize = min(S, 12.0); vA = uK * (s * s) / (S * S) * smoothstep(2.0, 3.6, d) * smoothstep(1.0, 0.7, max(e.x, max(e.y, e.z))) * (0.25 + 1.6 * pow(max(dot(w / d, uSunD), 0.0), 3.0));
      }`,
    fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.72, 0.68) * vA * max(0.0, 1.0 - r * r), 1.0); }' }));
  DUST.mesh.frustumCulled = false; scene.add(DUST.mesh);
}
function tickDust() {
  if (!DUST.mesh) return; const k = DUST.on[MAP_ID] || 0, q = settings.quality; DUST.mesh.visible = k > 0 && (q === 'high' || q === 'ultra');
  DUST.u.uT.value = gameTime; DUST.u.uK.value = k * zoomK(); DUST.u.uSunD.value.copy(sun.position).sub(sun.target.position).normalize();
}
function clearBlasts() { for (const q of BLAST.rings) q.m.visible = false; for (const b of BLAST.bits) b.t = 9; BLAST.mesh.visible = BLAST.live = false; }
function ownTracer(t) {
  const { who, gun, side, ahead } = t.own; if (who.dead || who.weapon?.id !== gun || (who === SV && !specVMOn())) { t.own = null; return; }
  const was = who.side; who.side = side; const a = who.muzzlePos(V3()); who.side = was;   // the Gemini has fired its other gun by now
  const len = a.distanceTo(t.end); if (ahead) a.lerp(t.end, Math.min(0.9, ahead / Math.max(len, 0.01)));
  t.mesh.position.lerpVectors(a, t.end, 0.5); t.mesh.lookAt(t.end); t.mesh.scale.z = a.distanceTo(t.end);
}
function updateFx(dt) {
  FX_HI.value = settings.quality === 'ultra' ? 1 : 0;
  for (const t of FX.tracers) if (t.mesh.visible) {
    t.t += dt; const a = 1 - t.t / t.life;
    if (a <= 0) { t.mesh.visible = false; continue; }
    if (BRIGHTMAP.on) t.mesh.material.opacity = Math.min(1, a * 2); else { t.mesh.material.color.copy(t.col).multiplyScalar(a); t.mesh.material.opacity = 1; }
    t.mesh.scale.x = t.mesh.scale.y = t.w * (0.4 + 0.6 * a);
    if (t.own) ownTracer(t);
  }
  for (const g of FX.sprites) if (g.s.visible) {
    g.t += dt; const a = 1 - g.t / g.life;
    if (a <= 0) { g.s.visible = false; continue; }
    if (BRIGHTMAP.on) g.s.material.opacity = a; else g.s.material.color.copy(g.col).multiplyScalar(a);
    g.s.scale.setScalar(g.size * (1 + (1 - a) * 0.8));
  }
  for (const p of SMOKE) if (p.s.visible) {
    p.t += dt; if (p.lit) { const k = 1.7 * Math.exp(-p.t * 7), s = p.shade; p.s.material.color.setRGB(s + p.lit.r * k, s * 0.97 + p.lit.g * k, s * 0.93 + p.lit.b * k); if (k < 0.01) p.lit = null; }   // lit by the fire at first
    const q = p.t / p.life; if (q >= 1) { p.s.visible = false; continue; }
    p.v.multiplyScalar(Math.exp(-2.5 * dt)); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(lerp(p.a, p.b, 1 - (1 - q) * (1 - q))); p.s.material.opacity = p.k * Math.min(1, q * 8) * (1 - q);
  }
  for (let i = 0; i < SPARKS; i++) {
    const s = sparks[i];
    if (s.t < s.life) {
      s.t += dt; s.v.y -= 12 * dt; s.p.addScaledVector(s.v, dt);
      const f = MAP.floorAt(s.p.x, s.p.z);
      if (s.p.y < f + 0.02 && MAP.floorUnder(s.p.x, s.p.z) && s.p.y > f - 0.5) { s.p.y = f + 0.02; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
      const a = Math.max(0, 1 - s.t / s.life);
      const k = i * 3; sparkVel[k] = s.v.x; sparkVel[k + 1] = s.v.y; sparkVel[k + 2] = s.v.z; sparkPos[k] = s.p.x; sparkPos[k + 1] = s.p.y; sparkPos[k + 2] = s.p.z; const hot = 5 * Math.max(0, a - 0.55), b = a * 1.5; sparkCol[k] = s.c.r * b + hot; sparkCol[k + 1] = s.c.g * b + hot * 0.85; sparkCol[k + 2] = s.c.b * b + hot * 0.6;
    } else if (sparkPos[i * 3 + 1] !== -999) { sparkPos[i * 3 + 1] = -999; sparkCol.set([0, 0, 0], i * 3); }
  }
  sparkGeo.attributes.aP.needsUpdate = sparkGeo.attributes.aV.needsUpdate = sparkGeo.attributes.aCol.needsUpdate = true; tickMarks(); updateBlasts(dt); tickDust();
  for (const f of FLASHES) { f.t += dt; f.light.intensity = f.t < f.life ? f.peak * (1 - f.t / f.life) : 0; }
}

// Per-map lighting and material look; everything is set on every switch, so nothing carries over between maps.
//   metal: the surfaces' metalness times this (rooms and painted walls need less, or lamps can't light them); lamp: strength of the ceiling panels
const BASE_METAL = Object.fromEntries(['wall', 'tower', 'plat', 'cover'].map(k => [k, MAT[k].metalness]));
const LOOKS = {
  city:   { env: 'city',   at: [0, 4, 21], envK: 1.5, hemi: [0x7a5cff, 0x1a1428, 1.1], sun: [0xff9b7d, 6], rim: 0, bloom: 0.5, fog: 0.0042, deck: [1, 0.42], metal: 1, lamp: 0, bounce: [0xff9b7d, 1.2], skyK: 6 },
  office: { env: 'office', at: [0, 2.5, -14], envK: 1.2, hemi: [0xb6a4ff, 0x2a2230, 0.6], sun: [0xff9b7d, 2], rim: 0, bloom: 0.45, fog: 0.0015, deck: [1, 0.52], metal: 1, lamp: 6, bounce: [0, 0], skyK: 3, fill: [0.05, 0.045, 0.08] },
  space:  { env: 'space',  at: [0, 4, 14], envK: 1.5, hemi: [0x8a93c8, 0x16335c, 1.3], sun: [0xfff1df, 3.6], rim: 0, bloom: 0.5, fog: 0, deck: [1, 0.42], metal: 1, lamp: 0, bounce: [0xfff1df, 1], fill: [0.16, 0.17, 0.3], planetC: [0.6, 0.85, 1.5], void: [0.15, 0.22, 0.4] },
};
// Maps with a theme of their own (02u_*.js) put it here. Everything is optional:
//   look: a LOOKS entry (LOOKS.<theme> is used without it; one with `planet: true` gets Zenith's planet light) · sun: where the light comes from (a unit V3)
//   plain: true leaves out the standard glowing strips on walls, cover and floor
//   sky: true keeps the dusk sky of the city maps · models(K, X, M): walls, cover, ledges and roofs, in place of the standard ones (02m_models.js)
//   pod(K, X, b, theme): draws cover its shape() marked b.pod, in place of podParts (return false to leave one to those)
//   markDeep: how far (m) the drawn walls lie behind the solid ones at most, for bullet holes (0.16)
//   trim: false leaves out the light strips on walls, towers and platforms · aboard: the passing warship of the space maps stays away
//   scenery(): everything around the map, in place of the city (may be a generator, `yield` = the loading screen may draw) · update(dt): moves things, every frame · signs(): in place of the standard team signs
const themeNow = () => THEMES[MAP_DEF.theme] || null;
const lookNow = () => LOOKS[themeNow()?.look || MAP_DEF.theme] || LOOKS[MAP_DEF.space ? 'space' : MAP_DEF.indoor ? 'office' : 'city'];
// The dusk sky's dome, planet and ring: shown or not, and where the planet hangs (a theme's `planetAt`).
function setSkies() { const L = world.skies || [], at = themeNow()?.planetAt || [-760, 420, -1150]; for (const o of L) o.visible = duskSky(); for (const o of L.slice(1)) o.position.set(...at); }
const sunNow = () => themeNow()?.sun || (MAP_DEF.space ? SPACE_SUN : SUN_DIR), duskSky = () => themeNow()?.sky ?? !MAP_DEF.space;
// HDR surroundings: the map photographed from its middle (sky, city, neon, lamps), so what shiny things mirror is really there.
let envShot = null;
function captureEnv() {
  cullProps(true);
  if (!world.skies) return;
  const L = lookNow(), hide = [], sh = renderer.shadowMap; if (DUST.mesh) DUST.mesh.visible = false;
  for (const e of ENTITIES) if (e.model?.group?.visible) { e.model.group.visible = false; hide.push(e.model.group); }
  scene.environment = envFor(L.env); sh.autoUpdate = false; sh.needsUpdate = true;
  const shot = pmrem.fromScene(scene, 0, 0.1, 3000, { position: V3(...L.at) });
  sh.autoUpdate = true; for (const o of hide) o.visible = true; envShot?.dispose(); envShot = shot;
  scene.environment = vmScene.environment = shot.texture;
}
// Fits the shadow area to the map as the sun sees it, so no resolution is spent on empty space around it.
function fitShadow() {
  const cam = sun.shadow.camera, w = MAP.w * CELL / 2 + 1, d = MAP.h * CELL / 2 + 1, m = new THREE.Matrix4().lookAt(sun.position, sun.target.position, cam.up).setPosition(sun.position).invert();
  const b = new THREE.Box3(), v = V3(); for (const x of [-w, w]) for (const y of [MAP.low - 1, MAP.T ? Math.max(9.5, MAP.T.top + 0.5) : 9.5]) for (const z of [-d, d]) b.expandByPoint(v.set(x, y, z).applyMatrix4(m));
  cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y; cam.near = Math.max(0.5, -b.max.z - 2); cam.far = -b.min.z + 2; cam.updateProjectionMatrix();
}
// What depends on the graphics setting: Ultra bakes finer light and sky and lets shadows soften with distance. Called on
// every map build and quality change.
const lightQ = { fine: null };
function* bakeLight() {
  const L = lookNow(), pal = { ...PALETTE.skydock, ...PALETTE[MAP_ID] }, c = h => new THREE.Color(h).multiplyScalar(0.7), S = sunNow(), planet = MAP_DEF.space && (!themeNow() || L.planet), sky = PLANET_POS.clone().normalize();
  yield* bakeGI(planet ? { ...L, planet: [sky.x, sky.y, sky.z, 0.265] } : L, [null, c(pal.wall), c(pal.tower), c(pal.plat), c(pal.cover), c(pal.cover), null, null, null, new THREE.Color(...(L.floor || [0.075, 0.085, 0.12])), new THREE.Color(...(L.roof || [0.07, 0.075, 0.1]))], S, SUN_DIR, V3(...L.at));
}
function lightQuality() {
  const fine = settings.quality === 'ultra', cam = sun.shadow.camera;
  // Negative radius = soft shadows (see the shader below): how far a shadow's edge spreads per unit of depth, as a share of the shadow map.
  sun.shadow.radius = fine ? -(cam.far - cam.near) * SUN_SIZE / (0.5 * (cam.right - cam.left + cam.top - cam.bottom)) : 1;
}
function* applyMapLook() {
  const L = lookNow();
  scene.environment = vmScene.environment = envFor(L.env); scene.environmentIntensity = L.envK;
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; sun.position.copy(sunNow()).multiplyScalar(120); fitShadow();
  SOLDIER_K.value = L.soldier || 0; rim.intensity = L.rim; bloom.strength = L.bloom; scene.fog.density = L.fog;
  [MAT.deck.metalness, MAT.deck.roughness] = L.deck; for (const k in BASE_METAL) MAT[k].metalness = BASE_METAL[k] * L.metal; setSolid(!!L.solid);
  stripU.uStripN.value.copy(NEON.red).multiplyScalar(1.6); stripU.uStripS.value.copy(NEON.cyan).multiplyScalar(1.6); rim.visible = L.rim > 0; yield* bakeLight(); lightQuality(); { const q = QUALITY[settings.quality]; aoPass.setQuality(q.ao, q.fine, q.extra, polished()); }
  setSkies();
}
// Start-up on a computer: prepares every material, texture and screen effect a few at a time, on a tiny picture, so the loading
// screen keeps moving. All at once (which is what the first picture would do) it holds the graphics chip for ~170 ms.
function* warmUp(whole = !PHONE) {   // whole: the map's materials too
  const all = [], seen = new Set(), sh = renderer.shadowMap, L = lookNow();
  shadowQuality(QUALITY[settings.quality]);   // first: it changes every material
  if (!envShot) scene.environment = envFor(L.env); yield;   // only until the map has been photographed: left in, a map that followed another mirrored a sun and lights that aren't there
  composer.setPixelRatio(1); composer.setSize(64, 36);
  // Everything a match can show, also what is hidden now or only made when needed: the first tracer, smoke, grenade or orbital held a picture for 36 ms each.
  const mute = audio.mute; audio.mute = true;   // a strike is heard as soon as it's made: it blasted over the loading screen (Eliot, 2027-01-01)
  const extra = [new Grenade({ team: 0 }, V3(), V3()).mesh], strike = new OrbitalStrike({ team: 0 }, V3()), hidden = []; audio.mute = mute; extra.push(strike.marker, strike.ring);
  scene.traverse(o => { if (o.material) { all.push([o, o.layers.mask, o.frustumCulled]); for (let p = o; p && !p.isLight; p = p.parent) if (!p.visible) { hidden.push(p); p.visible = true; } } });
  if (!whole) { const inMap = o => { for (; o; o = o.parent) if (o === world.mapRoot) return true; return world.skies?.includes(o); }; for (let i = all.length - 1; i >= 0; i--) if (inMap(all[i][0])) { all[i][3] = true; } }   // a phone prepares only the effects: the map comes with the first picture
  const todo = all.filter(([o, , , skip]) => { if (skip) return false; const k = [].concat(o.material).map(m => m.uuid).join() + !!o.isInstancedMesh + !!o.isSkinnedMesh + !!o.instanceColor; return !seen.has(k) && seen.add(k); });
  const auto = sh.autoUpdate; sh.autoUpdate = false;
  try {
    for (const [o] of all) o.layers.mask = 0;
    for (let i = 0; i < todo.length; i += 4) {
      const now = todo.slice(i, i + 4); for (const [o, m] of now) { o.layers.mask = m; o.frustumCulled = false; }
      renderer.setRenderTarget(composer.readBuffer); renderer.render(scene, camera); for (const [o] of now) o.layers.mask = 0; yield;
    }
  } finally { for (const [o, m, f] of all) { o.layers.mask = m; o.frustumCulled = f; } sh.autoUpdate = auto; renderer.setRenderTarget(null); for (const o of hidden) o.visible = false; scene.remove(...extra); strike.remove(); }
  const on = composer.passes.map(p => p.enabled), gun = vmPass.enabled; dofPass.amt = 1; dofPass.whole = true; if (dofPass.enabled) on[composer.passes.indexOf(vmPass)] = true;   // the sights' blur has shaders of its own
  for (let i = 1; i <= on.length; i++) { if (!on[i - 1]) continue; composer.passes.forEach((p, k) => { p.enabled = on[k] && k < i; }); composer.render(); yield; }
  composer.passes.forEach((p, k) => { p.enabled = on[k]; }); vmPass.enabled = gun; dofPass.amt = 0; dofPass.whole = false; resize();
}
// Tear down the current map's scenery and build the active one.
function rebuildWorld() { for (const _ of worldSteps()); }
function* worldSteps() {
  // Hand the old map's shapes back to the graphics chip at once. Shapes that are kept for later (`unitBox`, props) may go too: three.js sends them again when they are next drawn.
  world.mapRoot.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); world.mapRoot.clear(); world.props = null;
  world.pylons = []; world.pads = []; world.cars = []; world.padMesh = null; world.city = world.caps = world.traffic = null;
  GI.emit.length = 0; bakeCorners(); buildArena(); roofTops(); const Th = themeNow(); if (MAP_DEF.space) buildSpace(); else if (!Th?.scenery) buildCity(); const more = Th?.scenery?.(); if (more?.next) yield* more; yield; yield* applyMapLook(); twinMaterials(); if (PHONE) tunePhone(); captureEnv();
}

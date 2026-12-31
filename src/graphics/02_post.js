// =====================================================================  the final image: corner shading, bloom, filmic curve, colour grade
// (loads before 02_render.js, which builds the chain: world -> corner shading -> your gun -> bloom -> one final shader)

// One grade per map. exposure: overall brightness; contrast around middle grey; sat: colourfulness (1 = as rendered);
// shadow / light: tint of the dark and bright parts (1,1,1 = none); vig: darker screen edges; grain: film noise;
// shafts: how much the air catches the sun (Ultra only; none in space).
const GRADES = {
  skydock: { exposure: 1.186, contrast: 1.24, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.012, shafts: 0.006 },
  spire: { exposure: 1.186, contrast: 1.24, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.012, shafts: 0.004 },
  zenith: { exposure: 1.186, contrast: 1.24, sat: 1.14, shadow: [0.80, 0.90, 1.18], light: [1.07, 1.0, 0.95], vig: 0.2, grain: 0.012, shafts: 0 },
};
const POST = { sharpen: 0.3, aoRadius: 0.7, aoPower: 5.5, aoMin: 0.45, bloomFrom: 1.2, bloomSpread: 0.62, reflect: 0.55, polishSize: 0.75, lens: 0.5, lensFrom: 2.0 };

const POST_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const postMat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VERT, fragmentShader, depthTest: false, depthWrite: false, ...o });
function drawQuad(r, quad, mat, target) { quad.material = mat; r.setRenderTarget(target); quad.render(r); }

// Corner shading (ambient occlusion): light that doesn't reach creases, corners and the floor under things, from the depth
// buffer at half size. Runs before the gun is drawn, so the gun is never touched; bright glows are left alone.
const AO_Z = `
  uniform sampler2D tDepth; uniform vec2 uClip;
  float viewZ(vec2 uv) { return uClip.x * uClip.y / (uClip.y - textureLod(tDepth, uv, 0.0).r * (uClip.y - uClip.x)); }`;
class CornerShadePass extends Pass {
  constructor(cam) {
    super(); this.needsSwap = false; this.cam = cam; this.quad = new FullScreenQuad(null);
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    this.u = { tDepth: { value: null }, tColor: { value: null }, tAO: { value: null }, uClip: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() },
      uRadius: { value: POST.aoRadius }, uPower: { value: POST.aoPower }, uMin: { value: POST.aoMin },
      tShadow: { value: null }, tLight: { value: null }, uLPx: { value: new THREE.Vector2() }, uStep: { value: 1e6 }, uCam: { value: null }, uView: { value: null }, uShadowM: { value: null }, uSun: { value: V3() }, uSunC: { value: new THREE.Color() }, uReflect: { value: 0 }, uPolish: { value: 0 }, uShafts: { value: 0 } };
    this.fine = false; this.extra = false;
    this.trace = postMat(this.u, `varying vec2 vUv; uniform vec2 uTan, uPx; uniform float uRadius, uPower, uMin; ${AO_Z}
      // (snapped to the middle of a depth pixel: anything between two pixels draws stripes on flat walls)
      vec3 at(vec2 uv) { uv = (floor(uv / uPx) + 0.5) * uPx; float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
      void main() {
        vec2 uv0 = (floor(vUv / uPx - 0.25) + 0.5) * uPx; vec3 P = at(uv0); float z = -P.z;
        if (z > 60.0) { gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0); return; }
        // Surface direction: on each axis, the neighbour nearer in depth, so edges stay clean.
        vec3 l = P - at(uv0 - vec2(uPx.x, 0.0)), r = at(uv0 + vec2(uPx.x, 0.0)) - P, d = P - at(uv0 - vec2(0.0, uPx.y)), t = at(uv0 + vec2(0.0, uPx.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t));
        vec2 span = min(vec2(uRadius / z) * 0.5 / uTan, vec2(0.16) * vec2(uTan.y / uTan.x, 1.0));   // reach on screen (scope zoom included), capped up close
        ivec2 c = ivec2(gl_FragCoord.xy) & 3; float turn = float((c.x * 4 + c.y * 7 + (c.x ^ c.y) * 5) & 15) / 16.0, sum = 0.0;
        for (int i = 0; i < AO_TAPS; i++) {
          float k = (float(i) + 0.3 + 0.7 * turn) / float(AO_TAPS), g = (float(i) * 0.381966 + turn) * 6.28318;
          vec3 v = at(clamp(uv0 + vec2(cos(g), sin(g)) * span * k, uPx * 0.5, 1.0 - uPx * 0.5)) - P; float vv = dot(v, v);   // (never past the picture's edge: that drew a dark rim)
          sum += max(dot(v, N) - 0.012 - 0.0015 * z, 0.0) / sqrt(vv + 1e-4) * clamp(1.0 - vv / (uRadius * uRadius), 0.0, 1.0);
        }
        float ao = max(uMin, 1.0 - uPower * sum / float(AO_TAPS));
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(30.0, 60.0, z)), z, 0.0, 1.0);
      }`, { defines: { AO_TAPS: 8 } });
    // Smooth the 4x4 pattern, but only between points on the same surface.
    this.blur = postMat(this.u, `varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uHalf;
      void main() {
        vec2 c = textureLod(tAO, vUv, 0.0).rg; float s = 0.0, w = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 q = textureLod(tAO, vUv + vec2(x, y) * uHalf, 0.0).rg; float k = max(0.001, 1.0 - abs(q.g - c.g) / (0.05 + c.g * 0.03)); s += q.r * k; w += k; }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
      }`);
    // Ultra: what the floor mirrors (walks the reflected ray through the picture) and sun shafts (walks the view ray through the
    // sun's shadow map), half size, both only add light.
    const L = { depthBuffer: false, type: THREE.HalfFloatType };
    this.la = new THREE.WebGLRenderTarget(4, 4, L); this.lb = new THREE.WebGLRenderTarget(4, 4, L);
    this.light = postMat(this.u, `varying vec2 vUv; uniform sampler2D tColor, tShadow; uniform vec2 uTan, uPx; uniform mat4 uCam, uView, uShadowM; uniform vec3 uSun, uSunC; uniform float uReflect, uShafts, uStep, uPolish; ${AO_Z}
      #include <packing>
      vec3 at(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
      void main() {
        vec2 uv0 = (floor(vUv / uPx - 0.25) + 0.5) * uPx; float z = viewZ(uv0); vec3 P = at(uv0, z), eye = uCam[3].xyz, W = (uCam * vec4(P, 1.0)).xyz, dir = normalize(W - eye), add = vec3(0.0);
        ivec2 c = ivec2(gl_FragCoord.xy) & 3; float turn = (float((c.x * 4 + c.y * 7 + (c.x ^ c.y) * 5) & 15) + 0.5) / 16.0;
        bool level = uReflect > 0.0 && z < 50.0 && abs(mod(W.y + 0.6, uStep) - 0.6) < 0.03 && dir.y < -0.01;
        // At a floor's height isn't enough: walls have that height too and got a pale ring at every step below your eyes (Eliot, 2026-12-30). Going up the picture, a floor runs away level, a wall climbs.
        if (level && uStep < 1e5) { vec2 o = vec2(0.0, uPx.y); vec3 d = P - at(uv0 - o, viewZ(uv0 - o)), t = at(uv0 + o, viewZ(uv0 + o)) - P, v = mat3(uCam) * (abs(d.z) < abs(t.z) ? d : t); level = abs(v.y) < 0.5 * length(v); }
        if (level) {
          float ga = turn * 40.2; vec3 R = normalize((uView * vec4(vec3(dir.x, -dir.y, dir.z) + vec3(cos(ga), 0.0, sin(ga)) * mix(0.05, 0.002, uPolish) * sqrt(turn), 0.0)).xyz);   // rough metal: slightly scattered
           float t = 0.12, dt = 0.18, was = 0.0;
          for (int i = 0; i < REF_STEPS; i++) {
            float s = t + dt * turn; vec3 Q = P + R * s; if (Q.z > -0.06) break;
            vec2 q = Q.xy / (uTan * -Q.z) * 0.5 + 0.5; if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break;
            float gap = -Q.z - viewZ(q);
            if (gap > 0.0 && gap < 0.25 + dt * 1.5) {
              float lo = was, hi = s;
              for (int j = 0; j < 9; j++) { if (j > 3 && uPolish < 0.5) break; float m = (lo + hi) * 0.5; Q = P + R * m; if (-Q.z > viewZ(Q.xy / (uTan * -Q.z) * 0.5 + 0.5)) hi = m; else lo = m; }
              Q = P + R * hi; q = Q.xy / (uTan * -Q.z) * 0.5 + 0.5; vec2 e = min(q, 1.0 - q);
              float fres = 0.05 + 0.95 * pow(1.0 + dir.y, 5.0);
              // Polished: what is mirrored takes the place of part of the floor's own colour, so dark things show too.
              if (uPolish > 0.5) { add = (min(textureLod(tColor, q, 0.0).rgb, vec3(5.0)) - textureLod(tColor, uv0, 0.0).rgb) * (0.14 + 0.6 * pow(1.0 + dir.y, 3.0)) * smoothstep(0.0, 0.12, min(e.x, e.y)) * exp(-hi * 0.025) * smoothstep(50.0, 30.0, z); break; }
              add = min(textureLod(tColor, q, 0.0).rgb, vec3(5.0)) * fres * uReflect * smoothstep(0.0, 0.1, min(e.x, e.y)) * exp(-hi * 0.16) * smoothstep(50.0, 30.0, z); break;
            }
            was = s; t += dt; dt *= REF_GROW;
          }
        }
        if (uShafts > 0.0) {
          float far = min(length(W - eye), 45.0), n = 0.0;
          for (int i = 0; i < SHAFT_STEPS; i++) { vec4 h = uShadowM * vec4(eye + dir * far * (float(i) + turn) / float(SHAFT_STEPS), 1.0); vec3 q = h.xyz / h.w; n += (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? 1.0 : step(q.z - 0.002, unpackRGBAToDepth(textureLod(tShadow, q.xy, 0.0))); }
          float g = max(dot(dir, uSun), 0.0); add += uSunC * uShafts * far / 45.0 * n / float(SHAFT_STEPS) * (0.08 + 2.0 * pow(g, 8.0)) * (z > 200.0 ? 0.35 : 1.0);
        }
        gl_FragColor = vec4(add, z);
      }`, { defines: { REF_STEPS: 16, REF_GROW: '1.32', SHAFT_STEPS: 8 } });
    this.soft = postMat(this.u, `varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uLPx;
      void main() {
        vec4 c = textureLod(tAO, vUv, 0.0); vec3 s = vec3(0.0); float w = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec4 q = textureLod(tAO, vUv + vec2(x, y) * uLPx, 0.0); float k = max(0.001, 1.0 - abs(q.a - c.a) / (0.05 + c.a * 0.05)); s += q.rgb * k; w += k; }
        gl_FragColor = vec4(s / w, c.a);
      }`);
    this.apply = postMat(this.u, `varying vec2 vUv; uniform sampler2D tAO, tColor, tLight; uniform vec2 uHalf; ${AO_Z}
      void main() {
        float z = viewZ(vUv); vec3 add = vec3(0.0);
        #ifdef LIGHT
          add = textureLod(tLight, vUv, 0.0).rgb;
        #endif
        if (z > 60.0) { gl_FragColor = vec4(add, 1.0); return; }
        vec2 f = vUv / uHalf - 0.5, b = floor(f), q = f - b; float s = 0.0, w = 0.0;
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 o = vec2(x, y), t = textureLod(tAO, (b + o + 0.5) * uHalf, 0.0).rg, m = mix(1.0 - q, q, o); float k = (m.x * m.y + 0.01) / (0.02 + abs(t.g - z) / z); s += t.r * k; w += k; }
        vec3 c = textureLod(tColor, vUv, 0.0).rgb; add = max(add, -0.4 * c);
        gl_FragColor = vec4(add, mix(s / w, 1.0, smoothstep(0.7, 1.4, max(c.r, max(c.g, c.b)))));   // picture x shade + added light
      }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  }
  // taps: samples per pixel (0 = off); fine: full size instead of half; shafts: floor reflections and sun shafts; polish: reflections of a smooth floor (High too).
  setQuality(taps, fine, shafts, polish = false) {
    const extra = shafts || polish, fineLight = polish && shafts ? POST.polishSize : 0.5, grow = !!extra !== this.extra || fineLight !== this.lightSize; this.lightSize = fineLight; this.enabled = taps > 0; this.fine = !!fine; this.extra = !!extra; this.shafts = !!shafts; this.polish = !!polish; if (grow && this.size) this.setSize(...this.size);
    if (taps && this.trace.defines.AO_TAPS !== taps) { this.trace.defines.AO_TAPS = taps; this.trace.needsUpdate = true; }
    if (('LIGHT' in this.apply.defines) !== this.extra) { if (extra) this.apply.defines.LIGHT = 1; else delete this.apply.defines.LIGHT; this.apply.needsUpdate = true; }
  }
  setSize(w, h) {
    this.size = [w, h]; const hx = Math.max(1, Math.ceil(w / 2)), hy = Math.max(1, Math.ceil(h / 2)), x = this.fine ? w : hx, y = this.fine ? h : hy;
    this.a.setSize(x, y); this.b.setSize(x, y); this.u.uPx.value.set(1 / w, 1 / h); this.u.uHalf.value.set(1 / x, 1 / y);
    const k = this.lightSize || 0.5, lx = this.extra ? Math.ceil(w * k) : 1, ly = this.extra ? Math.ceil(h * k) : 1; this.la.setSize(lx, ly); this.lb.setSize(lx, ly); this.u.uLPx.value.set(1 / lx, 1 / ly);   // a polished floor on Ultra: finer
  }
  render(r, writeBuffer, readBuffer) {
    const u = this.u, P = this.cam.projectionMatrix.elements, auto = r.autoClear; r.autoClear = false;
    u.tDepth.value = readBuffer.depthTexture; u.tColor.value = readBuffer.texture; u.uClip.value.set(this.cam.near, this.cam.far); u.uTan.value.set(1 / P[0], 1 / P[5]);
    u.tAO.value = u.tLight.value = null;
    if (this.extra) {
      const map = this.shafts && sun.castShadow && sun.shadow.map; u.uCam.value = this.cam.matrixWorld; u.uView.value = this.cam.matrixWorldInverse; u.uShadowM.value = sun.shadow.matrix;
      u.tShadow.value = map ? map.texture : null; u.uShafts.value = map ? (GRADES[settings.map] || GRADES.skydock).shafts : 0; u.uReflect.value = lookNow().mirror === false ? 0 : POST.reflect; u.uPolish.value = this.polish ? 1 : 0; u.uStep.value = MAP.T ? 1.25 : 1e6;   // floors lie on steps of 1.25 m
      u.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity);
      drawQuad(r, this.quad, this.light, this.la); u.tAO.value = this.la.texture; drawQuad(r, this.quad, this.soft, this.lb); u.tAO.value = null;
    }
    drawQuad(r, this.quad, this.trace, this.a);
    u.tAO.value = this.a.texture; drawQuad(r, this.quad, this.blur, this.b);
    u.tAO.value = this.b.texture; u.tLight.value = this.lb.texture;
    // Leaves readBuffer bound: the gun pass clears its depth. The smoothed (4x) picture is merged after every step drawn into it, ~1 ms each
    // on an M1 Pro; when your gun comes next, its own merge covers this one, so this one is left out (three.js merges only if samples > 0).
    this.quad.material = this.apply; r.setRenderTarget(readBuffer); const n = readBuffer.samples; if (this.gun?.enabled) readBuffer.samples = 0;
    try { const m = readBuffer.samples; readBuffer.samples = 0; drawMarks(r, this.cam, readBuffer.depthTexture, u); readBuffer.samples = m; this.quad.render(r); } finally { readBuffer.samples = n; }
    r.autoClear = auto;
  }
  dispose() { for (const x of [this.a, this.b, this.la, this.lb, this.light, this.soft]) x.dispose(); this.trace.dispose(); this.blur.dispose(); this.apply.dispose(); this.quad.dispose(); }
}

// Aiming: your eye is on the sight, so the gun gets softer the closer it is to you (Eliot, 2026-12-27). Everything from the red dot or
// front post outwards, and the whole world, stays sharp. Computers from Medium up; costs nothing while you aren't aiming.
// `focus`: distance from the eye to the sight; `amt`: 0 from the hip .. 1 sights up. A small picture (half size): how blurred each spot is -> blur -> laid over.
// Only inside the box on the screen that holds the near parts of the gun (`gunBox`), and there only near something blurred: `tile` marks blocks of 16 x 16 pixels that hold any.
const DOF = { size: 0.0075, from: 0.45, full: 4 };   // size: widest blur, share of the height; from / full: where it starts and is widest (1/m nearer than the sight)
class SightBlurPass extends Pass {
  constructor(gun) {
    super(); this.needsSwap = false; this.gun = gun; this.amt = 0; this.focus = 0.3; this.quad = new FullScreenQuad(null);
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, { ...o, count: 2 }); this.c = new THREE.WebGLRenderTarget(4, 4, o); this.box = new THREE.Vector4();
    this.u = { tT: { value: null }, uTPx: { value: new THREE.Vector2() }, tColor: { value: null }, tDepth: { value: null }, tA: { value: null }, tN: { value: null }, tB: { value: null }, uClip: { value: new THREE.Vector2() }, uK: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uR: { value: 0 } };
    this.pick = postMat(this.u, `varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uClip, uPx; uniform vec4 uK;
      float C(vec2 o) { float d = textureLod(tDepth, vUv + o * uPx * 0.25, 0.0).r; if (d >= 1.0) return 0.0; float z = uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); return clamp((1.0 / z - uK.x - uK.y) / uK.z, 0.0, 1.0) * uK.w; }
      void main() { gl_FragColor = vec4(min(textureLod(tColor, vUv, 0.0).rgb, vec3(12.0)), (C(vec2(-1.0)) + C(vec2(1.0)) + C(vec2(1.0, -1.0)) + C(vec2(-1.0, 1.0))) * 0.25); }`);
    this.tile = postMat(this.u, `uniform sampler2D tA; uniform vec2 uPx;
      void main() { vec2 p = floor(gl_FragCoord.xy) * 16.0 + 1.0; float a = 0.0; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) a = max(a, textureLod(tA, (p + 2.0 * vec2(x, y)) * uPx, 0.0).a); gl_FragColor = vec4(a > 0.0 ? 1.0 : 0.0); }`);
    // Each spot nearby spreads as far as it is out of focus. near: what spreads over this pixel; back: what is sharp around it (shows through at the blurred outline).
    this.blur = postMat(this.u, `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uR; uniform sampler2D tT; uniform vec2 uTPx; layout(location = 1) out highp vec4 oBack;
      void main() {
        vec4 n = vec4(0.0), b = vec4(0.0);
        // The blur reaches less than half a block, so the four blocks around this pixel (one smooth look-up) hold all it could touch.
        #ifdef SKIP
          if (textureLod(tT, gl_FragCoord.xy / 16.0 * uTPx, 0.0).r == 0.0) { gl_FragColor = oBack = vec4(0.0); return; }
        #endif
        for (int i = 0; i < 32; i++) {
          float f = float(i) + 0.5, r = sqrt(f / 32.0) * uR, t = f * 2.39996; vec4 s = textureLod(tA, vUv + vec2(cos(t), sin(t)) * r * uPx, 0.0);
          float k = max(s.a * uR, 0.6), w = s.a > 0.0 ? clamp(k - r + 0.5, 0.0, 1.0) * uR * uR / (k * k) * min(1.0, s.a * uR * 2.0) : 0.0; n += vec4(s.rgb, 1.0) * w; b += vec4(s.rgb, 1.0) * (1.0 - clamp(s.a * uR * 2.0, 0.0, 1.0));
        }
        gl_FragColor = vec4(n.rgb / max(n.a, 1e-4), clamp(n.a / 32.0, 0.0, 1.0)); oBack = vec4(b.rgb / max(b.a, 1e-4), min(1.0, b.a / 2.0));
      }`, { defines: { SKIP: 1 } });
    this.lay = postMat(this.u, `varying vec2 vUv; uniform sampler2D tA, tN, tB; uniform float uR;
      void main() { vec4 n = textureLod(tN, vUv, 0.0), b = textureLod(tB, vUv, 0.0); float t = clamp(textureLod(tA, vUv, 0.0).a * uR * 2.0, 0.0, 1.0) * b.a, k = (1.0 - n.a) * t; gl_FragColor = vec4(n.rgb * n.a + b.rgb * k, n.a + k); }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  }
  get on() { return this.enabled && this.amt > 0.01 && this.gun.enabled; }
  setSize(w, h) { const x = Math.ceil(w / 2), y = Math.ceil(h / 2); this.a.setSize(x, y); this.b.setSize(x, y); this.u.uPx.value.set(1 / x, 1 / y); this.u.uR.value = clamp(DOF.size * y, 1.5, 7);   // at most 7: a block is 16
    const tx = Math.ceil(x / 16), ty = Math.ceil(y / 16); this.c.setSize(tx, ty); this.u.uTPx.value.set(1 / tx, 1 / ty); }
  // Where on the screen (0..1: left, bottom, right, top) the parts of the gun are that come nearer than the sharp zone. Each part's own box, cut off just in front of the eye.
  gunBox() {
    const B = this.box.set(1, 1, 0, 0), cam = this.gun.camera, near = -cam.near, far = -1 / (1 / this.focus + DOF.from), P = cam.projectionMatrix, V = this.V ||= Array.from({ length: 8 }, () => new THREE.Vector3()), M = this.M ||= new THREE.Matrix4(), q = this.q ||= new THREE.Vector3();
    const put = () => { q.applyMatrix4(P); const x = q.x / 2 + 0.5, y = q.y / 2 + 0.5; if (x < B.x) B.x = x; if (y < B.y) B.y = y; if (x > B.z) B.z = x; if (y > B.w) B.w = y; };
    this.gun.scene.traverseVisible(o => {
      if (!o.isMesh) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; M.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); let front = -Infinity;
      for (let i = 0; i < 8; i++) { V[i].set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(M); if (V[i].z > front) front = V[i].z; }
      if (front < far) return;
      for (let i = 0; i < 8; i++) { if (V[i].z <= near) { q.copy(V[i]); put(); } for (let k = 1; k < 8; k <<= 1) { const j = i | k; if (j !== i && V[i].z > near !== V[j].z > near) { q.lerpVectors(V[i], V[j], (near - V[i].z) / (V[j].z - V[i].z)); put(); } } }
    });
    return B;
  }
  render(r, writeBuffer, readBuffer) {
    if (!this.on) return;
    const B = this.whole ? this.box.set(0, 0, 1, 1) : this.gunBox(); if (B.x >= B.z || B.y >= B.w || B.x > 1 || B.y > 1 || B.z < 0 || B.w < 0) return;
    const u = this.u, auto = r.autoClear, cam = this.gun.camera, W = this.a.width, H = this.a.height, R = Math.ceil(u.uR.value) + 2; r.autoClear = false;
    // Every step works on a slightly larger box than the next one reads, so nothing left over from an earlier picture gets in.
    const cut = (t, k, pad) => { const x = Math.max(0, Math.floor((B.x * W - pad) * k)), y = Math.max(0, Math.floor((B.y * H - pad) * k)); t.scissorTest = true; t.scissor.set(x, y, Math.max(1, Math.min(t.width, Math.ceil((B.z * W + pad) * k)) - x), Math.max(1, Math.min(t.height, Math.ceil((B.w * H + pad) * k)) - y)); };
    u.tColor.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture; u.uClip.value.set(cam.near, cam.far); u.uK.value.set(1 / this.focus, DOF.from, DOF.full, this.amt);
    cut(this.a, 1, 2 * R + 34); drawQuad(r, this.quad, this.pick, this.a); u.tColor.value = u.tDepth.value = null; u.tA.value = this.a.texture;
    if (this.blur.defines.SKIP) { cut(this.c, 1 / 16, R + 18); drawQuad(r, this.quad, this.tile, this.c); } u.tT.value = this.c.texture;
    cut(this.b, 1, R + 2); drawQuad(r, this.quad, this.blur, this.b); u.tN.value = this.b.textures[0]; u.tB.value = this.b.textures[1];
    const n = readBuffer.samples, sc = this.sc ||= new THREE.Vector4(); sc.copy(readBuffer.scissor); readBuffer.samples = 0; cut(readBuffer, readBuffer.width / W, R);   // straight into the merged picture: no second merge
    try { drawQuad(r, this.quad, this.lay, readBuffer); } finally { readBuffer.samples = n; readBuffer.scissorTest = false; readBuffer.scissor.copy(sc); }
    r.autoClear = auto;
  }
  dispose() { for (const x of [this.a, this.b, this.c, this.pick, this.tile, this.blur, this.lay, this.quad]) x.dispose(); }
}

// Bloom: only real light sources (brighter than POST.bloomFrom), kept close to them. The final shader adds it.
class LightBloomPass extends Pass {
  constructor(strength) {
    super(); this.needsSwap = false; this.strength = strength; this.quad = new FullScreenQuad(null);
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.u = { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFrom: { value: POST.bloomFrom }, uSpread: { value: POST.bloomSpread } };
    const head = 'varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFrom, uSpread; vec3 T(float x, float y) { return textureLod(tSrc, vUv + vec2(x, y) * uPx, 0.0).rgb; }';
    // Tiny bright dots are weighed down so they don't flicker.
    this.pick = postMat(this.u, `${head}
      vec4 B(float x, float y) { vec3 c = min(T(x, y), vec3(40.0)); float m = max(c.r, max(c.g, c.b)), k = clamp(m - uFrom + 0.3, 0.0, 0.6); k = max(k * k / 1.2, m - uFrom) / max(m, 1e-4); return vec4(c * k, 1.0) / (1.0 + m * k); }
      void main() { vec4 s = B(-1.0, -1.0) + B(1.0, -1.0) + B(-1.0, 1.0) + B(1.0, 1.0); gl_FragColor = vec4(s.rgb / max(s.a, 1e-4), 1.0); }`);
    this.down = postMat(this.u, `${head}
      void main() { gl_FragColor = vec4(T(0.0, 0.0) * 0.25 + (T(-1.0, -1.0) + T(1.0, -1.0) + T(-1.0, 1.0) + T(1.0, 1.0)) * 0.125 + (T(-2.0, 0.0) + T(2.0, 0.0) + T(0.0, -2.0) + T(0.0, 2.0)) * 0.0625, 1.0); }`);
    this.up = postMat(this.u, `${head}
      void main() { gl_FragColor = vec4(((T(-1.0, -1.0) + T(1.0, -1.0) + T(-1.0, 1.0) + T(1.0, 1.0)) + (T(-1.0, 0.0) + T(1.0, 0.0) + T(0.0, -1.0) + T(0.0, 1.0)) * 2.0 + T(0.0, 0.0) * 4.0) / 16.0 * uSpread, 1.0); }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  }
  get texture() { return this.mips[0].texture; }
  // The lens: the very brightest lights draw a faint streak across, wide and soft. Two blurs along one line on a tiny picture (1/8 size).
  lens(r, from) {
    const S = this.streak ||= { a: this.mips[2].clone(), b: this.mips[2].clone(), mat: postMat({ tSrc: this.u.tSrc, uStep: { value: 0 }, uFrom: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tSrc; uniform float uStep, uFrom;
      void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = -7; i <= 7; i++) { float f = float(i), k = exp(-f * f * 0.055); vec3 c = min(textureLod(tSrc, vUv + vec2(f * uStep, 0.0), 0.0).rgb, vec3(12.0)); float m = max(c.r, max(c.g, c.b)); s += c * k * (uFrom > 0.0 ? max(m - uFrom, 0.0) / max(m, 1e-3) : 1.0); w += k; } gl_FragColor = vec4(s / w, 1.0); }`) };
    for (const t of [S.a, S.b]) if (t.width !== from.width || t.height !== from.height) t.setSize(from.width, from.height);
    const u = S.mat.uniforms; u.uFrom.value = POST.lensFrom; u.uStep.value = 0.0045; this.u.tSrc.value = from.texture; drawQuad(r, this.quad, S.mat, S.a);
    u.uFrom.value = 0; u.uStep.value = 0.03; this.u.tSrc.value = S.a.texture; drawQuad(r, this.quad, S.mat, S.b);
  }
  setSize(w, h) { for (const m of this.mips) { w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2)); m.setSize(w, h); } }
  step(r, mat, from, to) { this.u.tSrc.value = from.texture; this.u.uPx.value.set(1 / from.width, 1 / from.height); drawQuad(r, this.quad, mat, to); }
  render(r, writeBuffer, readBuffer) {
    const m = this.mips, auto = r.autoClear; r.autoClear = false;
    this.step(r, this.pick, readBuffer, m[0]);
    for (let i = 1; i < m.length; i++) this.step(r, this.down, m[i - 1], m[i]);
    this.lensOn = !PHONE && (settings.quality === 'high' || settings.quality === 'ultra'); if (this.lensOn) this.lens(r, m[2]);
    for (let i = m.length - 1; i > 0; i--) this.step(r, this.up, m[i], m[i - 1]);
    r.autoClear = auto;
  }
  dispose() { this.mips.forEach(m => m.dispose()); this.pick.dispose(); this.down.dispose(); this.up.dispose(); this.quad.dispose(); }
}

// Everything else in one go: sharpening, bloom, the damage screen, exposure, grade, filmic curve, vignette, grain.
// Damage: the hurter you are, the more the view desaturates, closes in with dark red at the edges, splits colour and
// blurs a little; a fresh hit flashes the edges. Clears as you heal.
class FinalPass extends Pass {
  constructor(bloomPass) {
    super(); this.needsSwap = false; this.bloom = bloomPass; this.grade = null; this.quad = new FullScreenQuad(null);
    const v3 = () => ({ value: new THREE.Vector3(1, 1, 1) });
    this.uniforms = { tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: 0 }, tLens: { value: null }, uLens: { value: 0 }, uPx: { value: new THREE.Vector2() }, uSharp: { value: POST.sharpen },
      uExposure: { value: 1 }, uContrast: { value: 1 }, uSat: { value: 1 }, uShadow: v3(), uLight: v3(), uVig: { value: 0 }, uGrain: { value: 0 }, uSeed: { value: 0 },
      uHurt: { value: 0 }, uHit: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uZone: { value: 0 }, uPage: { value: new THREE.Vector2(1, 1) } };   // uZone: an orbital's red warning, phones only (computers: #zonevig)
    this.material = postMat(this.uniforms, `
      varying vec2 vUv; uniform sampler2D tDiffuse, tBloom, tLens; uniform float uLens; uniform vec2 uPx; uniform vec3 uShadow, uLight;
      uniform float uBloom, uSharp, uExposure, uContrast, uSat, uVig, uGrain, uSeed, uHurt, uHit, uPulse, uTime, uAspect;${PHONE ? ' uniform float uZone; uniform vec2 uPage;' : ''}
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise1(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
      vec3 S(vec2 uv) { return textureLod(tDiffuse, uv, 0.0).rgb; }
      vec3 lit(vec2 uv) { return S(uv) + textureLod(tBloom, uv, 0.0).rgb * uBloom; }
      vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
      vec3 unsquash(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.002); }
      // ACES Filmic, the curve films are graded with.
      vec3 film(vec3 x) {
        const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        x = A * (x / 0.6); return B * ((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081));
      }
      void main() {
        vec2 c = vUv - 0.5; c.x *= uAspect; float r = length(c); vec3 col;
        if (uHurt + uHit > 0.003) {
          float h = uHurt; vec2 dir = (vUv - 0.5) * (0.010 * h * h + 0.004 * uHit);
          col = vec3(lit(vUv + dir).r, lit(vUv).g, lit(vUv - dir).b);
          col = mix(col, (lit(vUv + dir * 2.5) + lit(vUv - dir * 2.5)) * 0.5, 0.35 * h * h);
          float l = dot(col, vec3(0.299, 0.587, 0.114)), ang = atan(c.y, c.x);
          col = mix(col, vec3(l), 0.7 * h);
          // Ragged blood vignette that creeps inward with damage and throbs with the heartbeat.
          float ragged = noise1(ang * 3.0 + 1.7) * 0.5 + noise1(ang * 7.0 + uTime * 0.05) * 0.3 + noise1(ang * 15.0) * 0.2;
          float reach = mix(0.95, 0.38, h) - ragged * 0.12 * h - uPulse * 0.05 * h, edge = smoothstep(reach, reach + 0.32, r);
          col = mix(col, vec3(0.11, 0.0, 0.006) * (0.6 + 0.4 * l), clamp(edge * (0.35 + 0.65 * h) * step(0.001, h), 0.0, 0.95));
          float hitA = uHit * smoothstep(0.4, 1.0, r); col.gb *= 1.0 - 0.6 * hitA; col += vec3(0.6, 0.0, 0.03) * hitA;
          col *= 1.0 - 0.35 * h * h - 0.1 * uPulse * h;
        } else {
          // Sharpen, but never past the brightest or darkest neighbour by much, so edges get no halo.
          vec3 e = squash(S(vUv)), a = squash(S(vUv + vec2(uPx.x, 0.0))), b = squash(S(vUv - vec2(uPx.x, 0.0))), d = squash(S(vUv + vec2(0.0, uPx.y))), f = squash(S(vUv - vec2(0.0, uPx.y)));
${PHONE ? `          #ifdef SMOOTH   // a phone's Low: edges are found in the finished picture and blended along their direction (FXAA)
            vec3 nw = squash(S(vUv + uPx * vec2(-1.0, 1.0))), ne = squash(S(vUv + uPx)), sw = squash(S(vUv - uPx)), se = squash(S(vUv + uPx * vec2(1.0, -1.0)));
            float A = dot(nw, LUM), B = dot(ne, LUM), C = dot(sw, LUM), D = dot(se, LUM), M = dot(e, LUM), mn = min(M, min(min(A, B), min(C, D))), mx = max(M, max(max(A, B), max(C, D)));
            if (mx - mn > max(0.015, mx * 0.1)) {
              vec2 g = vec2(C + D - A - B, B + D - A - C); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((A + B + C + D) * 0.03, 0.004)), -8.0, 8.0) * uPx;
              vec3 p = 0.5 * (squash(S(vUv - g / 6.0)) + squash(S(vUv + g / 6.0))), q = p * 0.5 + 0.25 * (squash(S(vUv - g * 0.5)) + squash(S(vUv + g * 0.5))); float Q = dot(q, LUM);
              e = Q < mn || Q > mx ? p : q; a = b = d = f = e;
            }
          #endif
` : ''}          vec3 lo = min(e, min(min(a, b), min(d, f))), hi = max(e, max(max(a, b), max(d, f)));
          e = clamp(e + (e - (a + b + d + f) * 0.25) * uSharp, lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08);
          col = unsquash(clamp(e, 0.0, 0.998)) + textureLod(tBloom, vUv, 0.0).rgb * uBloom;
        }
        if (uLens > 0.0) col += textureLod(tLens, vUv, 0.0).rgb * vec3(0.75, 0.8, 1.25) * uLens * smoothstep(0.03, 0.25, r);   // never over the crosshair
        col *= uExposure * (1.0 - uVig * smoothstep(0.35, 1.05, r));
        float l = dot(col, LUM);
        col = max(mix(vec3(l), col, mix(uSat, 1.0, min(uHurt + uHit, 1.0))), 0.0) * mix(uShadow, uLight, smoothstep(0.04, 0.6, l));
        col = 0.18 * pow(col / 0.18, vec3(uContrast));
        col = clamp(film(col), 0.0, 1.0);
        col = mix(col * 12.92, 1.055 * pow(max(col, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));   // to sRGB
${PHONE ? `        if (uZone > 0.0) { vec2 q = min(vUv, 1.0 - vUv) * uPage, k = smoothstep(vec2(-90.0), vec2(170.0), q); float a = min(q.x, q.y) < 5.0 ? 1.0 : 0.6 * (1.0 - k.x * k.y); col = mix(col, vec3(1.0, 0.13, 0.2), a * uZone); }
` : ''}        l = dot(col, LUM);
        gl_FragColor = vec4(col + (grain(gl_FragCoord.xy + uSeed) - 0.5) * uGrain * (1.0 - 0.6 * l), 1.0);
      }`);
  }
  smooth(on) { const D = this.material.defines; if (('SMOOTH' in D) === on) return; if (on) D.SMOOTH = 1; else delete D.SMOOTH; this.material.needsUpdate = true; }
  // Phones get half the contrast (Eliot, 2026-12-25): the same colours, but dark corners stay readable on a small, dimmed screen.
  useGrade(id) {
    const g = GRADES[id] || GRADES.skydock, u = this.uniforms; this.grade = id;
    u.uExposure.value = g.exposure; u.uContrast.value = PHONE ? 1 + (g.contrast - 1) / 2 : g.contrast; u.uSat.value = g.sat; u.uVig.value = g.vig; u.uGrain.value = g.grain;
    u.uShadow.value.fromArray(g.shadow); u.uLight.value.fromArray(g.light);
  }
  setSize(w, h) { this.uniforms.uPx.value.set(1 / w, 1 / h); this.uniforms.uPage.value.set(innerWidth, innerHeight); }
  render(r, writeBuffer, readBuffer) {
    if (this.grade !== settings.map) this.useGrade(settings.map);
    const u = this.uniforms; u.tDiffuse.value = readBuffer.texture; u.tBloom.value = this.bloom.texture; u.uBloom.value = this.bloom.enabled ? this.bloom.strength : 0; const L = this.bloom.enabled && this.bloom.lensOn; u.tLens.value = L ? this.bloom.streak.b.texture : null; u.uLens.value = L ? POST.lens * clamp(zoomK() * 2.5 - 1.5, 0, 1) : 0; u.uSeed.value = (performance.now() * 0.06 | 0) % 97 * 13.7;
    drawQuad(r, this.quad, this.material, null);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

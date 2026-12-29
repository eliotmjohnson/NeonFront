// =====================================================================  marks: bullet holes and burns on whatever was hit
// The walls you see stand up to 5 cm in front of, or a good bit behind (THEMES.<id>.markDeep), the solid blocks shots stop at, so a mark isn't a sticker: it's a thin box, and every pixel of the
// picture that lies inside it (known from the depth buffer) is painted. Drawn by the corner shading (02_post.js), into the picture it already
// has open. On Low, where that is off, they are plain stickers. Two rings of fixed size: the oldest ones fade out as new ones come.
// Uses no Math.random: matches with fixed random numbers must stay the same (tests/same.py).
const MARKS = { holes: PHONE ? 64 : 384, burns: PHONE ? 8 : 24, seq: [0, 0], rnd: seeded(77), far: 55, warm: false };
{
  const N = MARKS.holes + MARKS.burns, buf = MARKS.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 12), 12), box = new THREE.BoxGeometry(2, 2, 2);
  const g = MARKS.geo = new THREE.InstancedBufferGeometry(); g.index = box.index; g.setAttribute('position', box.attributes.position);
  g.setAttribute('aC', new THREE.InterleavedBufferAttribute(buf, 4, 0));   // where, radius
  g.setAttribute('aN', new THREE.InterleavedBufferAttribute(buf, 4, 4));   // which way the surface faces, 0 hole / 1 burn
  g.setAttribute('aT', new THREE.InterleavedBufferAttribute(buf, 4, 8));   // when, heat, look, which one in its ring
  g.instanceCount = N;
  const u = MARKS.u = { tDepth: { value: null }, uClip: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uCam: { value: new THREE.Matrix4() }, uT: { value: 0 }, uDeep: { value: V3(0.035, 0.16, 0.35) }, uSeq: { value: new THREE.Vector2() }, uMax: { value: new THREE.Vector2(MARKS.holes, MARKS.burns) } };
  const make = flat => new THREE.ShaderMaterial({ uniforms: u, defines: flat ? { FLAT: 1 } : {}, transparent: true, depthTest: flat, depthWrite: false, side: flat ? THREE.DoubleSide : THREE.BackSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `
      attribute vec4 aC, aN, aT; uniform vec2 uSeq, uMax; uniform vec3 uDeep; uniform float uT;
      flat varying vec4 vC, vT; flat varying vec3 vN, vA; flat varying float vKind, vFade; varying vec3 vW;
      void main() {
        vC = aC; vT = aT; vN = aN.xyz; vKind = aN.w; vT.x = uT - aT.x;
        float n = vKind < 0.5 ? uSeq.x : uSeq.y, most = vKind < 0.5 ? uMax.x : uMax.y; vFade = smoothstep(most, most * 0.85, n - aT.w);   // the oldest go
        vec3 up = abs(vN.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), a = normalize(cross(up, vN)), b = cross(vN, a); float c = cos(aT.z * 6.283), s = sin(aT.z * 6.283); vA = a * c + b * s; vec3 B = cross(vN, vA);
        float thick = vN.y > 0.9 ? uDeep.x : uDeep.y;
        #ifdef FLAT
          vW = aC.xyz + (vA * position.x + B * position.y) * aC.w + vN * (vN.y > 0.9 ? 0.012 : 0.052);
        #else
          vW = aC.xyz + (vA * position.x + B * position.y) * aC.w + vN * position.z * thick;
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (vFade <= 0.0 || aC.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #ifdef FLAT
          if (vN.y <= 0.9 && uDeep.y > 0.2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // a sticker would float in front of rock that stands back
        #endif
      }`,
    fragmentShader: `
      uniform highp sampler2D tDepth; uniform vec2 uClip, uTan, uSize; uniform vec3 uDeep; uniform mat4 uCam;
      flat varying vec4 vC, vT; flat varying vec3 vN, vA; flat varying float vKind, vFade; varying vec3 vW;
      float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + vT.z); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
      void main() {
        #ifdef FLAT
          vec3 q = vW - vC.xyz; float z = 10.0;
        #else
          float z = uClip.x * uClip.y / (uClip.y - texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r * (uClip.y - uClip.x));
          vec3 W = (uCam * vec4((gl_FragCoord.xy / uSize * 2.0 - 1.0) * uTan * z, -z, 1.0)).xyz, q = W - vC.xyz, F = cross(dFdx(W), dFdy(W));
          if (abs(dot(q, vN)) > (vN.y > 0.9 ? uDeep.x : uDeep.y) || abs(dot(F, vN)) < uDeep.z * length(F)) discard;   // something in front, behind, or facing another way
        #endif
        vec2 p = vec2(dot(q, vA), dot(q, cross(vN, vA))) / vC.w; float r = length(p); if (r > 1.0) discard;
        float keep = vFade * smoothstep(${MARKS.far.toFixed(1)}, ${(MARKS.far * 0.6).toFixed(1)}, z), age = vT.x, dark = 1.0; vec3 glow = vec3(0.0); vec2 d = p / max(r, 1e-3);
        if (vKind < 0.5) {   // a hole punched in metal: black inside, a bright bent lip, soot around
          float e = r * (0.86 + 0.34 * vn(d * 2.3 + 7.0)), blur = max(fwidth(r), 0.05);
          float hole = 1.0 - smoothstep(0.30 - blur, 0.30 + blur, e), lip = smoothstep(0.28, 0.36, e) * (1.0 - smoothstep(0.42, 0.42 + blur + 0.06, e));
          dark = mix(mix(1.0, 0.52, pow(1.0 - r, 1.3)), 0.06, hole) + lip * (0.45 + 0.35 * d.y);
          float hot = vT.y * exp(-age * 3.2); glow = mix(vec3(1.0, 0.10, 0.01), vec3(1.0, 0.36, 0.09), hot * hot) * hot * (hole * 2.1 + lip * 0.7);
        } else {   // a burn: soot thrown outwards in streaks, embers in it for a while
          float ray = vn(d * 5.0 + 3.0) * 0.6 + vn(d * 13.0) * 0.4, e = r / (0.62 + 0.42 * ray), n = vn(p * 9.0) * 0.6 + vn(p * 23.0) * 0.4;
          dark = mix(1.0, 0.13 + 0.25 * n, smoothstep(1.0, 0.18, e));
          float cool = exp(-age * 0.9), spark = smoothstep(0.66, 0.84, vn(p * 60.0) * 0.65 + n * 0.45); glow = vec3(1.0, 0.24, 0.04) * spark * smoothstep(0.75, 0.1, e) * cool * 2.2 * vT.y;
        }
        gl_FragColor = vec4(glow * keep, mix(1.0, dark, keep));   // picture x dark + glow
      }` });
  const on = new THREE.Mesh(g, make(false)); on.frustumCulled = false; MARKS.scene = new THREE.Scene(); MARKS.scene.matrixWorldAutoUpdate = false; MARKS.scene.add(on);
  const p = new THREE.PlaneGeometry(2, 2), f = MARKS.flatGeo = new THREE.InstancedBufferGeometry(); f.index = p.index; f.setAttribute('position', p.attributes.position); for (const k of ['aC', 'aN', 'aT']) f.setAttribute(k, g.attributes[k]); f.instanceCount = N;
  MARKS.flat = new THREE.Mesh(f, make(true)); MARKS.flat.frustumCulled = false; MARKS.flat.visible = false; MARKS.flat.renderOrder = 1;   // 02_render.js puts it into the scene
}
const marksAny = () => MARKS.seq[0] + MARKS.seq[1] > 0;
// at: a point on the solid surface; n: the way it faces; kind 0 = hole, 1 = burn; heat: how much it glows at first.
function addMark(at, n, radius, kind = 0, heat = 1) {
  if (at.distanceToSquared(camera.position) > (kind ? 1e5 : 70 * 70)) return;
  const k = MARKS.seq[kind]++, i = (kind ? MARKS.holes + k % MARKS.burns : k % MARKS.holes) * 12;
  MARKS.buf.array.set([at.x, at.y, at.z, radius * (0.85 + 0.3 * MARKS.rnd()), n.x, n.y, n.z, kind, gameTime, heat, MARKS.rnd(), k + 1], i); MARKS.buf.needsUpdate = true;
}
function clearMarks() { MARKS.seq[0] = MARKS.seq[1] = 0; MARKS.buf.array.fill(0); MARKS.buf.needsUpdate = true; }
// How big a hole a gun leaves. Pellets are small, a charged Judge punches a big one.
const holeSize = (w, charged) => (charged ? 0.17 : w.pellets > 1 ? 0.06 : 0.055 + Math.min(0.055, w.dmg * 0.0006));
// Called by the corner shading with the world's depth ready and the picture bound. Draws once even when empty, so the first shot doesn't stutter.
function drawMarks(r, cam, depth, u0) {
  if (!marksAny() && MARKS.warm) return; MARKS.warm = true; const u = MARKS.u;
  u.tDepth.value = depth; u.uClip.value.copy(u0.uClip.value); u.uTan.value.copy(u0.uTan.value); u.uSize.value.set(1 / u0.uPx.value.x, 1 / u0.uPx.value.y); u.uCam.value.copy(cam.matrixWorld);
  r.render(MARKS.scene, cam); u.tDepth.value = null;
}
function tickMarks() { MARKS.u.uDeep.value.y = themeNow()?.markDeep || 0.16; MARKS.u.uT.value = gameTime; MARKS.u.uSeq.value.fromArray(MARKS.seq); MARKS.flat.visible = !aoPass.enabled && marksAny(); }

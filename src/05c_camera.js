// =====================================================================  first-person camera motion
// Built from the standard recipes:
//  - Step-synced head bob (on the gun's own beat since 2026-12-28: SHAKE): the head dips sharply on each footfall and
//    rises smoothly between them, sways side to side over the planted foot once per stride (a figure-eight with
//    the vertical motion), and rolls slightly with each step. Walk, sprint, crouch and slide each have their own
//    amount; aiming down sights cuts it to a fraction so the sights stay steady.
//  - Springs for impulses: landings (scaled by fall speed), jump take-off, sprint start/stop and sudden
//    acceleration all kick the camera and settle back with a damped spring instead of snapping.
//  - Strafe lean: the view rolls a little into sideways movement.
//  - Trauma shake (Squirrel Eiserloh, GDC 2016 "Juicing Your Cameras With Math"): hits and explosions add
//    "trauma" (0..1) that decays over time; shake strength is trauma², and it rotates the view using smooth
//    noise rather than random jitter, so it reads as a jolt, not static.
//  - A "Camera motion" setting scales all of it (0% turns it off).

function smoothNoise(t, seed) {
  return Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.13 + seed * 2.9) * 0.2;
}
// Damped spring toward 0. s = { x, v }.
function springStep(s, dt, k = 170, c = 17) { s.v += (-k * s.x - c * s.v) * dt; s.x += s.v * dt; }

function camState(p) {
  if (!p.cam) p.cam = { trauma: 0, bobA: 0, lean: 0, dy: { x: 0, v: 0 }, dp: { x: 0, v: 0 }, dr: { x: 0, v: 0 }, idle: rand(0, 100) };
  return p.cam;
}
function addTrauma(p, amt) { const c = camState(p); c.trauma = Math.min(1, c.trauma + amt); }
// Impulse: vertical drop (m/s), pitch (rad/s), roll (rad/s).
function camKick(p, dy, dpitch, droll) { const c = camState(p); c.dy.v += dy; c.dp.v += dpitch; c.dr.v += droll; }
function camLand(p, fallSpeed) {
  if (fallSpeed < 2) return;
  const k = clamp((fallSpeed - 2) / 10, 0, 1.4);
  camKick(p, -0.9 * k - 0.25, -0.5 * k - 0.1, (Math.random() < 0.5 ? -1 : 1) * 0.25 * k);
  if (fallSpeed > 9) addTrauma(p, (fallSpeed - 9) * 0.05);
}
// Sprint start/stop and sharp speed changes nod the head.
function camAccel(p, vBefore, dt) {
  const c = camState(p), dv = Math.hypot(p.vel.x, p.vel.z) - vBefore;
  if (p.onGround) c.dp.v += clamp(dv * 0.03, -0.05, 0.05);
}

// Going up a ledge: how far the view hangs back (moveBody), but never down into the ledge itself.
function viewLift(e) { return Math.min(e.lift || 0, Math.max(0, (e.eyeCur ?? e.eye) - 0.3)); }

// How far the view moves with each step: down and sideways (cm), nod, roll and turn (degrees).
const SHAKE = { walk: [1.4, 0.8, 0.28, 0.3, 0.1], crouch: [1.8, 1.4, 0.3, 0.55, 0.12], prone: [2.2, 2.4, 0.5, 1.5, 0.4], run: [2.4, 1.6, 0.55, 0.6, 0.2] };
function cameraRig(p, dt) {
  const c = camState(p), T = gameTime, M = settings.camMotion ?? 1;
  const sp = Math.hypot(p.vel.x, p.vel.z), grounded = p.onGround && !p.slide;
  // Bob amount for this gait, eased in and out so stopping doesn't snap.
  // Bob scales with how fast you're going for your stance (crouch and prone are slow, but still move the camera).
  const gait = !grounded ? 0 : p.prone ? 0.85 : p.crouch ? 0.7 : p.sprint ? 1.25 : 1;
  const top = p.prone ? 1.25 : p.crouch ? 2.6 : 5.2;
  const target = clamp(sp / top, 0, 1.6) * gait * (1 - p.ads * 0.8);
  c.bobA = damp(c.bobA, target, 9, dt);
  const A = c.bobA;
  // The view moves with the gun's own beat (GP.ph, see PATH), never against it: it dips just before the gun does, as the foot comes down.
  // In the videos Eliot chose the view hardly moves at all; he wanted some shake on top, made to fit the gun, in every stance (2026-12-28).
  const S = p.prone ? SHAKE.prone : p.crouch ? SHAKE.crouch : SHAKE.walk, m = c.mix ??= [...SHAKE.walk];
  c.run = damp(c.run || 0, p.sprint && grounded ? 1 : 0, 10, dt);
  for (let i = 0; i < 5; i++) m[i] = damp(m[i], S[i], 8, dt);
  const R = c.run, on = Math.min(1, A), wave = Math.sin(GP.ph - 0.1), run = loopAt(GP.ph + 0.35, 1) / 0.078, q = i => lerp(m[i], SHAKE.run[i], R) * on;
  const dip = lerp(wave * wave - 0.5, run, R), out = lerp(wave, loopAt(GP.ph + 0.35, 0) / 0.06, R);   // dip: 1 = lowest; out: 1 = furthest right
  let y = -dip * q(0) / 100, x = out * q(1) / 100, pitch = -dip * D2R(q(2)), roll = -out * D2R(q(3)), yaw = out * D2R(q(4));
  // Strafe lean.
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), side = (p.vel.x * rx + p.vel.z * rz) / 5.2;
  // Eased twice (no jerk at the start or when you change sides) and slight; the step shake is softer going sideways too (Eliot, 2026-12-27).
  c.lean1 = damp(c.lean1 || 0, grounded || p.slide ? clamp(side, -1.2, 1.2) : 0, 9, dt); c.lean = damp(c.lean, c.lean1, 9, dt); c.leanK = damp(c.leanK || 0, p.slide ? 1.3 : 0.6, 8, dt);
  c.side = damp(c.side || 0, Math.min(1, Math.abs(side)), 4, dt); const soft = 1 - (0.45 + 0.25 * p.ads) * c.side; if (!p.slide) { x *= soft; y *= soft; pitch *= soft; roll *= soft; yaw *= soft; }
  roll -= c.lean * D2R(c.leanK) * (1 - p.ads * 0.8);
  // Breathing when standing still.
  const still = c.still = damp(c.still ?? 1, 1 - clamp(sp / 1.5, 0, 1), 3, dt);
  y += Math.sin(T * 1.6 + c.idle) * 0.0025 * still; pitch += Math.sin(T * 0.8 + c.idle) * D2R(0.12) * still * (1 - p.ads * 0.7);
  // Springs (landing dip, jump, accel nods).
  springStep(c.dy, dt); springStep(c.dp, dt, 140, 14); springStep(c.dr, dt, 120, 12);
  y += c.dy.x * 0.6; pitch += c.dp.x; roll += c.dr.x;
  // Trauma shake.
  c.trauma = Math.max(0, c.trauma - dt * 1.1);
  const sh = c.trauma * c.trauma, f = T * 22;
  pitch += D2R(3.2) * sh * smoothNoise(f, 1.3); yaw += D2R(2.6) * sh * smoothNoise(f, 7.9); roll += D2R(4.5) * sh * smoothNoise(f, 13.1);
  x += 0.03 * sh * smoothNoise(f, 21.7); y += 0.03 * sh * smoothNoise(f, 29.3);
  return { x: x * M, y: y * M, pitch: pitch * M, yaw: yaw * M, roll: roll * M };
}

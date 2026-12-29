// =====================================================================  what your android does while it waits in the menu (Eliot, 2026-12-29: slow and relaxed, now and then a nonchalant move, rarely something funny)
// A gesture is a list of moments [seconds, pose]; between two moments everything glides. Distances in metres from the middle of the head (right, up, back), turns in radians (up / left / tilted left).
//   gun: [x, y, z, up, left, tilt] where the gun is held, both hands stay on it    head / body: [up, left, tilt]    L / R: a hand off the gun: { at, f: where the fingers point, p: where the palm looks }
const G_LOW = [0.2, -0.66, -0.16, -1.05, 0.35, 0.1], L_HANG = { at: [-0.33, -0.86, -0.02], f: [0.05, -1, -0.15], p: [1, 0, 0.1] };   // gun down at the right side; left arm hanging
const GESTURES = {
  // Turns the gun over and looks at it from both sides.
  inspect: [[0, {}], [1.5, { gun: [0.02, -0.2, -0.36, 0.12, 0.95, 0.5], head: [-0.36, 0.12, 0.08], body: [0, 0.08, 0] }], [3.1, { gun: [0.0, -0.19, -0.37, 0.16, 1.05, 0.62], head: [-0.34, 0.24, 0.12], body: [0, 0.1, 0] }], [4.8, { gun: [0.08, -0.2, -0.35, 0.28, -0.35, -0.75], head: [-0.36, -0.1, -0.1], body: [0, -0.08, 0] }], [6.4, { gun: [0.08, -0.19, -0.35, 0.32, -0.4, -0.85], head: [-0.33, -0.16, -0.12], body: [0, -0.08, 0] }], [8, {}]],
  // Lowers it to one side and looks down the hall, first left, then a glance the other way.
  hall: [[0, {}], [1.6, { gun: G_LOW, L: L_HANG, head: [0, 0.25, 0] }], [2.9, { gun: G_LOW, L: L_HANG, head: [0.02, 1.02, 0.05], body: [0, 0.3, 0.02] }], [5.6, { gun: G_LOW, L: L_HANG, head: [0.04, 1.1, 0.03], body: [0, 0.34, 0.02] }], [7.4, { gun: G_LOW, L: L_HANG, head: [0, -0.45, -0.03], body: [0, -0.1, 0] }], [8.8, { gun: G_LOW, L: L_HANG, head: [0, -0.5, -0.02], body: [0, -0.1, 0] }], [10.8, {}]],
  // A long stretch with the gun held up in both hands.
  stretch: [[0, {}], [1.4, { gun: [0.06, -0.42, -0.4, 0, 1.2, 0], head: [-0.15, 0, 0] }], [3.2, { gun: [0.07, 0.34, -0.12, 0, 1.45, 0], head: [0.42, 0, 0], body: [0.2, 0, 0] }], [4.6, { gun: [0.05, 0.37, -0.04, 0, 1.45, 0.12], head: [0.5, 0, 0.12], body: [0.26, 0, 0.13] }], [5.9, { gun: [0.09, 0.36, -0.04, 0, 1.45, -0.12], head: [0.48, 0, -0.12], body: [0.24, 0, -0.13] }], [7.6, { gun: [0.08, -0.4, -0.4, -0.1, 1.0, 0], head: [-0.18, 0, 0] }], [9, {}]],
  // Rolls head and shoulders loose.
  neck: [[0, {}], [1.3, { gun: G_LOW, L: L_HANG, head: [-0.3, 0, 0.1] }], [2.3, { gun: G_LOW, L: L_HANG, head: [-0.05, 0, 0.42], body: [0, 0, 0.05] }], [3.3, { gun: G_LOW, L: L_HANG, head: [0.3, 0, 0.05] }], [4.3, { gun: G_LOW, L: L_HANG, head: [-0.05, 0, -0.42], body: [0, 0, -0.05] }], [5.3, { gun: G_LOW, L: L_HANG, head: [-0.3, 0, 0] }], [7, {}]],
  // Brushes something off the right shoulder.
  dust: [[0, {}], [1.3, { gun: G_LOW, L: { at: [0.12, -0.25, -0.22], f: [0.9, 0.25, 0.3], p: [0.1, -0.7, 0.7] }, head: [-0.3, -0.6, -0.06] }], [1.75, { gun: G_LOW, L: { at: [0.24, -0.23, -0.17], f: [0.9, 0.3, 0.2], p: [0.1, -0.7, 0.7] }, head: [-0.3, -0.62, -0.06] }], [2.2, { gun: G_LOW, L: { at: [0.12, -0.24, -0.22], f: [0.9, 0.25, 0.3], p: [0.1, -0.7, 0.7] }, head: [-0.3, -0.6, -0.06] }], [2.65, { gun: G_LOW, L: { at: [0.26, -0.24, -0.15], f: [0.9, 0.3, 0.2], p: [0.1, -0.7, 0.7] }, head: [-0.28, -0.62, -0.06] }], [4, { gun: G_LOW, L: L_HANG, head: [0, 0.1, 0] }], [5.6, {}]],
};
const FUNNY = {
  // Nods off standing up, wakes with a start and makes sure nobody saw.
  doze: [[0, {}], [2, { gun: G_LOW, L: L_HANG, head: [-0.12, 0, 0.04] }], [4.2, { gun: G_LOW, L: L_HANG, head: [-0.42, 0.04, 0.1], body: [-0.1, 0, 0.03] }], [5.1, { gun: G_LOW, L: L_HANG, head: [-0.3, 0.02, 0.08], body: [-0.06, 0, 0.02] }], [7.6, { gun: G_LOW, L: L_HANG, head: [-0.62, 0.06, 0.16], body: [-0.2, 0, 0.05] }], [8.02, { gun: [0.14, -0.26, -0.3, 0.05, 0.1, 0], head: [0.16, 0, 0], body: [0.06, 0, 0] }], [8.7, { gun: [0.14, -0.27, -0.3, 0.02, 0.1, 0], head: [0.05, 0.75, 0], body: [0, 0.15, 0] }], [9.5, { gun: [0.14, -0.27, -0.3, 0.02, -0.1, 0], head: [0.05, -0.7, 0], body: [0, -0.15, 0] }], [10.8, {}]],
  // Plays a few bars on the gun.
  guitar: [[0, {}], [1.2, { gun: [0.05, -0.62, -0.27, 0.35, 1.35, 0], head: [-0.25, 0.3, 0], body: [0.05, 0, 0] }], [6.6, { gun: [0.05, -0.62, -0.27, 0.4, 1.35, 0], head: [-0.2, 0.2, 0], body: [0.08, 0, 0] }], [7.4, { gun: [0.05, -0.56, -0.27, 0.62, 1.3, 0], head: [0.4, 0, 0], body: [0.2, 0, 0] }], [8.6, { gun: [0.05, -0.56, -0.27, 0.62, 1.3, 0], head: [0.42, 0, 0], body: [0.2, 0, 0] }], [10, {}]],
  // Sees you and waves.
  wave: [[0, {}], [1.2, { gun: G_LOW, L: L_HANG, head: [0, -0.35, 0] }], [2.1, { gun: G_LOW, L: { at: [-0.42, -0.02, -0.18], f: [-0.1, 1, 0], p: [0.35, 0, -1] }, head: [0.05, -0.42, -0.12] }], [4.6, { gun: G_LOW, L: { at: [-0.42, 0, -0.18], f: [-0.1, 1, 0], p: [0.35, 0, -1] }, head: [0.05, -0.42, -0.14] }], [5.8, { gun: G_LOW, L: L_HANG, head: [0, -0.2, 0] }], [7.2, {}]],
  // A small dance that only it hears the music to.
  groove: [[0, {}], [1.2, { gun: [0.08, -0.34, -0.33, 0.1, 0.5, 0], head: [-0.1, 0, 0] }], [7.6, { gun: [0.08, -0.34, -0.33, 0.1, 0.5, 0], head: [-0.1, 0, 0] }], [8.3, { gun: [0.08, -0.34, -0.33, 0.1, 0.5, 0], head: [0, 0.7, 0] }], [9.2, { gun: [0.08, -0.34, -0.33, 0.1, 0.5, 0], head: [0, 0.75, 0] }], [10.4, {}]],
};
// What moves on top of the glide: t = seconds into it, k = how much (fades in and out).
const G_LIVE = {
  guitar(A, t) { const k = sstep3((t - 1) / 0.5) * sstep3((6.9 - t) / 0.4), b = t * 2 * Math.PI * 1.15; if (k <= 0 && t < 6.9) return; const hit = sstep3((t - 7) / 0.35) * sstep3((9 - t) / 0.6);   // strums, and one last big one
    A.R = { w: Math.max(k, hit), at: V3(0.24, -0.66 + 0.09 * Math.sin(b * 2) * k + 0.36 * hit, -0.36 - 0.05 * hit), f: V3(-0.75, -0.35 + hit, -0.6), p: V3(-0.3, -0.5, 0.8) }; A.head[0] += -0.2 * k * Math.max(0, Math.sin(b)); A.body[0] += -0.05 * k * Math.sin(b); A.sink = 0.02 * k * (1 + Math.sin(b)); },
  wave(A, t) { const k = sstep3((t - 1.9) / 0.4) * sstep3((4.8 - t) / 0.4), s = Math.sin((t - 1.9) * 7.5) * k; if (A.L) { A.L.at.x += 0.085 * s; A.L.f.x += 0.38 * s; } },
  groove(A, t) { const k = sstep3((t - 0.8) / 0.8) * sstep3((8 - t) / 0.6), b = t * 2 * Math.PI * 0.95; A.head[0] += -0.13 * k * Math.sin(b * 2); A.head[2] += 0.1 * k * Math.sin(b); A.body[1] += 0.16 * k * Math.sin(b); A.body[2] += 0.07 * k * Math.sin(b); A.gun[1] += 0.045 * k * Math.sin(b * 2); A.gun[4] += 0.12 * k * Math.sin(b); A.sink = 0.028 * k * (1 + Math.sin(b * 2)); },
};
const _gMix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), G_NONE = [0, 0, 0];
// The pose t seconds into a gesture, or null when it is over.
function gesturePose(id, t, dual) {
  const L = GESTURES[id] || FUNNY[id], end = L[L.length - 1][0]; if (t >= end) return null; let i = 0; while (t >= L[i + 1][0]) i++;
  const [ta, a] = L[i], [tb, b] = L[i + 1], k = sstep3((t - ta) / (tb - ta)), side = key => (a[key] || b[key] ? { w: (a[key] ? 1 - k : 0) + (b[key] ? k : 0) } : null), hand = key => { const s = side(key); if (!s) return null; const p = a[key] || b[key], q = b[key] || a[key]; for (const c of ['at', 'f', 'p']) s[c] = V3(..._gMix(p[c], q[c], k)); return s; };
  const g = side('gun'), A = { gw: g ? g.w : 0, gun: g ? _gMix(a.gun || b.gun, b.gun || a.gun, k) : [0, 0, 0, 0, 0, 0], head: _gMix(a.head || G_NONE, b.head || G_NONE, k), body: _gMix(a.body || G_NONE, b.body || G_NONE, k), L: hand('L'), R: null, sink: 0 };
  G_LIVE[id]?.(A, t); if (dual) { A.gw = 0; A.L = A.R = null; } return A;
}
// Which one and when: 7-15 s of just standing there in between, no gesture twice until all have been, a funny one after every third to fifth.
const G_DUAL = ['hall', 'neck', 'doze', 'groove'];   // with a gun in each hand no hand is free: only head and body move
const GEST = { id: null, t: 0, wait: 6, bag: [], fun: [], left: 3 };
function gestureTick(dt, dual) {
  const S = GEST; if (S.dual !== !!dual) { S.dual = !!dual; S.bag = []; S.fun = []; if (dual && S.id && !G_DUAL.includes(S.id)) S.id = null; } if (S.id) { S.t += dt; const A = gesturePose(S.id, S.t, dual); if (A) return A; S.id = null; S.wait = 7 + 8 * luck(); return null; }
  if ((S.wait -= dt) > 0) return null; const funny = S.left-- <= 0; if (funny) S.left = 3 + Math.floor(luck() * 3); const key = funny ? 'fun' : 'bag'; if (!S[key].length) S[key] = shuffled(Object.keys(funny ? FUNNY : GESTURES).filter(k => !dual || G_DUAL.includes(k))); if (S[key].length > 1 && S[key][S[key].length - 1] === S.last) S[key].unshift(S[key].pop()); S.id = S.last = S[key].pop(); S.t = 0; return gesturePose(S.id, 0, dual);
}

// =====================================================================  the maps' background sounds
// Quiet field recordings (AMB_DATA, picked by Eliot), a different one for each kind of space on a map (AMB_MAPS).
// No line starts a fade. For points a metre apart it is worked out once how much of each space reaches them through the open floor, never through walls; all sounds of a map
// run all the time, and only their balance follows where you are. So a doorway is half of each, and going back and forth in it never jumps or starts anything over.
// zones: the sounds; at(x, y): which one belongs to a cell, -1: silence (Zenith and Asteroid are in space: only their machines and the cavern are heard); reach: AMB.reach for this map.
const inBox = (x, y, L) => L.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d), whole = k => ({ zones: [k], at: () => 0 });
const AMB_MAPS = {
  eden: whole('eden'), undercity: whole('undercity'), skydock: whole('skydock'), spire: whole('spire'), tether: whole('tether'), dreadnought: whole('dreadnought'),
  zenith: { zones: ['zenithCore', 'zenithHab'], reach: 5, at: (x, y) => (inBox(x, y, [[13, 15, 20, 22]]) ? 0 : inBox(x, y, [[7, 8, 11, 12], [22, 25, 26, 29]]) ? 1 : -1) },
  asteroid: { zones: ['astCave'], reach: 5, at: (x, y) => (astZone(x, y) === 'cavern' ? 0 : -1) },
  foundry: { zones: ['foundryIn', 'foundryCradle', 'foundryYard'], at(x, y) { const r = MAP_DEF.roof[y][x], f = MAP_DEF.floor[y][x]; return r === '.' ? 2 : 'a2'.includes(f) || r === '5' ? 1 : 0; } },   // the rooms, the round hall, the open yard
};
const AMB = { level: -12, reach: 2.6, sub: 3, dip: 6 };   // dB on top of the loops' own -26; how far a space is heard beyond its edge (m); points per cell; dB down in a fierce fight
const amb = { map: '', def: null, w: null, buf: null, ctx: null, bus: null, on: [], fight: 0, next: 0, last: 0, x: 1e9, z: 0 };

// Spreads every space over the open floor, a little at a time: what a wall blocks doesn't get through.
function ambSpread(def) {
  const S = AMB.sub, W = MAP.w * S, H = MAP.h * S, N = W * H, n = def.zones.length, open = new Uint8Array(N), step = CELL / S, turns = Math.round((def.reach || AMB.reach) ** 2 / (0.25 * step * step));
  let a = new Float32Array(N * n), b = new Float32Array(N * n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cx = x / S | 0, cy = y / S | 0, i = y * W + x; if (MAP.at(cx, cy) === '#' || MAP.at(cx, cy) === 'W') continue; open[i] = 1; const z = def.at(cx, cy); if (z >= 0) a[i * n + z] = 1; }
  const D = [1, -1, W, -W], ok = (x, y, k) => (k === 0 ? x + 1 < W : k === 1 ? x > 0 : k === 2 ? y + 1 < H : y > 0);
  for (let t = 0; t < turns; t++) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!open[i]) continue;
    for (let q = 0; q < n; q++) { const v = a[i * n + q]; let s = 0; for (let k = 0; k < 4; k++) { const j = i + D[k]; s += ok(x, y, k) && open[j] ? a[j * n + q] : v; } b[i * n + q] = v * 0.5 + s * 0.125; } } [a, b] = [b, a]; }
  // The walls' own points take over what's next to them, so that close to a wall nothing gets quieter.
  for (let left = 1, t = 0; left && t < 400; t++) { left = 0; const add = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (open[i]) continue; left = 1; const by = [0, 1, 2, 3].filter(k => ok(x, y, k) && open[i + D[k]]).map(k => i + D[k]); if (by.length) add.push([i, by]); }
    if (!add.length) break; for (const [i, by] of add) for (let q = 0; q < n; q++) a[i * n + q] = by.reduce((s, j) => s + a[j * n + q], 0) / by.length; for (const [i] of add) open[i] = 1; }
  return { a, W, H, n };
}
// How loud each of the map's sounds is at a place (0..1). Square roots: two halves together are as loud as one whole.
function ambMix(x, z, out = []) {
  const { a, W, H, n } = amb.w, S = AMB.sub, u = clamp(MAP.gx(x) * S - 0.5, 0, W - 1.001), v = clamp(MAP.gy(z) * S - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, p = (j * W + i) * n, q = p + W * n;
  for (let k = 0; k < n; k++) out[k] = Math.sqrt((a[p + k] * (1 - fu) + a[p + n + k] * fu) * (1 - fv) + (a[q + k] * (1 - fu) + a[q + n + k] * fu) * fv);
  return out;
}
// MP3 makes the end and the start of a loop differ by a hair: a tick at every round (Dreadnought, Tether, the reactor). The last moment before the join turns into the one before the start.
function ambJoin(b, secs) {
  const a = Math.round(0.3 * b.sampleRate), e = a + Math.round(secs * b.sampleRate), F = 4096; b.from = a / b.sampleRate; b.to = e / b.sampleRate;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let j = 1; j <= F; j++) d[e - F + j - 1] += (d[a - F + j - 1] - d[e - F + j - 1]) * j / F; }
  return b;
}
// Only the map you're on is unpacked (one sound is some 15 MB in memory).
function ambLoad() {
  amb.map = MAP_ID; const def = amb.def = AMB_MAPS[MAP_ID] || null; amb.buf = amb.w = null; if (!def) return; amb.w = ambSpread(def); const ctx = audio.ctx, id = MAP_ID;
  Promise.all(def.zones.map(k => { const s = atob(AMB_DATA[k][1]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return ctx.decodeAudioData(b.buffer).then(q => ambJoin(q, AMB_DATA[k][0])); })).then(l => { if (amb.def === def && amb.map === id) amb.buf = l; }).catch(() => { /* it stays silent */ });
}
function ambStop(fade = 0.3) {
  const t = audio.ctx?.currentTime; for (const o of amb.on) try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, fade / 4); o.s.stop(t + fade * 1.5); } catch (e) { /* its mixer is gone */ }
  amb.on = []; amb.bus = null; amb.fight = 0;
}
// A gunshot heard: the background steps back a little while a fight goes on, slowly, so it never pumps.
const ambShot = v => { amb.fight = Math.min(1, amb.fight + v); };
function updateAmb(now) {
  const ctx = audio.ctx, play = (game.state === 'play' || game.state === 'paused') && !audio.mute;   // on in the pause menu too, or the slider for it would be silent
  if (amb.ctx !== ctx) { ambStop(); amb.ctx = ctx; amb.next = 0; }
  if (play && amb.map !== MAP_ID) { ambStop(); ambLoad(); }
  if (now < amb.next) return; const dt = Math.min(0.5, now - amb.last); amb.last = now; amb.next = now + 0.04; amb.fight *= Math.exp(-dt / 4);
  const live = play && game.phase !== 'intro' && amb.buf && amb.map === MAP_ID; if (!live && !amb.on.length) return; const { x, z } = camera.position, far = Math.hypot(x - amb.x, z - amb.z) > 6;
  if (live && !amb.on.length) {
    const bus = amb.bus = ctx.createGain(); bus.gain.value = 0; bus.connect(audio.lp); const m = ambMix(x, z);
    amb.on = amb.buf.map((b, k) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = b.from; s.loopEnd = b.to; g.gain.value = m[k]; s.connect(g).connect(bus); s.start(now, 0.3 + 7 * k % 15); return { s, g }; });
    freeAfter(amb.on.map(o => o.s), [bus, ...amb.on.flatMap(o => [o.s, o.g])]);
  }
  if (live) { const m = ambMix(x, z); amb.on.forEach((o, k) => o.g.gain.setTargetAtTime(m[k], now, far ? 0.4 : 0.12)); }   // a new life somewhere else: a slower change
  amb.x = x; amb.z = z; amb.bus.gain.setTargetAtTime(live ? dB(AMB.level - AMB.dip * amb.fight) * (settings.ambience * 2) ** 1.7 : 0, now, live ? 0.7 : 0.15);
}

// =====================================================================  the maps' background sounds
// Quiet field recordings (AMB_DATA, picked by Eliot), a different one for each kind of space on a map (AMB_MAPS).
// No line starts a fade. For points a metre apart it is worked out once how much of each space reaches them through the open floor, never through walls; all sounds of a map
// run all the time, and only their balance follows where you are. So a doorway is half of each, and going back and forth in it never jumps or starts anything over.
// trim: dB for this map alone; under: cells where it is a little muffled (Eden: in the maple and under the wood, Eliot), spread like the sounds, so it comes and goes as you walk.
// zones: the sounds; at(x, y): which one belongs to a cell, -1: silence (Zenith and Asteroid are in space: only their machines and the cavern are heard); reach: AMB.reach for this map.
const inBox = (x, y, L) => L.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d), whole = k => ({ zones: [k], at: () => 0 });
const AMB_MAPS = {
  eden: { ...whole('eden'), under: (x, y) => MAP_DEF.roof[y][x] !== '.' || edFar(x, y) < 6.5 }, undercity: whole('undercity'), skydock: whole('skydock'), spire: { ...whole('spire'), trim: -3 }, tether: whole('tether'), dreadnought: whole('dreadnought'),
  zenith: { zones: ['zenithCore', 'zenithHab'], room: [1, 0.5], reach: 8, alone: true, at: (x, y) => (inBox(x, y, [[13, 15, 20, 22]]) ? 0 : inBox(x, y, [[7, 8, 11, 12], [22, 25, 26, 29]]) ? 1 : -1) },
  asteroid: { zones: ['astCave'], room: [1], reach: 8, alone: true, at: (x, y) => (astZone(x, y) === 'cavern' ? 0 : -1) },
  foundry: { zones: ['foundryIn', 'foundryCradle', 'foundryYard'], room: [0, 1, 0], at(x, y) { const r = MAP_DEF.roof[y][x], f = MAP_DEF.floor[y][x]; return r === '.' ? 2 : 'a2'.includes(f) || r === '5' ? 1 : 0; } },   // the rooms, the round hall, the open yard
};
const AMB = { level: -15.3, reach: 2.6, sub: 3, dip: 6, room: 0.5, under: -8 };   // dB on top of the loops' own -26; how far a space is heard beyond its edge (m); points per cell; dB down in a fierce fight
// room: sounds that come from somewhere (a machine, a cavern) also go to the map's reverb, more of them the further outside you are; what is simply all round you stays dry (Eliot).
const amb = { map: '', def: null, w: null, buf: null, ctx: null, bus: null, on: [], again: 0, fight: 0, next: 0, last: 0, x: 1e9, z: 0 };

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
  // A space that is alone in the silence gives some of itself away all round, and a small one never got to full strength even in its middle.
  if (def.alone) for (let q = 0; q < n; q++) { let top = 0; for (let i = q; i < N * n; i += n) top = Math.max(top, a[i]); for (let i = q; i < N * n; i += n) a[i] = Math.min(1, a[i] / top / 0.8); }
  return { a, W, H, n, under: def.under ? ambSpread({ zones: [0, 1], at: (x, y) => +def.under(x, y) }) : null };
}
// How loud each of the map's sounds is at a place (0..1). Square roots: two halves together are as loud as one whole.
function ambMix(x, z, out = [], w = amb.w) {
  const { a, W, H, n } = w, S = AMB.sub, u = clamp(MAP.gx(x) * S - 0.5, 0, W - 1.001), v = clamp(MAP.gy(z) * S - 0.5, 0, H - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, p = (j * W + i) * n, q = p + W * n;
  for (let k = 0; k < n; k++) out[k] = Math.sqrt((a[p + k] * (1 - fu) + a[p + n + k] * fu) * (1 - fv) + (a[q + k] * (1 - fu) + a[q + n + k] * fu) * fv);
  return out;
}
// How far under the wood you are (0 .. 1).
const ambUnder = (x, z) => (amb.w.under ? ambMix(x, z, _au, amb.w.under)[1] ** 2 : 0), _au = [];
// MP3 makes the end and the start of a loop differ by a hair: a tick at every round (Dreadnought, Tether, the reactor). The last moment before the join turns into the one before the start.
function ambJoin(b, secs) {
  const a = Math.round(0.3 * b.sampleRate), e = a + Math.round(secs * b.sampleRate), F = 4096; b.from = a / b.sampleRate; b.to = e / b.sampleRate;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let j = 1; j <= F; j++) d[e - F + j - 1] += (d[a - F + j - 1] - d[e - F + j - 1]) * j / F; }
  return b;
}
// Which side each sound comes from (-1 left .. 1 right): from outside a space, from where it gets louder, which is its doorway; the further in you are, the more it is all round you.
// Only left and right change, never the frequencies (Eliot).
function ambSide(x, z, m, out = []) {
  const n = amb.w.n; if (n < 2 && m[0] > 0.999) { out[0] = 0; return out; }
  const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1, rx = e[0] / l, rz = e[2] / l, h = 1, X1 = ambMix(x + h, z, _am[0]), X0 = ambMix(x - h, z, _am[1]), Z1 = ambMix(x, z + h, _am[2]), Z0 = ambMix(x, z - h, _am[3]);
  for (let k = 0; k < n; k++) { const gx = X1[k] - X0[k], gz = Z1[k] - Z0[k], g = Math.hypot(gx, gz), w = m[k] * m[k]; out[k] = 0.8 * (1 - w) * (gx * rx + gz * rz) / (g + 0.02); }
  return out;
}
const _am = [[], [], [], []];
// Each map's sounds are a file of their own, fetched behind its loading screen (they'd make the page three times as big), which waits for them (`mapSounds`); too late or lost on the way, they fade in later.
// Only the map you're on is unpacked (one sound is some 15 MB in memory).
function ambLoad() {
  amb.map = MAP_ID; amb.again = 0; const def = amb.def = AMB_MAPS[MAP_ID] || null; amb.buf = amb.w = null; if (!def) return; amb.w = ambSpread(def); const ctx = audio.ctx, id = MAP_ID;
  const [v, list] = AMB_DATA[id];
  amb.load = fetch(`amb/${id}.bin?${v}`).then(r => { if (!r.ok) throw new Error(`amb/${id}.bin: ${r.status}`); return r.arrayBuffer(); }).then(f => Promise.all(def.zones.map(k => { const [secs, at, n] = list[k]; return ctx.decodeAudioData(f.slice(at, at + n)).then(q => ambJoin(q, secs)); }))).then(l => { if (amb.def === def && amb.map === id) amb.buf = l; }).catch(e => { console.warn('NEON FRONT background sound:', e.message); if (amb.map === id) amb.again = performance.now() + 10000; });   // no connection: silent, and tried again in a while
}
// Everything a match on this map sounds with: unpacked guns, steps and hits, and its background. 6 s at most: a poor connection holds nobody up.
function mapSounds() { if (!audio.ctx || !MAPS[MAP_ID]) return; if (amb.map !== MAP_ID || amb.again) { ambStop(); amb.load = null; ambLoad(); } return Promise.race([Promise.all([audio.loads, amb.load]), new Promise(r => setTimeout(r, 6000))]); }
function ambStop(fade = 0.3) {
  const t = audio.ctx?.currentTime; for (const o of amb.on) try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, fade / 4); o.s.stop(t + fade * 1.5); } catch (e) { /* its mixer is gone */ }
  amb.on = []; amb.bus = amb.wet = amb.dull = null; amb.fight = 0;
}
// A gunshot heard: the background steps back a little while a fight goes on, slowly, so it never pumps.
const ambShot = v => { amb.fight = Math.min(1, amb.fight + v); };
function updateAmb(now) {
  const ctx = audio.ctx, play = (game.state === 'play' || game.state === 'paused') && !audio.mute;   // paused: it runs on, unheard (audio.quiet), and is simply there again afterwards
  if (amb.ctx !== ctx) { ambStop(); amb.ctx = ctx; amb.next = 0; }
  if (play && (amb.map !== MAP_ID || amb.again && performance.now() > amb.again)) { ambStop(); ambLoad(); }
  if (now < amb.next) return; const dt = Math.min(0.5, now - amb.last); amb.last = now; amb.next = now + 0.04; amb.fight *= Math.exp(-dt / 4);
  const live = play && game.phase !== 'intro' && amb.buf && amb.map === MAP_ID; if (!live && !amb.on.length) return; const { x, z } = camera.position, far = Math.hypot(x - amb.x, z - amb.z) > 6;
  if (live && !amb.on.length) {
    const bus = amb.bus = ctx.createGain(), wet = amb.wet = ctx.createGain(), dull = amb.dull = ctx.createBiquadFilter(); dull.type = 'highshelf'; dull.frequency.value = 2500; dull.gain.value = AMB.under * ambUnder(x, z); bus.gain.value = wet.gain.value = 0; bus.connect(dull).connect(audio.lp); wet.connect(audio.rev); const m = ambMix(x, z);
    amb.on = amb.buf.map((b, k) => { const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.loop = true; s.loopStart = b.from; s.loopEnd = b.to; g.gain.value = m[k]; s.connect(g).connect(p).connect(bus); const r = amb.def.room?.[k] ? ctx.createGain() : null; if (r) { r.gain.value = 0; s.connect(r).connect(wet); } s.start(now, 0.3 + 7 * k % 15); return { s, g, p, r }; });
    freeAfter(amb.on.map(o => o.s), [bus, wet, dull, ...amb.on.flatMap(o => [o.s, o.g, o.p, o.r].filter(Boolean))]);
  }
  if (live) { const m = ambMix(x, z), side = ambSide(x, z, m); amb.on.forEach((o, k) => { o.g.gain.setTargetAtTime(m[k], now, far ? 0.4 : 0.12); o.p.pan.setTargetAtTime(side[k], now, 0.1); o.r?.gain.setTargetAtTime(AMB.room * amb.def.room[k] * (1 - m[k] ** 2) * Math.sqrt(m[k]), now, 0.2); }); }   // a new life somewhere else: a slower change
  if (live && amb.w.under) amb.dull.gain.setTargetAtTime(AMB.under * ambUnder(x, z), now, far ? 0.4 : 0.12);
  amb.x = x; amb.z = z; for (const n of [amb.bus, amb.wet]) n.gain.setTargetAtTime(live ? dB(AMB.level + (amb.def.trim || 0) - AMB.dip * amb.fight) * (settings.ambience * 2) ** 1.7 : 0, now, live ? 0.7 : 0.15);
}

// =====================================================================  audio
// Every sound is a recording from 00_sfx.js (built by tools/sound/sfx_design.py). How it reaches you:
//   own (your gun, hands, feet) ─┐
//   front (threats: enemies)     ├─ hurt low-pass ─┐
//   back (allies, far, impacts)  │                 ├─ glue compressor ─ limiter ─ soft clip ─ volume
//   room (reverb, wall echoes)  ─┘                 │
//   fb (hits, kills, warnings), music, UI ─────────┘   never muffled
// Loudness is set in one place, the MIX table; important sounds make room for themselves by ducking the others (duck()).
const audio = { ctx: null, master: null, vol: null, bus: {}, smp: {}, voices: [], loops: new Map(), deaf: 0 };
const dB = v => 10 ** (v / 20);
// How loud each sound is, in dB (loudest 125 ms, full scale = 0). In the world: at `ref` metres.
const MIX = {
  rifle: -17, kodiak: -15.5, ember: -17, gemini: -19.5, wasp: -19, hornet: -17.5, shotgun: -13, rebound: -14, bastion: -15.5, cyclone: -18, longbow: -1.5, lancer: -14, sidearm: -18, judge: -14, judgebig: -11,
  explode: 0.5, lance: -11, farboom: -14, orbital: -13,
  hit: -11, headhit: -8.5, frag: -6.5, fraghead: -6.5, intro: -13, hurt: -21, shield: -21, heart: -21, ring: -40,
  beep: -29, count: -19, streak: -21, kill: -16,
  step: -19, land: -26, slide: -29, boost: -27, jump: -26, pad: -19, melee: -19, throw: -26, breath: -30,
  magout: -27, magin: -25, magdrop: -29, bolt: -20, pump: -23, shell: -27, reload: -28, swap: -28, empty: -26, overheat: -20,
  impact: -35, whiz: -23, ricochet: -25, whir: -26, hum: -24,
  fist: -20, fisthit: -11, clamp: -20, armed: -16, fuse: -21, defused: -16, drone: -27, cutter: -24, gatecut: -7, shard: -24, evolve: -17, sentient: -14, shutdown: -17,   // the new modes
};
// On top of MIX, in dB: whose sound it is. (MIX sets one gun against another; this sets yours against everyone else's.)
const TRIM = { own: 10, ownEcho: 6, guns: 0, ownStep: -24, step: -8 };
const STEP_RANGE = 18, TEAM_STEP = 0.09;   // how far enemy footsteps carry (m; bots hear them at 11-22 m by skill), and how loud a teammate's are next to an enemy's
// In the world: ref = metres at full level, roll = how fast it fades (1 = halves per doubling), rev = share sent to the room,
// pri = who keeps a voice when there are too many, occ = how much a wall takes off (dB).
const SPACE = {
  gun: { ref: 5, roll: 0.62, rev: 0.075, pri: 3, occ: 9 }, boom: { ref: 8, roll: 0.6, rev: 0.16, pri: 5, occ: 5 }, step: { ref: 3, roll: 1.15, rev: 0.035, pri: 4, occ: 4 },
  small: { ref: 2.5, roll: 0.9, rev: 0.05, pri: 1, occ: 8 }, warn: { ref: 6, roll: 0.6, rev: 0.04, pri: 6, occ: 3 }, body: { ref: 4, roll: 0.75, rev: 0.05, pri: 2, occ: 6 },
};
const KIND = { explode: 'boom', lance: 'boom', farboom: 'boom', orbital: 'warn', beep: 'warn', step: 'step', impact: 'small', ricochet: 'small', throw: 'small', whiz: 'small', fuse: 'warn', armed: 'warn', defused: 'warn', gatecut: 'boom' };
const LOOP_LEN = { hum: 1, drone: 2.2, cutter: 1.3 };   // seconds of a sound that goes round (whir: 1.2)
// What a gun turns into far away, and how hard firing it pushes other sounds down (dB).
const FAR_OF = { rifle: 'farrifle', kodiak: 'farheavy', wasp: 'farsmg', ember: 'farrifle', gemini: 'farsmg', hornet: 'farsmg', shotgun: 'farshotgun', rebound: 'farshotgun', bastion: 'farheavy', cyclone: 'farheavy', longbow: 'farsniper', lancer: 'farsniper', sidearm: 'farpistol', judge: 'farpistol', judgebig: 'farsniper' };
const HEAVY = { shotgun: 6, rebound: 5, longbow: 8, lancer: 5, judge: 5, judgebig: 8, kodiak: 4, bastion: 4 };
const MAX_VOICES = 52, SOUND_SPEED = 343;

// ---- the room: three reverbs made from decaying noise (each band dies at its own speed) plus a few distinct early reflections
function makeIR(ctx, { len, low, high, pre, early, ring = 0, seed }) {
  const sr = ctx.sampleRate, n = Math.floor(sr * len), ir = ctx.createBuffer(2, n, sr); let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2147483648 - 1; };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c), p = Math.floor(pre * sr); let a = 0, b = 0;
    const kLow = Math.exp(-6.9 / (low * sr)), kHigh = Math.exp(-6.9 / (high * sr)), kMid = Math.sqrt(kLow * kHigh); let eL = 1, eM = 1, eH = 1;
    for (let i = p; i < n; i++) {
      const x = rnd(); a += 0.07 * (x - a); b += 0.42 * (x - b);           // a: below ~500 Hz, b: below ~3.8 kHz
      d[i] = (a * 2.6 * eL + (b - a) * eM + (x - b) * 0.55 * eH) * Math.min(1, (i - p) / (0.012 * sr)); eL *= kLow; eM *= kMid; eH *= kHigh;
      if (ring) d[i] += ring * eM * (Math.sin(i * 0.0412) + Math.sin(i * 0.0671 + c) * 0.6);   // metal walls hum a little
    }
    for (const [t, g] of early) { const at = Math.floor((t * (1 + (c ? 0.07 : -0.05) * rnd())) * sr); for (let i = 0; i < 90 && at + i < n; i++) d[at + i] += g * rnd() * Math.exp(-i / 22) * 2; }
    let e = 0; for (const v of d) e += v * v; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e;   // same energy for all three
  }
  return ir;
}
// Every map has its own two rooms, blended by how close the walls are. level: how much of it there is; slap: echoes off real walls.
const ROOMS = {
  // Open air above a city: nothing holds the sound, so a few separate slaps off the hangars, then a faint dark roll.
  skydock: { level: 0.75, slap: 1, slapHz: 3000,
    tight: { len: 0.55, low: 0.42, high: 0.22, pre: 0.004, seed: 11, early: [[0.009, 1], [0.017, 0.8], [0.029, 0.6], [0.046, 0.4]] },
    wide: { len: 1.6, low: 1.3, high: 0.32, pre: 0.045, seed: 37, early: [[0.062, 1.6], [0.118, 1.2], [0.19, 0.9], [0.29, 0.6], [0.43, 0.35]] } },
  // Glass offices under a 5 m ceiling: close, bright, quick to die.
  spire: { level: 0.8, slap: 0.6, slapHz: 6500,
    tight: { len: 0.42, low: 0.3, high: 0.34, pre: 0.002, seed: 23, early: [[0.005, 1.3], [0.009, 1.2], [0.014, 1], [0.021, 0.8], [0.03, 0.6]] },
    wide: { len: 0.95, low: 0.7, high: 0.62, pre: 0.008, seed: 29, early: [[0.012, 1.1], [0.021, 1], [0.034, 0.8], [0.052, 0.6], [0.075, 0.4]] } },
  // A steel hull in orbit: long, hollow, and the metal rings.
  zenith: { level: 0.7, slap: 0.8, slapHz: 2200,
    tight: { len: 1.3, low: 1.25, high: 0.5, pre: 0.003, ring: 0.03, seed: 41, early: [[0.007, 1], [0.013, 0.9], [0.022, 0.7], [0.035, 0.6], [0.055, 0.5]] },
    wide: { len: 3.2, low: 3.1, high: 0.8, pre: 0.026, ring: 0.014, seed: 53, early: [[0.041, 0.9], [0.073, 0.8], [0.121, 0.6], [0.19, 0.5]] } },
};
const roomNow = () => ROOMS[MAP_ID] || themeNow()?.room || ROOMS.skydock;   // on maps with roofs of their own, `tight` is under a roof and `wide` in the open
const IRS = {};
// Put this map's rooms in (once per map change).
function setRooms(ctx) {
  audio.roomMap = MAP_ID; const R = roomNow();
  for (const k of ['tight', 'wide']) audio.conv[k].buffer = IRS[MAP_ID + k + ctx.sampleRate] ||= makeIR(ctx, R[k]);
}
// Yours: how much goes to the room. The gun itself is the sound; the room is a hint behind it.
const OWN_ROOM = 0.06, OWN_SLAP = 0.13, OWN_FOLEY = 0.05, OWN_BOOST = 0.16;   // the thruster gets a little more room (Eliot)
const echo = { d: new Float32Array(12).fill(60), i: 0, taps: [], next: 0, wet: {} };

function initAudio() {
  if (audio.ctx) { audio.ctx.resume?.(); return; }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    buildMixer(ctx, ctx.destination); watchAudio();
    audio.loads = Promise.all(Object.entries(SFX_DATA).map(([name, list]) => loadSample(ctx, name, list)));   // the loading screen waits for them
  } catch (e) { audio.ctx = null; }
}
// The browser can stop the audio in the middle of a match (Bluetooth headphones changing mode or hopping to a phone, sleep, a broken mixer), and it
// stays silent unless someone starts it again. Four times a second: is it running, and does sound really come out? Else start it again, or build a new one.
const health = { ctx: null, t: -1, ran: false, stuck: 0, dead: 0, slow: 0, p0: 0, c0: 0, slowAt: -1e9, wait: 4, off: false, fixes: 0, timer: 0, dev: 0, buf: new Float32Array(2048) };
function watchAudio() {
  const H = health, ctx = audio.ctx, tap = n => { const a = ctx.createAnalyser(); a.fftSize = 2048; n.connect(a); return a; };
  Object.assign(H, { ctx, t: -1, ran: false, stuck: 0, dead: 0, slow: 0, p0: 0, into: tap(audio.master), out: tap(audio.vol) });
  if (H.timer) return; H.timer = setInterval(checkAudio, 250);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { clearTimeout(H.dev); H.dev = setTimeout(() => { if (H.ran && !H.off) rebuildAudio('the headphones or speakers changed'); }, 900); });
}
function peakOf(an) { const b = health.buf; an.getFloatTimeDomainData(b); let m = 0; for (const v of b) { if (!Number.isFinite(v)) return NaN; m = Math.max(m, Math.abs(v)); } return m; }
function checkAudio() {
  const H = health, ctx = audio.ctx; if (H.off || !ctx || ctx !== H.ctx) return;
  const moving = ctx.state === 'running' && ctx.currentTime !== H.t; H.t = ctx.currentTime;
  // Its clock falls behind the real one when it can't keep up: still "running", but in pieces or silent.
  const p = performance.now() / 1000;
  if (ctx.state !== 'running' || !H.p0) { H.p0 = p; H.c0 = ctx.currentTime; H.slow = 0; }
  else if (p - H.p0 > 1.2) { H.slow = (ctx.currentTime - H.c0) / (p - H.p0) < 0.8 ? H.slow + 1 : 0; H.p0 = p; H.c0 = ctx.currentTime; }
  if (H.ran && H.slow >= 2 && p - H.slowAt > 30) { H.slowAt = p; rebuildAudio('it could not keep up'); return; }
  if (moving) {
    H.ran = true; H.stuck = 0; const a = peakOf(H.into), b = peakOf(H.out);
    H.dead = a !== a || b !== b || (a > 0.02 && b < 1e-5 && settings.volume > 0.01) ? H.dead + 1 : 0;
    if (H.dead >= 3) rebuildAudio('sound went in but none came out'); else if (!H.dead) H.wait = Math.max(4, H.wait - 0.05);
  } else if (H.ran) {                                            // before the first click it isn't allowed to run yet: that's not a fault
    H.stuck++; if (H.stuck === 1) console.warn(`NEON FRONT audio stopped (${ctx.state}): starting it again`);
    if (ctx.state === 'closed' || H.stuck >= H.wait) rebuildAudio(`it stayed ${ctx.state}`); else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
}
// A new audio output with the same sounds (already decoded, so it takes a moment, not a reload).
function rebuildAudio(why) {
  const old = audio.ctx, H = health, on = music.on, wait = Math.min(40, H.wait * 2); console.warn(`NEON FRONT audio rebuilt: ${why}`);
  try {
    if (on) setMusic(false); music.bus = null; introM.s = null; echo.next = 0;
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); buildMixer(ctx, ctx.destination); watchAudio(); H.ran = true; H.wait = wait; H.fixes++; ctx.resume().catch(() => {});
    if (on) setMusic(true);
  } catch (e) { console.warn('NEON FRONT audio could not be rebuilt', e); }
  if (old && old !== audio.ctx && old.state !== 'closed') old.close().catch(() => {});
}
function loadSample(ctx, name, list) {
  return Promise.all(list.map(b64 => {
    const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return ctx.decodeAudioData(bytes.buffer);
  })).then(bufs => {
    // MP3 decoders can leave silence in front: note where each sound really starts, so shots land on time in every browser.
    for (const b of bufs) { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.004) i++; b.off = i < d.length ? Math.max(0, i - 40) / b.sampleRate : 0; }
    audio.smp[name] = bufs;
  }).catch(() => { /* this one stays silent */ });
}
function buildMixer(ctx, dest) {
  audio.ctx = ctx; audio.voices.length = 0; audio.loops.clear(); audio.duckBus = {};
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  audio.vol = G(settings.volume ?? 0.8, dest);
  // Soft clip: straight up to 0.7, then bends towards 0.97 and can't pass it, whatever comes in.
  const clip = ctx.createWaveShaper(), curve = new Float32Array(8193); for (let i = 0; i < 8193; i++) { const x = (i / 4096 - 1) * 4, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  clip.curve = curve; clip.connect(audio.vol);
  const pre = G(0.25, clip);
  const comp = (thr, ratio, knee, att, rel, to) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = thr; c.ratio.value = ratio; c.knee.value = knee; c.attack.value = att; c.release.value = rel; c.connect(to); return c; };
  audio.limiter = comp(-6, 20, 3, 0.001, 0.08, G(0.92, pre));          // the compressors turn themselves up; the gains after them take that back
  audio.glue = comp(-18, 2.2, 14, 0.012, 0.16, G(0.62, audio.limiter));
  audio.master = G(1, audio.glue);
  audio.ui = G(1, audio.master);   // the menus' own little sounds: heard in the settings and the pause menu too (Eliot, 2027-01-01)
  audio.quiet = G(1, audio.master);   // everything but the music and the menus' sounds: silent in the settings and the pause menu (Eliot)
  // Muffled hearing: badly hurt, or right after an explosion next to you.
  audio.lp = ctx.createBiquadFilter(); audio.lp.type = 'lowpass'; audio.lp.frequency.value = 20000; audio.lp.Q.value = 0.4; audio.lp.connect(audio.quiet);
  // Three kinds of sound with a slider each: combat (all of the match), music, map sounds (03b_ambience.js, straight into the muffling).
  audio.combat = G(settings.combat, audio.lp); audio.combatFb = G(settings.combat, audio.quiet); audio.songs = G(settings.music, audio.master);
  for (const b of ['own', 'front', 'back']) audio.bus[b] = G(1, audio.combat);
  audio.bus.fb = G(1, audio.combatFb);
  // Reverb in: no deep bass (mud), no fizz.
  const hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; lp.type = 'lowpass'; lp.frequency.value = 7000; hp.connect(lp);
  audio.bus.room = G(1, audio.combat); audio.rev = G(1, hp); audio.wet = {};
  audio.conv = {}; for (const k of ['tight', 'wide']) { const c = audio.conv[k] = ctx.createConvolver(); c.normalize = false; audio.wet[k] = G(0, audio.bus.room); lp.connect(c); c.connect(audio.wet[k]); }
  setRooms(ctx);
  // Wall echoes: your shots come back from the actual walls around you, from their direction, as late as they are far.
  audio.echo = G(1); echo.taps = [];
  for (let k = 0; k < 6; k++) {
    const d = ctx.createDelay(0.5), f = ctx.createBiquadFilter(), g = G(0), p = makePanner(ctx); f.type = 'lowpass'; f.frequency.value = 2400; d.delayTime.value = 0.1;
    audio.echo.connect(d).connect(f).connect(g).connect(p).connect(audio.bus.room); echo.taps.push({ d, f, g, p });
  }
}
function makePanner(ctx) {
  const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.channelCount = 1; p.channelCountMode = 'explicit'; return p;   // direction only: levels are ours
}
// Put a sound at a place: mostly the 3D ear model (front / behind, above), plus some plain left / right, which it's shy with in the bass.
function place(from, pos, to) {
  const ctx = audio.ctx, p = makePanner(ctx), q = makePanner(ctx), a = ctx.createGain(), b = ctx.createGain(); q.panningModel = 'equalpower'; a.gain.value = 0.72; b.gain.value = 0.42;
  from.connect(p).connect(a).connect(to); from.connect(q).connect(b).connect(to); const L = [p, q]; for (const n of L) setPos(n, pos.x, pos.y, pos.z); L.parts = [p, q, a, b]; return L;
}
const setPos = (n, x, y, z) => { if (n.positionX) { n.positionX.value = x; n.positionY.value = y; n.positionZ.value = z; } else n.setPosition(x, y, z); };

// Which way you hear from, the shape of the room around you, loops running out. Once a frame, after the camera has moved.
const _aF = V3(), _aU = V3(), _aO = V3(), _aD = V3();
function updateAudio(dt, hurt = 0) {
  const ctx = audio.ctx; if (!ctx) return;
  const now = ctx.currentTime, L = ctx.listener, c = camera.position; camera.getWorldDirection(_aF); _aU.set(0, 1, 0).applyQuaternion(camera.quaternion);
  if (L.forwardX) { L.positionX.value = c.x; L.positionY.value = c.y; L.positionZ.value = c.z; L.forwardX.value = _aF.x; L.forwardY.value = _aF.y; L.forwardZ.value = _aF.z; L.upX.value = _aU.x; L.upY.value = _aU.y; L.upZ.value = _aU.z; }
  else { L.setPosition(c.x, c.y, c.z); L.setOrientation(_aF.x, _aF.y, _aF.z, _aU.x, _aU.y, _aU.z); }
  audio.quiet.gain.setTargetAtTime(game.state === 'settings' || game.state === 'paused' ? 0 : 1, now, 0.04);
  audio.deaf = Math.max(0, audio.deaf - dt / 1.6);
  const m = Math.max(hurt * hurt, Math.min(1, audio.deaf * 1.15) ** 1.5); audio.lp.frequency.value = 20000 * (650 / 20000) ** m;
  for (const [k, l] of audio.loops) if (now > l.until) { l.g.gain.setTargetAtTime(0, now, 0.04); l.s.stop(now + 0.3); audio.loops.delete(k); }
  for (let i = audio.voices.length - 1; i >= 0; i--) if (audio.voices[i].end < now) audio.voices.splice(i, 1);
  if (introM.s && !introM.free && now - introM.last > 0.25) stopIntroMusic(0.2);
  senseRoom(3, now); updateAmb(now);
}
// Feel out the space with a few rays a frame, then blend the reverbs and set the wall echoes.
function senseRoom(rays, now, snap = false) {
  _aO.copy(camera.position); _aO.y = Math.min(_aO.y, MAP.floorAt(_aO.x, _aO.z) + 3);          // above the walls (menu camera) still means "in the arena"
  for (let k = 0; k < rays; k++) { const i = echo.i = (echo.i + 1) % 12, a = i * Math.PI / 6, t = rayWorld(_aO, _aD.set(Math.sin(a), 0, Math.cos(a)), 60); echo.d[i] = t === Infinity ? 60 : t; }
  if (audio.roomMap !== MAP_ID) setRooms(audio.ctx);
  if (now < echo.next && !snap) return; echo.next = now + 0.1;
  let mean = 0; for (const d of echo.d) mean += Math.min(d, 30) / 12;
  let tight = 1 - clamp((mean - 4) / 9, 0, 1); if (MAP.T) tight = MAP.roofAt(_aO.x, _aO.z) < 1e3 ? 0.6 + tight * 0.4 : tight * 0.35; const R = roomNow(), tau = snap ? 0.001 : 0.25;
  echo.wet = { tight: R.level * Math.sqrt(tight), wide: R.level * Math.sqrt(1 - tight) };
  for (const k in audio.wet) audio.wet[k].gain.setTargetAtTime(echo.wet[k], now, tau);
  echo.taps.forEach((T, k) => {
    const i = k * 2, near = echo.d[i] < echo.d[i + 1] ? i : i + 1, d = echo.d[near], a = near * Math.PI / 6;
    T.d.delayTime.setTargetAtTime(Math.min(0.45, 2 * d / SOUND_SPEED), now, tau * 0.6); T.g.gain.setTargetAtTime(d >= 60 ? 0 : R.slap * 0.42 / (1 + d / 9), now, tau * 0.6); T.f.frequency.setTargetAtTime(R.slapHz * (1 - d / 100), now, tau);
    setPos(T.p, camera.position.x + Math.sin(a) * 10, camera.position.y, camera.position.z + Math.cos(a) * 10);
  });
}
// How much stands between you and a sound: 0 clear, 0.5 it comes over the top of a wall, 1 fully behind something.
function occlusion(pos) {
  const c = camera.position; if (lineClear(c, pos)) return 0;
  if (MAP.T && (MAP.roofAt(c.x, c.z) < 1e3 || MAP.roofAt(pos.x, pos.z) < 1e3)) return 1;
  const y = Math.min(MAP.ceiling - 0.3, Math.max(c.y, pos.y) + 3.4), a = V3(c.x, y, c.z), b = V3(pos.x, y, pos.z);
  return MAP.ceiling > 50 && lineClear(a, b) ? 0.5 : 1;
}

// ---- mixing: louder things make room for themselves
// Push a bus down by `db` for `hold` seconds, then let it back up. A weaker push never undoes a stronger one.
function duck(bus, db, hold = 0.06, rel = 0.12, at = 0) {
  const ctx = audio.ctx, g = audio.bus[bus]?.gain; if (!g) return; const t = ctx.currentTime + at, D = audio.duckBus[bus] ||= { db: 0, end: 0 };
  if (t < D.end && D.db > db) return; D.db = db; D.end = t + hold;
  g.cancelScheduledValues(t); g.setTargetAtTime(dB(-db), t, 0.006); g.setTargetAtTime(1, t + hold, rel);
}
function pick(name, level = MIX[name] ?? -22) {
  const s = audio.smp[name]; if (!s?.length) return null;
  let i = Math.floor(Math.random() * s.length); if (s.length > 1 && i === s.last) i = (i + 1) % s.length; s.last = i;      // never the same take twice in a row
  return [s[i], dB(level - SFX_LOUD[name][i])];
}
// A free voice, or the least important one that's playing, or none.
function takeVoice(score) {
  const V = audio.voices; if (V.length < MAX_VOICES) return true;
  let w = 0; for (let i = 1; i < V.length; i++) if (V[i].score < V[w].score) w = i;
  if (V[w].score >= score) return false; const v = V.splice(w, 1)[0], t = audio.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.008); try { v.s.stop(t + 0.05); } catch (e) { /* over already */ } return true;
}
// The battle falls silent: a new match, another map or the menu. Whatever still sounds fades out, echoes too. (Sounds run on by themselves: an orbital called
// at the end of a match was heard over the next map's card; Eliot, 2026-12-28.) audio.mute: nothing new starts either, while the next map is being built.
function hushBattle(fade = 0.25) {
  const ctx = audio.ctx; if (!ctx) return; const t = ctx.currentTime, end = g => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, fade / 4); };
  for (const v of audio.voices) { end(v.g); try { v.s.stop(t + fade * 1.5); } catch (e) { /* over already */ } } audio.voices.length = 0;
  for (const l of audio.loops.values()) { end(l.g); l.s.stop(t + fade * 1.5); } audio.loops.clear(); audio.deaf = 0; ambStop(fade);
  duck('room', 60, 2.5, 0.3);
}
// Unplug a sound's own parts once its sources are over. Left plugged in, the browser keeps working on every one of them (the 3D ones above all): after
// a minute or two of battle the sound couldn't keep up and broke off until the browser happened to clean up. `sources` may be empty: nothing played.
function freeAfter(sources, nodes) {
  let n = sources.length; const free = () => { for (const x of nodes) try { x.disconnect(); } catch (e) { /* its mixer is gone */ } };
  if (!n) free(); for (const s of sources) s.addEventListener('ended', () => { if (!--n) setTimeout(free, 120); });   // a moment for filters to ring out
}
function startVoice(b, gain, rate, delay, score, out) {
  if (audio.mute) return;
  const ctx = audio.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + Math.max(0, delay); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); out(s, g); s.start(t, b.off); audio.voices.push({ s, g, score, end: t + b.duration / rate }); return s;
}
// Yours: straight into your ears. bus 'fb' for feedback, which is never muffled or ducked.
const FEEDBACK = new Set(['hit', 'headhit', 'frag', 'fraghead', 'heart', 'beep', 'count', 'streak', 'kill', 'ring', 'orbital']);
function play2D(name, vol = 1, rate = 1, delay = 0) {
  const ctx = audio.ctx, P = ctx && pick(name); if (!P) return; if (!takeVoice(50)) return;
  const fb = FEEDBACK.has(name), [b, g] = P;
  if (name === 'step') vol *= dB(TRIM.ownStep); else if (name === 'boost' || name === 'slide') vol *= 1.5;   // your own moves, next to your own gun
  startVoice(b, g * vol, rate, delay, 50, (s, n) => { const parts = [s, n]; n.connect(fb ? audio.bus.fb : audio.bus.own); if (!fb) { const r = ctx.createGain(); r.gain.value = name === 'boost' ? OWN_BOOST : OWN_FOLEY; n.connect(r).connect(audio.rev); parts.push(r); } freeAfter([s], parts); });
  if (name === 'frag' || name === 'fraghead') { duck('own', 12, 0.14, 0.16, delay); duck('front', 7, 0.14, 0.16, delay); duck('back', 9, 0.18, 0.2, delay); }
  else if (name === 'hit' || name === 'headhit') { duck('own', 5, 0.035, 0.05, delay); duck('back', 3, 0.035, 0.06, delay); }          // a gap just long enough to hear the tick
  else if (name === 'hurt') { duck('own', 9, 0.09, 0.12); duck('back', 6, 0.08, 0.15); }
  else if (name === 'streak' || name === 'kill') duck('back', 5, 0.5, 0.4);
}
// In the world: direction, distance (quieter, duller, more room), walls in between, and the time sound takes to get here.
//   opt: threat (enemy, goes in front), far (name of its far-away version), travel (arrives late)
function playAt(name, pos, vol = 1, rate = 1, range = 70, opt = {}) {
  const ctx = audio.ctx; if (!ctx) return; const d = pos.distanceTo(camera.position); if (d > range) return; if (name === 'step') vol *= dB(TRIM.step);
  const K = SPACE[FAR_OF[name] ? 'gun' : KIND[name] || 'body'], edge = clamp((range - d) / (range * 0.25), 0, 1), fall = d <= K.ref ? 1 : (K.ref / d) ** K.roll, base = vol * fall * edge;
  const score = K.pri * base * dB((MIX[name] ?? -22) + 24); if (!takeVoice(score)) return;
  const occ = occlusion(pos), air = 20000 * Math.exp(-d / 34), lpHz = clamp(air * (occ === 1 ? 0.06 : occ ? 0.11 : 1), occ === 1 ? 520 : 900, 20000), thru = dB(-K.occ * occ);
  const t = (opt.travel ? Math.min(0.3, d / SOUND_SPEED) : 0) + (opt.delay || 0), fx = opt.far ? clamp((d - 10) / 38, 0, 1) : 0, bus = audio.bus[opt.threat && d < 45 ? 'front' : 'back'];
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = lpHz; const src = [], parts = [f, ...place(f, pos, bus).parts];
  // The room hears it whatever stands between you and it, and it hardly fades with distance: close is dry, far is mostly room.
  const r = ctx.createGain(); r.gain.value = K.rev * Math.min(6, fall ** -1.15) * (1 - 0.5 * occ); r.connect(audio.rev); parts.push(r);
  const layer = (nm, share, dl) => { const P = share > 0.02 && pick(nm, MIX[name]); if (P) startVoice(P[0], P[1] * base * share, rate, dl, score, (s, g) => { const o = ctx.createGain(); o.gain.value = thru; g.connect(o).connect(f); g.connect(r); src.push(s); parts.push(s, g, o); }); };
  layer(name, Math.cos(fx * Math.PI / 2), t);
  if (opt.far) layer(opt.far, Math.sin(fx * Math.PI / 2) * 1.15, t);
  freeAfter(src, parts);
  if (opt.threat && d < 14 && name === 'beep') { duck('back', 8 * (1 - d / 16), 0.12, 0.25); duck('own', 8 * (1 - d / 16), 0.06, 0.08); }   // a grenade close by: the battle steps back a little (footsteps don't do this: they took over)
}
// A gunshot, yours or someone else's. late: how far past its exact time it was fired; gap: seconds since the shot before it in the same burst, 0 for a first shot.
// In a burst each sound is timed from the one before: timed from the picture it was fired in, the rhythm limped by up to 40 ms on a 120 Hz screen.
function gunSound(ent, name, pos, own, late = 0, gap = 0) {
  if (!audio.ctx) return; const w = HEAVY[name] ?? 3, now = audio.ctx.currentTime; let when = now + 0.025 - late;
  if (gap > 0) { const even = ent.soundAt + gap, off = when - even; if (Math.abs(off) < 0.04) when = even + off * 0.1; }
  ent.soundAt = when = Math.max(now, when);
  ambShot(own ? 0.3 : pos.distanceToSquared(camera.position) < 1200 ? 0.12 : 0);
  if (own) {
    const P = pick(name); if (!P || !takeVoice(100)) return; const ctx = audio.ctx, at = when - now;
    startVoice(P[0], P[1] * dB(TRIM.own), rand(0.97, 1.03), at, 100, (s, g) => { const parts = [s, g]; g.connect(audio.bus.own); for (const [v, to] of [[OWN_ROOM, audio.rev], [OWN_SLAP, audio.echo]]) { const r = ctx.createGain(); r.gain.value = v * dB(TRIM.ownEcho); g.connect(r).connect(to); parts.push(r); } freeAfter([s], parts); });
    duck('back', w + 1, 0.05, 0.1, Math.max(0, at)); duck('front', w * 0.5, 0.04, 0.08, Math.max(0, at));
  } else { const foe = ent.clan !== viewClan(); playAt(name, pos, (foe ? 1 : 0.6) * dB(TRIM.guns), rand(0.96, 1.04), 130, { far: FAR_OF[name], travel: true, threat: foe, delay: when - now }); }
}
// An explosion: up close it takes your hearing for a moment.
function boomSound(name, pos, vol = 1, rate = 1) {
  if (!audio.ctx) return; const d = pos.distanceTo(camera.position); playAt(name, pos, vol, rate, 170, { far: 'farboom', travel: true, threat: true });
  if (d < 22) { const a = 1 - d / 22; duck('back', 10 * a, 0.15, 0.35); duck('own', 6 * a, 0.12, 0.3); }
  if (d < 9 && game.state === 'play') { const a = (1 - d / 9) * (occlusion(pos) ? 0.45 : 1); if (a > audio.deaf + 0.2) play2D('ring', a); audio.deaf = Math.max(audio.deaf, a); }
}
// A shot that passes your head: the crack arrives before the sound of the gun.
let nextWhiz = 0, nextImpact = 0;
function whizBy(from, end, dir) {
  if (!audio.ctx || gameTime < nextWhiz) return; const c = camera.position, along = _aD.subVectors(c, from).dot(dir); if (along < 4 || along > from.distanceTo(end)) return;
  const p = V3().copy(from).addScaledVector(dir, along), d = p.distanceTo(c); if (d > 2.6) return;
  nextWhiz = gameTime + 0.05; playAt('whiz', p, 1 - 0.25 * d, rand(0.88, 1.15), 10, { threat: true });
}
function impactSound(pos, bounce) {
  if (!audio.ctx || gameTime < nextImpact || pos.distanceToSquared(camera.position) > 625) return; nextImpact = gameTime + 0.04;
  playAt(bounce ? 'ricochet' : 'impact', pos, 1, rand(0.85, 1.18), 25);
}
// The match opening's music, called every frame with the seconds since the sequence began. It follows: starts late if the sound wasn't loaded yet,
// jumps when you skip, stops when the calls stop (pause) and picks up again after. `free` lets the end ring out once the match is on.
const introM = { s: null, g: null, t0: 0, last: 0, free: false };
// `tol`: how far off it may be (s). Tight at the start of the countdown and on GO, where a slow computer's drift is put right on a drum hit.
function introMusic(t, tol = 0.3) {
  const ctx = audio.ctx, I = introM; if (!ctx || ctx.state !== 'running' || !audio.smp.intro) return; const now = I.last = ctx.currentTime;
  if (I.s && !I.free && Math.abs(now - I.t0 - t) < tol) return;
  stopIntroMusic(0.12); const [b, lv] = pick('intro'); if (t > b.duration - b.off - 0.1) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(lv, now + (tol < 0.1 ? 0.005 : 0.12)); s.connect(g).connect(audio.songs); s.start(now, b.off + t);
  s.onended = () => { if (I.s === s) I.s = null; }; freeAfter([s], [s, g]); Object.assign(I, { s, g, t0: now - t, free: false });
}
function stopIntroMusic(fade = 0.3) {
  const I = introM, now = audio.ctx?.currentTime; if (!I.s) return; const s = I.s; I.s = null;
  I.g.gain.cancelScheduledValues(now); I.g.gain.setTargetAtTime(0, now, fade / 3); s.stop(now + fade * 2);
}
// A sound that goes on as long as it's asked for (every 0.2 s or more often): spinning barrels, a charging shot.
function sustain(owner, name, pos, vol, rate) {
  const ctx = audio.ctx; if (!ctx || audio.mute || !audio.smp[name]) return; const now = ctx.currentTime, key = owner.rosterIndex + name; let l = audio.loops.get(key);
  const d = pos ? pos.distanceTo(camera.position) : 0, K = SPACE.body, g = vol * (pos ? (d > 45 ? 0 : d < K.ref ? 1 : (K.ref / d) ** 0.9) : 1);
  if (!l) {
    if (g < 0.01) return; const [b, lv] = pick(name), s = ctx.createBufferSource(), n = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; n.gain.value = 0;
    s.buffer = b; s.loop = true; s.loopStart = b.off + 0.02; s.loopEnd = s.loopStart + (LOOP_LEN[name] || 1.2); s.playbackRate.value = rate;
    s.connect(n).connect(f); const p = pos && place(f, pos, audio.bus.front); if (!p) f.connect(audio.bus.own); freeAfter([s], [s, n, f, ...(p ? p.parts : [])]); s.start(now, s.loopStart); audio.loops.set(key, l = { s, g: n, f, p, lv });
  }
  l.until = now + 0.3; l.g.gain.setTargetAtTime(g * l.lv, now, 0.05); l.s.playbackRate.setTargetAtTime(rate, now, 0.06);
  if (l.p) { for (const n of l.p) setPos(n, pos.x, pos.y, pos.z); l.f.frequency.setTargetAtTime(occlusion(pos) ? 900 : 16000 * Math.exp(-d / 34), now, 0.05); }
}

// =====================================================================  menu music
// Generated live with Web Audio, nothing to download: a slow, eerie minor progression on detuned
// analogue-style pads through a long reverb, a low sub drone, sparse glassy FM bells echoing through a
// delay, and filtered-noise swells like distant transmissions. Fades in on the menu, out when you deploy.
const music = { on: false, bus: null, timers: [], next: 0, idx: 0 };
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);          // MIDI note to Hz
const CHORDS = [[45, 52, 60, 71], [41, 48, 57, 64], [38, 45, 53, 64], [40, 47, 55, 62], [36, 43, 59, 64], [41, 48, 56, 63]];
//              A2 E3 C4 B4 (Am add9) · F2 C3 A3 E4 (Fmaj7) · D2 A2 F3 E4 (Dm add9) · E2 B2 G3 D4 (Em7) · C2 G2 B3 E4 (Cmaj7) · F2 C3 Ab3 Eb4 (Fm7, the unsettling turn)
const BELLS = [81, 84, 88, 91, 93, 86, 79, 76];
function musicIR(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { lp += 0.25 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, 2.6); }
  }
  return ir;
}
function buildMusicBus() {
  const ctx = audio.ctx, out = ctx.createGain(); out.gain.value = 0; out.connect(audio.songs);
  const verb = ctx.createConvolver(); verb.buffer = musicIR(ctx, 5.5);
  const verbGain = ctx.createGain(); verbGain.gain.value = 0.85; verb.connect(verbGain).connect(out);
  const delay = ctx.createDelay(2), fb = ctx.createGain(), dlp = ctx.createBiquadFilter();
  delay.delayTime.value = 0.46; fb.gain.value = 0.42; dlp.type = 'lowpass'; dlp.frequency.value = 2600;
  delay.connect(dlp).connect(fb).connect(delay); dlp.connect(verb); dlp.connect(out);
  // Sub drone on A1 with a slow breathing tremolo.
  const sub = ctx.createOscillator(), subG = ctx.createGain(), trem = ctx.createOscillator(), tremG = ctx.createGain();
  sub.frequency.value = NOTE(33); subG.gain.value = 0.12; trem.frequency.value = 0.07; tremG.gain.value = 0.05;
  trem.connect(tremG).connect(subG.gain); sub.connect(subG).connect(out); sub.start(); trem.start();
  return { out, verb, delay, stop: [sub, trem] };
}
function padChord(notes, t, dur) {
  const ctx = audio.ctx, B = music.bus;
  for (const n of notes) {
    const f = NOTE(n), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(900 + Math.random() * 900, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(350, t + dur);
    const level = (n < 48 ? 0.05 : 0.035);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 3.2); g.gain.setValueAtTime(level, t + dur - 3); g.gain.linearRampToValueAtTime(0, t + dur);
    const os = []; for (const det of [-8, 0, 7]) {
      const o = ctx.createOscillator(); o.type = det === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.1); os.push(o);
    }
    lp.connect(g); g.connect(B.out); g.connect(B.verb); freeAfter(os, [...os, lp, g]);
  }
}
function bell(t) {
  const ctx = audio.ctx, B = music.bus, f = NOTE(BELLS[Math.floor(Math.random() * BELLS.length)]);
  const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  car.frequency.value = f; mod.frequency.value = f * 3.51; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 2.5);
  mod.connect(mg).connect(car.frequency); pan.pan.value = Math.random() * 1.4 - 0.7;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 4);
  car.connect(g).connect(pan); pan.connect(B.verb); pan.connect(B.delay); pan.connect(B.out);
  car.start(t); mod.start(t); car.stop(t + 4.1); mod.stop(t + 4.1); freeAfter([car, mod], [car, mod, mg, g, pan]);
}
function swell(t) {
  const ctx = audio.ctx, B = music.bus, len = 6, buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(2400, t + len * 0.7); bp.frequency.exponentialRampToValueAtTime(600, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + len * 0.5); g.gain.linearRampToValueAtTime(0, t + len);
  src.connect(bp).connect(g); g.connect(B.verb); g.connect(B.out); src.start(t); src.stop(t + len); freeAfter([src], [src, bp, g]);
}
function musicTick() {
  const ctx = audio.ctx; if (!music.on || !ctx) return;
  const now = ctx.currentTime;
  while (music.next < now + 2) {                                // keep chords scheduled ~2 s ahead
    padChord(CHORDS[music.idx % CHORDS.length], music.next, 10.5);
    if (music.idx % 2 === 1) swell(music.next + 2 + Math.random() * 4);
    music.idx++; music.next += 8;
  }
  if (now >= (music.nextBell || 0)) { bell(now + 0.05); if (Math.random() < 0.35) bell(now + 0.05 + 0.23 * (1 + Math.floor(Math.random() * 3))); music.nextBell = now + 1.8 + Math.random() * 3.5; }
}
function setMusic(on, fade = 0.5) {
  const ctx = audio.ctx; if (!ctx) return;
  if (on === music.on) return;
  music.on = on;
  const now = ctx.currentTime;
  // Match ambience (wind and hum) only in game; music only on the menu.

  if (on) {
    if (!music.bus) music.bus = buildMusicBus();
    music.bus.out.gain.cancelScheduledValues(now); music.bus.out.gain.setTargetAtTime(0.9, now, 1.4);
    music.next = now + 0.1; music.nextBell = now + 2.5;
    musicTick(); music.timer = setInterval(musicTick, 500);
  } else {
    clearInterval(music.timer);
    if (music.bus) music.bus.out.gain.setTargetAtTime(0, now, fade);
  }
}

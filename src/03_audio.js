
// =====================================================================  audio (all sounds are synthesized at load)
const audio = { ctx: null, master: null, sfx: null, amb: null, buf: {}, smp: {} };
// Level trims for the recorded samples (they are normalized, the synth fallbacks were not).
const SAMPLE_GAIN = { hit: 0.6, headhit: 0.65, kill: 0.75, beep: 0.5, empty: 0.6, step: 0.55, streak: 0.75, land: 0.75, rifle: 0.85, botshot: 0.85, shotgun: 0.95, explode: 1, reload: 0.85, swap: 0.8, heart: 1, magout: 0.7, magin: 0.8, magdrop: 0.6, bolt: 0.85, shell: 0.7, pump: 0.9 };
const SR = 44100;
const srand = (() => { let s = 3000; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 * 2 - 1; }; })();
const A = {
  n: sec => Math.floor(sec * SR),
  env: (n, tau) => Float32Array.from({ length: n }, (_, i) => Math.exp(-i / (tau * SR))),
  noise: n => Float32Array.from({ length: n }, () => srand()),
  lowpass(x, cut) { const a = 1 - Math.exp(-2 * Math.PI * cut / SR); let y = 0; return x.map(s => (y += a * (s - y))); },
  highpass(x, cut) { const lp = A.lowpass(x, cut); return x.map((s, i) => s - lp[i]); },
  sweep(n, f0, f1, shape = 'sine', curve = 2) {
    const o = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(n - 1, 1), f = f1 + (f0 - f1) * Math.pow(1 - t, curve);
      ph += 2 * Math.PI * f / SR;
      o[i] = shape === 'sine' ? Math.sin(ph) : shape === 'square' ? (Math.sin(ph) >= 0 ? 1 : -1) : ((ph / Math.PI) % 2) - 1;
    }
    return o;
  },
  mul: (a, b) => a.map((v, i) => v * (b[i] ?? 0)),
  gain: (a, g) => a.map(v => v * g),
  pad: (a, sec) => { const o = new Float32Array(A.n(sec) + a.length); o.set(a, A.n(sec)); return o; },
  mix(...ts) { const n = Math.max(...ts.map(t => t.length)), o = new Float32Array(n); for (const t of ts) for (let i = 0; i < t.length; i++) o[i] += t[i]; return o; },
  click(at, n, freq = 3200, tau = 0.004) { const m = A.n(0.03), seg = A.mul(A.highpass(A.noise(m), freq), A.env(m, tau)), o = new Float32Array(n), s = A.n(at); for (let i = 0; i < m && s + i < n; i++) o[s + i] += seg[i]; return o; },
};
function fragSound(head) {
  const n = A.n(0.7), bell = (at, f, tau, g) => A.gain(A.pad(A.mix(...[[1, 1, 1], [2, 0.45, 0.6], [2.76, 0.28, 0.4], [5.4, 0.12, 0.2]].map(([k, v, d]) => A.gain(A.mul(A.sweep(n, f * k, f * k), A.env(n, tau * d)), v))), at), g);
  const x = A.mix(
    A.gain(A.mul(A.sweep(n, 210, 52, 'sine', 6), A.env(n, 0.07)), 1.0),                              // punch
    A.gain(A.mul(A.lowpass(A.highpass(A.noise(n), 700), 3800), A.env(n, 0.016)), 1.1), A.gain(A.click(0, n, 4500, 0.003), 0.7),   // snap
    bell(0.035, 784, 0.1, 0.3), bell(0.1, 1175, 0.17, 0.36), ...(head ? [bell(0.165, 1760, 0.2, 0.3)] : []));
  const e = x.map((v, i) => Math.tanh(v * 1.5) * Math.min(1, i / 40, (x.length - i) / 2000)), pk = e.reduce((m, v) => Math.max(m, Math.abs(v)), 0); return A.gain(e, 0.9 / pk);
}
// A gunshot in layers: a zap that falls in pitch, a punch in the chest, the crack, a body of noise and an echoing tail.
//   zap [from Hz, to Hz, length s, level] · punch [from, to, length, level] · crack [cutoff, length, level] · body [cutoff, length, level] · tail [length, level]
function gunSound({ len = 0.5, zap, shape = 'saw', punch, crack, body, tail, drive = 1.7, ring }) {
  const n = A.n(len), L = [];
  if (zap) L.push(A.gain(A.lowpass(A.mul(A.sweep(n, zap[0], zap[1], shape, 4), A.env(n, zap[2])), 6000), zap[3]));
  if (punch) L.push(A.gain(A.mul(A.sweep(n, punch[0], punch[1], 'sine', 5), A.env(n, punch[2])), punch[3]));
  if (crack) L.push(A.gain(A.mul(A.highpass(A.noise(n), crack[0]), A.env(n, crack[1])), crack[2]));
  if (body) L.push(A.gain(A.mul(A.lowpass(A.noise(n), body[0]), A.env(n, body[1])), body[2]));
  if (tail) for (const [d, k] of [[0.055, 1], [0.12, 0.6], [0.2, 0.35]]) if (len > d + 0.1) L.push(A.gain(A.pad(A.mul(A.lowpass(A.noise(A.n(len - d)), 1500), A.env(A.n(len - d), tail[0])), d), tail[1] * k));
  if (ring) L.push(A.gain(A.mul(A.mix(A.sweep(n, ring[0], ring[0]), A.gain(A.sweep(n, ring[0] * 1.51, ring[0] * 1.49), 0.5)), A.env(n, ring[1])), ring[2]));
  const x = A.mix(...L); return x.map((v, i) => Math.tanh(v * drive) * Math.min(1, i / 30, (x.length - i) / 1500));
}
const SOUNDS = {
  kodiak: () => gunSound({ len: 0.6, zap: [900, 90, 0.05, 0.4], punch: [190, 42, 0.09, 1.2], crack: [2200, 0.018, 0.9], body: [1400, 0.05, 0.9], tail: [0.11, 0.3], drive: 2.2 }),
  wasp: () => gunSound({ len: 0.26, zap: [2800, 420, 0.028, 0.45], shape: 'square', punch: [260, 90, 0.03, 0.8], crack: [3600, 0.01, 0.9], body: [2600, 0.022, 0.6], tail: [0.05, 0.14] }),
  hornet: () => gunSound({ len: 0.34, zap: [1500, 200, 0.04, 0.5], punch: [220, 70, 0.045, 1], crack: [2800, 0.013, 0.8], body: [2000, 0.032, 0.7], tail: [0.06, 0.2] }),
  rebound: () => gunSound({ len: 0.75, zap: [1100, 160, 0.09, 0.4], punch: [150, 38, 0.13, 1.2], crack: [2400, 0.025, 0.7], body: [1500, 0.09, 0.8], tail: [0.12, 0.25], ring: [620, 0.16, 0.3] }),
  bastion: () => gunSound({ len: 0.5, zap: [760, 120, 0.05, 0.45], punch: [170, 45, 0.075, 1.2], crack: [1900, 0.016, 0.8], body: [1100, 0.055, 1], tail: [0.09, 0.28], drive: 2 }),
  cyclone: () => gunSound({ len: 0.24, zap: [1300, 260, 0.026, 0.45], shape: 'square', punch: [200, 70, 0.035, 1], crack: [2500, 0.01, 0.8], body: [1700, 0.026, 0.8], tail: [0.04, 0.16], drive: 1.9 }),
  longbow: () => gunSound({ len: 1.5, zap: [2400, 60, 0.1, 0.5], punch: [130, 28, 0.2, 1.5], crack: [1800, 0.035, 1.2], body: [900, 0.12, 1], tail: [0.32, 0.5], drive: 2.4 }),
  lancer: () => gunSound({ len: 0.8, zap: [2000, 110, 0.06, 0.6], punch: [170, 40, 0.1, 1.2], crack: [2600, 0.022, 1], body: [1500, 0.05, 0.7], tail: [0.17, 0.34], drive: 2 }),
  sidearm: () => gunSound({ len: 0.32, zap: [2100, 300, 0.035, 0.5], punch: [240, 80, 0.04, 1], crack: [3200, 0.012, 0.9], body: [2200, 0.026, 0.6], tail: [0.06, 0.2] }),
  judge: () => gunSound({ len: 0.7, zap: [1000, 80, 0.08, 0.55], shape: 'square', punch: [160, 36, 0.12, 1.4], crack: [2000, 0.024, 0.9], body: [1300, 0.06, 0.8], tail: [0.14, 0.32], drive: 2.3 }),
  judgebig: () => gunSound({ len: 1.4, zap: [3200, 40, 0.2, 0.7], punch: [140, 24, 0.3, 1.6], crack: [1700, 0.04, 1], body: [800, 0.16, 1], tail: [0.3, 0.5], drive: 2.6, ring: [440, 0.22, 0.25] }),
  whir: () => { const n = A.n(0.3), w = Float32Array.from({ length: n }, (_, i) => Math.sin(Math.PI * i / n)); return A.mul(A.mix(A.gain(A.lowpass(A.sweep(n, 210, 210, 'saw'), 900), 0.7), A.gain(A.lowpass(A.noise(n), 1400), 0.35)), w); },
  hum: () => { const n = A.n(0.24), w = Float32Array.from({ length: n }, (_, i) => Math.sin(Math.PI * i / n)); return A.mul(A.mix(A.gain(A.lowpass(A.sweep(n, 330, 335, 'saw'), 1600), 0.5), A.gain(A.sweep(n, 660, 668), 0.4)), w); },
  breath: () => { const n = A.n(0.5); return A.mul(A.lowpass(A.highpass(A.noise(n), 500), 2200), Float32Array.from({ length: n }, (_, i) => Math.sin(Math.PI * i / n) ** 2)); },
  rifle: () => { const n = A.n(0.32); return A.mix(A.gain(A.lowpass(A.mul(A.sweep(n, 1900, 140, 'saw', 3), A.env(n, 0.05)), 5000), 0.5), A.gain(A.mul(A.highpass(A.noise(n), 1500), A.env(n, 0.018)), 0.9), A.gain(A.mul(A.lowpass(A.noise(n), 900), A.env(n, 0.06)), 0.8), A.gain(A.mul(A.sweep(n, 160, 45), A.env(n, 0.07)), 0.9)); },
  shotgun: () => { const n = A.n(0.75); return A.mix(A.mul(A.lowpass(A.noise(n), 1800), A.env(n, 0.12)), A.gain(A.mul(A.highpass(A.noise(n), 2500), A.env(n, 0.03)), 0.7), A.gain(A.mul(A.sweep(n, 120, 35), A.env(n, 0.16)), 1.2), A.gain(A.lowpass(A.mul(A.sweep(n, 700, 90, 'square', 2.5), A.env(n, 0.09)), 3000), 0.25)); },
  botshot: () => { const n = A.n(0.26); return A.mix(A.gain(A.lowpass(A.mul(A.sweep(n, 1100, 260, 'square', 2), A.env(n, 0.04)), 4000), 0.55), A.gain(A.mul(A.lowpass(A.noise(n), 1200), A.env(n, 0.04)), 0.8)); },
  reload: () => { const n = A.n(0.9); const whir = A.mul(A.sweep(n, 300, 900, 'saw', 1), Float32Array.from({ length: n }, (_, i) => 0.25 * Math.sin(Math.PI * i / n))); return A.mix(A.click(0.02, n), A.click(0.38, n, 2400), A.click(0.72, n, 2000, 0.006), A.gain(A.lowpass(whir, 1500), 0.4)); },
  swap: () => { const n = A.n(0.3); return A.mix(A.gain(A.lowpass(A.mul(A.sweep(n, 500, 1400, 'saw', 1), A.env(n, 0.1)), 2500), 0.4), A.click(0.2, n, 2600)); },
  hit: () => { const n = A.n(0.06); return A.mix(A.mul(A.sweep(n, 2600, 2400), A.env(n, 0.012)), A.gain(A.click(0, n, 4000, 0.003), 0.6)); },
  // Your kill: a tight punch and metal snap, then two bright bell notes rising a fifth. Headshots add a high ping.
  frag: () => fragSound(false), fraghead: () => fragSound(true),
  kill: () => { const n = A.n(0.32); return A.mix(A.gain(A.mul(A.sweep(n, 1320, 1320), A.env(n, 0.06)), 0.7), A.gain(A.pad(A.mul(A.sweep(n, 1980, 1980), A.env(n, 0.09)), 0.07), 0.8)); },
  boost: () => { const n = A.n(0.45); return A.mix(A.mul(A.lowpass(A.noise(n), 2400), Float32Array.from({ length: n }, (_, i) => Math.sqrt(Math.sin(Math.PI * i / n)) * Math.exp(-i / (0.25 * SR)))), A.gain(A.mul(A.sweep(n, 180, 520), A.env(n, 0.12)), 0.4)); },
  pad: () => { const n = A.n(0.6); return A.mix(A.gain(A.mul(A.sweep(n, 160, 1100, 'sine', 0.6), A.env(n, 0.25)), 0.7), A.gain(A.mul(A.lowpass(A.noise(n), 3000), A.env(n, 0.2)), 0.5)); },
  hurt: () => { const n = A.n(0.22); return A.mix(A.mul(A.sweep(n, 110, 50), A.env(n, 0.05)), A.gain(A.mul(A.lowpass(A.noise(n), 700), A.env(n, 0.04)), 0.6)); },
  explode: () => { const n = A.n(1.4); return A.mix(A.gain(A.mul(A.lowpass(A.noise(n), 450), A.env(n, 0.35)), 1.2), A.gain(A.mul(A.lowpass(A.noise(n), 4000), A.env(n, 0.06)), 0.8), A.gain(A.mul(A.sweep(n, 90, 28), A.env(n, 0.3)), 0.9), A.gain(A.mul(A.highpass(A.noise(n), 5000), A.env(n, 0.5)), 0.08)); },
  empty: () => A.click(0, A.n(0.08), 2200, 0.005),
  melee: () => { const n = A.n(0.35); const sw = A.mul(A.lowpass(A.highpass(A.noise(n), 600), 3500), Float32Array.from({ length: n }, (_, i) => Math.sin(Math.PI * Math.min(1, i / (0.18 * SR))) * Math.exp(-i / (0.12 * SR)))); const m = A.n(0.2); return A.mix(A.gain(sw, 0.7), A.pad(A.mul(A.sweep(m, 140, 50), A.env(m, 0.04)), 0.12)); },
  throw: () => { const n = A.n(0.3); return A.mix(A.gain(A.mul(A.lowpass(A.noise(n), 2000), Float32Array.from({ length: n }, (_, i) => Math.sin(Math.PI * i / n))), 0.8), A.click(0, n, 3000)); },
  beep: () => { const n = A.n(0.07); return A.mul(A.sweep(n, 2200, 2200, 'square'), A.env(n, 0.03)); },
  step: () => { const n = A.n(0.12); return A.mix(A.mul(A.sweep(n, 120, 60), A.env(n, 0.02)), A.gain(A.mul(A.highpass(A.noise(n), 1800), A.env(n, 0.008)), 0.45)); },
  land: () => { const n = A.n(0.25); return A.mix(A.mul(A.sweep(n, 100, 40), A.env(n, 0.05)), A.gain(A.mul(A.lowpass(A.noise(n), 1500), A.env(n, 0.03)), 0.6)); },
  streak: () => { const n = A.n(0.9), m = A.n(0.6); return A.mix(...[[0, 660], [0.12, 880], [0.24, 1320]].map(([s, f]) => A.pad(A.mul(A.sweep(m, f, f), A.env(m, 0.18)), s)), A.gain(A.mul(A.highpass(A.noise(n), 6000), A.env(n, 0.25)), 0.05)); },
  orbital: () => { const n = A.n(1.8); return A.mix(A.gain(A.lowpass(A.mul(A.sweep(n, 120, 1800, 'saw', 0.5), Float32Array.from({ length: n }, (_, i) => Math.min(1, i / (1.5 * SR)))), 3000), 0.6), A.gain(A.sweep(n, 55, 55), 0.25)); },
};
const PEAKS = { hit: 0.6, kill: 0.7, beep: 0.5, empty: 0.6, step: 0.7, throw: 0.7, streak: 0.75, land: 0.8 };

function initAudio() {
  if (audio.ctx) { audio.ctx.resume?.(); return; }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    audio.ctx = ctx;
    audio.master = ctx.createGain(); audio.master.gain.value = settings.volume ?? 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    // Low-pass on everything: closes in as you get badly hurt (muffled hearing), opens back up as you heal.
    audio.lp = ctx.createBiquadFilter(); audio.lp.type = 'lowpass'; audio.lp.frequency.value = 20000;
    audio.master.connect(audio.lp).connect(comp).connect(ctx.destination);
    audio.sfx = ctx.createGain(); audio.sfx.connect(audio.master);
    for (const [name, fn] of Object.entries(SOUNDS)) {
      const data = fn(), peak = PEAKS[name] ?? 0.89;
      let m = 1e-9; for (const v of data) m = Math.max(m, Math.abs(v));
      const b = ctx.createBuffer(1, data.length, SR), ch = b.getChannelData(0);
      const fade = Math.min(data.length, A.n(0.004));
      for (let i = 0; i < data.length; i++) ch[i] = data[i] / m * peak * (i >= data.length - fade ? (data.length - i) / fade : 1);
      audio.buf[name] = b;
    }
    // Recorded and designed samples (Kenney CC0 sources). The synthesized versions above stay as a fallback.
    for (const [name, list] of Object.entries(typeof SFX_DATA === 'undefined' ? {} : SFX_DATA)) {
      Promise.all(list.map(b64 => {
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return ctx.decodeAudioData(bytes.buffer);
      })).then(bufs => { audio.smp[name] = bufs; }).catch(() => { /* keep the synth version */ });
    }
    // (No ambient wind/noise bed: matches are just the game's own sounds.)
  } catch (e) { audio.ctx = null; }
}
function pickBuf(name) {
  const s = audio.smp[name];
  if (s && s.length) return [s[Math.floor(Math.random() * s.length)], SAMPLE_GAIN[name] ?? 0.9];
  return [audio.buf[name], 1];
}
function play2D(name, vol = 1, rate = 1, delay = 0) {
  const ctx = audio.ctx, [b, trim] = pickBuf(name); if (!ctx || !b) return; vol *= trim;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol;
  s.connect(g).connect(audio.sfx); s.start(ctx.currentTime + Math.max(0, delay));
}
function playAt(name, pos, vol = 1, rate = 1, range = 70) {
  const ctx = audio.ctx, [b, trim] = pickBuf(name); if (!ctx || !b) return; vol *= trim;
  const d = pos.distanceTo(camera.position); if (d > range) return;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = vol * Math.pow(1 - d / range, 1.6);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (p) {
    const right = tmpV2.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const to = tmpV.subVectors(pos, camera.position).normalize();
    p.pan.value = clamp(to.dot(right), -1, 1) * 0.85;
    s.connect(g).connect(p).connect(audio.sfx);
  } else s.connect(g).connect(audio.sfx);
  s.start();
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
  const ctx = audio.ctx, out = ctx.createGain(); out.gain.value = 0; out.connect(audio.master);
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
    for (const det of [-8, 0, 7]) {
      const o = ctx.createOscillator(); o.type = det === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
    lp.connect(g); g.connect(B.out); g.connect(B.verb);
  }
}
function bell(t) {
  const ctx = audio.ctx, B = music.bus, f = NOTE(BELLS[Math.floor(Math.random() * BELLS.length)]);
  const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), pan = ctx.createStereoPanner();
  car.frequency.value = f; mod.frequency.value = f * 3.51; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 2.5);
  mod.connect(mg).connect(car.frequency); pan.pan.value = Math.random() * 1.4 - 0.7;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 4);
  car.connect(g).connect(pan); pan.connect(B.verb); pan.connect(B.delay); pan.connect(B.out);
  car.start(t); mod.start(t); car.stop(t + 4.1); mod.stop(t + 4.1);
}
function swell(t) {
  const ctx = audio.ctx, B = music.bus, len = 6, buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(2400, t + len * 0.7); bp.frequency.exponentialRampToValueAtTime(600, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + len * 0.5); g.gain.linearRampToValueAtTime(0, t + len);
  src.connect(bp).connect(g); g.connect(B.verb); g.connect(B.out); src.start(t); src.stop(t + len);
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
function setMusic(on) {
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
    if (music.bus) music.bus.out.gain.setTargetAtTime(0, now, 0.5);
  }
}

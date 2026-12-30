// The sound board's page code (tools/sound/sounds.py puts it after the game's own core and audio code).
let ver = 'new', where = 'own', yaw = 0, src = V3(), oldBus = null, meter = null, peak = 0; const oldBuf = {}, me = camera.position, marks = {};
const LABEL = { rifle: 'VX-9', kodiak: 'Kodiak', ember: 'Ember', wasp: 'Wasp-7', hornet: 'Hornet', gemini: 'Gemini', shotgun: 'ARC-12', rebound: 'Rebound', bastion: 'Bastion', cyclone: 'Cyclone', longbow: 'Longbow', lancer: 'Lancer', sidearm: 'P-20', judge: 'Judge', judgebig: 'Judge, charged' };
const GROUPS = { 'Hits and warnings': { hit: 'Hit', headhit: 'Headshot', frag: 'Kill', fraghead: 'Headshot kill', hurt: 'You are hit', heart: 'Heartbeat', beep: 'Grenade beep', shield: 'Spawn shield', whiz: 'Bullet past your head', impact: 'Bullet on metal', ricochet: 'Ricochet' },
  'Explosions': { explode: 'Grenade', orbital: 'Orbital warning', lance: 'Orbital blast' }, 'Movement': { step: 'Footstep', land: 'Landing', slide: 'Slide', jump: 'Jump', boost: 'Thruster', pad: 'Jump pad', melee: 'Knife', throw: 'Throw' },
  'Handling': { magout: 'Magazine out', magin: 'Magazine in', magdrop: 'Magazine drops', bolt: 'Bolt', pump: 'Pump', shell: 'Shell in', swap: 'Swap gun', empty: 'Empty click', overheat: 'Ember overheats', whir: 'Cyclone spin-up', hum: 'Judge charging', breath: 'Hold breath' }, 'Match': { intro: 'Match opening', streak: 'Reward', kill: 'Match end' },
  'New modes': { fist: 'Gun Game: charged punch', fisthit: 'Gun Game: punch lands', clamp: 'Demolition: charge clamps on', armed: 'Demolition: charge planted', fuse: 'Demolition: charge ticking', defused: 'Demolition: charge defused', drone: 'Breach: drone hum', cutter: 'Breach: cutting a gate', gatecut: 'Breach: gate cut', shutdown: 'Breach: androids shut down', shard: 'Singularity: shard picked up', evolve: 'Singularity: you evolve', sentient: 'Singularity: Sentient' } };
const OLDNAME = { slide: ['boost', 0.7], count: ['beep', 0.85], lance: ['explode', 0.82], kill: ['kill', 0.6] }, NOOLD = new Set(['intro', 'jump', 'whiz', 'impact', 'ricochet', 'shield', 'ember', 'gemini', 'overheat', 'fist', 'fisthit', 'clamp', 'armed', 'fuse', 'defused', 'drone', 'cutter', 'gatecut', 'shutdown', 'shard', 'evolve', 'sentient']);
const FOE = { team: 1, rosterIndex: 8 }, ME = { team: 0, rosterIndex: 0 }, byId = i => document.getElementById(i);
// The old game's chain, as it was: volume, one compressor, plain left / right.
async function buildOld(ctx) {
  oldBus = ctx.createGain(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; oldBus.connect(c).connect(audio.vol);
  for (const [k, fn] of Object.entries(OLD.SOUNDS)) { const d = fn(), pk = OLD.PEAKS[k] ?? 0.89; let m = 1e-9; for (const v of d) m = Math.max(m, Math.abs(v)); const b = ctx.createBuffer(1, d.length, OLD.SR); b.copyToChannel(Float32Array.from(d, v => v / m * pk), 0); oldBuf[k] = [[b], 1]; }
  for (const [k, l] of Object.entries(OLD.SFX_DATA)) Promise.all(l.map(s => ctx.decodeAudioData(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer))).then(b => { oldBuf[k] = [b, OLD.SAMPLE_GAIN[k] ?? 0.9]; });
}
function playOld(name, own, pos) {
  const [nm, rate] = OLDNAME[name] || [name, 1], B = oldBuf[nm]; if (!B || NOOLD.has(name)) return; const ctx = audio.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), gun = LABEL[name];
  s.buffer = B[0][Math.floor(Math.random() * B[0].length)]; s.playbackRate.value = rate * rand(0.96, 1.04); const d = pos.distanceTo(me), far = name === 'step' ? 36 : name === 'explode' || name === 'lance' ? 120 : 70;
  g.gain.value = B[1] * (own ? (gun ? 0.5 : 0.8) : (gun ? 0.75 : name === 'step' ? 1.8 : 1) * Math.max(0, 1 - d / far) ** 1.6);
  if (!own) p.pan.value = clamp(V3().subVectors(pos, me).normalize().dot(V3(1, 0, 0).applyQuaternion(camera.quaternion)), -1, 1) * 0.85; s.connect(g).connect(p).connect(oldBus); s.start();
}
function play(name, own = where === 'own', pos = src) {
  if (ver === 'old') return playOld(name, own, pos);
  if (name === 'intro') { introMusic(0); introM.free = true; return; }
  if (LABEL[name]) return gunSound(own ? ME : FOE, name, pos, own);
  if (name === 'explode' || name === 'lance') return boomSound(name, pos);
  if (name === 'whir' || name === 'hum') { let i = 0; const id = setInterval(() => { sustain(own ? ME : FOE, name, own ? null : pos, name === 'hum' ? 0.55 + 0.03 * i : Math.min(1, i / 7), name === 'hum' ? 0.7 + 0.07 * i : 0.55 + 0.8 * Math.min(1, i / 7)); if (++i > 14) clearInterval(id); }, 100); return; }
  if (name === 'fuse') { [0, 1, 2, 2.5, 3, 3.2, 3.4, 3.6].forEach((s, i) => at(s, () => playAt('fuse', own ? me : pos, 1, i < 3 ? 1 : i < 5 ? 1.12 : 1.3, 45, { threat: true }))); return; }
  if (name === 'drone' || name === 'cutter') { let i = 0; const id = setInterval(() => { sustain({ rosterIndex: 'dr' }, name, own ? null : pos, 1, name === 'cutter' ? 0.95 + 0.005 * i : i < 14 ? 0.9 : 1.12); if (++i > 32) clearInterval(id); }, 100); return; }
  if (name === 'gatecut') return boomSound(name, pos);
  if (name === 'whiz') { const p = me.clone().add(V3(Math.random() < 0.5 ? 1 : -1, 0, 0).applyQuaternion(camera.quaternion)); return playAt('whiz', p, 0.8, rand(0.88, 1.15), 10, { threat: true }); }
  if (own || FEEDBACK.has(name) && name !== 'beep') play2D(name, name === 'step' ? 0.4 : 1); else playAt(name, pos, name === 'step' ? 1.4 : 1, rand(0.96, 1.04), name === 'step' ? STEP_RANGE : 60, { threat: true });
}
const wpn = s => Object.values(WEAPONS).find(w => w.sound === s);
function soundCard(box, name, label, note) {
  const d = document.createElement('div'); d.className = 's'; d.innerHTML = `<button class="go">${label}<small>${note}</small></button><button class="v" aria-label="Like ${label}">✓</button><button class="v" aria-label="Dislike ${label}">✗</button>`; box.append(d);
  const [go, up, dn] = d.children, w = wpn(name); let id = 0; const stop = () => { clearInterval(id); go.classList.remove('hot'); };
  go.addEventListener('pointerdown', e => { if (e.button) return; go.classList.add('hot'); play(name); if (w && w.auto) id = setInterval(() => play(name), w.interval * 1000); });
  for (const k of ['pointerup', 'pointerleave', 'pointercancel']) go.addEventListener(k, stop); go.addEventListener('click', e => { if (!e.detail) play(name); });   // keyboard
  const mark = v => { marks[label] = marks[label] === v ? null : v; up.classList.toggle('up', marks[label] === 'good'); dn.classList.toggle('dn', marks[label] === 'bad'); }; up.onclick = () => mark('good'); dn.onclick = () => mark('bad');
}
for (const [k, l] of Object.entries(LABEL)) if (!ALT_NAMES[k]) soundCard(byId('guns'), k, l, wpn(k) ? { ar: 'assault rifle', smg: 'SMG', shotgun: 'shotgun', lmg: 'machine gun', sniper: 'sniper', pistol: 'pistol' }[wpn(k).cat] : 'pistol');
for (const [t, S] of Object.entries(GROUPS)) { const h = document.createElement('h2'), g = document.createElement('div'); h.textContent = t; g.className = 'grid'; byId('rest').append(h, g); for (const [k, l] of Object.entries(S)) if (!ALT_NAMES[k]) soundCard(g, k, l, NOOLD.has(k) ? 'new, no old version' : OLDNAME[k] && k !== 'kill' ? 'old one was borrowed' : '&nbsp;'); }
// The rejected sounds: three ideas each. The one clicked last replaces the game's version on this page.
const picks = {}, NAMES = Object.assign({}, LABEL, ...Object.values(GROUPS));
function useAlt(k, a) { const b = audio.smp[`${k}~${a}`]; if (!b) return; audio.smp[k] = b; SFX_LOUD[k] = ALT_LOUD[`${k}~${a}`]; }
for (const [k, ideas] of Object.entries(ALT_NAMES)) {
  const row = document.createElement('div'), h = document.createElement('b'), none = document.createElement('button'), cards = []; row.className = 'alt'; h.textContent = NAMES[k]; row.append(h);
  const show = () => { cards.forEach((c, i) => c.children[1].classList.toggle('up', picks[k] === i)); none.classList.toggle('dn', picks[k] === 'none'); };
  ideas.forEach((idea, a) => {
    const d = document.createElement('div'), L = 'ABC'[a], w = wpn(k); d.className = 's'; d.innerHTML = `<button class="go">${L}<small>${idea}</small></button><button class="v" aria-label="Pick ${NAMES[k]} ${L}">✓</button>`; cards.push(d); row.append(d); let id = 0;
    const go = () => { setVer('new'); stopLevels(); useAlt(k, a); cards.forEach(c => c.classList.toggle('on', c === d)); play(k); }, stop = () => clearInterval(id), b = d.children[0];
    b.addEventListener('pointerdown', e => { if (e.button) return; go(); if (w && w.auto) id = setInterval(() => play(k), w.interval * 1000); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop); b.addEventListener('click', e => { if (!e.detail) go(); });
    d.children[1].onclick = () => { picks[k] = picks[k] === a ? null : a; show(); };
  });
  none.textContent = '✗'; none.className = 'none'; none.setAttribute('aria-label', `None of these for ${NAMES[k]}`); none.onclick = () => { picks[k] = picks[k] === 'none' ? null : 'none'; show(); }; row.append(none); byId('alts').append(row);
}
if (!Object.keys(ALT_NAMES).length) byId('altbox').remove();
// Situations: little scripted moments.
let timers = []; const at = (s, f) => timers.push(setTimeout(f, s * 1000)), burst = (n, t, c, own, p) => { const w = wpn(n); for (let i = 0; i < c; i++) at(t + i * w.interval * (w.auto ? 1 : 1.3), () => play(n, own, p)); };
const spot = (r, a, y = 1.4) => V3(me.x + Math.sin(a) * r, y, me.z + Math.cos(a) * r);
const SCENES = {
  'You win a fight': () => { burst('hornet', 0, 7, false, src.clone()); at(0.25, () => play('hurt', true)); burst('rifle', 0.5, 11, true); for (const t of [0.63, 0.8, 0.97, 1.14]) at(t + 0.045, () => play('hit', true)); at(1.4, () => play('frag', true)); at(2.1, () => play('magout', true)); at(2.9, () => play('magin', true)); },
  'Battle around you': () => { burst('kodiak', 0, 9, false, spot(26, 1)); burst('wasp', 0.6, 18, false, spot(18, 3.6)); burst('bastion', 1.2, 22, false, spot(40, 5)); burst('lancer', 2.2, 4, false, spot(34, 2.2)); at(2.9, () => play('explode', false, spot(24, 4.2, 0.3))); burst('shotgun', 3.6, 2, false, spot(12, 0.4)); at(4.4, () => play('longbow', false, spot(48, 5.6))); },
  'Someone runs round you': () => { for (let i = 0; i < 20; i++) at(i * 0.24, () => play('step', false, spot(5, i * 0.33, 0))); },
  'Grenade at your feet': () => { const p = spot(3.5, 0.8, 0.2); for (const t of [0, 0.42, 0.76, 1.02, 1.22, 1.38, 1.5, 1.6]) at(t, () => play('beep', false, p)); at(1.75, () => play('explode', false, p)); burst('rifle', 2.3, 12, false, spot(20, 3)); },
  'Orbital strike': () => { const c = src.clone(); play('orbital', false, c); for (let i = 0; i < 20; i++) { const a = i * 2.4, r = 15 * Math.sqrt((i + 0.5) / 20); at(1.8 + i * 0.15, () => play('lance', false, V3(c.x + Math.cos(a) * r, 0.3, c.z + Math.sin(a) * r))); } },
  'Shots past your head': () => { for (let i = 0; i < 8; i++) { at(i * 0.155, () => play('whiz')); at(i * 0.155, () => play('kodiak', false, spot(38, yaw + Math.PI))); at(i * 0.155 + 0.02, () => play('impact', false, spot(6, yaw + rand(-0.5, 0.5)))); } },
};
for (const [l, f] of Object.entries(SCENES)) { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { stopLevels(); f(); }; byId('scenes').append(b); }
// Levels: moments from a match that repeat, with a quieter / louder button for every sound in them.
const lvl = {}, heard = new Set(), BASE = { ...MIX }, BASET = { ...TRIM }, knobs = [];
const KNOB = { own: ['Your gun'], ownEcho: ['Echo on your gun'], guns: ["Other people's guns"], ownStep: ['Your footsteps'], step: ['Enemy footsteps'], hits: ['Hit and headshot', 'hit', 'headhit'], kills: ['Kill and headshot kill', 'frag', 'fraghead'], hurt: ['You are hit', 'hurt'],
  mags: ['Magazine out and in', 'magout', 'magin'], drop: ['Magazine drops', 'magdrop'], bolt: ['Bolt', 'bolt'], pump: ['Pump and shells', 'pump', 'shell'], slide: ['Slide', 'slide'], jump: ['Jump', 'jump'], boost: ['Thruster', 'boost'], land: ['Landing', 'land'], pad: ['Jump pad', 'pad'], beep: ['Grenade beep', 'beep'], throw: ['Throw', 'throw'],
  explode: ['Grenade explosion', 'explode'], orbital: ['Orbital warning', 'orbital'], lance: ['Orbital blast', 'lance'], breath: ['Hold breath', 'breath'], whiz: ['Bullet past your head', 'whiz'], impact: ['Bullet on metal', 'impact'], ricochet: ['Ricochet', 'ricochet'], intro: ['Opening music', 'intro'], heart: ['Heartbeat', 'heart'], streak: ['Reward', 'streak'], shield: ['Spawn shield', 'shield'], kill: ['Match end', 'kill'],
  ...Object.fromEntries(Object.entries(LABEL).map(([k, l]) => ['g_' + k, [l, k]])) };
function setLvl(k, v) { lvl[k] = clamp(v, -20, 20); if (k in TRIM) TRIM[k] = BASET[k] + lvl[k]; else for (const s of KNOB[k].slice(1)) MIX[s] = BASE[s] + lvl[k]; for (const f of knobs) f(); }
// A place `r` metres away, `deg` clockwise from where you look, in plain sight if there is one nearby.
const rel = (r, deg, y = 1.4) => { let p; for (const o of [0, 15, -15, 30, -30, 45, -45, 60, -60]) { p = spot(r, yaw + Math.PI - (deg + o) * Math.PI / 180, y); if (lineClear(me, p)) return p; } return spot(r, yaw + Math.PI - deg * Math.PI / 180, y); };
const mine = (n, t, c, gap) => { for (let i = 0; i < c; i++) at(t + i * (gap || wpn(n).interval), () => gunSound(ME, n, me, true)); }, foes = (n, t, c, p, gap) => { for (let i = 0; i < c; i++) at(t + i * (gap || wpn(n).interval), () => gunSound(FOE, n, p, false)); };
const me2 = (n, t, v = 1, r = 1, dl = 0) => at(t, () => play2D(n, v, r, dl)), foeStep = (t, p) => at(t, () => playAt('step', p, 1.45, rand(0.8, 0.9), STEP_RANGE, { threat: true })), steps = (t, c, v, gap) => { for (let i = 0; i < c; i++) me2('step', t + i * gap, v, rand(0.93, 1.07)); };
const battle = t => { foes('kodiak', t, 8, rel(34, 40)); foes('wasp', t + 1.1, 12, rel(28, -70)); foes('bastion', t + 2.2, 14, rel(42, 110)); foes('hornet', t + 3.6, 9, rel(36, -20)); };
const LEVELS = [
  ['Win a gunfight', 'They shoot first, you turn it round: hits, a headshot, the kill.', 4.4, ['own', 'ownEcho', 'guns', 'hits', 'kills', 'hurt'], () => { foes('hornet', 0, 9, rel(18, 5)); me2('hurt', 0.3); me2('hurt', 0.62, 0.8); mine('rifle', 0.7, 13); for (const t of [0.92, 1.12, 1.33, 1.54]) me2('hit', t, 1, 1, 0.045); me2('headhit', 1.75, 1, 1, 0.045); me2('fraghead', 1.96, 1, 1, 0.04); }],
  ['Someone behind you', 'A battle further off while you walk. Can you hear them coming, and your own feet less?', 6, ['guns', 'ownStep', 'step'], () => { battle(0); steps(0, 9, 0.27, 0.46); for (let i = 0; i < 14; i++) foeStep(1.4 + i * 0.29, rel(15 - i * 0.9, 165, 0.1)); }],
  ['Reload while they push', 'You run dry, reload and hear them come.', 5.2, ['own', 'mags', 'drop', 'bolt', 'guns', 'step'], () => { mine('rifle', 0, 6); me2('magout', 1); me2('magdrop', 1.45); me2('magin', 1.9); me2('bolt', 2.6); foes('wasp', 0.9, 8, rel(22, 25)); for (let i = 0; i < 9; i++) foeStep(1.5 + i * 0.29, rel(14 - i, 20, 0.1)); mine('rifle', 3.6, 7); }],
  ['Shotgun up close', 'Two shots, two shells.', 4.6, ['g_shotgun', 'ownEcho', 'pump', 'hits', 'kills', 'step'], () => { for (let i = 0; i < 4; i++) foeStep(i * 0.28, rel(9 - i, -30, 0.1)); mine('shotgun', 1.1, 1); me2('hit', 1.1, 1, 1, 0.045); me2('pump', 1.45); mine('shotgun', 2, 1); me2('frag', 2, 1, 1, 0.04); me2('pump', 2.35); me2('shell', 3); me2('shell', 3.5); }],
  ['Run, slide, jump', 'Moving fast with a fight in the distance.', 6, ['ownStep', 'jump', 'slide', 'boost', 'land', 'pad', 'guns'], () => { battle(0.4); steps(0, 5, 0.42, 0.3); me2('slide', 1.5); steps(2.2, 3, 0.42, 0.3); me2('jump', 2.85); me2('boost', 3.25); me2('land', 3.8, 0.8); steps(4, 2, 0.42, 0.3); me2('pad', 4.6); me2('land', 5.6); }],
  ['Grenade, then an orbital', 'Warnings have to cut through your own fire.', 7.6, ['throw', 'beep', 'explode', 'orbital', 'lance', 'own'], () => { const g = rel(5, 50, 0.2), c = rel(20, -10, 0.3); me2('throw', 0); mine('rifle', 0.5, 12); for (const t of [0.4, 0.82, 1.16, 1.42, 1.62, 1.78, 1.9]) at(t, () => playAt('beep', g, 1, 1, 40, { threat: true })); at(2.05, () => boomSound('explode', g)); at(3, () => playAt('orbital', c, 1, 1, 200, { threat: true })); mine('rifle', 3.9, 8); for (let i = 0; i < 9; i++) at(4.8 + i * 0.17, () => boomSound('lance', V3(c.x + rand(-6, 6), 0.3, c.z + rand(-6, 6)), 1, rand(0.88, 1.08))); }],
  ['Sniper duel', 'Hold your breath, shoot, work the bolt, get shot at.', 6, ['g_longbow', 'breath', 'bolt', 'whiz', 'impact', 'ricochet', 'guns'], () => { me2('breath', 0, 1, 1.15); mine('longbow', 1, 1); me2('bolt', 1.6, 1, 0.95); const p = rel(46, 0); at(2.9, () => { playAt('whiz', rel(1, 80, 1.65), 0.8, 1, 10, { threat: true }); }); foes('longbow', 2.92, 1, p); at(2.94, () => playAt('impact', rel(5, 150), 1, 1, 25)); foes('rebound', 4, 1, rel(20, 40)); at(4.06, () => playAt('ricochet', rel(5, 60), 1, 1, 25)); me2('breath', 4.7, 1, 0.85); }],
  ['Every gun in turn', 'Your 12 guns back to back: does one stick out?', 15, Object.keys(LABEL).map(k => 'g_' + k), () => { Object.keys(LABEL).forEach((k, i) => { const w = wpn(k); mine(k, i * 1.12, w?.auto ? 5 : 2, w?.auto ? 0 : 0.45); }); }],
  ['Match opening', 'Camera shots, countdown, then the hit on GO, with the first shots after it.', 17, ['intro', 'own', 'guns'], () => { play('intro'); mine('rifle', 13.2, 7); foes('kodiak', 13.8, 5, rel(30, 30)); }],
  ['Match moments', 'Spawn shield, nearly dead, reward, the end.', 10, ['shield', 'heart', 'streak', 'kill'], () => { at(0.2, () => playAt('shield', rel(4, 0), 1, 1, 40)); for (let i = 0; i < 4; i++) me2('heart', 1.2 + i * 0.75, 1); me2('streak', 4.8); me2('kill', 6.4); }],
];
let live = null; const stopLevels = () => { stopIntroMusic(0.2); timers.forEach(clearTimeout); timers = []; if (live) { live.box.classList.remove('on'); live.btn.textContent = 'Play'; live = null; } };
for (const [name, about, secs, ks, run] of LEVELS) {
  const box = document.createElement('div'); box.className = 'lv'; box.innerHTML = `<div class="top"><button>Play</button><div><b>${name}</b><small>${about}</small></div></div><div class="kn"></div>`; const btn = box.querySelector('button'); byId('levels').append(box);
  btn.onclick = () => { const again = live?.box === box; stopLevels(); if (again) return; setVer('new'); live = { box, btn }; box.classList.add('on'); btn.textContent = 'Stop'; ks.forEach(k => heard.add(k)); const go = () => { timers = []; run(); at(secs, go); }; go(); };
  for (const k of ks) {
    const r = document.createElement('div'), L = KNOB[k][0]; r.innerHTML = `<span>${L}</span><button aria-label="${L} quieter">−</button><i role="status"></i><button aria-label="${L} louder">+</button>`; const [, dn, val, up] = r.children; box.lastChild.append(r);
    dn.onclick = () => setLvl(k, (lvl[k] || 0) - 2); up.onclick = () => setLvl(k, (lvl[k] || 0) + 2); const show = () => { const v = lvl[k] || 0; val.textContent = v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} dB` : 'as is'; val.classList.toggle('ch', !!v); }; knobs.push(show); show();
  }
}
// Map
const cv = byId('cv'), g2 = cv.getContext('2d'); let drag = null, S = 10;
for (const [k, m] of Object.entries(MAPS)) byId('map').add(new Option(m.name, k)); byId('map').value = MAP_ID;
function placeAll() { const free = []; for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) if (MAP.walkable(x, y)) free.push(MAP.toWorld(x, y, 1.65)); free.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)); me.copy(free[0]); src.copy(free.find(p => p.distanceTo(me) > 12 && lineClear(me, p)) || free[9]); src.y -= 0.25; yaw = yawTo(me, src); }
function draw() {
  S = (cv.width = cv.clientWidth * 2) / MAP.w; cv.height = S * MAP.h; g2.fillStyle = '#04060c'; g2.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < MAP.h; y++) for (let x = 0; x < MAP.w; x++) { const c = MAP.at(x, y); if (c === '~') continue; g2.fillStyle = HEIGHTS[c] ? (HEIGHTS[c] > 3 ? '#54648a' : '#36415c') : '#141b2c'; g2.fillRect(x * S, y * S, S + 0.5, S + 0.5); }
  const X = p => [MAP.gx(p.x) * S, MAP.gy(p.z) * S], [mx, my] = X(me), [sx, sy] = X(src); if (where === 'foe') { g2.strokeStyle = occlusion(src) ? '#ff3b4e88' : '#ff3b4e'; g2.setLineDash(occlusion(src) ? [6, 8] : []); g2.lineWidth = 2; g2.beginPath(); g2.moveTo(mx, my); g2.lineTo(sx, sy); g2.stroke(); g2.setLineDash([]); }
  g2.fillStyle = '#ff3b4e'; g2.beginPath(); g2.arc(sx, sy, S * 0.42, 0, 7); g2.fill(); g2.save(); g2.translate(mx, my); g2.rotate(-yaw); g2.fillStyle = '#22d3ff'; g2.beginPath(); g2.moveTo(0, -S * 0.95); g2.lineTo(S * 0.55, S * 0.55); g2.lineTo(-S * 0.55, S * 0.55); g2.fill(); g2.restore();
}
const toWorld = e => { const r = cv.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width * MAP.w, 0, MAP.w - 0.01), y = clamp((e.clientY - r.top) / r.height * MAP.h, 0, MAP.h - 0.01); return MAP.walkable(Math.floor(x), Math.floor(y)) ? V3((x - MAP.w / 2) * CELL, 0, (y - MAP.h / 2) * CELL) : null; };
cv.onpointerdown = e => { const p = toWorld(e); if (!p) return; cv.setPointerCapture(e.pointerId); drag = Math.hypot(p.x - me.x, p.z - me.z) < Math.hypot(p.x - src.x, p.z - src.z) ? 'me' : 'src'; move(p); };
const move = p => { if (!p) return; if (drag === 'me') me.set(p.x, MAP.floorAt(p.x, p.z) + 1.65, p.z); else { src.set(p.x, MAP.floorAt(p.x, p.z) + 1.4, p.z); setWhere('foe'); } }; cv.onpointermove = e => drag && move(toWorld(e)); cv.onpointerup = cv.onpointercancel = () => (drag = null);
byId('map').onchange = e => { setMapData(e.target.value); placeAll(); }; byId('tl').onclick = () => (yaw += Math.PI / 8); byId('tr').onclick = () => (yaw -= Math.PI / 8);
const seg = (id, v) => { for (const b of byId(id).children) { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); } };
const setVer = v => { ver = v; seg('ver', v); }, setWhere = v => { where = v; seg('where', v); }; byId('ver').onclick = e => e.target.dataset.v && setVer(e.target.dataset.v); byId('where').onclick = e => e.target.dataset.v && setWhere(e.target.dataset.v);
addEventListener('keydown', e => { if (e.key === 'n' || e.key === 'N') setVer(ver === 'new' ? 'old' : 'new'); if (e.key === 'ArrowLeft' && e.target === cv) yaw += 0.2; if (e.key === 'ArrowRight' && e.target === cv) yaw -= 0.2; });
byId('vol').oninput = e => { if (audio.vol) audio.vol.gain.value = +e.target.value; };
byId('copy').onclick = async () => { const g = v => Object.keys(marks).filter(k => marks[k] === v).join(', ') || 'none', chosen = Object.keys(ALT_NAMES).filter(k => picks[k] != null).map(k => `${NAMES[k]}: ${picks[k] === 'none' ? 'none of them' : 'ABC'[picks[k]] + ' (' + ALT_NAMES[k][picks[k]] + ')'}`).join('; ') || 'none yet', t = `Sound board picks. ${chosen}. Levels: ${Object.keys(lvl).filter(k => lvl[k]).map(k => `${KNOB[k][0]} ${lvl[k] > 0 ? '+' : ''}${lvl[k]} dB`).join('; ') || 'no changes'}. Heard and left as is: ${[...heard].filter(k => !lvl[k]).map(k => KNOB[k][0]).join(', ') || 'none'}. Other marks. Good: ${g('good')}. Bad: ${g('bad')}.`; try { await navigator.clipboard.writeText(t); byId('copied').textContent = 'Copied'; } catch (e) { byId('copied').textContent = t; } };
byId('begin').onclick = () => { initAudio(); if (!audio.ctx) { byId('begin').insertAdjacentHTML('afterend', '<p style="color:#ff9a8a">The sound could not start. Reload the page, or tell Claude.</p>'); return; } settings.volume = +byId('vol').value; initAudio(); for (const [k, l] of Object.entries(ALT_DATA)) loadSample(audio.ctx, k, l); buildOld(audio.ctx); meter = audio.ctx.createAnalyser(); meter.fftSize = 2048; audio.vol.connect(meter); byId('start').remove(); }; byId('begin').disabled = false; byId('begin').textContent = 'Start listening';
placeAll(); let last = 0; const wave = new Float32Array(2048);
function tick(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; gameTime += dt; camera.rotation.set(0, yaw, 0); camera.updateMatrixWorld(true); updateAudio(dt, 0); draw();
  const d = src.distanceTo(me), o = occlusion(src), w = echo.wet, near = w.tight > w.wide, sp = { skydock: near ? 'between the hangars, open sky' : 'open deck, open sky', spire: near ? 'small glass office' : 'large glass office floor', zenith: near ? 'steel corridor' : 'big steel hull' }[MAP_ID] || (MAP.roofAt(me.x, me.z) < 1e3 ? 'under a roof' : 'out in the open');
  byId('info').textContent = `The red dot is ${d.toFixed(0)} m away${o === 1 ? ', behind a wall' : o ? ', on the far side of a wall' : ', in plain sight'}. Room: ${sp}.`;
  if (meter) { meter.getFloatTimeDomainData(wave); let m = 0; for (const v of wave) m = Math.max(m, Math.abs(v)); peak = Math.max(m, peak * 0.985); byId('lv').style.transform = `scaleX(${Math.min(1, peak)})`; byId('pk').textContent = peak < 0.001 ? 'peak –' : `peak ${(20 * Math.log10(peak)).toFixed(1)} dB${peak >= 1 ? ' CLIP' : ''}`; }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

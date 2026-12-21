// =====================================================================  Trained bots, neural brain ("plays like Eliot")
// Imitation learning (behaviour cloning). Ten times a second while you play, the recorder stores what a bot in your
// place could legally know (the observation) and what you did next (the action). `ml/train.py` (PyTorch on the Mac)
// learns "in a situation like this, Eliot does that" from those recordings and writes a model file. Load it in
// Settings and Trained bots run it here, about 10 times a second each, picking actions in your proportions
// (sampling), not always the single likeliest one.
// The rule-based brain stays underneath: it plans paths, plays the objective, and takes back control when the net is
// unsure or the situation looks unlike anything in your recordings. Aim, reaction time and accuracy stay hand-written
// (the habit profile in 07t_trained.js) so the net can never become an aimbot. Only `lvl === 'trained'` bots use it.
// Every observation is something the bot could legitimately know (own sight, team intel, map, objective).

// Build mode (see build.py). Production: the best model and habits are built in, nothing is recorded, no training panel.
// Dev (default, and what tests use): recording and the training panel; `server` is set when ml/serve.py serves the page,
// which uploads each match to the Mac, trains there automatically, and hands new models back.
const NF = window.NF_BUILD || { dev: true }, DEV = NF.dev !== false;
const NN_HZ = 10, NN_DT = 1 / NN_HZ;
const NN_K = 3, NN_ENT = 8, NN_SELF = 14, NN_RAYS = 12, NN_RAY_LEN = 12;
// Observation layout: [self 14][visible enemies 3 x 8][known enemies 2 x 5][teammates 4][wall rays 12][objective 8][last contact 4]
const NN_OBS = NN_SELF + NN_K * NN_ENT + 10 + 4 + NN_RAYS + 8 + 4 + 3;   // 79 (the last 3: your trigger and slide, see nnObs)
const NN_VERSION = 2;   // 2: slide action; own firing / sliding inputs (v1 recordings and models no longer load)
// What you did next. Trained bots follow move / sprint / stance / ads / fire / nade / jump / slide; reload, yaw and
// pitch are learned but not used (aim stays with the bot's measured aim skill, so the net can't make an aimbot).
const NN_HEADS = { move: 9, sprint: 2, stance: 3, ads: 2, fire: 2, reload: 2, nade: 2, jump: 2, yaw: 9, pitch: 5, slide: 2 };
const NN_HEAD_NAMES = Object.keys(NN_HEADS);
const MOVE_NAMES = ['still', 'forward', 'forward-right', 'right', 'back-right', 'back', 'back-left', 'left', 'forward-left'];
const YAW_EDGES = [-0.6, -0.25, -0.08, -0.02, 0.02, 0.08, 0.25, 0.6], PITCH_EDGES = [-0.15, -0.03, 0.03, 0.15];
const NN_COS_FOV = Math.cos(THREE.MathUtils.degToRad(52));

// ---------------------------------------------------------------- observation (shared by the recorder and the bots)
function nnState(a) { return a.nnS ||= { seenP: V3(), seenT: -99, h: null, next: 0, out: null }; }
const nnStance = a => (a.isPlayer ? (a.prone ? 2 : a.crouch ? 1 : 0) : a.stance === 'prone' ? 2 : a.stance === 'crouch' ? 1 : 0);
const nnSprinting = a => (a.isPlayer ? !!a.sprint : Math.hypot(a.vel.x, a.vel.z) > 6.5);   // bots: running faster than a jog
const nnSliding = a => (a.isPlayer ? !!a.slide : gameTime < (a.slideUntil ?? -1));
// Own eyes only: in front (52 degrees either side of where you face), within 80 m, nothing in the way.
function nnSees(a, e) {
  const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z, d = Math.hypot(dx, dz);
  if (d > 80) return false;
  if (d > 1.5 && (-Math.sin(a.yaw) * dx - Math.cos(a.yaw) * dz) / d < NN_COS_FOV) return false;
  const eye = V3(a.pos.x, a.pos.y + a.eye, a.pos.z);   // body eye height (the player's eyePos is the camera, with bob)
  return lineClear(eye, V3(e.pos.x, e.pos.y + e.eye - 0.1, e.pos.z)) || lineClear(eye, V3(e.pos.x, e.pos.y + Math.min(1.0, (e.height || 1.85) - 0.15), e.pos.z));
}
function nnVisible(a) { const v = []; for (const e of ENTITIES) if (e.team !== a.team && !e.dead && !e.inactive && nnSees(a, e)) v.push(e); return v; }
const _nnP = { x: 0, z: 0 };
function nnWall(x, z, dx, dz) {
  for (let s = 0.5; s <= NN_RAY_LEN; s += 0.5) { _nnP.x = x + dx * s; _nnP.z = z + dz * s; if (!MAP.walkable(...MAP.cellOf(_nnP))) return s; }
  return NN_RAY_LEN;
}
// Remember where you last saw an enemy yourself (call once per observation, before nnObs).
function nnNoteSight(a, vis) {
  if (!vis.length) return;
  let best = vis[0], bd = 1e9; for (const e of vis) { const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z); if (d < bd) { bd = d; best = e; } }
  const S = nnState(a); S.seenP.copy(best.pos); S.seenT = gameTime;
}
function nnObs(a, vis) {
  const out = new Float32Array(NN_OBS), T = gameTime, S = nnState(a), y = a.yaw;
  const fx = -Math.sin(y), fz = -Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y);
  const relF = (wx, wz) => wx * fx + wz * fz, relR = (wx, wz) => wx * rx + wz * rz;
  let i = 0; const put = v => { out[i++] = +v; };
  // You: health, ammo, stance, aiming, sprinting, velocity (forward / right), grounded, reloading, contact, damage, grenade.
  const st = nnStance(a);
  put(a.health / a.maxHealth); put(a.mag.mag / Math.max(1, a.weapon.mag)); put(st === 0); put(st === 1); put(st === 2);
  put(a.isPlayer ? a.ads : a.adsA || 0); put(nnSprinting(a)); put(relF(a.vel.x, a.vel.z) / 8); put(relR(a.vel.x, a.vel.z) / 8);
  put(a.onGround); put(a.reloading); put(Math.min(1, (T - S.seenT) / 5)); put(Math.min(1, (T - (a.lastDamage ?? -99)) / 3)); put(a.grenades > 0);
  // Enemies you can see, nearest first: where (relative to where you face), how far, height, how they move, facing you?
  const vs = vis.map(e => [e, Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z)]).sort((p, q) => p[1] - q[1]);
  for (let k = 0; k < NN_K; k++) {
    const q = vs[k]; if (!q) { i += NN_ENT; continue; }
    const [e, d] = q, wx = e.pos.x - a.pos.x, wz = e.pos.z - a.pos.z;
    const look = e.aimDir ? e.aimDir(V3()) : dirFrom(e.yaw, 0), facing = d > 0.1 ? -(look.x * wx + look.z * wz) / d : 0;
    put(1); put(relF(wx, wz) / 40); put(relR(wx, wz) / 40); put(Math.min(d, 60) / 40); put(clamp((e.pos.y - a.pos.y) / 5, -1.5, 1.5));
    put(relF(e.vel.x, e.vel.z) / 8); put(relR(e.vel.x, e.vel.z) / 8); put(facing);
  }
  // Enemies your team knows about but you can't see (callouts, minimap pings): nearest two.
  const kn = [];
  for (const [e, k] of TEAM_INTEL[a.team]) if (!e.dead && T - k.t < 4 && !vis.includes(e)) kn.push([k, Math.hypot(k.p.x - a.pos.x, k.p.z - a.pos.z)]);
  kn.sort((p, q) => p[1] - q[1]);
  for (let k = 0; k < 2; k++) {
    const q = kn[k]; if (!q) { i += 5; continue; }
    const wx = q[0].p.x - a.pos.x, wz = q[0].p.z - a.pos.z;
    put(1); put(relF(wx, wz) / 40); put(relR(wx, wz) / 40); put(Math.min(q[1], 60) / 40); put((T - q[0].t) / 4);
  }
  // Teammates: how many close by, and the nearest one.
  let n12 = 0, mate = null, md = 1e9;
  for (const m of ENTITIES) if (m !== a && m.team === a.team && !m.dead && !m.inactive) { const d = Math.hypot(m.pos.x - a.pos.x, m.pos.z - a.pos.z); if (d < 12) n12++; if (d < md) { md = d; mate = m; } }
  put(Math.min(n12, 3) / 3);
  if (mate && md < 30) { put(relF(mate.pos.x - a.pos.x, mate.pos.z - a.pos.z) / 30); put(relR(mate.pos.x - a.pos.x, mate.pos.z - a.pos.z) / 30); put(md / 30); } else { put(0); put(0); put(1); }
  // Cover: distance to the nearest wall in 12 directions around you.
  for (let j = 0; j < NN_RAYS; j++) { const an = j * Math.PI * 2 / NN_RAYS, c = Math.cos(an), s = Math.sin(an); put(nnWall(a.pos.x, a.pos.z, fx * c + rx * s, fz * c + rz * s) / NN_RAY_LEN); }
  // Objective (Hardpoint): the hill, whether you're on it, how long until it moves, how far the next one is.
  const h = isHP() ? activeHill() : null;
  put(isHP());
  if (h) {
    const wx = h.center.x - a.pos.x, wz = h.center.z - a.pos.z, nx = nextHill();
    put(1); put(relF(wx, wz) / 40); put(relR(wx, wz) / 40); put(Math.min(Math.hypot(wx, wz), 60) / 40); put(inHill(a, h)); put(clamp(HP.left / 60, 0, 1));
    put(nx ? Math.min(Math.hypot(nx.center.x - a.pos.x, nx.center.z - a.pos.z), 60) / 40 : 0);
  } else i += 7;
  // Last contact: where you last saw an enemy yourself, and how long ago.
  const age = T - S.seenT;
  if (age < 10) { const wx = S.seenP.x - a.pos.x, wz = S.seenP.z - a.pos.z; put(1); put(relF(wx, wz) / 40); put(relR(wx, wz) / 40); put(Math.min(Math.hypot(wx, wz), 60) / 40); }
  else i += 4;
  // Your trigger and slide: how long you've been holding fire (a burst; shots less than 0.25 s apart), how long since
  // your last shot, and whether you're sliding. Without these the net can't tell a burst from a pause, so it couldn't
  // learn how long you fire and how long you wait between bursts.
  if (a.lastFire !== S.lf) { if (a.lastFire - (S.lf ?? -99) > 0.25) S.bf = a.lastFire; S.lf = a.lastFire; }
  const sinceShot = T - (a.lastFire ?? -99);
  put(sinceShot < 0.25 ? Math.min(2, T - (S.bf ?? T)) / 2 : 0); put(Math.min(1, sinceShot / 2)); put(nnSliding(a));
  return out;
}
// The direction for a move class, relative to where the agent faces (0 = still).
function nnMoveDir(a, c) {
  if (!c) return null;
  const an = (c - 1) * Math.PI / 4, y = a.yaw, f = Math.cos(an), r = Math.sin(an);
  return V3(-Math.sin(y) * f + Math.cos(y) * r, 0, -Math.cos(y) * f - Math.sin(y) * r);
}
const nnBin = (v, edges) => { let k = 0; while (k < edges.length && v > edges[k]) k++; return k; };

// ---------------------------------------------------------------- recorder (10 times a second while you play)
// Works for any soldier: NREC records you; ml/simulate.py gives each bot its own recorder to make practice data.
const nnRecorder = () => ({ match: null, pend: null, lastT: -9, ground: true, jumped: false });
const NREC = nnRecorder();
function nnRecordTick(p, R = NREC) {
  if (R.ground && !p.onGround && p.vel.y > 3.5) R.jumped = true;
  R.ground = p.onGround;
  const T = gameTime, since = T - R.lastT;
  if (since >= 0 && since < NN_DT - 1e-4) return;
  const gap = since < 0 || since > NN_DT * 2.5; R.lastT = T;
  if (gap) { R.pend = null; p.nnS = null; }   // new life (or a pause): memory starts fresh, as it does for a bot
  const M = R.match ||= { id: Date.now() + '-' + Math.floor(Math.random() * 1e6), date: new Date().toISOString(), map: MAP_ID, mode: game.mode, obs: [], act: [], ep: [] };
  // Finish the previous frame: what you did in the 0.1 s after it.
  const P = R.pend;
  if (P) {
    const y = P.yaw, vf = -Math.sin(y) * p.vel.x - Math.cos(y) * p.vel.z, vr = Math.cos(y) * p.vel.x - Math.sin(y) * p.vel.z;
    const a = new Uint8Array(NN_HEAD_NAMES.length);
    a[0] = Math.hypot(vf, vr) < 1.2 ? 0 : 1 + ((Math.round(Math.atan2(vr, vf) / (Math.PI / 4)) % 8) + 8) % 8;
    a[1] = nnSprinting(p) ? 1 : 0; a[2] = nnStance(p); a[3] = (p.isPlayer ? p.ads : p.adsA || 0) > 0.5 ? 1 : 0; a[4] = p.lastFire > P.fire ? 1 : 0;
    a[5] = p.reloading && !P.rel ? 1 : 0; a[6] = p.grenades < P.gren ? 1 : 0; a[7] = R.jumped ? 1 : 0;
    a[8] = nnBin(wrapAngle(p.yaw - P.yaw), YAW_EDGES); a[9] = nnBin(p.pitch - P.pitch, PITCH_EDGES);
    a[10] = nnSliding(p) && !P.slid ? 1 : 0;   // started a slide
    M.obs.push(P.obs); M.act.push(a); M.ep.push(P.ep);
  }
  R.jumped = false;
  const vis = nnVisible(p); nnNoteSight(p, vis);
  const o = nnObs(p, vis), q = new Int16Array(NN_OBS);
  for (let j = 0; j < NN_OBS; j++) q[j] = clamp(Math.round(o[j] * 1000), -32767, 32767);
  R.pend = { obs: q, ep: gap || !P ? 1 : 0, yaw: p.yaw, pitch: p.pitch, fire: p.lastFire, rel: p.reloading, gren: p.grenades, slid: nnSliding(p) };
}
// Save this match's recording (end of match, or leaving it early).
// Pack a recorder's frames into one compact match record.
function nnPack(M) {
  const n = M.obs.length, obs = new Int16Array(n * NN_OBS), act = new Uint8Array(n * NN_HEAD_NAMES.length);
  for (let k = 0; k < n; k++) { obs.set(M.obs[k], k * NN_OBS); act.set(M.act[k], k * NN_HEAD_NAMES.length); }
  return { id: M.id, date: M.date, map: M.map, mode: M.mode, n, obsDim: NN_OBS, obs: obs.buffer, act: act.buffer, ep: new Uint8Array(M.ep).buffer };
}
function nnFlush() {
  const M = NREC.match; NREC.match = null; NREC.pend = null;
  if (!DEV || !M || M.obs.length < 50) return null;
  const rec = nnPack(M), n = rec.n;
  NN.recFrames += n; NN.recMatches++;
  nnDbPut('matches', rec).then(() => nnDbPut('kv', { frames: NN.recFrames, matches: NN.recMatches }, 'meta'));
  if (NF.server) nnUpload(rec);
  return rec;
}

// ---------------------------------------------------------------- storage (IndexedDB: recordings get big; memory if unavailable)
const NN = { model: null, recFrames: 0, recMatches: 0, mem: { matches: [], kv: {} } };
let nnDbP = null;
function nnDb() {
  return nnDbP ||= new Promise(res => {
    try {
      const r = indexedDB.open('neonfront-neural', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('matches', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
}
const nnReq = r => new Promise(res => { r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
async function nnDbPut(store, val, key) {
  const db = await nnDb();
  if (!db) { if (store === 'matches') NN.mem.matches.push(val); else NN.mem.kv[key] = val; return; }
  try { await nnReq(db.transaction(store, 'readwrite').objectStore(store).put(val, key)); } catch (e) {}
}
async function nnDbGet(store, key) {
  const db = await nnDb(); if (!db) return store === 'matches' ? null : NN.mem.kv[key] ?? null;
  try { return await nnReq(db.transaction(store).objectStore(store).get(key)); } catch (e) { return null; }
}
async function nnDbAll() {
  const db = await nnDb(); if (!db) return NN.mem.matches;
  try { return (await nnReq(db.transaction('matches').objectStore('matches').getAll())) || []; } catch (e) { return []; }
}
async function nnDbClear() {
  NN.mem = { matches: [], kv: {} }; const db = await nnDb(); if (!db) return;
  for (const s of ['matches', 'kv']) try { await nnReq(db.transaction(s, 'readwrite').objectStore(s).clear()); } catch (e) {}
}
function b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000)); return btoa(s); }
function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return u.buffer; }
// The export file for ml/train.py: every recorded match, plus the habit stats.
// Recordings made before a format change (NN_VERSION) stay in the browser but are never sent or exported.
const nnCurrent = m => m.obsDim === NN_OBS && m.act && m.act.byteLength === m.n * NN_HEAD_NAMES.length;
async function nnExportJSON(habits) {
  const ms = (await nnDbAll()).filter(nnCurrent);
  const parts = ms.map(m => JSON.stringify({ id: m.id, date: m.date, map: m.map, mode: m.mode, n: m.n, obsDim: m.obsDim, obs: b64(m.obs), act: b64(m.act), ep: b64(m.ep) }));
  return `{"format":"neonfront-recordings","v":${NN_VERSION},"obsDim":${NN_OBS},"obsScale":1000,"heads":${JSON.stringify(NN_HEADS)},"habits":${JSON.stringify(habits)},"matches":[${parts.join(',')}]}`;
}

// ---------------------------------------------------------------- the model (written by ml/train.py) and running it
function nnLoadModel(j, save = true) {
  if (!j || j.format !== 'neonfront-nn' || j.v !== NN_VERSION || j.obsDim !== NN_OBS) throw new Error('not a NEON FRONT model for this version of the game');
  const W = {}; for (const [k, v] of Object.entries(j.weights)) W[k] = new Float32Array(unb64(v.data));
  const rest = []; for (let k = 0; k < NN_OBS; k++) if (k < NN_SELF || k >= NN_SELF + NN_K * NN_ENT) rest.push(k);
  NN.model = { j, W, H: j.hidden, E: j.enc, F: j.mlp, mean: Float32Array.from(j.mean), std: Float32Array.from(j.std), rest, ood: j.oodThresh, heads: j.heads };
  if (save) nnDbPut('kv', j, 'model');
  return NN.model;
}
function nnMatVec(W, b, x, rows, cols, out, relu = false) {
  for (let r = 0; r < rows; r++) { let s = b[r]; const o = r * cols; for (let c = 0; c < cols; c++) s += W[o + c] * x[c]; out[r] = relu && s < 0 ? 0 : s; }
  return out;
}
const sigm = v => 1 / (1 + Math.exp(-v));
// One step of the net for one agent: normalise, encode the visible enemies (shared weights, max-pooled), MLP, GRU memory,
// then one softmax per action group. h (the memory) is updated in place.
function nnStep(M, h, obs) {
  const { W, H, E, F } = M, x = new Float32Array(NN_OBS);
  for (let k = 0; k < NN_OBS; k++) x[k] = clamp((obs[k] - M.mean[k]) / M.std[k], -6, 6);
  const pooled = new Float32Array(E), e = new Float32Array(E);
  for (let k = 0; k < NN_K; k++) {
    const o = NN_SELF + k * NN_ENT; if (obs[o] < 0.5) continue;
    nnMatVec(W['enc.weight'], W['enc.bias'], x.subarray(o, o + NN_ENT), E, NN_ENT, e, true);
    for (let q = 0; q < E; q++) if (e[q] > pooled[q]) pooled[q] = e[q];
  }
  const inp = new Float32Array(E + M.rest.length); inp.set(pooled); let oodSum = 0;
  M.rest.forEach((k, q) => { inp[E + q] = x[k]; oodSum += Math.abs(x[k]); });
  const z = nnMatVec(W['fc.weight'], W['fc.bias'], inp, F, inp.length, new Float32Array(F), true);
  const gi = nnMatVec(W['gru.weight_ih'], W['gru.bias_ih'], z, 3 * H, F, new Float32Array(3 * H));
  const gh = nnMatVec(W['gru.weight_hh'], W['gru.bias_hh'], h, 3 * H, H, new Float32Array(3 * H));
  for (let q = 0; q < H; q++) {
    const r = sigm(gi[q] + gh[q]), u = sigm(gi[H + q] + gh[H + q]), n = Math.tanh(gi[2 * H + q] + r * gh[2 * H + q]);
    h[q] = (1 - u) * n + u * h[q];
  }
  const probs = {};
  for (const name of NN_HEAD_NAMES) {
    const C = M.heads[name]; if (!C) continue;
    const l = nnMatVec(W[`head.${name}.weight`], W[`head.${name}.bias`], h, C, H, new Float32Array(C));
    let m = -1e9; for (const v of l) m = Math.max(m, v);
    let s = 0; for (let c = 0; c < C; c++) { l[c] = Math.exp(l[c] - m); s += l[c]; }
    for (let c = 0; c < C; c++) l[c] /= s;
    probs[name] = l;
  }
  return { probs, ood: oodSum / M.rest.length > M.ood };
}
const nnSample = p => { let r = Math.random(); for (let c = 0; c < p.length; c++) { r -= p[c]; if (r <= 0) return c; } return p.length - 1; };
// A Trained bot's net, run 10 times a second. Returns its latest output (null without a model):
// { probs, pick: { move, sprint, stance, ads }, ood: situation unlike your recordings, unsure: no clear movement habit here }.
const NN_HOLD = [['nade', 1.0], ['slide', 0.5], ['jump', 0.3]];   // seconds a one-off "do it now" stays wanted
// Does the net (still) want this one-off action? `use` clears it once the bot does it.
function nnWants(bot, k) { const S = bot.nnS; return !!(S && S.want && gameTime < (S.want[k] ?? -1)); }
function nnUse(bot, k) { if (bot.nnS && bot.nnS.want) bot.nnS.want[k] = -1; }
function nnThink(bot) {
  const M = NN.model; if (!M) return null;
  const S = nnState(bot), T = gameTime;
  if (S.out && T < S.next) return S.out;
  S.next = T + NN_DT;
  if (!S.h || S.h.length !== M.H) S.h = new Float32Array(M.H);
  const vis = nnVisible(bot); nnNoteSight(bot, vis);
  const r = nnStep(M, S.h, nnObs(bot, vis)), P = r.probs;
  r.pick = { move: nnSample(P.move), sprint: nnSample(P.sprint), stance: nnSample(P.stance), ads: nnSample(P.ads),
    fire: nnSample(P.fire), nade: nnSample(P.nade), jump: nnSample(P.jump), slide: nnSample(P.slide) };
  // One-off actions (grenade, slide, jump) only happen when the game allows them right then (a target in range, running
  // fast enough, on the ground). The net's "do it now" can come a moment early, so it's kept for a short while
  // instead of being dropped (see nnWants). Recorded play showed the net's rates are right; live matches lost these.
  S.want ||= {};
  for (const [k, hold] of NN_HOLD) if (r.pick[k] === 1) S.want[k] = T + hold;
  let ent = 0; for (const v of P.move) if (v > 1e-9) ent -= v * Math.log(v);
  r.unsure = ent / Math.log(P.move.length) > 0.92;
  return (S.out = r);
}
// Chance you'd push after losing sight here: the forward-ish share of your movement habit (null = let the brain decide).
function nnPushChance(bot) { const o = nnState(bot).out; if (!o || o.ood) return null; const m = o.probs.move; return m[1] + m[2] + m[8]; }
// Spectate panel: what the net wants right now and how sure it is.
function nnDebug(bot) {
  const o = bot.nnS && bot.nnS.out; if (!o) return '';
  if (o.ood) return ' · NET: unfamiliar spot, brain in charge';
  const m = o.probs.move, mv = o.pick.move, st = ['stand', 'crouch', 'prone'][o.pick.stance];
  return ` · NET: ${MOVE_NAMES[mv]} ${Math.round(m[mv] * 100)}%${o.unsure ? ' (unsure, brain moves)' : ''} · ${st} · ADS ${Math.round(o.probs.ads[1] * 100)}%`;
}
// ---------------------------------------------------------------- the dev helper (ml/serve.py)
// Each finished match goes to the Mac; the helper retrains there once there's enough new play and the game picks the new
// model up. A model that arrives mid-match waits for the next match (nnMatchStart), so bots never change brains mid-fight.
const SRV = { status: null, pending: null, err: false, synced: false };
async function nnUpload(rec) {
  const body = JSON.stringify({ match: { id: rec.id, date: rec.date, map: rec.map, mode: rec.mode, n: rec.n, obsDim: rec.obsDim, obs: b64(rec.obs), act: b64(rec.act), ep: b64(rec.ep) }, habits: TR });
  try { const r = await fetch('/api/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); SRV.err = !r.ok; } catch (e) { SRV.err = true; }
  if (SRV.err) SRV.synced = false;   // send it again once the helper is back
  else nnServerCheck();
  return !SRV.err;
}
// Matches the helper doesn't have yet (recorded while it was off, or before it existed): send them, oldest first.
async function nnSyncAll(have) {
  const ms = (await nnDbAll()).filter(m => nnCurrent(m) && !have.has(m.id)).sort((p, q) => (p.date < q.date ? -1 : 1));
  for (const m of ms) if (!(await nnUpload(m))) return;
}
async function nnServerCheck() {
  if (!NF.server) return;
  try {
    SRV.status = await (await fetch('/api/status')).json(); SRV.err = false;
    if (!SRV.synced) {
      SRV.synced = true; nnSyncAll(new Set(SRV.status.ids));
      // The Mac is the real record. If this browser's habit stats are behind it (another browser or profile, cleared
      // storage), take the Mac's copy so the panel and the bots use all of your play.
      if ((SRV.status.habitsMatches || 0) > (TR.matches || 0)) {
        const h = await (await fetch('/api/habits')).json();
        if (h && h.st && (h.v === 1 || h.v === 2)) { delete h.samples; delete h.models; h.v = 2; h.st.bursts ||= [[], [], []]; h.st.gaps ||= [[], [], []];
          for (const k of Object.keys(TR)) delete TR[k]; Object.assign(TR, h); saveTrained(); trainedProfile = null; }
      }
    }
    const want = SRV.status.model && SRV.status.model.trained, have = NN.model && NN.model.j.meta && NN.model.j.meta.trained;
    if (want && want !== have && (!SRV.pending || SRV.pending.meta.trained !== want)) {
      const j = await (await fetch('/api/model')).json();
      const inMatch = (game.state === 'play' || game.state === 'paused') && !game.over;
      if (inMatch && NN.model) SRV.pending = j; else nnLoadModel(j);
    }
  } catch (e) { SRV.err = true; }
  if (typeof trainedUI === 'function') trainedUI();
}
function nnMatchStart() {
  if (SRV.pending) { try { nnLoadModel(SRV.pending); } catch (e) {} SRV.pending = null; }
  nnServerCheck();
}
if (NF.server) setInterval(() => { if (game.state === 'menu' || game.over || (SRV.status && SRV.status.training)) nnServerCheck(); }, 5000);

// Startup: production uses the built-in model; dev uses the saved model and recording counts (and asks the helper).
if (!DEV) { if (NF.model) try { nnLoadModel(NF.model, false); } catch (e) {} }
else nnDbGet('kv', 'model').then(j => { if (j) try { nnLoadModel(j, false); } catch (e) {} return nnDbGet('kv', 'meta'); })
  .then(m => { if (m) { NN.recFrames = m.frames; NN.recMatches = m.matches; } if (typeof trainedUI === 'function') trainedUI(); nnServerCheck(); });

// =====================================================================  Trained bots: habits and the settings panel
// A separate bot tier ("Trained"). While you play (not spectating), the game records you two ways:
//  - frames for the neural net (07n_neural.js): what you could see and what you did, 10 times a second. Train a
//    model from them on the Mac (`ml/train.py`) and load it in Settings; it drives Trained bots' movement, stance,
//    sprint and aiming-down-sights choices.
//  - habits (running statistics, here): reaction time, accuracy and headshot rate (bots are calibrated to match them
//    over matches), trigger bursts and pauses, jumps / slides / boosts per minute, grenades per minute, how full the
//    mag is when you reload, time on high ground, where on each map you spend time, when you leave a hill for the
//    next one. These are the "human limits" the net works inside, so it can't aim better or react faster than you.
// Nothing here touches Recruit..Master: every hook in the bot brain checks `this.lvl === 'trained'` first.
// Every input is something the bot could legitimately know, so the no-wall-hack test still applies.
const TR_KEY = 'neonfront.trained.v1';
const TR = loadTrained();
function freshTrained() {
  return { v: 2, matches: 0,
    st: { bursts: [[], [], []], gaps: [[], [], []], react: [], shots: 0, hits: 0, heads: 0, alive: 0, jumps: 0, slides: 0, boosts: 0, nades: 0, perchT: 0, reloadFrac: [], hpT: 0, hillT: 0, rotate: [], heat: {} },
    calib: { err: 1, head: 1 } };
}
// v1 also held the old softmax decision models and their samples; the habits carry over, the rest is dropped.
function loadTrained() {
  if (!DEV) { const j = NF.habits; if (j && j.st) { delete j.samples; delete j.models; j.st.bursts ||= [[], [], []]; j.st.gaps ||= [[], [], []]; return j; } return freshTrained(); }   // production: built in, fixed
  try { const j = JSON.parse(localStorage.getItem(TR_KEY)); if (j && (j.v === 1 || j.v === 2)) { delete j.samples; delete j.models; j.v = 2; j.st.bursts ||= [[], [], []]; j.st.gaps ||= [[], [], []]; return j; } } catch (e) {} return freshTrained(); }
function saveTrained() { if (!DEV) return; try { localStorage.setItem(TR_KEY, JSON.stringify(TR)); } catch (e) {} }
function resetTrained() { for (const k of Object.keys(TR)) delete TR[k]; Object.assign(TR, freshTrained()); saveTrained(); trainedProfile = null; NREC.match = NREC.pend = null; NN.model = null; NN.recFrames = NN.recMatches = 0; nnDbClear().then(trainedUI); trainedUI(); }

// ---------------------------------------------------------------- the recorder (watches you)
const REC = { on: false, vis: new Map(), seenT: new Map(), acquire: new Map(), lastFire: -9, lastHitT: -9, grounded: true, slide: false, boost: false, gren: 0, rot: null, ra: false };
function playerSees(e) {
  const eye = player.eyePos(V3()), to = V3(e.pos.x, e.pos.y + e.eye * 0.8, e.pos.z).sub(eye), d = to.length();
  if (d > 80) return false;
  const look = player.aimDir(V3()); if (look.dot(to.clone().divideScalar(d)) < Math.cos(THREE.MathUtils.degToRad(52))) return false;
  return lineClear(eye, V3(e.pos.x, e.pos.y + e.eye - 0.1, e.pos.z)) || lineClear(eye, V3(e.pos.x, e.pos.y + 1, e.pos.z));
}
function recordTick(dt) {
  if (!DEV) { REC.on = false; return; }   // production: nothing is recorded
  const T = gameTime, p = player, on = settings.learn !== false && game.state === 'play' && game.live && !game.over && !game.spectate && !p.dead;
  REC.on = on; if (!on) { REC.vis.clear(); return; }
  nnRecordTick(p);
  const S = TR.st; S.alive += dt; REC.matchAlive = (REC.matchAlive || 0) + dt;
  // Where you spend time on this map, and on high ground.
  const [cx, cy] = MAP.cellOf(p.pos), H = (S.heat[MAP_ID] ||= new Array(MAP.w * MAP.h).fill(0)); H[cy * MAP.w + cx] += dt;
  if (p.pos.y > 1.5) S.perchT += dt;
  // Movement tech.
  if (REC.grounded && !p.onGround && p.vel.y > 3.5) S.jumps++;
  REC.grounded = p.onGround;
  if (p.slide && !REC.slide) S.slides++; REC.slide = !!p.slide;
  if (p.boostUsed && !REC.boost) S.boosts++; REC.boost = !!p.boostUsed;
  if (p.grenades < REC.gren) S.nades++; REC.gren = p.grenades;
  // Reloads during a lull: how full the mag still was.
  if (p.reloading && !REC.ra && REC.vis.size === 0) S.reloadFrac.push(clamp(p.mag.mag / p.weapon.mag, 0, 1)), S.reloadFrac.length > 200 && S.reloadFrac.shift();
  REC.ra = p.reloading;
  // Hardpoint: time on the hill, and when you leave it for the next one.
  if (isHP() && activeHill()) {
    S.hpT += dt; if (inHill(p, activeHill())) S.hillT += dt;
    const nx = nextHill();
    if (nx && !REC.rot) REC.rot = { idx: HP.idx, d0: Math.hypot(p.pos.x - nx.center.x, p.pos.z - nx.center.z), done: false };
    if (REC.rot && !REC.rot.done && REC.rot.idx === HP.idx && nx) {
      const d = Math.hypot(p.pos.x - nx.center.x, p.pos.z - nx.center.z);
      if (!inHill(p, activeHill()) && d < REC.rot.d0 - 3) { S.rotate.push(HP.left); REC.rot.done = true; }
    }
    if (REC.rot && REC.rot.idx !== HP.idx) { if (!REC.rot.done) S.rotate.push(0); REC.rot = null; }
    if (S.rotate.length > 100) S.rotate.shift();
  }
  // Who can you see right now.
  const vis = new Map();
  for (const e of ENTITIES) if (e.team !== p.team && !e.dead && !e.inactive && playerSees(e)) vis.set(e, true);
  for (const e of vis.keys()) { if (!REC.vis.has(e) && T - (REC.seenT.get(e) ?? -9) > 1.5) REC.acquire.set(e, T); REC.seenT.set(e, T); }
  // Shots: reaction (first shot after an enemy appears), accuracy.
  if (p.lastFire > REC.lastFire) {
    REC.lastFire = p.lastFire; S.shots++;
    if (!REC.burst) {
      let bd = 99; for (const e of vis.keys()) bd = Math.min(bd, e.pos.distanceTo(p.pos));
      if (bd < 99) {
        const b = bd < 15 ? 0 : bd < 30 ? 1 : 2, P = REC.prevBurst;
        if (P && P.b === b && T - P.last < 2 && !P.kill) pushCap(S.gaps[b], T - P.last, 300);   // a pause, not a new fight
        REC.burst = { b, n: 0, kill: false, last: T, auto: p.weapon.auto };
      }
    }
    if (REC.burst) { REC.burst.n++; REC.burst.last = T; }
    let near = null, nd = 1e9; for (const e of vis.keys()) { const d = e.pos.distanceTo(p.pos); if (d < nd) { nd = d; near = e; } }
    if (near) {
      const a = REC.acquire.get(near);
      if (a !== undefined && T - a < 1.5) { S.react.push(T - a); if (S.react.length > 300) S.react.shift(); REC.acquire.delete(near); }
    }
  }
  if (p.hitT > REC.lastHitT) { REC.lastHitT = p.hitT; S.hits++; if (p.hitHead) S.heads++; if (p.hitKill && REC.burst) REC.burst.kill = true; }
  // Trigger habits: how many shots you fire per trigger pull at each range, whether you hold it until the kill,
  // and how long you pause between bursts. A burst ends when the gap between shots is clearly longer than the gun's rate.
  const B = REC.burst, gapMax = p.weapon.interval * 1.8 + 0.03;
  if (B && (T - B.last > gapMax || p.dead)) { closeBurst(B); REC.prevBurst = B; REC.burst = null; }
  REC.vis = vis;
}

function pushCap(a, v, cap) { a.push(v); if (a.length > cap) a.shift(); }
function closeBurst(B) { if (B.auto && B.n > 0) pushCap(TR.st.bursts[B.b], [B.n, B.kill ? 1 : 0], 300); }
// Trained bots: a burst the way you'd fire it at this range: [shots, hold until the kill?] (null = not enough data yet).
function trainedBurst(d) { const a = TR.st.bursts[d < 15 ? 0 : d < 30 ? 1 : 2]; return a && a.length >= 8 ? a[randInt(0, a.length - 1)] : null; }
function trainedPause(d) { const a = TR.st.gaps[d < 15 ? 0 : d < 30 ? 1 : 2]; return a && a.length >= 5 ? a[randInt(0, a.length - 1)] : null; }

// ---------------------------------------------------------------- after each match
// After a match: save the recording, nudge the aim calibration so Trained bots' accuracy and headshot rate track yours.
function trainedMatchEnd() {
  if (!DEV) { for (const b of ENTITIES) b.statShots = b.statHits = b.statHeads = 0; return; }
  const S = TR.st;
  if (REC.matchAlive > 20) TR.matches++; REC.matchAlive = 0;
  const bots = ENTITIES.filter(e => !e.isPlayer && e.lvl === 'trained' && (e.statShots || 0) > 30);
  if (bots.length && S.shots > 60) {
    const bShots = bots.reduce((a, b) => a + b.statShots, 0), bHits = bots.reduce((a, b) => a + (b.statHits || 0), 0), bHeads = bots.reduce((a, b) => a + (b.statHeads || 0), 0);
    const youAcc = S.hits / S.shots, botAcc = bHits / bShots;
    if (botAcc > 0 && youAcc > 0) TR.calib.err = clamp(TR.calib.err * Math.pow(botAcc / youAcc, 0.6), 0.35, 3);
    const youHS = S.heads / Math.max(1, S.hits), botHS = bHeads / Math.max(1, bHits);
    if (botHS > 0 && youHS > 0) TR.calib.head = clamp(TR.calib.head * Math.pow(youHS / botHS, 0.6), 0.3, 3);
  }
  for (const b of ENTITIES) b.statShots = b.statHits = b.statHeads = 0;
  nnFlush(); saveTrained(); trainedProfile = null; trainedUI();
}

// ---------------------------------------------------------------- the Trained skill profile
let trainedProfile = null;
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function trainedSkill() {
  if (trainedProfile) return trainedProfile;
  const V = DIFFICULTY.veteran, S = TR.st, mins = S.alive / 60;
  const D = JSON.parse(JSON.stringify({ ...V, ads: V.ads, hp: V.hp }));   // start from Veteran; your data overrides it
  const r = S.react.length >= 8 ? clamp(median(S.react), 0.09, 0.7) : null;
  if (r) D.react = [r * 0.85, r * 1.15];
  D.err = V.err * TR.calib.err;
  D.head = clamp(V.head * TR.calib.head, 0.05, 0.8);
  if (mins > 2) {
    D.bhop = clamp(S.jumps / mins / 90, 0, 0.95); D.slide = clamp(S.slides / mins / 45, 0, 0.95); D.dbl = clamp(S.boosts / mins / 40, 0, 0.9);
    D.nade = clamp(S.nades / mins / 1.2, 0.03, 0.8); D.perch = clamp(S.perchT / Math.max(1, S.alive) * 2, 0, 0.8);
  }
  D.reloadAt = S.reloadFrac.length >= 5 ? clamp(median(S.reloadFrac), 0.1, 0.95) : 0.5;
  D.rotateAt = S.rotate.length >= 3 ? median(S.rotate) : null;
  D.hillShare = S.hpT > 60 ? S.hillT / S.hpT : null;
  return (trainedProfile = D);
}
// How much time you spend at a spot on this map, 0..1 (for picking positions).
function trainedHeat(p) {
  const H = TR.st.heat[MAP_ID]; if (!H) return 0;
  if (!H.max) Object.defineProperty(H, 'max', { value: Math.max(...H), writable: true });
  const [x, y] = MAP.cellOf(p); let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += H[(y + dy) * MAP.w + (x + dx)] || 0;
  return H.max > 0 ? clamp(s / (H.max * 3), 0, 1) : 0;
}

// ---------------------------------------------------------------- settings panel
function trigLine() {
  const names = ['close', 'mid', 'long'], parts = [];
  TR.st.bursts.forEach((a, i) => { if (a.length >= 3) { const hold = a.filter(x => x[1]).length / a.length, med = median(a.map(x => x[0])); parts.push(`${names[i]} ~${med} shots${hold >= 0.05 ? `, holds to the kill ${Math.round(hold * 100)}%` : ''}`); } });
  return `<div><b>Trigger</b> ${parts.length ? parts.join(' · ') : 'still collecting'}</div>`;
}
function trainedUI() {
  const el = $('trainedinfo'); if (!el) return;
  const S = TR.st, mins = S.alive / 60, M = NN.model, recMin = NN.recFrames / NN_HZ / 60;
  let net;
  if (M) {
    const meta = M.j.meta || {}, v = meta.val || {}, pct = x => Math.round(x * 100) + '%';
    const heads = [['move', 'movement'], ['stance', 'stance'], ['sprint', 'sprint'], ['ads', 'aim down sights']].filter(([k]) => v[k]).map(([k, n]) => `${n} ${pct(v[k].acc)} (guessing ${pct(v[k].base)})`);
    net = `<div><b>Neural model</b> trained ${meta.trained ? meta.trained.slice(0, 10) : '?'} on ${Math.round((meta.frames || 0) / NN_HZ / 60)} min from ${meta.matches || '?'} matches${heads.length ? ` · predicts you on held-out matches: ${heads.join(', ')}` : ''}</div>`;
  } else net = `<div><b>Neural model</b> none yet: Trained bots use your habits and the standard brain. ${NF.server ? 'The helper trains one once you have played enough.' : 'Export, run <code>ml/train.py</code> on the Mac, then Load model (or play through <code>ml/serve.py</code>).'}</div>`;
  if (NF.server) {
    const s = SRV.status;
    net += SRV.err || !s ? `<div><b>Mac helper</b> not reachable: matches are kept in this browser; restart <code>ml/serve.py</code>.</div>`
      : `<div><b>Mac helper</b> ${s.matches} matches (${Math.round(s.minutes)} min) on the Mac · ${s.training ? 'training now…' : s.newMinutes >= s.threshold ? 'training soon' : `next training after ${Math.ceil(s.threshold - s.newMinutes)} more min of play`}${s.last ? ` · last run: ${hud.esc(s.last)}` : ''}${SRV.pending ? ' · new model ready for the next match' : ''}</div>`;
  }
  const r = median(S.react), mac = NF.server && SRV.status && !SRV.err;   // with the helper, the Mac's recordings are the real count
  el.innerHTML = `<div class="trh">${TR.matches} match${TR.matches === 1 ? '' : 'es'} learned · ${Math.round(mins)} min of your play · ${Math.round(mac ? SRV.status.minutes : recMin)} min recorded for the net (${mac ? SRV.status.matches : NN.recMatches} matches)</div>`
    + net + trigLine()
    + `<div><b>You</b> react ${r ? Math.round(r * 1000) + ' ms' : '–'} · accuracy ${S.shots ? Math.round(S.hits / S.shots * 100) + '%' : '–'} · headshots ${S.hits ? Math.round(S.heads / S.hits * 100) + '%' : '–'}${mins > 1 ? ` · ${Math.round(S.jumps / mins)} jumps, ${Math.round(S.slides / mins)} slides /min` : ''}</div>`;
}
$('trreset').addEventListener('click', () => { if (confirm('Erase everything the Trained bots have learned from you (habits, recordings and the loaded model)?')) resetTrained(); });
// Export: inside Claude the page saves through the artifact's downloads; the copy on your Mac uses a normal download.
let trDownloads = null;
try { window.claude?.use?.('downloads').then(d => { trDownloads = d; }).catch(() => {}); } catch (e) {}
$('trexport').addEventListener('click', async () => {
  const data = await nnExportJSON(TR), filename = 'neonfront-training.json';
  if (trDownloads) { try { await trDownloads.save({ filename, data }); } catch (e) {} return; }
  if (window.claude) return;   // running inside Claude without downloads: nothing to do
  const blob = new Blob([data], { type: 'application/json' }), el = document.createElement('a');
  el.href = URL.createObjectURL(blob); el.download = filename; el.click(); setTimeout(() => URL.revokeObjectURL(el.href), 2000);
});
// Load a model written by ml/train.py.
$('trload').addEventListener('click', () => $('trfile').click());
$('trfile').addEventListener('change', async ev => {
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  try { nnLoadModel(JSON.parse(await f.text())); trainedUI(); } catch (e) { const el = $('trainedinfo'); if (el) el.insertAdjacentHTML('afterbegin', `<div style="color:var(--red)">Couldn't load that file: ${hud.esc(e.message)}</div>`); }
});
addEventListener('pagehide', () => { if (REC.on) nnFlush(); saveTrained(); });   // quitting or closing keeps that match's habit stats too
if (!DEV) for (const el of document.querySelectorAll('.devonly')) el.classList.add('hidden');   // production: no training controls
trainedUI();

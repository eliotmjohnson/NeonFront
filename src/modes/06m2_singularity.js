// =====================================================================  game mode: Singularity
// Kills spill processing power, and power changes you. Rules as Eliot set them (2026-12-28):
//  - everyone starts with 100. A kill spills 100 new power plus half of what the victim held, as shards on the floor; the victim keeps the rest, never under 100
//  - anyone picks shards up by walking over them; they fade after 20 s. Fall into the void and yours lie where you last stood
//  - 300: faster reloads · 500: healing starts sooner · 800, Sentient: you sense enemies within 15 m, but everyone sees where you are. Each step also makes you faster
//  - a team's score is what its players hold right now, so it can fall. 10 minutes; in the last two a kill makes twice the new power (only that: doubling the victim's half too made power grow without end, 45,000 for one player)
const SG = { start: 100, kill: 100, share: 0.5, fade: 20, reach: 1.3, late: 120, twice: 2, ping: 1.5, sense: 15, worth: 9 };   // worth: how much there must be, and how close, before a bot goes for it
const SG_STEP = [
  { at: 0, pace: 1, quick: 1, heal: 4, lamp: 1, name: '' },
  { at: 300, pace: 1.04, quick: 0.8, heal: 4, lamp: 1.35, name: 'FASTER RELOADS' },
  { at: 500, pace: 1.08, quick: 0.8, heal: 2.5, lamp: 1.75, name: 'FASTER HEALING' },
  { at: 800, pace: 1.12, quick: 0.8, heal: 2.5, lamp: 2.4, name: 'SENTIENT' },
];
const SENT = SG_STEP.length - 1, SG_MAX = 160;
const SI = { S: [], piles: [], root: new THREE.Group(), sense: 0, seen: new Map(), late: false, jobs: [null, null], said: -100, lit: false };
SI.root.visible = false; scene.add(SI.root);

// ---------------------------------------------------------------- power and what it does to you
const pwOf = e => game.roster[e.rosterIndex]?.pw ?? SG.start, stepOf = pw => { let k = 0; while (k < SENT && pw >= SG_STEP[k + 1].at) k++; return k; };
function setPower(r, v, quiet) {
  const was = r.step || 0, k = stepOf(v), q = SG_STEP[k], e = r.ent; r.pw = Math.max(SG.start, Math.round(v)); r.step = k; e.pace = q.pace; e.quick = q.quick; e.healAfter = q.heal;
  if (quiet || k <= was) return;
  const me = game.spectate ? specTarget() === e : !!r.player, v0 = viewTeam(), snd = k === SENT ? 'sentient' : 'evolve'; e.noise(1); me ? play2D(snd) : playAt(snd, e.pos, 1, 1, k === SENT ? 60 : 30, { threat: r.team !== v0 });
  if (me) game.say(k === SENT ? 'SENTIENT · EVERYONE SEES YOU' : 'EVOLVED · ' + q.name, k === SENT ? '#ffbe3d' : DOM_COL.ours);
  else if (k === SENT && gameTime - SI.said > 6) { SI.said = gameTime; game.say(`${r.name} IS SENTIENT`, r.team === v0 ? DOM_COL.ours : DOM_COL.foe, r.team !== v0); }
  if (k === SENT) { r.sent = (r.sent || 0) + 1; r.sentT = gameTime; }
}
function resetSing() {
  SI.S.length = SI.piles.length = 0; SI.seen.clear(); SI.sense = 0; SI.late = false; SI.jobs = [null, null]; SI.said = -100;
  for (const r of game.roster) { r.step = r.sent = r.got = 0; r.gotT = -9; r.gotN = 0; r.ent.near = null; r.ent.sg = null; r.ent.solid = null; setPower(r, SG.start, true); }
}

// ---------------------------------------------------------------- shards
// Where a body leaves them: the floor under it, or where it last stood (over a drop, up on a crate).
function spillAt(e) { const c = MAP.cellOf(e.pos), s = e.solid || e.pos; if (!MAP.floorUnder(e.pos.x, e.pos.z) || !MAP.walkable(...c) || e.pos.y < MAP.floorAt(e.pos.x, e.pos.z) - 0.5) return s.clone(); return V3(e.pos.x, Math.hypot(s.x - e.pos.x, s.z - e.pos.z) < 1 ? s.y : MAP.floorAt(e.pos.x, e.pos.z), e.pos.z); }
function spill(e, value, killer) {
  const at = spillAt(e), n = clamp(Math.round(value / 30), 4, 14), up = !MAP.walkable(...MAP.cellOf(at)), P = { at, t: gameTime, left: n, seen: new Set(killer ? [killer] : []) }; let rest = Math.round(value);
  for (let i = 0; i < n; i++) {
    let p = null; for (let k = 0; k < 6 && !p; k++) { const a = (i + Math.random() * 0.7) / n * 6.283, d = (up ? 0.25 : 0.35) + Math.random() * (up ? 0.2 : 1.05), x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d; if (up) p = V3(x, at.y, z); else if (MAP.floorUnder(x, z) && MAP.walkable(...MAP.cellOf(V3(x, 0, z))) && Math.abs(MAP.floorAt(x, z) - at.y) < 0.8) p = V3(x, MAP.floorAt(x, z), z); }
    const v = Math.round(rest / (n - i)); rest -= v; if (SI.S.length >= SG_MAX) { const o = SI.S.shift(); o.P.left--; } SI.S.push({ p: p || at.clone(), v, t: gameTime, P, from: e.pos.y > at.y - 1 ? V3(e.pos.x, e.pos.y + 1, e.pos.z) : at, a: Math.random() * 6.28 });
  }
  SI.piles.push(P);
}
function singDown({ V, valid, killer }) {   // someone died, however it happened
  const had = V.pw ?? SG.start, fresh = valid ? SG.kill * (SI.late ? SG.twice : 1) : 0; if (game.over) return; V.had = had; setPower(V, had * (1 - SG.share), true); spill(V.ent, fresh + (valid ? had * SG.share : had - V.pw), valid ? killer : null);   // by their own hand only what they really lose, or jumping off would make power out of nothing
}
const singTotals = () => { const t = [0, 0]; for (const r of game.roster) if (!r.inactive) t[r.team] += r.pw; return t; };
function singTick(dt) {
  const T = gameTime;
  if (!SI.late && game.timeLeft() <= SG.late) { SI.late = true; game.say('SINGULARITY · DOUBLE POWER', '#ffbe3d'); }
  for (const r of game.roster) {
    const e = r.ent; if (r.inactive || e.dead) continue;
    if (e.onGround && e.pos.y > -1.5 && MAP.floorUnder(e.pos.x, e.pos.z)) (e.solid ||= V3()).copy(e.pos);
    let got = 0; for (let i = SI.S.length - 1; i >= 0; i--) { const s = SI.S[i], dx = s.p.x - e.pos.x, dz = s.p.z - e.pos.z; if (T - s.t < 0.35 || dx * dx + dz * dz > SG.reach * SG.reach || Math.abs(s.p.y - e.pos.y) > 1.7) continue; got += s.v; s.P.left--; SI.S.splice(i, 1); }
    if (got) { r.gotN = (T - r.gotT < 1.2 ? r.gotN : 0) + got; r.gotT = T; r.got += got; r.s += Math.round(got / 2); if (e === viewEnt()) play2D('shard', 1, 0.95 + Math.min(r.gotN, 400) / 1000); setPower(r, r.pw + got); }
    if (r.step === SENT && T >= (r.trail || 0) && Math.hypot(e.vel.x, e.vel.z) > 2 && !(game.spectate ? specVMOn() && specTarget() === e : r.player)) { r.trail = T + 0.14; burst(V3(e.pos.x, e.pos.y + 0.9, e.pos.z), TEAM_COLOR[e.team], 2, 0.9, 0.55); }
  }
  for (let i = SI.S.length - 1; i >= 0; i--) if (T - SI.S[i].t > SG.fade) { SI.S[i].P.left--; SI.S.splice(i, 1); } SI.piles = SI.piles.filter(p => p.left > 0);
  // A Sentient's place, for the whole other team; and what it senses round it, for itself alone.
  for (const r of game.roster) if (r.step === SENT && !r.inactive && !r.ent.dead && T - (SI.seen.get(r.ent)?.t ?? -9) >= SG.ping) { const e = r.ent; noteEnemy(1 - r.team, e); SI.seen.set(e, { p: e.pos.clone(), t: T }); game.pings.push({ x: e.pos.x, z: e.pos.z, t: T, life: 1.4, for: 1 - r.team }); }
  if (T >= SI.sense) { SI.sense = T + 1; for (const r of game.roster) { const e = r.ent; if (r.inactive || e.dead || r.step !== SENT) { if (e.near) e.near = null; continue; } e.near ||= new Map(); for (const o of ENTITIES) if (!o.dead && !o.inactive && o.team !== e.team && o.pos.distanceTo(e.pos) < SG.sense) { e.near.set(o, { p: o.pos.clone(), t: T }); game.pings.push({ x: o.pos.x, z: o.pos.z, t: T, life: 1, for: r.team, only: e }); } } }
  game.scores = singTotals();
}

// ---------------------------------------------------------------- looks: splinters of light a hand's breadth over the floor, never higher than a shin
function shardShape() {
  const g = new THREE.OctahedronGeometry(1, 0), n = g.attributes.position.count, c = new Float32Array(n * 3); g.scale(0.055, 0.125, 0.035); for (let i = 0; i < n; i++) { const k = [1, 0.55, 0.8, 0.42, 0.9, 0.5, 0.7, 0.38][Math.floor(i / 3) % 8]; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const SHARD = (() => {
  const body = new THREE.InstancedMesh(shardShape(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), SG_MAX), spot = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, opacity: 0.4, blending: THREE.AdditiveBlending, fog: false }), SG_MAX);
  for (const m of [body, spot]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); SI.root.add(m); } spot.renderOrder = 2; return { body, spot, o: new THREE.Object3D() };
})();
function singVisuals(T) {
  const on = modeOn('sing'); SI.root.visible = on;
  if (on !== SI.lit) { SI.lit = on; ownLamps(on ? e => { const k = game.roster[e.rosterIndex]?.step || 0; return SG_STEP[k].lamp * (k === SENT ? 1 + 0.22 * Math.sin(gameTime * 3.4) : 1); } : null); if (!on) setLamp(ARMOR_FP, 1.6); }
  if (!on) return; const { body, spot, o } = SHARD, me = game.roster[viewEnt()?.rosterIndex]; setLamp(ARMOR_FP, 1.6 * SG_STEP[me?.step || 0].lamp);
  if (BRIGHTMAP.on) body.material.color.setRGB(0.95, 0.36, 0.01); else body.material.color.setRGB(3.2, 1.75, 0.35); spot.visible = !BRIGHTMAP.on; spot.material.color.setRGB(1, 0.55, 0.12);
  body.count = spot.count = SI.S.length;
  SI.S.forEach((s, i) => {
    const age = T - s.t, k = clamp(age / 0.45, 0, 1), e = 1 - (1 - k) ** 2, left = SG.fade - age, big = (0.35 + 0.65 * e) * clamp(left / 0.6, 0, 1) * (left < 4 ? 0.75 + 0.25 * Math.sin(T * 9 + s.a) : 1) * (0.85 + s.v / 160);
    o.position.set(lerp(s.from.x, s.p.x, e), lerp(s.from.y, s.p.y + 0.2 + Math.sin(T * 1.9 + s.a) * 0.03, e) + Math.sin(k * Math.PI) * 0.35, lerp(s.from.z, s.p.z, e)); o.rotation.set(0.25, T * 1.3 + s.a, 0.18); o.scale.setScalar(Math.min(big, 1.5)); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
    o.position.set(s.p.x, s.p.y + 0.03, s.p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(Math.max(0.001, big * e)); o.updateMatrix(); spot.setMatrixAt(i, o.matrix);
  });
  body.instanceMatrix.needsUpdate = spot.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- bots: fetch shards when it's safe, hunt a Sentient enemy together, keep one or two people with a Sentient teammate (you too)
// What they know: shards they see (or made), the Sentients' places from the same 1.5 s refresh as you (when they look at the map), their teammates.
function singJobs(t) {
  const T = gameTime, J = SI.jobs[t]; if (J && T < J.next) return J;
  const L = game.roster.filter(r => r.team === t && !r.player && !r.inactive && !r.ent.dead).map(r => r.ent), left = new Set(L), N = { next: T + 1.5, guard: new Map(), hunt: new Map() }, D = (b, p) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z);
  const give = (n, M, x, ok, score) => { for (const b of [...left].filter(ok).sort((a, c) => score(c) - score(a)).slice(0, n)) { left.delete(b); M.set(b, x); } };
  const mine = game.roster.filter(r => r.team === t && !r.inactive && !r.ent.dead && r.step === SENT).sort((a, b) => b.pw - a.pw), foes = game.roster.filter(r => r.team !== t && !r.inactive && !r.ent.dead && r.step === SENT && SI.seen.has(r.ent)).sort((a, b) => b.pw - a.pw);
  mine.slice(0, 2).forEach((r, i) => give(i ? 1 : 2, N.guard, r.ent, b => b !== r.ent && b.ab.sense > 0.25 && game.roster[b.rosterIndex].step < SENT, b => -D(b, r.ent.pos) + (J?.guard.get(b) === r.ent ? 14 : 0) + (b.style === PLAYSTYLES.support ? 14 : 0) - (b.weapons[0].cat === 'sniper' ? 12 : 0)));
  foes.slice(0, 2).forEach((r, i) => { const p = SI.seen.get(r.ent).p; give(i ? 1 : 3, N.hunt, r.ent, b => D(b, p) < 45 && b.ab.sense > 0.2 && aggroNow(b) > 0.25, b => -D(b, p) + (J?.hunt.get(b) === r.ent ? 10 : 0)); });
  return SI.jobs[t] = N;
}
function pickPile(bot, T) {
  const A = bot.ab, dumb = 1 - clamp(A.sense, 0, 1), [bx, by] = MAP.cellOf(bot.pos), foes = bot.myKnown(3); let best = null, bs = 0;
  for (const P of SI.piles) {
    const dx = P.at.x - bot.pos.x, dz = P.at.z - bot.pos.z, d = Math.hypot(dx, dz), [px, py] = MAP.cellOf(P.at); if (d > (P.seen.has(bot) ? 22 : 17) || T - P.t < 0.4 + dumb || !MAP.walkable(px, py) || bot.sg.skip.has(P)) continue;
    if (!P.seen.has(bot)) { if (!gridLOS(bx, by, px, py) || Math.abs(wrapAngle(Math.atan2(-dx, -dz) - bot.yaw)) > 0.95) continue; P.seen.add(bot); }
    if (bot.mates().some(m => m.sg?.P === P && Math.hypot(m.pos.x - P.at.x, m.pos.z - P.at.z) < d - 1)) continue;
    let s = P.left * 30 / (7 + d); if (SG.fade - (T - P.t) < d / 5) continue;
    const seen = foes.filter(k => Math.hypot(k.p.x - P.at.x, k.p.z - P.at.z) < 24 && gridLOS(...MAP.cellOf(k.p), px, py)).length; s *= 1 - Math.min(0.95, seen * 0.6) * (1 - dumb) * (1.2 - aggroNow(bot) * 0.5); if (bot.health < 55 && d > 5) s *= lerp(1, 0.3, A.sense);   // beginners run for it in the open
    if (s > bs) { bs = s; best = P; }
  }
  return bs > SG.worth ? best : null;
}
function singErrand(bot, T) {
  if (!game.live || game.over) return null; const S = bot.sg ||= { next: 0, P: null, t: 0, skip: new WeakSet() };
  if (T >= S.next) {
    S.next = T + rand(0.3, 0.5); const J = singJobs(bot.team), was = S.P; S.P = bot.perch || bot.reloading && bot.ab.sense > 0.6 && bot.myKnown(2).length ? null : pickPile(bot, T); if (S.P && S.P !== was) S.t = T;
    if (S.P && T - S.t > 8) { S.skip.add(S.P); S.P = null; }   // can't get there
    const m = J.guard.get(bot), e = J.hunt.get(bot);
    if (m && !m.dead && (bot.plan?.kind !== 'support' || bot.plan.mate !== m)) { bot.plan = { kind: 'support', made: T, why: 'sentient', mate: m, text: `cover ${game.roster[m.rosterIndex].player ? 'you' : m.name}, Sentient` }; bot.hpAnchor = false; bot.perch = null; bot.nextRepath = 0; botAct('plan', 'cover-sentient'); }
    const k = e && !e.dead && bot.aware?.get(e); if (k && T - k.t < 3.5 && !bot.search && !m) { if (!bot.respondTo) botAct('plan', 'hunt-sentient'); bot.lastKnown.copy(k.p); bot.lastKnownT = Math.max(bot.lastKnownT, k.t); bot.respondTo = k.p.clone(); }
  }
  if (!S.P || S.P.left <= 0) { if (S.P) { S.P = null; bot.nextRepath = 0; } return null; }
  let g = null, bd = 1e9; for (const s of SI.S) if (s.P === S.P) { const d = Math.hypot(s.p.x - bot.pos.x, s.p.z - bot.pos.z); if (d < bd) { bd = d; g = s.p; } } return g && { goal: g, text: 'fetching power' };
}

addMode('sing', {
  hasBox: true, icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M5.300 5.300l2.800 2.800M15.900 15.900l2.800 2.800M18.700 5.300l-2.800 2.800M8.100 15.900l-2.800 2.800"/>',
  name: 'SINGULARITY', title: 'Singularity', goal: 'Gather power. The team holding the most wins.',
  how: ['Kills spill power. Walk over the shards to take it.', 'Power makes you faster. At 800 you turn Sentient, and everyone sees you.', 'Most power held after 10 minutes wins. The last 2 minutes spill double.'],
  cols: [['Power', r => String(r.pw ?? SG.start)]], target: () => 'most power after 10 minutes',
  reset: resetSing, tick: singTick, visuals: singVisuals, down: singDown, errand: singErrand,
  kill({ K, V, T }) { if ((V.had ?? 0) < SG_STEP[SENT].at) return; K.s += 100; if (K.player) game.objKill = { t: T, label: 'SENTIENT DOWN' }; },
  // Someone with a lot to lose plays more carefully, above all when ahead late. Beginners forget what they carry.
  nerve(bot) { const r = game.roster[bot.rosterIndex], [a, b] = [game.scores[bot.team], game.scores[1 - bot.team]]; return -(r.step || 0) * 0.07 * clamp(bot.ab.sense * 1.4 - 0.25, 0, 1) * (a > b && game.timeLeft() < 150 ? 2 : 1); },
  stripKey: p => { const r = game.roster[p.rosterIndex] || {}; return [r.pw, gameTime - (r.gotT ?? -9) < 1.2 ? r.gotN : 0, SI.late].join(); },
  strip(g, w, p) {   // your power on the way to the next step
    const r = game.roster[p.rosterIndex]; if (!r) return; const pw = r.pw ?? SG.start, k = r.step || 0, nx = SG_STEP[k + 1], top = SG_STEP[SENT].at, W = 200, x0 = w / 2 - W / 2, X = v => x0 + W * clamp(v / top, 0, 1), col = k === SENT ? '#ffbe3d' : DOM_COL.ours, got = gameTime - (r.gotT ?? -9) < 1.2 ? r.gotN : 0;
    g.fillStyle = 'rgba(6,8,20,.6)'; g.fillRect(x0 - 10, 4, W + 20, 60); g.textAlign = 'left'; g.fillStyle = col; g.font = '800 19px "Chakra Petch",sans-serif'; g.fillText(String(pw), x0, 24); const nw = g.measureText(String(pw)).width;
    if (got) { g.fillStyle = '#ffbe3d'; g.font = '700 13px "Chakra Petch",sans-serif'; g.fillText('+' + got, x0 + nw + 7, 23); }
    g.textAlign = 'right'; g.font = '700 12px "Chakra Petch",sans-serif'; g.fillStyle = SI.late ? '#ffbe3d' : '#c9d2ea'; g.fillText(SI.late ? 'Double power' : k === SENT ? 'Sentient' : `Next at ${nx.at}`, x0 + W, 23);
    g.fillStyle = '#ffffff2b'; g.fillRect(x0, 31, W, 5); g.fillStyle = col; g.fillRect(x0, 31, X(pw) - x0, 5); for (const q of SG_STEP.slice(1)) { g.fillStyle = pw >= q.at ? '#0b0f22' : '#ffffffb0'; g.fillRect(X(q.at) - 2, 29, 2, 9); }
    g.textAlign = 'center'; g.font = '600 12px "Chakra Petch",sans-serif'; g.fillStyle = '#c9d2ea'; g.fillText(k === SENT ? 'You sense enemies nearby' : { 1: 'Faster reloads', 2: 'Faster healing', 3: 'Sentient' }[k + 1], w / 2, 55);
  },
  markers(p) {
    const out = [], T = gameTime, v = viewTeam(); for (const r of game.roster) { const e = r.ent; if (r.inactive || e.dead || e === p || r.step !== SENT) continue; if (r.team === v) out.push({ at: e.pos, h: e.pos.y - MAP.floorAt(e.pos.x, e.pos.z) + 2.7, shape: 'circle', text: '', col: DOM_COL.ours, fill: 0, word: 'COVER' }); else { const k = SI.seen.get(e); if (k && T - k.t < 2) out.push({ at: k.p, h: k.p.y - MAP.floorAt(k.p.x, k.p.z) + 2.5, shape: 'triangle', text: '', col: DOM_COL.foe, fill: 0, word: 'SENTIENT' }); } }
    return out;
  },
  minimap(g) { g.fillStyle = '#ffbe3d'; for (const P of SI.piles) { g.beginPath(); g.arc(P.at.x, P.at.z, 0.75, 0, 7); g.fill(); } },
});

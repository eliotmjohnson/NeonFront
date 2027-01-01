// =====================================================================  game mode: Singularity
// Kills spill processing power, and power changes you. Rules as Eliot set them (2026-12-28):
//  - everyone starts with 100. A kill spills 100 new power plus half of what the victim held, as one shard on the floor (the bigger and more golden, the more it holds; Eliot, 2026-12-29); the victim keeps a quarter, never under 100; the last quarter burns up,
//    or power would only ever grow and half the lobby end up Sentient
//  - anyone picks it up by walking over it; it fades after 20 s. Fall into the void and yours lie where you last stood
//  - 300: faster reloads · 600: healing starts sooner · 1,000, Sentient (was 800, too easy): your own map reaches a little further (42 m instead of 32) and shows the enemies on it live, with the way they face, like Call of Duty's advanced UAV: for you alone, and nobody beyond its edge (Eliot, 2027-01-01). But everyone sees where you are. Each step also makes you faster
//  - a team's score is what its players hold right now, so it can fall. 10 minutes; in the last two a kill makes twice the new power (only that: doubling the victim's half too made power grow without end, 45,000 for one player)
const SG = { start: 100, kill: 100, share: 0.5, burn: 0.25, fade: 20, reach: 1.3, late: 120, twice: 2, ping: 1.5, sight: 42, worth: 3.5 };   // worth: how much there must be, and how close, before a bot goes for it
const SG_STEP = [
  { at: 0, pace: 1, quick: 1, heal: 4, lamp: 1, gold: 0, name: '' },
  { at: 300, pace: 1.04, quick: 0.8, heal: 4, lamp: 1.3, gold: 0.3, name: 'FASTER RELOADS' },
  { at: 600, pace: 1.08, quick: 0.8, heal: 2.5, lamp: 1.6, gold: 0.85, name: 'FASTER HEALING' },
  { at: 1000, pace: 1.12, quick: 0.8, heal: 2.5, lamp: 2.2, gold: 2.6, name: 'SENTIENT' },
];
const SENT = SG_STEP.length - 1, SG_MAX = 48;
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
  const at = spillAt(e), v = Math.round(value); if (v <= 0) return; const P = { at, v, t: gameTime, left: 1, seen: new Set(killer ? [killer] : []) };
  if (SI.S.length >= SG_MAX) SI.S.shift().P.left = 0; SI.S.push({ p: at, v, t: gameTime, P, from: e.pos.y > at.y - 1 ? V3(e.pos.x, e.pos.y + 1, e.pos.z) : at, a: Math.random() * 6.28 });
  SI.piles.push(P);
}
function singDown({ V, valid, killer }) {   // someone died, however it happened
  const had = V.pw ?? SG.start, fresh = valid ? SG.kill * (SI.late ? SG.twice : 1) : 0; if (game.over) return; V.had = had; setPower(V, had * (1 - SG.share - SG.burn), true); spill(V.ent, fresh + (valid ? had * SG.share : Math.min(had * SG.share, had - V.pw)), valid ? killer : null);   // by their own hand only what they really lose, or jumping off would make power out of nothing
}
const singTotals = () => { const t = [0, 0]; for (const r of game.roster) if (!r.inactive) t[r.team] += r.pw; return t; };
function singTick(dt) {
  const T = gameTime;
  if (!SI.late && game.timeLeft() <= SG.late) { SI.late = true; game.say('SINGULARITY · DOUBLE POWER', '#ffbe3d'); }
  for (const r of game.roster) {
    const e = r.ent; if (r.inactive || e.dead) continue;
    if (e.onGround && e.pos.y > -1.5 && MAP.floorUnder(e.pos.x, e.pos.z)) (e.solid ||= V3()).copy(e.pos);
    let got = 0; for (let i = SI.S.length - 1; i >= 0; i--) { const s = SI.S[i], dx = s.p.x - e.pos.x, dz = s.p.z - e.pos.z; if (T - s.t < 0.35 || dx * dx + dz * dz > SG.reach * SG.reach || Math.abs(s.p.y - e.pos.y) > 1.7) continue; got += s.v; s.P.left--; SI.S.splice(i, 1); }
    if (got) { r.gotN = (T - r.gotT < 1.2 ? r.gotN : 0) + got; r.gotT = T; r.got += got; r.s += Math.round(got / 2); if (e === viewEnt()) play2D('shard', 1, 0.95 + Math.min(r.gotN, 400) / 1000); if (r.player) game.gained(r.gotN, 'POWER'); setPower(r, r.pw + got); }
    if (r.step === SENT && T >= (r.trail || 0) && Math.hypot(e.vel.x, e.vel.z) > 2 && !(game.spectate ? specVMOn() && specTarget() === e : r.player)) { r.trail = T + 0.14; burst(V3(e.pos.x, e.pos.y + 0.9, e.pos.z), TEAM_COLOR[e.team], 2, 0.9, 0.55); }
  }
  for (let i = SI.S.length - 1; i >= 0; i--) if (T - SI.S[i].t > SG.fade) { SI.S[i].P.left--; SI.S.splice(i, 1); } SI.piles = SI.piles.filter(p => p.left > 0);
  // A Sentient's place, for the whole other team; and the enemies within `SG.sight`, for the Sentient alone (`near`: what a Sentient bot can read off its map; yours is drawn in `minimap`).
  for (const r of game.roster) if (r.step === SENT && !r.inactive && !r.ent.dead && T - (SI.seen.get(r.ent)?.t ?? -9) >= SG.ping) { const e = r.ent; noteEnemy(1 - r.team, e); SI.seen.set(e, { p: e.pos.clone(), t: T }); game.pings.push({ x: e.pos.x, z: e.pos.z, t: T, life: 1.4, for: 1 - r.team }); }
  if (T >= SI.sense) { SI.sense = T + 0.5; for (const r of game.roster) { const e = r.ent; if (r.inactive || e.dead || r.step !== SENT) { if (e.near) e.near = null; continue; } (e.near ||= new Map()).clear(); for (const o of ENTITIES) if (!o.dead && !o.inactive && o.team !== e.team && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < SG.sight) e.near.set(o, { p: o.pos.clone(), t: T }); } }
  game.scores = singTotals();
}

// ---------------------------------------------------------------- looks: one crystal a hand's breadth over the floor, knee high at most. Violet, pink, orange, gold: the more it holds
// The same strong colours on every map (Eliot, 2026-12-29: on the dark ones they burnt out to white, on Foundry they didn't): kept below what the final picture washes out.
const SHARD_COL = [[100, [0.1, 0.04, 0.8]], [250, [0.6, 0.02, 0.46]], [500, [0.8, 0.09, 0.008]], [1000, [0.8, 0.36, 0.008]]].map(([v, c]) => [v, new THREE.Color(...c)]), _shC = new THREE.Color();
function shardCol(v, out = _shC) { let i = 0; while (i < 2 && v > SHARD_COL[i + 1][0]) i++; const a = SHARD_COL[i], b = SHARD_COL[i + 1]; return out.copy(a[1]).lerp(b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)); }
const shardSize = v => lerp(1, 2.3, Math.sqrt(clamp((v - 100) / 900, 0, 1)));
function shardShape() {   // six long sides, a tall tip and a short one, each face in its own brightness
  const P = [], C = [], R = [0.085, 0.06, 0.09, 0.07, 0.082, 0.064], ring = (i, y, k) => { const a = i / 6 * 6.2832; return [Math.cos(a) * R[i % 6] * k, y, Math.sin(a) * R[i % 6] * k]; }, tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 9; i++) C.push(k); };
  for (let i = 0; i < 6; i++) { const j = i + 1, k = [1, 0.5, 0.78, 0.36, 0.9, 0.6][i], a = ring(i, -0.06, 1), b = ring(j, -0.06, 1), c = ring(j, 0.09, 0.82), d = ring(i, 0.09, 0.82); tri(a, d, c, k); tri(a, c, b, k); tri(d, [0.012, 0.23, 0], c, Math.min(1.25, k * 1.25)); tri(a, b, [0, -0.17, 0.01], k * 0.7); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const SHARD = (() => {
  const body = new THREE.InstancedMesh(shardShape(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), SG_MAX), spot = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, opacity: 0.4, blending: THREE.AdditiveBlending, fog: false }), SG_MAX);
  for (const m of [body, spot]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); SI.root.add(m); } spot.renderOrder = 2;   // The light round a Sentient: soft and gold, behind them, so it never covers them.
  const halos = Array.from({ length: 12 }, () => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); q.visible = false; q.renderOrder = 1; SI.root.add(q); return q; });
  return { body, spot, halos, o: new THREE.Object3D() };
})();
// A Sentient's light beats like a slow heart: up fast, down slowly.
function sentBeat(e) { const x = (gameTime * 0.75 + (e.rosterIndex || 0) * 0.17) % 1; return x < 0.18 ? sstep3(x / 0.18) : 1 - sstep3((x - 0.18) / 0.82); }
function singVisuals(T) {
  const on = modeOn('sing'); SI.root.visible = on;
  if (on !== SI.lit) { SI.lit = on; ownLamps(on ? e => { const k = game.roster[e.rosterIndex]?.step || 0, q = SG_STEP[k]; return k === SENT ? [q.lamp * (0.8 + 0.4 * sentBeat(e)), q.gold * (0.5 + 0.5 * sentBeat(e))] : [q.lamp, q.gold]; } : null); if (!on) setLamp(ARMOR_FP, 1.6); }
  if (!on) return; const { body, spot, o } = SHARD, me = game.roster[viewEnt()?.rosterIndex]; { const q = SG_STEP[me?.step || 0], top = q.at === SG_STEP[SENT].at; setLamp(ARMOR_FP, 1.6 * q.lamp, q.gold * 0.3 * (top ? 0.35 + 0.65 * sentBeat(me.ent) : 1)); }
  let h = 0; for (const r of game.roster) { const e = r.ent, own = game.spectate ? specVMOn() && specTarget() === e : r.player; if (r.inactive || e.dead || own || r.step !== SENT || !e.model) continue; const q = SHARD.halos[h++], b = sentBeat(e), d = V3(e.pos.x - camera.position.x, 0, e.pos.z - camera.position.z).setLength(0.45); q.visible = true; q.position.set(e.pos.x + d.x, e.pos.y + e.height * 0.55, e.pos.z + d.z); q.scale.setScalar((2.3 + 0.5 * b) * Math.max(0.6, e.height / 1.8)); q.material.blending = BRIGHTMAP.on ? THREE.NormalBlending : THREE.AdditiveBlending; q.material.color.setRGB(1, BRIGHTMAP.on ? 0.5 : 0.55, BRIGHTMAP.on ? 0 : 0.12); q.material.opacity = (0.22 + 0.4 * b) * clamp((camera.position.distanceTo(e.pos) - 1) / 2, 0, 1); }
  for (; h < SHARD.halos.length; h++) SHARD.halos[h].visible = false;
  spot.visible = !BRIGHTMAP.on;
  body.count = spot.count = SI.S.length;
  SI.S.forEach((s, i) => {
    const age = T - s.t, k = clamp(age / 0.45, 0, 1), e = 1 - (1 - k) ** 2, left = SG.fade - age, big = (0.35 + 0.65 * e) * clamp(left / 0.6, 0, 1) * (left < 4 ? 0.75 + 0.25 * Math.sin(T * 9 + s.a) : 1) * shardSize(s.v);
    o.position.set(lerp(s.from.x, s.p.x, e), lerp(s.from.y, s.p.y + 0.06 + 0.19 * shardSize(s.v) + Math.sin(T * 1.9 + s.a) * 0.03, e) + Math.sin(k * Math.PI) * 0.35, lerp(s.from.z, s.p.z, e)); o.rotation.set(0.25, T * 1.3 + s.a, 0.18); o.scale.setScalar(Math.max(0.001, big)); o.updateMatrix(); body.setMatrixAt(i, o.matrix); body.setColorAt(i, shardCol(s.v)); spot.setColorAt(i, _shC.multiplyScalar(1.3));
    o.position.set(s.p.x, s.p.y + 0.03, s.p.z); o.rotation.set(0, 0, 0); o.scale.setScalar(Math.max(0.001, big * e)); o.updateMatrix(); spot.setMatrixAt(i, o.matrix);
  });
  body.instanceMatrix.needsUpdate = spot.instanceMatrix.needsUpdate = body.instanceColor.needsUpdate = spot.instanceColor.needsUpdate = true;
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
    const dx = P.at.x - bot.pos.x, dz = P.at.z - bot.pos.z, d = Math.hypot(dx, dz), [px, py] = MAP.cellOf(P.at); if (d > (P.seen.has(bot) ? 34 : 26) || T - P.t < 0.4 + dumb * 0.6 || !MAP.walkable(px, py) || bot.sg.skip.has(P)) continue;
    if (!P.seen.has(bot)) { if (!((bot.lastGlance ?? -9) > P.t && d < 26) && (!gridLOS(bx, by, px, py) || Math.abs(wrapAngle(Math.atan2(-dx, -dz) - bot.yaw)) > 0.95)) continue; P.seen.add(bot); }   // on the minimap, as for you, or in view
    if (bot.mates().some(m => m.sg?.P === P && Math.hypot(m.pos.x - P.at.x, m.pos.z - P.at.z) < d - 1)) continue;
    let s = P.v / (7 + d); if (SG.fade - (T - P.t) < d / 5) continue;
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
  let g = null, bd = 1e9; for (const s of SI.S) if (s.P === S.P) { const d = Math.hypot(s.p.x - bot.pos.x, s.p.z - bot.pos.z); if (d < bd) { bd = d; g = s.p; } } return g && { goal: g, text: 'fetching power', run: true };   // run for it, however much you hold (Eliot, 2027-01-01)
}

addMode('sing', {
  hasBox: true, icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M5.300 5.300l2.800 2.800M15.900 15.900l2.800 2.800M18.700 5.300l-2.800 2.800M8.100 15.900l-2.800 2.800"/>',
  name: 'SINGULARITY', title: 'Singularity', goal: 'Gather power. The team holding the most wins.',
  how: ['A kill leaves a shard of power. Walk over it to take it.', 'Power makes you faster. At 1,000 you turn Sentient: your map shows every enemy, and everyone sees you.', 'Most power held after 10 minutes wins. The last 2 minutes spill double.'],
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
    g.textAlign = 'center'; g.font = '600 12px "Chakra Petch",sans-serif'; g.fillStyle = '#c9d2ea'; g.fillText(k === SENT ? 'Every enemy is on your map' : { 1: 'Faster reloads', 2: 'Faster healing', 3: 'Sentient' }[k + 1], w / 2, 55);
  },
  markers(p) {
    const out = [], T = gameTime, v = viewTeam(); for (const r of game.roster) { const e = r.ent; if (r.inactive || e.dead || e === p || r.step !== SENT) continue; if (r.team === v) out.push({ at: e.pos, h: e.pos.y - MAP.floorAt(e.pos.x, e.pos.z) + 2.7, shape: 'circle', text: '', col: DOM_COL.ours, fill: 0, word: 'COVER' }); else { const k = SI.seen.get(e); if (k && T - k.t < 2) out.push({ at: k.p, h: k.p.y - MAP.floorAt(k.p.x, k.p.z) + 2.5, shape: 'triangle', text: '', col: DOM_COL.foe, fill: 0, word: 'SENTIENT' }); } }
    return out;
  },
  mapRange: p => (game.roster[p.rosterIndex]?.step === SENT ? SG.sight : 32),
  minimap(g, my, p) {
    if (game.roster[p.rosterIndex]?.step === SENT) for (const r of game.roster) {   // live arrows, on this map only
      const e = r.ent; if (r.inactive || e.dead || r.team === my) continue; if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > SG.sight) continue; const s = 1.25;
      g.save(); g.translate(e.pos.x, e.pos.z); g.rotate(-e.yaw); g.fillStyle = '#ff3b4e'; g.beginPath(); g.moveTo(0, -2.2 * s); g.lineTo(1.5 * s, 1.6 * s); g.lineTo(0, 0.8 * s); g.lineTo(-1.5 * s, 1.6 * s); g.closePath(); g.fill(); g.restore();
    }
    for (const P of SI.piles) { g.fillStyle = '#' + shardCol(P.v, new THREE.Color()).multiplyScalar(1.25).getHexString(); g.beginPath(); g.arc(P.at.x, P.at.z, 0.55 * shardSize(P.v), 0, 7); g.fill(); }
  },
});

// =====================================================================  game mode: Demolition
// One team attacks two machines (`demo` in each map, on Syndicate's half), the other defends. Rules as Eliot set them (2026-12-28), after Modern Warfare 2:
//  - every attacker carries a charge: hold to plant 5 s, it blows after 45 s unless a defender holds to defuse for 5 s. Letting go or dying starts it over
//  - 2:30 on the clock, 2:30 more when the first machine goes; a planted charge always plays out. Both destroyed: the attackers win the round
//  - round two: the teams swap ends. At 1-1 a third round over one machine in the middle that belongs to nobody (Eliot, 2026-12-29; Modern Warfare's way): anyone may plant,
//    the other team defuses, the first team to blow it up wins. If the clock runs out first: more kills in that round, level = a draw
// Where the machines stand (`demo` in each map: A, B, the middle one): near the middle as in Call of Duty, the attackers' walk about 1.5 times the defenders', one with cover, one more in the open.
const DEMO_T = { plant: 5, defuse: 5, fuse: 45, clock: 150, more: 150, after: 3.5 }, DEMO_PTS = 200, SITE = { w: 2.1, d: 1.25, h: 1.15, wreck: 0.7, reach: 1.25 };
const DEMO_SPAWN = { side: 0.85, att: 48, def: 12, pull: 1.5 };   // nobody comes back nearer to a machine than this (m); attackers towards the middle rather than at their far end
const DEMO = { all: [], sites: [], root: new THREE.Group(), round: 1, att: 0, kills: [0, 0], over: 0, plan: null, def: null };
scene.add(DEMO.root);
const neutral = () => DEMO.att < 0, mayUse = (t, s) => (s.bomb ? s.bomb.by.team !== t : neutral() || t === DEMO.att), attacks = t => neutral() || t === DEMO.att;
const demoSite = s => !s.dead, ticking = () => DEMO.sites.filter(s => s.bomb && !s.dead);

// The machines themselves are only built once this mode is played on the map.
function buildDemo() { if (DEMO.all.length) { DEMO.all.forEach(dropSite); chargeOff(); } clearZones(DEMO.root); DEMO.all = []; DEMO.ways = null; (MAP_DEF.demo || []).forEach(([x, y, turn = 0], i) => { const zone = makeZone({ name: 'ABC'[i], r: [x - 1, y - 1, x + 1, y + 1] }, i, DEMO.root), at = MAP.toWorld(x, y); DEMO.all.push({ i, name: 'ABC'[i], x, y, zone, at, turn, model: null }); }); DEMO.sites = DEMO.all.slice(0, 2); }
// The machines are solid, but only in this mode: two more blocks, and their cells count as low cover. Everything else gets the map back as it was.
function sitesOnMap(on) {
  for (let i = BLOCKS.length - 1; i >= 0; i--) if (BLOCKS[i].site) BLOCKS.splice(i, 1);
  MAP.rows = MAP_DEF.rows; NEAR_BLOCKS.clear(); if (!on) return;
  MAP.rows = MAP_DEF.rows.slice();
  for (const s of DEMO.sites) { const w = s.turn % 2 ? SITE.d : SITE.w, d = s.turn % 2 ? SITE.w : SITE.d; MAP.rows[s.y] = MAP.rows[s.y].slice(0, s.x) + 'c' + MAP.rows[s.y].slice(s.x + 1);
    BLOCKS.push(s.block = { minx: s.at.x - w / 2, maxx: s.at.x + w / 2, minz: s.at.z - d / 2, maxz: s.at.z + d / 2, miny: s.at.y, maxy: s.at.y + SITE.h, kind: 'c', cx: s.x, cy: s.y, site: s, parts: solidOf(MAP_ID, s.at, s.turn) }); }
}
function resetDemo() {
  const on = game.mode === 'demo'; if (SWAP) { SWAP = false; rebuildBarriers(); }
  Object.assign(DEMO, { round: 1, att: 0, kills: [0, 0], over: 0, won: [] }); DEMO.sites = DEMO.all.slice(0, 2); sitesOnMap(on); if (on && DEMO.all.some(s => !s.model)) { for (const s of DEMO.all) s.model ||= buildSite(s.i, s.at, s.turn); warmSites(DEMO.all); }
  newRound(); for (const s of DEMO.all) { s.zone.grp.visible = false; if (s.model) s.model.grp.visible = false; }
}
function newRound() { DEMO.over = 0; DEMO.def = null; DEMO.plan = null; DEMO.mid = []; for (const s of DEMO.sites) { Object.assign(s, { smokeAt: 0, dead: false, bomb: null, user: null, prog: 0, blown: -100 }); if (s.block) { s.block.maxy = s.block.miny + SITE.h; s.block.parts = solidOf(MAP_ID, s.at, s.turn); } siteState(s); } }
const demoEnd = t => startSlot(endOf(t), 0).pos;   // where a team comes from this round

const edgeTo = (p, b) => Math.hypot(Math.max(b.minx - p.x, 0, p.x - b.maxx), Math.max(b.minz - p.z, 0, p.z - b.maxz));
// What this soldier can do right here: the site, or null.
function demoUse(e) {
  if (e.dead || DEMO.over) return null;
  for (const s of DEMO.sites) if (!s.dead && s.block && edgeTo(e.pos, s.block) < SITE.reach && Math.abs(e.pos.y - s.at.y) < 0.6 && mayUse(e.team, s) && (!s.user || s.user === e || s.user.dead)) return s;
  return null;
}
function demoTick(dt) {
  if (game.over) return;
  if (DEMO.over) { game.start += dt; if (gameTime - DEMO.over > DEMO_T.after) demoNext(); return; }
  const v = viewTeam();
  for (const s of DEMO.sites) {
    if (s.dead) continue;
    if (s.user && (s.user.dead || s.user.using !== s || demoUse(s.user) !== s)) { s.user = null; s.prog = 0; }
    if (!s.user) { const r = game.roster.find(r => !r.inactive && !r.ent.dead && r.ent.using === s && demoUse(r.ent) === s); if (r) { s.user = r.ent; s.prog = 0; r.ent.noise(0.8); playAt('clamp', s.at, 1, s.bomb ? 1.1 : 1, 30, { threat: r.team !== v }); } }
    if (s.user) {
      s.prog += dt / (s.bomb ? DEMO_T.defuse : DEMO_T.plant);
      if (s.prog >= 1) {
        const e = s.user, r = game.roster[e.rosterIndex], mine = e.team === v; e.using = null; s.user = null; s.prog = 0; r.s += DEMO_PTS; r.pl = (r.pl || 0) + 1;
        playAt(s.bomb ? 'defused' : 'armed', s.at, 1, 1, 60, { threat: !mine }); if (s.bomb) { s.bomb = null; siteState(s); game.say(`CHARGE AT ${s.name} DEFUSED`, mine ? DOM_COL.ours : DOM_COL.foe, !mine); if (r.player) game.setMedal('DEFUSED'); }
        else { s.bomb = { t: gameTime, by: e, beep: 0, at: mountNear(s, e.pos) }; siteState(s); game.say(`CHARGE PLANTED AT ${s.name}`, mine ? DOM_COL.ours : DOM_COL.foe, !mine); if (r.player) game.setMedal('PLANTED'); }
        continue;
      }
    }
    if (s.bomb) {
      const left = DEMO_T.fuse - (gameTime - s.bomb.t);
      if (gameTime > s.bomb.beep) { s.bomb.beep = gameTime + (left > 20 ? 1 : left > 8 ? 0.5 : 0.2); playAt('fuse', s.at, 1, left > 20 ? 1 : left > 8 ? 1.12 : 1.3, 45, { threat: v !== s.bomb.by.team }); }
      if (left <= 0) blowSite(s);
    }
  }
  if (!DEMO.sites.some(demoSite)) endRound(DEMO.sites[0].by);
}
function blowSite(s) {
  const by = s.bomb.by; s.by = by.team; s.dead = true; s.bomb = null; s.user = null; s.blown = gameTime; if (s.block) { s.block.maxy = s.block.miny + SITE.wreck; s.block.parts = solidOf(MAP_ID, s.at, s.turn, true); } siteState(s);
  const p = V3(s.at.x, s.at.y + 0.9, s.at.z); explosionFx(p, new THREE.Color(1, 0.5, 0.18), 2.4); boomSound('lance', p, 1, 0.8); radialDamage(p, 7.5, 260, by, s.by, 'CHARGE', false);
  { const cd = camera.position.distanceTo(p); if (cd < 40) addTrauma(viewEnt() === player ? player : (viewEnt().specRig || player), 0.9 * (1 - cd / 40)); }
  if (DEMO.sites.some(demoSite)) { game.length += DEMO_T.more; if (game.timeLeft() < DEMO_T.more) game.length += DEMO_T.more - game.timeLeft(); }
  game.say(`${s.name} DESTROYED`, viewTeam() === s.by ? DOM_COL.ours : DOM_COL.foe, viewTeam() !== s.by);
}
function endRound(t) {
  if (DEMO.over) return; DEMO.over = gameTime; DEMO.won.push(t); for (const s of DEMO.sites) { s.bomb = s.dead ? null : s.bomb; s.user = null; } for (const r of game.roster) r.ent.using = null;
  if (++game.scores[t] >= game.limit) game.finish(false, t); else game.say(t === viewTeam() ? 'ROUND WON' : 'ROUND LOST', t === viewTeam() ? DOM_COL.ours : DOM_COL.foe, t !== viewTeam());
}
function demoNext() {
  const last = DEMO.won[DEMO.won.length - 1]; DEMO.att = ++DEMO.round === 2 ? 1 : -1; DEMO.kills = [0, 0]; SWAP = DEMO.att === 1; DEMO.sites = neutral() ? DEMO.all.slice(2) : DEMO.all.slice(0, 2); sitesOnMap(true); newRound(); game.length = DEMO_T.clock; const v = viewTeam();
  game.nextRound(`<b>${last === v ? 'Round won' : 'Round lost'}</b><br>${neutral() ? 'One round each. One machine in the middle: blow it up before they do' : DEMO.att === v ? 'Now you attack: destroy A and B' : 'Now you defend A and B'}`);
}
function demoVisuals(T) { const on = modeOn('demo'); if (on) chargePlace(); else if (CH.shown) chargeOff(); for (const s of DEMO.all) { s.zone.grp.visible = false; if (!s.model) continue; const here = s.model.grp.visible = on && DEMO.sites.includes(s); if (here) { siteLook(s, T); if (s.dead) smoulder(s, T); } } }
// A wreck smokes: thick at first, a thin wisp to the end of the round.
function smoulder(s, T) {
  if (!(T >= (s.smokeAt || 0) || T < s.blown)) return; const age = T - s.blown, k = clamp(1 - age / 25, 0, 1); s.smokeAt = T + lerp(0.8, 0.22, k); if (camera.position.distanceTo(s.at) > 45) return;
  const p = puff(V3(s.at.x + rand(-0.45, 0.45), s.at.y + 0.5, s.at.z + rand(-0.25, 0.25)), 0.35, lerp(1.1, 1.9, k), 2.6, lerp(0.16, 0.4, k), null, 0.42, s.at); p.v.y = rand(0.55, 0.85);
}

// ---------------------------------------------------------------- bots, attacking (Eliot: a mix, judged during the match)
// They start together on one machine: one plants, the others watch the ways in, then all guard the charge. After a push that failed they think again: same place, the
// other one, or both at once, by what the team can know: failed pushes there, defenders seen there, a charge already ticking, the time. A change waits for the next push.
const siteWay = (key, from, s) => (DEMO.ways ||= {})[key + s.i] ||= watchSpots(from, s.at, s.zone, 5, 20);
const waysIn = (s, foe) => [...siteWay('e' + endOf(foe), demoEnd(foe), s), ...(neutral() ? siteWay('e' + endOf(1 - foe), demoEnd(1 - foe), s) : siteWay('o', DEMO.sites[1 - s.i].at, s))];
const demoSeen = (t, s) => knownEnemies(t, 9).filter(k => Math.hypot(k.p.x - s.at.x, k.p.z - s.at.z) < 18).length;
const crew = t => game.roster.filter(r => r.team === t && !r.player && !r.inactive && !r.ent.dead).map(r => r.ent);
const toSite = (b, s) => Math.hypot(b.pos.x - s.at.x, b.pos.z - s.at.z);
function attackPlan() {
  const T = gameTime, t = DEMO.att, P = DEMO.plan ||= { next: 0, to: dice(2), split: false, fails: [0, 0], lost: 0, from: T, tries: 0, of: new Map() }; if (T < P.next) return P; P.next = T + 0.8;
  const live = DEMO.sites.filter(demoSite); if (!live.length) return P; if (live.length < 2) P.split = false; if (DEMO.sites[P.to].dead) { P.to = live[0].i; P.split = false; P.lost = 0; P.from = T; }
  const hot = ticking(), L = crew(t), old = P.of; P.of = new Map(); if (hot.length) { P.lost = 0; P.from = T; }
  if (!hot.length && (P.lost >= 3 || T - P.from > 45)) {   // that push is over
    P.fails[P.to] += P.lost >= 3 ? 1 : 0.6; P.lost = 0; P.from = T; P.tries++;
    if (live.length > 1) {
      const wit = L.length ? L.reduce((a, b) => a + b.ab.sense, 0) / L.length : 0.5, val = s => -P.fails[s.i] * 1.1 - demoSeen(t, s) * 0.45 + rand(0, 0.7), a = val(DEMO.sites[0]), b = val(DEMO.sites[1]), both = (a + b) / 2 + (game.timeLeft() < 45 ? -0.6 : 0.35);
      if (chance(0.25 + wit * 0.75) && !DEMO.force) { P.split = both > Math.max(a, b); if (!P.split) P.to = a > b ? 0 : 1; }   // a team of beginners often doesn't notice that it isn't working
    }
  }
  if (DEMO.force) P.split = DEMO.force === 'split' && live.length > 1;   // tests only
  const groups = hot.length ? hot.length > 1 || live.length < 2 || L.length < 5 ? hot.map((s, i) => [s, hot.length > 1 && !i ? Math.ceil(L.length / 2) : 9]) : [[hot[0], L.length - 2], [live.find(s => s !== hot[0]), 2]] : P.split ? [[live[0], Math.ceil(L.length / 2)], [live[1], 9]] : [[DEMO.sites[P.to], 9]];
  const left = new Set(L); for (const s of live) if (s.user && left.delete(s.user)) P.of.set(s.user, { s, role: s.bomb ? 'cover' : 'plant' });   // nobody is called away with their hands on a machine
  for (const [s, n] of groups) { const g = [...left].sort((a, b) => toSite(a, s) - (old.get(a)?.s === s ? 15 : 0) - toSite(b, s) + (old.get(b)?.s === s ? 15 : 0)).slice(0, n); if (!g.length) continue; for (const b of g) left.delete(b);
    const planter = s.bomb ? null : g.find(b => b === s.user) || (s.user ? null : g.slice().sort((a, b) => toSite(a, s) - a.style.obj * 8 - (old.get(a)?.role === 'plant' ? 6 : 0) - toSite(b, s) + b.style.obj * 8 + (old.get(b)?.role === 'plant' ? 6 : 0))[0]);
    for (const b of g) P.of.set(b, { s, role: b === planter ? 'plant' : 'cover' }); }
  return P;
}
// Defending (his choice): split over both, those near an attacked one hold it while the others come to help, all of them on the last one. Look first, then defuse, unless time is short.
function defendPlan() {
  const T = gameTime, t = 1 - DEMO.att, P = DEMO.def ||= { next: 0, alarm: [0, 0], of: new Map() }; if (T < P.next) return P; P.next = T + 0.8;
  const live = DEMO.sites.filter(demoSite), L = crew(t), old = P.of; P.of = new Map(); if (!live.length) return P;
  for (const s of DEMO.sites) P.alarm[s.i] = !s.dead && (s.bomb || demoSeen(t, s) >= 2) ? P.alarm[s.i] || T : 0;
  if (live.length < 2) for (const b of L) P.of.set(b, { s: live[0], role: 'guard' });
  else {
    const half = Math.ceil(L.length / 2), order = L.slice().sort((a, b) => toSite(a, live[0]) - toSite(a, live[1]) - (old.get(a)?.home === 0 ? 14 : old.get(a)?.home === 1 ? -14 : 0) - (toSite(b, live[0]) - toSite(b, live[1]) - (old.get(b)?.home === 0 ? 14 : old.get(b)?.home === 1 ? -14 : 0)));
    order.forEach((b, i) => { const home = i < half ? 0 : 1; P.of.set(b, { s: live[home], home, role: 'guard' }); });
    const bad = live.filter(s => P.alarm[s.i]); if (bad.length === 1 || bad.some(s => s.bomb)) { const s = bad.find(q => q.bomb) || bad[0]; let keep = s.bomb ? 0 : 1;   // someone stays with the other one until there is a charge ticking
      for (const b of order) { const J = P.of.get(b); if (J.s === s || J.s.bomb) continue; if (keep-- > 0) continue; if (T - P.alarm[s.i] > lerp(6, 0.6, b.ab.sense)) { J.s = s; J.role = 'help'; } } }
  }
  for (const s of live) if (s.user && P.of.has(s.user)) P.of.get(s.user).s = s;
  for (const s of ticking()) { const g = L.filter(b => P.of.get(b)?.s === s), d = g.find(b => b === s.user) || (s.user ? null : g.sort((a, b) => toSite(a, s) - (old.get(a)?.role === 'defuse' ? 5 : 0) - toSite(b, s) + (old.get(b)?.role === 'defuse' ? 5 : 0))[0]); if (d) P.of.get(d).role = 'defuse'; }
  return P;
}
// The machine in the middle: everyone goes for it. One plants or defuses, the rest cover him; with your own charge ticking all of them guard it.
function midPlan(t) {
  const T = gameTime, P = DEMO.mid[t] ||= { next: 0, of: new Map() }; if (T < P.next) return P; P.next = T + 0.8; const s = DEMO.sites[0], L = crew(t), old = P.of; P.of = new Map(); if (s.dead) return P;
  const work = !s.bomb ? 'plant' : s.bomb.by.team === t ? null : 'defuse', busy = s.user && s.user.team === t, far = b => toSite(b, s) - b.style.obj * 6 - (old.get(b)?.role === work ? 6 : 0), one = !work ? null : busy ? s.user : L.slice().sort((a, b) => far(a) - far(b))[0];
  for (const b of L) P.of.set(b, { s, role: b === one ? work : work ? 'cover' : 'guard' }); return P;
}
const demoJob = b => { const J = (neutral() ? midPlan(b.team) : b.team === DEMO.att ? attackPlan() : defendPlan()).of.get(b); if (J && !J.s.dead) return J; const s = DEMO.sites.filter(demoSite); return s.length ? { s: b.team === DEMO.att && DEMO.plan ? (DEMO.sites[DEMO.plan.to].dead ? s[0] : DEMO.sites[DEMO.plan.to]) : s[b.rosterIndex % s.length], role: 'guard' } : null; };
const fuseLeft = s => DEMO_T.fuse - (gameTime - s.bomb.t);
// Where to kneel or lie at the machine. Good players put it between themselves and where the enemy was last seen or comes from, with a wall at their back if there is one;
// weak ones take the side they arrive at (Eliot, 2026-12-29).
function workSpot(b, s) {
  const K = b.myKnown(6), foe = K.length ? K.sort((p, q) => p.p.distanceTo(s.at) - q.p.distanceTo(s.at))[0].p : demoEnd(1 - b.team), k = sstep3((b.ab.sense - 0.3) / 0.4), fx = foe.x - s.at.x, fz = foe.z - s.at.z, l = Math.hypot(fx, fz) || 1, L = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (MAP.walkable(s.x + dx, s.y + dy)) { const p = MAP.toWorld(s.x + dx, s.y + dy), back = SOLID.includes(MAP.at(s.x + dx * 2, s.y + dy * 2)) ? 1.2 : 0; L.push([p, k * (back - ((p.x - s.at.x) * fx + (p.z - s.at.z) * fz) / l * 2.2) - p.distanceTo(b.pos) * lerp(1, 0.25, k)]); }
  return L.length ? L.sort((a, c) => c[1] - a[1])[0][0] : s.at.clone();
}
// How low they get while they work: flat behind it, on a knee, or just standing there. Patient players sooner.
const workLow = b => { const k = b.ab.sense + (b.style.camp + b.style.hold) * 0.04; return k > 0.62 ? 'prone' : k > 0.36 ? 'crouch' : 'stand'; };
function demoObjective(bot) {
  if (!game.live || game.over) return null; if (DEMO.over) return { goal: bot.pos.clone(), hill: DEMO.sites[0].zone, look: bot.lastKnown.clone(), anchor: false };   // the round is over: stand easy
  const J = demoJob(bot); if (!J) return null; const T = gameTime, { s, role } = J, foe = 1 - bot.team, work = role === 'plant' || role === 'defuse', look = atFloor(demoEnd(foe).x, 1.5, demoEnd(foe).z); bot.hpAnchor = !work;
  if (s.bomb && fuseLeft(s) < 3.2 && s.user !== bot && toSite(bot, s) < 12) { const w = waysIn(s, foe).map(c => c.p).sort((a, b) => toSite({ pos: b }, s) - toSite({ pos: a }, s))[0]; if (w) return { goal: w, hill: s.zone, look: s.at.clone().setY(s.at.y + 1), anchor: false, away: true }; }
  if (work) {
    const d = toSite(bot, s); bot.hpAnchor = false;
    if (d > 9 && d < 26 && bot.ab.sense > 0.55 && role === 'plant' && game.timeLeft() > 25 && !bot.mates().some(m => toSite(m, s) < d + 3)) { bot.waitT ||= T; if (T - bot.waitT < 4) return { goal: bot.pos.clone(), hill: s.zone, look: s.at.clone().setY(s.at.y + 1), anchor: false, wait: true }; } else bot.waitT = 0;   // not in there alone
    if (bot.ab.sense > 0.5 && d > 5 && (s.bomb ? fuseLeft(s) > 14 : game.timeLeft() > 16)) { const c = clearFirst(bot, s.zone, T); if (c) return c; }
    if (bot.workAt?.s !== s || T > bot.workAt.until) bot.workAt = { s, p: workSpot(bot, s), until: T + 12 };
    return { goal: bot.workAt.p, hill: s.zone, look, anchor: false, use: s, role };
  }
  return Object.assign(takeSpot(bot, waysIn(s, foe), s.zone, T) || { goal: zoneCell(bot, s.zone, T), hill: s.zone, look, anchor: false }, { role });
}
// Planting or defusing: walk the last steps, kneel, work. Someone in sight stops it, unless it's nearly done (or time is up either way).
function demoHands(bot, T, dt) {
  bot.using = null; const o = bot.obj, s = o && o.use; if (!s || bot.state !== 'obj' || !game.live || DEMO.over || s.dead || T < bot.fleeUntil || !bot.onGround) return false;
  if (!mayUse(bot.team, s) || (s.user && s.user !== bot) || toSite(bot, s) > 4.6 || Math.abs(bot.pos.y - s.at.y) > 0.6) return false;
  const left = 1 - (s.user === bot ? s.prog : 0), last = s.bomb ? fuseLeft(s) < 9 : game.timeLeft() < 10;
  if (bot.target && !(left < 0.22) && !last) return false;
  if (s.user !== bot && !last && bot.ab.sense > 0.35) { const near = bot.myKnown(2.5).some(k => k.p.distanceTo(s.at) < 14); if (near && T < (bot.checkT ??= T + rand(1.5, 3.5))) return false; if (!near) bot.checkT = undefined; }   // look round first
  const b = s.block, d = edgeTo(bot.pos, b), px = clamp(bot.pos.x, b.minx, b.maxx), pz = clamp(bot.pos.z, b.minz, b.maxz), at = d < SITE.reach - 0.35;
  if (!at) { bot.wish.set(px - bot.pos.x, 0, pz - bot.pos.z).normalize(); bot.moveSpeed = 3.4; } else bot.wish.set(0, 0, 0);
  const [yaw, pitch] = bot.anglesTo(V3(px, s.at.y + 0.8, pz)), k = 1 - Math.exp(-dt * 9); bot.yaw += wrapAngle(yaw - bot.yaw) * k; bot.pitch += (pitch - bot.pitch) * k;
  bot.stance = at ? workLow(bot) : 'stand'; bot.stanceUntil = T + 0.2; bot.adsWant = false; bot.firing = false; bot.adsA = approach(bot.adsA, 0, dt / 0.2); bot.locomotion(T, dt, !at); if (d < SITE.reach) bot.using = s;
  return true;
}
// Their colours, from your side: the machines belong to the defenders; the one in the middle to nobody, then to whoever has a charge on it.
const siteCol = (s, v) => s.dead ? '#8a93a6' : neutral() ? (s.bomb ? (s.bomb.by.team === v ? DOM_COL.ours : DOM_COL.foe) : DOM_COL.none) : s.bomb ? DOM_COL.both : v === DEMO.att ? DOM_COL.foe : DOM_COL.ours;
const siteShape = (s, v) => (neutral() ? (s.bomb ? (s.bomb.by.team === v ? 'circle' : 'triangle') : 'square') : v === DEMO.att ? 'triangle' : 'circle');

addMode('demo', {
  hold: true, stay: true, hasBox: true, icon: '<circle cx="10.500" cy="14" r="7"/><path d="M15.500 9l2.500-2.500M18 6.500c1-2 2.500-2 3.500-1M10.500 10.500v3.500l2.500 1.500"/>',
  name: 'DEMOLITION', title: 'Demolition', limit: 2, length: DEMO_T.clock, goal: 'Attack or defend two machines. Best of three rounds.',
  how: ['Attackers plant a charge at A and B, defenders stop them.', 'Hold the button 5 seconds to plant or defuse. It blows after 45.', 'Both destroyed wins the round. At one round each, one machine in the middle decides.'],
  cols: [['Charges', r => String(r.pl || 0)]], target: () => 'first to 2 rounds',
  build: buildDemo, reset: resetDemo, tick: demoTick, visuals: demoVisuals, objective: demoObjective, use: demoUse, hands: demoHands,
  timeUp() { if (DEMO.over || ticking().length) return true; const [a, b] = DEMO.kills; if (!neutral()) endRound(1 - DEMO.att); else if (a !== b) endRound(a > b ? 0 : 1); else game.finish(true); return true; },   // a planted charge plays out
  kill({ K, killer, victim, T }) {
    if (DEMO.over) return; DEMO.kills[K.team]++; const P = DEMO.plan; if (P && victim.team === DEMO.att && toSite(victim, DEMO.sites[P.to]) < 30) P.lost++;
    const s = DEMO.sites.find(q => !q.dead && (toSite(victim, q) < 9 || toSite(killer, q) < 9)); if (!s) return; K.s += 50; if (K.player) game.objKill = { t: T, label: (s.bomb ? s.bomb.by.team !== K.team : attacks(K.team)) ? 'SITE ASSAULT' : 'SITE DEFEND' };
  },
  focus(bot) { const J = DEMO.sites.length ? demoJob(bot) : null; return J ? { now: J.s.zone, next: null, first: J.s.zone, foe: neutral() ? J.s.bomb?.by.team !== bot.team : bot.team === DEMO.att, ours: neutral() ? J.s.bomb?.by.team === bot.team : bot.team !== DEMO.att, left: 99, key: 'site' + J.s.i, name: 'site ' + J.s.name, pull: 2.4 } : null; },
  lean: (bot, kind) => ({ push: 0, roam: 0, revenge: 0.3, perch: 0.4, power: attacks(bot.team) ? 0.4 : 0.9, support: 0.7, flank: neutral() ? 0.4 : bot.team === DEMO.att ? 0.9 : 0 })[kind] ?? 1,
  doing: (b, o) => o.away ? 'Getting clear of the blast' : o.wait ? `Waiting for someone to go to ${o.hill.name} with` : b.using ? (o.role === 'plant' ? 'Planting at ' : 'Defusing at ') + o.hill.name : o.role === 'plant' ? `Going to plant at ${o.hill.name}` : o.role === 'defuse' ? `Going to defuse ${o.hill.name}` : `Watching the ways in to ${o.hill.name}`,
  spawnScore(r, p) {   // each team only on its own side of this round, the defenders not beside a machine
    const own = demoEnd(r.team), foe = demoEnd(1 - r.team), da = Math.hypot(p.x - own.x, p.z - own.z), dd = Math.hypot(p.x - foe.x, p.z - foe.z), att = attacks(r.team); let s = 0;
    if (att ? da > dd * DEMO_SPAWN.side : da > dd * 0.8) s -= 1000; let near = 1e9; for (const q of DEMO.sites) if (!q.dead) { const e = Math.hypot(p.x - q.at.x, p.z - q.at.z); near = Math.min(near, e); if (e < (att ? DEMO_SPAWN.att : DEMO_SPAWN.def)) s -= att ? 400 : 250; }
    if (att) s -= Math.max(0, near - DEMO_SPAWN.att - 8) * DEMO_SPAWN.pull;   // not all the way back again for every try
    return s;
  },
  box(p) {
    const v = viewTeam(), att = v === DEMO.att, hot = ticking().sort((a, b) => a.bomb.t - b.bomb.t)[0], live = DEMO.sites.filter(demoSite).map(s => s.name).join(' and ');
    if (hot) { const l = Math.max(0, fuseLeft(hot)); return { label: `CHARGE AT ${hot.name}`, stat: hot.bomb.by.team === v ? 'GUARD IT' : 'DEFUSE IT', col: DOM_COL.both, time: `0:${String(Math.ceil(l)).padStart(2, '0')}`, frac: l / DEMO_T.fuse }; }
    return { label: neutral() ? 'DECIDING ROUND' : `ROUND ${DEMO.round}`, stat: DEMO.over ? 'ROUND OVER' : neutral() ? 'BLOW UP C FIRST' : att ? `DESTROY ${live}` : `DEFEND ${live}`, col: neutral() ? DOM_COL.none : att ? DOM_COL.foe : DOM_COL.ours, time: game.live ? clockText(Math.ceil(game.timeLeft())) : clockText(DEMO_T.clock), frac: game.live ? game.timeLeft() / game.length : 1 };
  },
  prompt(p) {
    const s = !p.dead && game.live && demoUse(p); if (!s) { const q = !p.dead && game.live && !DEMO.over && DEMO.sites.find(q => !q.dead && q.user && q.user !== p && q.user.team === p.team && edgeTo(p.pos, q.block) < SITE.reach); return q ? { html: `${q.user.name} is ${q.bomb ? 'defusing' : 'planting'}`, frac: q.prog, col: DOM_COL.ours } : null; }
    return s.user === p ? { html: s.bomb ? 'Defusing' : 'Planting', frac: s.prog, col: DOM_COL.ours } : game.spectate ? null : { html: `Hold ${KEYH('use')} to ${s.bomb ? 'defuse' : 'plant'}`, frac: 0 };
  },
  markers(p) {   // none at the machine you're standing at: it hung over the text
    const v = viewTeam(), att = v === DEMO.att;
    return DEMO.sites.filter(s => !s.dead && s.at.distanceTo(p.pos) > 5).map(s => ({ at: s.at, h: 2.1, shape: siteShape(s, v), text: s.name, col: siteCol(s, v), fill: s.bomb ? fuseLeft(s) / DEMO_T.fuse : 0, fillCol: DOM_COL.both, word: s.bomb ? `${s.bomb.by.team === v ? 'GUARD' : 'DEFUSE'} ${Math.ceil(Math.max(0, fuseLeft(s)))}` : att || neutral() ? 'PLANT' : 'DEFEND' }));
  },
  minimap(g, my) {
    for (const s of DEMO.sites) { const col = siteCol(s, my); g.save(); const m = g.getTransform(); g.translate(s.at.x, s.at.z); g.rotate(-Math.atan2(m.b, m.a)); g.scale(0.42, 0.42); if (s.dead) g.globalAlpha = 0.45; hud.sign(g, siteShape(s, my), 10, col, s.name, false, s.bomb ? fuseLeft(s) / DEMO_T.fuse : 0, DOM_COL.both); g.restore(); }
  },
});
// The machine and the charge: 02w_sites.js.
MODES.demo.build();

// =====================================================================  game mode: Hardpoint
// Hardpoint follows current Call of Duty rules:
//  - the first hill activates 20 s into the match, every hill lasts 60 s, then the next one in a fixed rotation
//  - 10 s before a rotation the next hill is revealed (locked) so both teams can set up on it
//  - 1 team point per second while only your team is inside; both teams inside = contested, nobody scores
//  - first to 250, or the higher score when the 10-minute clock runs out
const isHP = () => game.mode === 'hp';
const HP_FIRST = 20, HP_LIFE = 60, HP_REVEAL = 10, HP_PTS = 10;   // HP_PTS: personal score per second on the hill

const HP = { hills: [], idx: -1, nextIdx: -1, left: 0, counts: [0, 0], acc: [0, 0], owner: -1, contested: false, lastSay: -100, root: new THREE.Group() };
scene.add(HP.root);

function buildHills() { clearZones(HP.root); HP.hills = (MAP_DEF.hills || []).map((h, i) => makeZone(h, i, HP.root)); }

function inHill(e, h) { return !!h && e.pos.x >= h.min.x && e.pos.x <= h.max.x && e.pos.z >= h.min.z && e.pos.z <= h.max.z && e.pos.y < MAP.floorAt(e.pos.x, e.pos.z) + 6 && e.pos.y > MAP.floorAt(e.pos.x, e.pos.z) - 1; }
const activeHill = () => (HP.idx >= 0 ? HP.hills[HP.idx] : null);
const nextHill = () => (HP.nextIdx >= 0 ? HP.hills[HP.nextIdx] : null);
function resetHP() { HP.idx = -1; HP.nextIdx = -1; HP.left = 0; HP.acc = [0, 0]; HP.counts = [0, 0]; HP.owner = -1; HP.contested = false; HP.lastSay = -100; HP.prevKey = ''; for (const h of HP.hills) h.grp.visible = false; }

// Called every frame while the match is live.
function hpTick(dt) {
  const n = HP.hills.length; if (!n) return;
  const t = gameTime - game.start;
  let idx, left, nextIdx;
  if (t < HP_FIRST) { idx = -1; nextIdx = 0; left = HP_FIRST - t; }
  else { const k = Math.floor((t - HP_FIRST) / HP_LIFE); idx = k % n; left = HP_LIFE - ((t - HP_FIRST) % HP_LIFE); nextIdx = left <= HP_REVEAL ? (k + 1) % n : -1; }
  if (idx !== HP.idx) {
    HP.idx = idx; HP.owner = -1; HP.contested = false; HP.acc = [0, 0];
    if (idx >= 0) { game.say(idx === 0 && t < HP_FIRST + 1 ? 'HARDPOINT ONLINE' : 'HARDPOINT MOVED', '#f4f6ff'); play2D('beep', 1.3, 1.2); }
  }
  if (nextIdx >= 0 && HP.nextIdx < 0 && idx >= 0) game.say('HARDPOINT MOVING SOON', '#f4f6ff');
  HP.nextIdx = nextIdx; HP.left = left;
  const h = activeHill();
  HP.counts = [0, 0];
  for (const r of game.roster) { r.onHill = !!h && !r.ent.dead && inHill(r.ent, h); if (r.onHill) HP.counts[r.team]++; }
  const [a, b] = HP.counts, contested = a > 0 && b > 0, owner = contested ? -1 : a > 0 ? 0 : b > 0 ? 1 : -1;
  // Call-outs when control changes (from your team's point of view), throttled.
  if (h && (owner !== HP.owner || contested !== HP.contested) && gameTime - HP.lastSay > 2.5) {
    if (contested) game.say('HARDPOINT CONTESTED', '#ff9a3d');
    else if (owner === viewTeam()) game.say('HARDPOINT SECURED', '#22d3ff');
    else if (owner >= 0) game.say(HP.owner === viewTeam() || HP.contested ? 'HARDPOINT LOST' : 'ENEMY HAS THE HARDPOINT', '#ff3b4e');
    if (contested || owner >= 0) HP.lastSay = gameTime;
  }
  HP.owner = owner; HP.contested = contested;
  // Scoring: a point a second for whoever holds it alone.
  if (owner >= 0 && !game.over) {
    HP.acc[owner] += dt;
    while (HP.acc[owner] >= 1) {
      HP.acc[owner] -= 1; game.scores[owner]++;
      for (const r of game.roster) if (r.onHill && r.team === owner) { r.s += HP_PTS; r.ht = (r.ht || 0) + 1; if (r.player) game.hpTick = gameTime; }
      if (game.scores[owner] >= game.limit) { game.finish(false, owner); break; }
    }
  }
}

// Colours and looks of the hills each frame (also while dead or paused).
function hpVisuals(T) {
  const on = modeOn('hp');
  const h = on ? activeHill() : null, nx = on ? (nextHill() || (HP.idx < 0 && game.live ? HP.hills[0] : null)) : null;
  for (const hill of HP.hills) {
    const vis = hill === h || hill === nx; hill.grp.visible = vis; if (!vis) continue;
    let col, line, floor;
    if (hill === h) {
      col = HP.contested ? '#ff8a2a' : HP.owner === viewTeam() ? '#22d3ff' : HP.owner >= 0 ? '#ff3b4e' : '#f4f6ff';   // nobody on it: white (contested is orange)
      line = 0.85; floor = 0.1;
    } else { col = '#8a96bd'; line = 0.6 + 0.25 * Math.sin(T * 2); floor = 0.03; }   // next / locked hill: dim, pulsing slate
    if (BRIGHTMAP.on) { floor *= 3; if (hill === h && HP.owner < 0 && !HP.contested) col = '#3b3f63'; else if (hill !== h) col = '#6d76a0'; }   // white on white can't be seen: dark slate there
    hill.floorMat.color.set(col); hill.edgeMat.color.set(col);
    hill.edgeMat.opacity = line; hill.floorMat.opacity = floor;
  }
}

// ---------------------------------------------------------------- bots: playing the objective
// Roles come from each bot's plan (06b_brain.js): most take and hold the hill; anchors hold just outside it, on the
// side the enemy comes from, to catch them before they reach it. Near the end of a hill, bots that aren't on it rotate to
// the next one; the ones on it stay until the last few seconds ("scrap time").
const _hpV = V3();
function hpRole(bot) {
  return bot.hpAnchor ? 'anchor' : 'hill';
}
// Where the enemy seems to be, from what this team knows (not their true positions); null if nothing recent.
function enemyCentroid(team) {
  const foes = knownEnemies(team, 8);
  if (!foes.length) return null;
  return foes.reduce((a, k) => a.add(k.p), V3()).multiplyScalar(1 / foes.length);
}
// A spot outside the hill with a clear view of p (an enemy on it), some cover beside it, 10-24 m away, not far from
// the bot and not on a teammate.
function clearingSpot(bot, hill, p) {
  const [px, py] = MAP.cellOf(p), [bx, by] = MAP.cellOf(bot.pos), R = Math.ceil(24 / CELL);
  let best = null, bs = -1e9;
  for (let y = Math.max(1, py - R); y < Math.min(MAP.h - 1, py + R); y++) for (let x = Math.max(1, px - R); x < Math.min(MAP.w - 1, px + R); x++) {
    if (!MAP.walkable(x, y) || VOID_NEAR[y * MAP.w + x]) continue;
    const c = MAP.toWorld(x, y), d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < 10 || d > 24 || (c.x >= hill.min.x - 1 && c.x <= hill.max.x + 1 && c.z >= hill.min.z - 1 && c.z <= hill.max.z + 1)) continue;
    if (!gridLOS(x, y, px, py) || (Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) > 6 && !gridLOS(bx, by, x, y))) continue;   // somewhere I can see from here, not a trip round the block
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c');
    const s = (cover ? 4 : 0) - Math.abs(d - 16) * 0.25 - Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) * 0.2 - bot.crowdAt(c, 4) * 6 + Math.random();
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
// Enemies known to be in a zone I want: a spot outside with a view of them, or null (nobody there, or no such spot).
function clearFirst(bot, hill, T) {
  const onHill = bot.myKnown(3).filter(k => k.p.x >= hill.min.x - 1 && k.p.x <= hill.max.x + 1 && k.p.z >= hill.min.z - 1 && k.p.z <= hill.max.z + 1);
  if (!onHill.length) return null;
  const k = onHill[0];
  if (!bot.clearSpot || T > bot.clearSpot.until || (bot.clearSpot.p.distanceTo(k.p) > 6 && !lineClear(atFloor(bot.clearSpot.s.x, 1.6, bot.clearSpot.s.z), atFloor(k.p.x, 1.5, k.p.z)))) {
    // Keep a spot that still has a view of them.
    const old = bot.clearSpot && bot.clearSpot.s, keep = old && old.distanceTo(k.p) > 8 && old.distanceTo(k.p) < 26 && lineClear(atFloor(old.x, 1.6, old.z), atFloor(k.p.x, 1.5, k.p.z));
    let spot = keep ? old : clearingSpot(bot, hill, k.p);
    if (spot && bot.onward(spot) < -0.2 && spot.distanceTo(bot.pos) > 4) spot = null;   // it's behind me: not worth turning round for
    if (spot && !bot.clearSpot) botAct('hill', 'clear-from-outside');
    bot.clearSpot = spot ? { s: spot, p: k.p.clone(), until: T + 4 } : null;
  }
  return bot.clearSpot ? { goal: bot.clearSpot.s, hill, look: atFloor(k.p.x, 1.5, k.p.z), anchor: false, clearing: true } : null;
}
// Sets bot.hpCell: a cell inside the zone that's not already taken by a teammate; reshuffled every so often so holders don't stand still.
function zoneCell(bot, hill, T) {
  if (bot.hpHill !== hill || !bot.hpCell || T > bot.hpCellUntil) {
    let best = null, bs = -1e9;
    for (const c of hill.cells) {
      let s = rand(0, 4) - bot.crowdAt(c, 4) * 10;
      s -= Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z) * 0.08;
      // Prefer spots next to something solid (cover inside the hill).
      const [cx, cy] = MAP.cellOf(c); if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(cx + a, cy + b)))) s += 3;
      if (s > bs) { bs = s; best = c; }
    }
    bot.hpHill = hill; bot.hpCell = best ? best.clone() : hill.center.clone(); bot.hpCellUntil = T + rand(5, 10);
  }
  return bot.hpCell;
}
function hpObjective(bot) {
  if (!isHP() || !game.live || game.over || !HP.hills.length) return null;
  const T = gameTime, cur = activeHill();
  let hill = cur || HP.hills[0];
  const onCur = cur && inHill(bot, cur);
  const nx = nextHill();
  if (nx && cur && bot.ab.sense > 0.3) {   // weaker players don't rotate early; they move when the hill does
    const lead = game.scores[bot.team] - game.scores[1 - bot.team];
    const enemyHolds = HP.owner === 1 - bot.team;
    if (bot.rotating === nx || !onCur || HP.left < (bot.P.leaveAt ?? (lead > 20 ? 2 : 4)) || (enemyHolds && HP.left < 8)) { hill = nx; bot.rotating = nx; }   // rotate early
  }
  if (hill !== nx) bot.rotating = null;
  // Don't trickle into a held hill one at a time: outside an enemy-held hill with no teammate nearby, wait a few
  // seconds for someone to push with (unless the hill is about to rotate anyway).
  if (bot.ab.sense > 0.55 && hill === cur && !onCur && HP.owner === 1 - bot.team && HP.left > 15) {
    const edge = Math.max(hill.w, hill.d) / 2, dH = Math.hypot(bot.pos.x - hill.center.x, bot.pos.z - hill.center.z);
    const near = bot.mates().filter(m => Math.hypot(m.pos.x - hill.center.x, m.pos.z - hill.center.z) < edge + 16).length;
    if (dH < edge + 14 && dH > edge + 3 && near === 0) {
      if (!bot.waitT) bot.waitT = T;
      if (T - bot.waitT < 3.5) return { goal: bot.pos.clone(), hill, look: atFloor(hill.center.x, 1.5, hill.center.z), anchor: false, wait: true };
    } else if (near > 0) bot.waitT = 0;
  } else bot.waitT = 0;
  // Enemies known to be on the hill: good players don't run in blind; they take a spot outside with a view of them
  // and pick them off first, then move in once it's clear (or time's running out).
  if (bot.ab.sense > 0.5 && hill === cur && !onCur && HP.left > 8) { const c = clearFirst(bot, hill, T); if (c) return c; }
  const role = hpRole(bot), ec = enemyCentroid(bot.team) || (bot.team === 0 ? V3(0, 0, -60) : V3(0, 0, 60));
  const toEnemy = _hpV.set(ec.x - hill.center.x, 0, ec.z - hill.center.z); if (toEnemy.lengthSq() < 1) toEnemy.set(0, 0, bot.team === 0 ? -1 : 1); toEnemy.normalize();
  const look = atFloor(hill.center.x + toEnemy.x * 30, 1.5, hill.center.z + toEnemy.z * 30);
  if (role === 'anchor' && hill === cur) {
    // Just outside the hill, between it and the enemy, offset to this anchor's side.
    const out = Math.max(hill.w, hill.d) / 2 + 7, side = (bot.rosterIndex % 2 ? 1 : -1) * 5;
    const g = V3(hill.center.x + toEnemy.x * out - toEnemy.z * side, 0, hill.center.z + toEnemy.z * out + toEnemy.x * side);
    const [gx, gy] = nearestWalkable(...MAP.cellOf(g)); MAP.toWorld(gx, gy, 0, g);
    // Settle there: the enemy's direction shifts all the time, the guard spot shouldn't.
    const G = bot.guard; if (G && G.hill === hill && T < G.until && G.g.distanceTo(g) < 16) return { goal: G.g, hill, look, anchor: true };
    bot.guard = { g: g.clone(), hill, until: T + 9 };
    return { goal: g, hill, look, anchor: true };
  }
  zoneCell(bot, hill, T);
  return { goal: bot.hpCell, hill, look, anchor: false };
}
// Objective score for a spawn spot: near enough to get back into the fight, never on or right beside the hill.
function hpSpawnScore(p) {
  const h = activeHill() || nextHill() || HP.hills[0]; if (!h) return 0;
  const d = Math.hypot(p.x - h.center.x, p.z - h.center.z), edge = Math.max(h.w, h.d) / 2;
  if (d < edge + 6) return -60;
  return d < 48 ? 10 - Math.abs(d - (edge + 22)) * 0.35 : -(d - 48) * 0.5;
}

addMode('hp', {
  hold: true, icon: '<path d="M12 2.500l8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500z"/><circle cx="12" cy="12" r="2.500"/>',
  name: 'HARDPOINT', title: 'Hardpoint', limit: 250, hasBox: true, goal: 'Hold the hill, it keeps moving. First to 250.',
  how: ['Hold the marked zone. It moves to a new place every minute.', 'A point a second while only your team is inside.', 'First to 250, or ahead after 10 minutes.'],
  cols: [['Time', r => clockText(r.ht || 0)]],
  build: buildHills, reset: resetHP, tick: hpTick, visuals: hpVisuals, objective: hpObjective, spawnScore: (r, p) => hpSpawnScore(p),
  // Kills on or at the hill are worth more (defending it, or clearing it).
  kill({ K, killer, victim, T }) {
    const h = activeHill(); if (!h || !(inHill(victim, h) || inHill(killer, h))) return;
    K.s += 50; if (K.player) game.objKill = { t: T, label: inHill(killer, h) && !inHill(victim, h) ? 'HARDPOINT DEFEND' : 'HARDPOINT ASSAULT' };
  },
  focus(bot) { return HP.hills.length ? { now: activeHill(), next: nextHill(), first: HP.hills[0], foe: HP.owner === 1 - bot.team, ours: HP.owner === bot.team, left: HP.left, key: 'hill' + HP.idx, name: 'the hill' } : null; },
  doing: (b, o) => o.wait ? 'Waiting for a teammate to push the hill' : o.anchor ? 'Guarding the hill approach' : inHill(b, o.hill) ? 'Holding the hill' : o.hill === activeHill() ? 'Heading to the hill' : 'Rotating to the next hill',
  // What the hill is doing, from your team's side, and how long it has left.
  box(p) {
    const h = activeHill(), mine = h && inHill(p, h) && !p.dead, nx = nextHill(), left = game.live ? HP.left : HP_FIRST;
    let stat, col, label = h ? `HARDPOINT ${h.num} · ${h.name.toUpperCase()}` : 'HARDPOINT';
    if (!game.live) { stat = 'STANDBY'; col = '#c9d2e6'; }
    else if (!h) { stat = 'ACTIVATING'; col = '#c9d2e6'; label = `HARDPOINT 1 · ${HP.hills[0].name.toUpperCase()}`; }
    else if (HP.contested) { stat = 'CONTESTED'; col = '#ff9a3d'; }
    else if (HP.owner === viewTeam()) { stat = mine ? 'SECURING' : 'DEFEND'; col = '#22d3ff'; }
    else if (HP.owner === 1 - viewTeam()) { stat = 'ATTACK'; col = '#ff3b4e'; }
    else { stat = mine ? 'CAPTURING' : 'CAPTURE'; col = '#f4f6ff'; }
    return { label: nx && h ? `NEXT: ${nx.name.toUpperCase()}` : label, stat, col, time: `0:${String(Math.ceil(left)).padStart(2, '0')}`, frac: left / (h ? HP_LIFE : HP_FIRST), locked: !h };
  },
  // A hexagon over the hill, coloured by who holds it. The next hill shows locked with its countdown.
  markers(p) {
    const h = activeHill(), nx = nextHill() || (!h && game.live ? HP.hills[0] : null), out = [];
    if (h && (p.dead || !inHill(p, h))) {
      const [col, word] = HP.contested ? ['#ff9a3d', 'CONTESTED'] : HP.owner === viewTeam() ? ['#22d3ff', 'DEFEND'] : HP.owner === 1 - viewTeam() ? ['#ff3b4e', 'ATTACK'] : ['#f4f6ff', 'CAPTURE'];
      out.push({ at: h.center, h: 2.4, shape: 'hex', text: String(h.num), col, word });
    }
    if (nx) out.push({ at: nx.center, h: 2.4, shape: 'hex', locked: true, col: '#9aa6cc', word: `${h ? 'NEXT' : 'ACTIVE IN'} ${Math.ceil(HP.left)}` });
    return out;
  },
  minimap(g, my) {   // the hill (filled, team colour) and the next one (dashed)
    const h = activeHill(), nx = nextHill() || (!h ? HP.hills[0] : null);
    if (h) { const col = HP.contested ? '255,154,61' : HP.owner === my ? '34,211,255' : HP.owner === 1 - my ? '255,59,78' : '244,246,255'; g.fillStyle = `rgba(${col},.32)`; g.fillRect(h.min.x, h.min.z, h.w, h.d); g.strokeStyle = `rgb(${col})`; g.lineWidth = 0.8; g.strokeRect(h.min.x, h.min.z, h.w, h.d); }
    if (nx) { g.setLineDash([1.6, 1.2]); g.strokeStyle = 'rgba(154,166,204,.85)'; g.lineWidth = 0.6; g.strokeRect(nx.min.x, nx.min.z, nx.w, nx.d); g.setLineDash([]); }
  },
});
MODES.hp.build(); MODES.tdm.build();   // modes in later files build themselves when they load

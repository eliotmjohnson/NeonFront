// =====================================================================  respawn selection
// A scored "influence" spawn system, modelled on how modern shooters do it:
//  - Halo 3 style influencers: enemies push spawns away, teammates pull them in ("buddy spawns"),
//    recent deaths make an area unsafe for a few seconds and the penalty fades over time.
//  - Call of Duty style safety checks: no spawning in an enemy's line of sight or right next to them,
//    and (after Activision's spawn patents) also not where an enemy is only a step or two away from seeing you,
//    so peek positions and the direction enemies face count, not just a single ray.
//  - Team "sides": your team's centroid versus the enemy's sets which half of the map is yours, so spawns
//    flip naturally as the fight moves instead of always using the same corner.
//  - A short spawn shield that breaks when you fire, and no reusing the same point twice in a row.
// Candidates are every open floor cell (not on pads, not on the void's edge), not a fixed handful of points.

const SPAWN_CANDIDATES = [];
function rebuildSpawnCandidates() {
  SPAWN_CANDIDATES.length = 0;
  for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) {
    const c = MAP.at(x, y);
    if (c !== '.' && c !== 'a' && c !== 'b') continue;
    let ok = !(MAP_DEF.noSpawn || []).some(([x1, y1, x2, y2]) => x >= x1 && x <= x2 && y >= y1 && y <= y2);
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (MAP.at(x + dx, y + dy) === '~' || MAP.at(x + dx, y + dy) === 'j') { ok = false; break; }
    if (RAMPS[MAP_DEF.floor?.[y][x]]) ok = false;   // not on a ramp
    if (ok) SPAWN_CANDIDATES.push({ x, y, p: MAP.toWorld(x, y), lastUsed: -100 });
  }
}
rebuildSpawnCandidates();
const SPAWN = {
  minEnemyDist: 22,       // never closer than this to a living enemy (m)
  sightRange: 90,         // enemies further than this can't meaningfully threaten a fresh spawn
  idealEnemyDist: [30, 55], // sweet spot: safe, but the fight is a short walk away
  deathMemory: 9,         // seconds a death keeps an area "hot"
  killerAvoid: 30,        // stay at least this far from whoever just killed you
  shield: 1.6,            // seconds of spawn protection (broken by firing)
};
const deaths = [];   // { p, t, team }
function recordDeath(victim, killer) {
  deaths.push({ victim, p: victim.pos.clone(), t: gameTime, team: victim.team, killer: killer && killer !== victim ? killer.pos.clone() : null });
  while (deaths.length > 24) deaths.shift();
}
function clearSpawnHistory() { deaths.length = 0; for (const c of SPAWN_CANDIDATES) c.lastUsed = -100; }

const _eye = V3(), _sp = V3(), _peek = V3(), _fwd = V3();
// Can this enemy see the spot now, or after a short peek (a step left, right or forward)?
function threatOf(enemy, spot) {
  _eye.set(enemy.pos.x, enemy.pos.y + 1.6, enemy.pos.z);
  if (lineClear(_eye, spot)) return 1;
  dirFrom(enemy.yaw, 0, _fwd);
  const sx = -_fwd.z, sz = _fwd.x;
  for (const [a, b] of [[2.5, 0], [-2.5, 0], [0, 3.5]]) {
    _peek.set(_eye.x + sx * a + _fwd.x * b, _eye.y, _eye.z + sz * a + _fwd.z * b);
    if (!MAP.floorUnder(_peek.x, _peek.z)) continue;
    if (lineClear(_peek, spot)) return 0.55;
  }
  return 0;
}

// Everyone against everyone: a head over a desk is in sight too (the check above looks at chest height; on Spire one in eight came back in view).
function headSeen(e, p) { _eye.set(e.pos.x, e.pos.y + (e.eye || 1.6), e.pos.z); return lineClear(_eye, _peek.set(p.x, p.y + 1.62, p.z)) || lineClear(_eye, _peek.set(p.x, p.y + 1, p.z)); }

function chooseRespawn(r) {
  const T = gameTime, team = r.team, me = r.ent;
  const enemies = ENTITIES.filter(e => !e.dead && e.clan !== me.clan), mates = ENTITIES.filter(e => !e.dead && e.clan === me.clan && e !== me);
  // Team sides: which way is "back" for my team right now.
  const cen = list => list.length ? list.reduce((a, e) => a.add(e.pos), V3()).multiplyScalar(1 / list.length) : null;
  const ec = cen(enemies), mc = cen(mates);
  let myDeath = null; for (const d of deaths) if (d.victim === me) myDeath = d;

  // Pass 1: cheap scoring with distances only.
  // Everyone against everyone: no side of the map is yours, so nothing pulls you to its far end. Twelve people leave few spots 22 m from all of them: closer ones are tried only when none of those
  // is out of everyone's sight, and the pick is among more of them, so nobody can guess where you come back (Gun Game).
  let finalists = [], last = [], unseen = []; const known = SOLO && new Map();   // unseen: nobody sees it now, but several could with one step
  for (const near of SOLO ? [22, 17, 12, 8] : [SPAWN.minEnemyDist]) {
  const scored = [];
  for (const c of SPAWN_CANDIDATES) {
    if (!MAP.walkable(c.x, c.y)) continue;   // a core, a machine or its wreck stands there in this mode
    const p = c.p;
    let nearE = 1e9, s = rand(0, 6);
    for (const e of enemies) {
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); nearE = Math.min(nearE, d);
      if (d < 40) s -= (40 - d) * 2.4;                                   // enemy influence, stronger when close
    }
    if (nearE < near) continue;
    const [lo, hi] = SPAWN.idealEnemyDist;
    s += nearE < lo ? -(lo - nearE) * 3 : nearE > hi ? -(nearE - hi) * 0.6 : 12;   // not too close, not a long hike
    // Buddy spawns: near a teammate is good, on top of one is not.
    let bestMate = 1e9;
    for (const m of mates) { const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z); bestMate = Math.min(bestMate, d); if (d < 3) s -= 25; }
    // (only teammates who aren't in a fight count: spawning on someone mid-firefight drops you into it)
    let calmMate = 1e9; for (const m of mates) if (gameTime - m.lastDamage > 3 && gameTime - m.lastFire > 2) calmMate = Math.min(calmMate, Math.hypot(m.pos.x - p.x, m.pos.z - p.z));
    if (calmMate < 1e9) s += calmMate < 6 ? 3 : calmMate < 18 ? 8 : calmMate < 30 ? 3 : 0;
    // My side of the map: behind my team relative to theirs.
    // Spawn flips: the far side from the enemy team's centre of mass is "yours". When they push into your
    // half, the best spawns move to the other end of the map, so the whole team flips with them.
    if (ec && !SOLO) s += Math.min(Math.hypot(p.x - ec.x, p.z - ec.z), 65) * 0.9;
    if (ec && mc) { const ax = mc.x - ec.x, az = mc.z - ec.z, L = Math.hypot(ax, az) || 1; s += clamp(((p.x - ec.x) * ax + (p.z - ec.z) * az) / L, -20, 40) * 0.25; }
    // Recent deaths: hot zones that cool down over a few seconds. Killers' positions count too.
    for (const d of deaths) {
      const age = T - d.t; if (age > SPAWN.deathMemory) continue;
      const k = 1 - age / SPAWN.deathMemory, dd = Math.hypot(d.p.x - p.x, d.p.z - p.z);
      if (dd < 14) s -= (14 - dd) * 3 * k;
      if (d.killer) { const kd = Math.hypot(d.killer.x - p.x, d.killer.z - p.z); if (kd < 20) s -= (20 - kd) * 2 * k; }
    }
    if (myDeath && myDeath.killer && Math.hypot(myDeath.killer.x - p.x, myDeath.killer.z - p.z) < SPAWN.killerAvoid) s -= 60;
    // Don't reuse a point that was just used.
    const used = T - c.lastUsed; if (used < 12) s -= (12 - used) * 4;
    s += rules().spawnScore(r, p);   // the mode's own wishes, e.g. a short run from the hill, never on it
    // Occupied right now.
    let blocked = false; for (const e of ENTITIES) if (!e.dead && e !== me && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 1.6) blocked = true;
    if (blocked) continue;
    scored.push({ c, s });
  }
  scored.sort((a, b) => b.s - a.s);

  // Pass 2: line-of-sight safety for the best few (expensive, so only the shortlist).
  finalists = []; if (scored.length) last = scored;
  for (const it of (SOLO ? scored : scored.slice(0, 36))) {
    _sp.set(it.c.p.x, it.c.p.y + 1.2, it.c.p.z);
    let threat = 0; if (SOLO) { let h = known.get(it.c); if (h === undefined) known.set(it.c, h = enemies.some(e => headSeen(e, it.c.p))); if (h) { it.threat = 9; continue; } }
    for (const e of enemies) {
      const d = Math.hypot(e.pos.x - _sp.x, e.pos.z - _sp.z); if (d > SPAWN.sightRange) continue;
      const t = threatOf(e, _sp);
      if (t) {
        // Facing it makes it far worse: they'd see you appear.
        dirFrom(e.yaw, 0, _fwd);
        const facing = (_fwd.x * (_sp.x - e.pos.x) + _fwd.z * (_sp.z - e.pos.z)) / (d || 1);
        threat += t * (facing > 0.5 ? 1.6 : 1);
      }
    }
    it.threat = threat; if (SOLO && threat >= 1) unseen.push(it); if (threat >= 1) continue;                           // in someone's sight: never
    finalists.push({ c: it.c, s: it.s - threat * 45 });
    if (finalists.length >= 8) break;
  }
  if (finalists.length) break;
  }
  // Fallbacks: least-bad option if every spot is watched (e.g. a 1v4 late game).
  let pool = finalists.length ? finalists : SOLO ? (unseen.length ? unseen : last).sort((a, b) => (a.threat || 0) - (b.threat || 0) || b.s - a.s).slice(0, 3) : last.slice(0, 3);
  if (!pool.length) return { p: SPAWNS[team][Math.floor(rand(0, SPAWNS[team].length))].clone(), c: null };
  pool.sort((a, b) => b.s - a.s);
  // Weighted pick among the top three so spawns stay a little unpredictable.
  pool = pool.slice(0, SOLO ? 6 : 3);
  const base = pool[pool.length - 1].s - 5, w = pool.map(x => x.s - base), sum = w.reduce((a, b) => a + b, 0);
  let roll = rand(0, sum), pick = pool[0];
  for (let i = 0; i < pool.length; i++) { roll -= w[i]; if (roll <= 0) { pick = pool[i]; break; } }
  pick.c.lastUsed = T;
  return { p: pick.c.p.clone(), c: pick.c };
}
// Face toward where the action is, but never a wall (Eliot, 2027-01-01): what counts is how far you can see across the middle of the picture, not one thin line through a gap,
// and if everything toward the enemy is close wall, any other way will do.
function spawnFacing(p, clan) {
  const enemies = ENTITIES.filter(e => !e.dead && e.clan !== clan);
  const target = enemies.length ? enemies.reduce((a, e) => a.add(e.pos), V3()).multiplyScalar(1 / enemies.length) : V3();
  const toward = yawTo(p, target), o = V3(p.x, (MAP.T ? p.y : 0) + 1.6, p.z), N = 36, far = Array.from({ length: N }, (_, i) => Math.min(rayWorld(o, dirFrom(toward + i / N * Math.PI * 2, 0), 24), 24));
  let best = toward, bestScore = -1e9;
  for (let i = 0; i < N; i++) {
    let open = 0; for (let j = -2; j <= 2; j++) open += far[(i + j + N) % N] / 5;
    const off = Math.min(i, N - i) / N * Math.PI * 2, sc = open - off * 7 - Math.max(0, 9 - open) * 4 - Math.max(0, 6 - far[i]) * 4;
    if (sc > bestScore) { bestScore = sc; best = toward + i / N * Math.PI * 2; }
  }
  return wrapAngle(best);
}

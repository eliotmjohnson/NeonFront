// =====================================================================  game mode: Gun Game (free-for-all)
// One kill, next gun. Rules as Eliot set them (2026-12-28):
//  - 12 players, everyone against everyone (`SOLO`: friend or foe goes by `clan`). A kill with each of the 14 guns, then one with the fists, and you've won; after 10 minutes whoever is furthest
//  - pistols first, then shotguns, SMGs, assault rifles, LMGs, snipers, fists last. The guns within a category are shuffled every match, the same for everyone
//  - a melee hit (still one hit) gives no gun but knocks the victim back one. No loadout, no grenades, no killstreaks (`fixed`)
//  - nobody is told that someone is on fists: to the others they stand at 14 of 15. The next gun is never shown
const GG = { order: ['pistol', 'shotgun', 'smg', 'ar', 'lmg', 'sniper'], respawn: 2, apart: 24, say: 4 };
const GUNG = { steps: [], starts: [], lead: null, said: -100 };
const ggLast = () => GUNG.steps.length - 1, ggOf = e => game.roster[e.rosterIndex]?.gg || 0;
const ggShown = (r, me) => (r.ent === me || game.over ? r.gg || 0 : Math.min(r.gg || 0, ggLast() - 1)), ggText = (r, me) => `${ggShown(r, me) + 1} / ${GUNG.steps.length}`;
// The winner, then whoever is furthest; level: more kills, then fewer deaths, then who got there earlier.
const ggWon = r => (game.over && r.ent.clan === game.winner ? 1 : 0), ggRank = me => game.roster.filter(r => !r.inactive).sort((a, b) => ggWon(b) - ggWon(a) || ggShown(b, me) - ggShown(a, me) || b.k - a.k || a.d - b.d || (a.ggT || 0) - (b.ggT || 0));
const ggGuns = e => { const id = GUNG.steps[ggOf(e)] || 'sidearm'; return [e.isPlayer ? WEAPONS[id] : botGun(id)]; };
function resetGun() {
  for (const r of game.roster) { r.gg = 0; r.ggT = 0; r.ggUp = -1; r.ggGive = false; } GUNG.lead = null; GUNG.said = -100; if (game.mode !== 'gun') return;
  GUNG.steps = [...GG.order.flatMap(c => shuffled(Object.values(WEAPONS).filter(w => w.cat === c).map(w => w.id))), 'fists']; GUNG.starts = spreadOut(12); gunVM('fists'); worldGun('fists'); androidGeo(1, false, true);
}
// Twelve places all over the map: each as far as possible from those already taken, and out of their sight where that can be had.
function spreadOut(n) {
  const L = SPAWN_CANDIDATES.map(c => c.p), eye = p => V3(p.x, p.y + 1.5, p.z), out = []; if (!L.length) return out;
  while (out.length < n) {
    let best = null, bs = -1e9; const all = shuffled(L);
    for (let i = 0; i < all.length && (i < 90 || bs < -60); i++) { const p = all[i];   // 90 are plenty, unless none of them is 9 m from everyone (Spire)
      let near = 60, seen = 0; for (const o of out) { const d = Math.hypot(o.x - p.x, o.z - p.z); near = Math.min(near, d); if (d < 70 && lineClear(eye(o), eye(p))) seen++; } const s = Math.min(near, GG.apart * 1.6) - seen * 16 + (near < 9 ? -100 : 0); if (s > bs) { bs = s; best = p; } }
    out.push(best);
  }
  return out.map(p => ({ pos: p.clone(), yaw: openYaw(p) }));
}
function openYaw(p) { let best = 0, bs = -1; const o = V3(p.x, p.y + 1.6, p.z); for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8; let s = 0; for (const a of [-0.3, 0, 0.3]) s += Math.min(30, rayWorld(o, dirFrom(y + a, 0), 30)); if (s > bs) { bs = s; best = y; } } return best; }
// The next gun, at once: the old one goes down, the new one comes up.
function ggArm(r) {
  const e = r.ent; r.ggGive = false; if (e.dead) return; e.reloading = false; e.give(ggGuns(e)); e.switchReady = gameTime + (e.weapon.swap || 0.35); e.shotWant = 0; e.punchAt = 0;
  if (e.isPlayer) { e.consumed = input.fire; play2D('swap'); } e.onSwitch(true);
}
function ggTick() {
  for (const r of game.roster) if (r.ggGive) ggArm(r);
  // The lead, from where you (or whoever you watch) stand: only clearly ahead counts, and it is only said when it changes.
  const me = game.roster[viewEnt()?.rosterIndex]; if (!me || game.over) return; const L = ggRank(me.ent).filter(r => r !== me), mine = ggShown(me, me.ent) > ggShown(L[0], me.ent), theirs = ggShown(L[0], me.ent) > ggShown(me, me.ent), was = GUNG.lead, who = me.ent;
  if (GUNG.who !== who) { GUNG.who = who; GUNG.lead = mine ? 'me' : theirs ? 'them' : null; return; }
  if (mine && was !== 'me') { GUNG.lead = 'me'; if (gameTime - GUNG.said > GG.say && me.gg > 1) { GUNG.said = gameTime; game.say(`${me.ent.weapon.short} · ${game.spectate ? me.name + ' LEADS' : 'YOU LEAD'}`, DOM_COL.ours); } }
  else if (theirs && was === 'me') { GUNG.lead = 'them'; if (gameTime - GUNG.said > GG.say) { GUNG.said = gameTime; game.say(`${L[0].name} TOOK THE LEAD`, DOM_COL.foe, true); } }
  else if (theirs) GUNG.lead = 'them';
}

addMode('gun', {
  solo: true, fixed: true, icon: '<path d="M3 20h5v-5h5v-5h5V5h3"/><path d="M17 8.500l4-3.500-4-3.500"/>',
  name: 'GUN GAME', title: 'Gun Game', goal: 'One kill, next gun. Win with your fists.',
  how: ['Everyone for themselves. Every kill gives you the next gun.', 'A melee kill gives no gun, but knocks them back one.', 'A kill with all 14 guns, then one with your fists, wins.'],
  cols: [['Gun', r => ggText(r, viewEnt())]], target: () => '14 guns, then your fists',
  reset: resetGun, tick: ggTick, guns: ggGuns, respawn: () => GG.respawn, startAt: r => GUNG.starts[game.roster.filter(q => !q.inactive).indexOf(r)],
  kill({ K, V, killer, T, weapon }) {
    if (game.over) return; const me = viewEnt();
    if (weapon === 'MELEE') { if (V.gg > 0) { V.gg--; V.ggT = T; if (V.ent === me) game.say('KNOCKED BACK ONE GUN', DOM_COL.foe, true); if (K.player) game.objKill = { t: T, label: 'KNOCKED THEM BACK', first: true }; } return; }
    if (K.gg === ggLast()) { if (weapon === 'FISTS') game.finish(false, killer.clan); return; }
    if (K.ggUp === T) return;   // two with one shot is still one gun
    K.ggUp = K.ggT = T; K.gg++; K.ggGive = true; if (K.ent === me) game.say(WEAPONS[GUNG.steps[K.gg]].name, '#ffffff');
  },
  timeUp() { game.finish(false, ggRank(null).sort((a, b) => b.gg - a.gg)[0].ent.clan); return true; },
  rank: ggRank,
  // You against the leader; if you lead, against whoever is second.
  pair(p) { const L = ggRank(p), me = game.roster[p.rosterIndex], o = L.find(r => r !== me), n = GUNG.steps.length; return [me, o].map(r => ({ name: r === me && !game.spectate ? 'You' : r.name, n: ggShown(r, p) + 1, of: n })); },
});

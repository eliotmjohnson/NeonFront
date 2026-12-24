// =====================================================================  fight sense: stay in, back off, go in or move?
// A small learned model (tools/brain/, trained on bot matches only) gives a second opinion on the rules in 06b_brain.js. It only
// speaks at moments that matter (hands ready in a new fight, hurt again, magazine empty, enemy out of sight), and only overrules the
// rules when it expects something clearly better for the team. It never touches aim, and gets nothing the player couldn't know:
// their own state, what's on their screen, their own contacts (myKnown), teammates, the score and the hill.
// Good players trust it more; weak ones (sense under FS_FROM) keep the plain rules. Misjudgement is a habit, fixed for the match.
const FS_ARMS = ['rules', 'stay', 'cover', 'push', 'move'], FS_CATS = ['ar', 'smg', 'shotgun', 'lmg', 'sniper', 'pistol'], FS_FROM = 0.25;
const FS = { net: typeof FIGHT_NET === 'undefined' ? null : FIGHT_NET, explore: 0, log: null };   // explore, log: only used by tools/brain/simulate.py

// What the choice is based on. foe: where they are (or were last seen), vel, and whether they were aiming at me.
function fightFacts(bot, lost, foe, E, cover) {
  const T = gameTime, w = bot.weapon, d = Math.hypot(foe.p.x - bot.pos.x, foe.p.z - bot.pos.z), mates = bot.mates(), near = r => mates.filter(m => Math.hypot(m.pos.x - bot.pos.x, m.pos.z - bot.pos.z) < r).length;
  const known = bot.myKnown(3).filter(k => k.e !== foe.e), hp = isHP(), h = hp ? activeHill() : null, us = bot.team, c = clamp, u = d || 1;
  const away = (foe.vel.x * (foe.p.x - bot.pos.x) + foe.vel.z * (foe.p.z - bot.pos.z)) / u;
  return [lost ? 1 : 0, bot.health / 100, bot.mag.mag / w.mag, bot.reloading ? 1 : 0, c(d / 30, 0, 2), c(d / w.reach, 0, 2), c(w.ideal / 30, 0, 1.5), ...FS_CATS.map(k => (w.cat === k ? 1 : 0)),
    c((E ? E.dealt : 0) / 100, 0, 1.5), c((E ? E.hp0 - bot.health : 0) / 100, 0, 1), E && E.theyFirst ? 1 : 0, foe.onMe ? 1 : 0, T - bot.lastDamage < 1.2 ? 1 : 0, c((E ? T - E.t0 : 0) / 5, 0, 1.5),
    c(known.filter(k => k.p.distanceTo(foe.p) < 9).length / 3, 0, 1), c(known.filter(k => k.p.distanceTo(bot.pos) < 25).length / 4, 0, 1), near(14) / 3, near(30) / 5,
    cover ? 1 : 0, cover ? c(cover.distanceTo(bot.pos) / 12, 0, 1.5) : 1, c(away / 6, -1, 1), c((foe.p.y - bot.pos.y) / 3, -1, 1),
    hp ? 1 : 0, c((game.scores[us] - game.scores[1 - us]) / game.limit * 3, -1, 1), game.timeLeft() / 600, Math.max(...game.scores) / game.limit,
    h && inHill(bot, h) ? 1 : 0, h && HP.owner === us ? 1 : 0, h && HP.owner === 1 - us ? 1 : 0, h && HP.contested ? 1 : 0, h ? HP.left / 60 : 0, h ? c(Math.hypot(h.center.x - bot.pos.x, h.center.z - bot.pos.z) / 40, 0, 1.5) : 0,
    bot.plan && bot.plan.kind === 'hill' ? 1 : 0, bot.ab.sense, bot.ab.tech, aggroNow(bot)];
}
// Expected result of each option: a plain two-layer network (W1, b1, W2, b2 as flat lists).
function fightValues(net, x) {
  const n = net.n, H = net.b1.length, h = new Array(H), out = [];
  for (let j = 0; j < H; j++) { let s = net.b1[j]; for (let i = 0; i < n; i++) s += net.W1[j * n + i] * (x[i] - net.mean[i]) / net.sd[i]; h[j] = Math.tanh(s); }
  for (let k = 0; k < FS_ARMS.length; k++) { let s = net.b2[k]; for (let j = 0; j < H; j++) s += net.W2[k * H + j] * h[j]; out.push(s); }
  return out;
}
// The choice: an index into FS_ARMS (0 = leave it to the rules). can: which options exist right now.
function fightChoice(bot, x, can) {
  if (FS.log && Math.random() < FS.explore) { const a = can.map((c, i) => (c ? i : -1)).filter(i => i >= 0), arm = a[randInt(0, a.length - 1)]; FS.log(bot, x, can, arm); return arm; }   // practice matches: try things
  const P = bot.P, sense = bot.ab.sense; if (!FS.net || P.oldFight || sense < FS_FROM) return 0;
  const v = fightValues(FS.net, x), q = P.fightHabit || (P.fightHabit = FS_ARMS.map(() => gauss())), blur = lerp(0.12, 0.02, sense), lean = (aggroNow(bot) - 0.5) * FS.net.lean;
  let best = 0, bv = v[0] + lerp(0.12, 0.02, sense);   // overruling the rules takes a clear advantage, clearer for weaker players
  for (let i = 1; i < v.length; i++) { if (!can[i]) continue; const s = v[i] + q[i] * blur + (i === 3 ? lean : i === 2 ? -lean : 0); if (s > bv) { bv = s; best = i; } }
  return best;
}

Object.assign(Bot.prototype, {
  // In a fight. Returns true when it has taken over from the rules this tick.
  fightSense(T, nt, d) {
    const E = this.eng, w = this.weapon; if (!E || this.cornerFight || this.gap || T < E.react || (!FS.net && !FS.log)) return false;
    if (w.ideal < 10 && d > w.reach * 1.25) return false;   // out-ranged short guns have their own way out of this
    const S = E.sense || (E.sense = { t: -9, hp: this.health, dry: false, arm: 0 }), dry = this.reloading || this.mag.mag <= 0;
    if (T - S.t > 0.8 && (S.t < 0 || S.hp - this.health >= 25 || (dry && !S.dry))) {
      const cover = this.findCover(nt.pos), spot = this.findFightPos(nt), hill = this.plan && this.plan.kind === 'hill' && !this.hpAnchor, look = nt.aimDir ? nt.aimDir(V3()) : dirFrom(nt.yaw, 0);
      const onMe = (look.x * (this.pos.x - nt.pos.x) + look.z * (this.pos.z - nt.pos.z)) / (d || 1) > 0.95;
      S.arm = fightChoice(this, fightFacts(this, false, { e: nt, p: nt.pos, vel: nt.vel, onMe }, E, cover), [true, true, !!cover, !hill && d > 5, !hill && !!spot && spot.distanceTo(this.pos) > 1.2]);
      S.t = T; S.hp = this.health;
      if (S.arm) botAct('sense', FS_ARMS[S.arm]);
      if (S.arm === 2) { this.cover = cover; this.pathTo(cover); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 4; this.nextCoverTry = T + 2.5; this.lieInWait = 0; botAct('cover', 'sense'); return true; }
      if (S.arm === 1 && !hill) { this.path = []; this.fightPos = null; }
      if (S.arm === 3) { this.fightPos = nt.pos.clone(); this.pathTo(nt.pos); this.nextRepath = T + 1; }
      if (S.arm === 4) { this.fightPos = spot; this.pathTo(spot); }
    }
    S.dry = dry;
    if (S.arm === 2) S.arm = 0;   // back out of cover: the rules again until the next moment that matters
    if (S.arm === 3 && T >= this.nextRepath) { if (d < 5) S.arm = 0; else { this.fightPos = nt.pos.clone(); this.pathTo(nt.pos); this.nextRepath = T + 1; } }
    return S.arm > 0 && !(this.plan && this.plan.kind === 'hill' && !this.hpAnchor);   // on the hill they still move the way hill players do
  },
  // They got out of sight: hold the angle, get to cover or go after them. True when it has decided.
  searchSense(T) {
    const L = this.lastSeen; if (!FS.net && !FS.log) return false;
    const hill = this.plan && this.plan.kind === 'hill' && !this.hpAnchor, cover = this.findCover(L.p);
    const arm = fightChoice(this, fightFacts(this, true, { e: L.e, p: L.p, vel: L.vel, onMe: L.shooting }, this.engWas, cover), [true, true, !!cover, !hill, false]);
    if (!arm) return false; botAct('sense', 'lost-' + FS_ARMS[arm]);
    if (arm === 1) this.search = { mode: 'hold', at: L.p.clone(), until: T + rand(1.5, 3.5) * (0.6 + this.style.hold) };
    else if (arm === 2) { this.cover = cover; this.pathTo(cover); this.state = 'cover'; this.coverStart = T; this.coverUntil = T + 4; this.lieInWait = T + rand(1.2, 2.2); botAct('cover', 'sense'); }
    else { this.search = { mode: 'push', at: this.predictedSpot(T) }; this.lastKnown.copy(this.search.at); }
    return true;
  },
});

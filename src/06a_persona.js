
// =====================================================================  bot players: a lobby of people, not 11 copies
// Every match each bot is a fresh player (same name: KADE-7, VEX ...): a skill rank and a playstyle. The difficulty setting is the
// lobby's average rank; like matchmaking, the lobby spreads around it (Varied spreads it wide). Everything here is
// fixed for the match, so a bot is consistent: its errors are its own (a habit of overshooting, a slow reaction),
// not dice rolled fresh every shot.
const LOBBY = {
  recruit: { mean: 0.14, sd: 0.07 }, regular: { mean: 0.4, sd: 0.1 }, veteran: { mean: 0.64, sd: 0.1 },
  master: { mean: 0.87, sd: 0.06 }, varied: { mean: 0.5, sd: 0.26 },
};
// Playstyles: what a player wants to do and how they do it. Weights are 0..1.
//   aggro: push fights · hold: wait on an angle rather than chase · obj: play the hill · flank: go wide
//   camp: sit in a power position · nade: grenade use · peek: wide swing / shoulder (bait) / jiggle
//   strafe: adad (fast flips) / wide (long strafes) / still (plant and shoot at range) · slide, jump, crouch,
//   prone: how much they like that move (rank decides whether they can pull it off) · tilt: after deaths
//   +1 gets reckless, -1 gets careful.
const PLAYSTYLES = {
  slayer:    { label: 'Slayer',    aggro: 0.85, hold: 0.2,  obj: 0.45, flank: 0.35, camp: 0,    nade: 0.5,  peek: 'wide',     strafe: 'adad',  slide: 1,   jump: 1,   crouch: 0.35, prone: 0.3,  tilt: 1 },
  anchor:    { label: 'Anchor',    aggro: 0.25, hold: 0.85, obj: 0.75, flank: 0.05, camp: 0.9,  nade: 0.6,  peek: 'shoulder', strafe: 'still', slide: 0.3, jump: 0.3, crouch: 0.9,  prone: 0.5,  tilt: -1 },
  flanker:   { label: 'Flanker',   aggro: 0.6,  hold: 0.35, obj: 0.3,  flank: 1,    camp: 0.1,  nade: 0.4,  peek: 'wide',     strafe: 'wide',  slide: 0.9, jump: 0.7, crouch: 0.3,  prone: 0.15, tilt: 1 },
  objective: { label: 'Objective', aggro: 0.5,  hold: 0.5,  obj: 1,    flank: 0.15, camp: 0.3,  nade: 0.85, peek: 'jiggle',   strafe: 'adad',  slide: 0.7, jump: 0.6, crouch: 0.5,  prone: 0.2,  tilt: 0 },
  lurker:    { label: 'Lurker',    aggro: 0.3,  hold: 0.7,  obj: 0.2,  flank: 0.75, camp: 0.7,  nade: 0.3,  peek: 'shoulder', strafe: 'still', slide: 0.4, jump: 0.3, crouch: 0.7,  prone: 0.6,  tilt: -1 },
  support:   { label: 'Support',   aggro: 0.45, hold: 0.5,  obj: 0.7,  flank: 0.1,  camp: 0.2,  nade: 1,    peek: 'jiggle',   strafe: 'wide',  slide: 0.5, jump: 0.5, crouch: 0.6,  prone: 0.3,  tilt: 0 },
};
// The guns each playstyle likes. Every match each bot rolls one of them plus a pistol and keeps both (at most one Longbow per
// team, and no two of the same gun on a team while the playstyle leaves another choice).
const STYLE_GUNS = {
  slayer: ['wasp', 'hornet', 'gemini', 'rifle', 'kodiak', 'ember'], flanker: ['wasp', 'hornet', 'gemini', 'scatter', 'rebound'], objective: ['rifle', 'kodiak', 'ember', 'hornet', 'scatter', 'rebound'],
  support: ['rifle', 'kodiak', 'ember', 'bastion', 'lancer'], anchor: ['bastion', 'cyclone', 'lancer'], lurker: ['longbow', 'lancer', 'kodiak'],
};
const GUN_CAP = { longbow: 1 };
function rollGuns(P, taken = []) {
  const ok = STYLE_GUNS[P.style].filter(id => taken.filter(t => t === id).length < (GUN_CAP[id] || 9)), fresh = ok.filter(id => !taken.includes(id)), from = fresh.length ? fresh : ok;
  P.gun = from[randInt(0, from.length - 1)]; P.pistol = Math.random() < 0.5 ? 'sidearm' : 'judge'; taken.push(P.gun);
}
const STYLE_CAP = 2;   // at most this many of one playstyle per team
const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };

// What a rank means in human terms. q: this player's own quirks (fixed normals), so two bots of the same rank still
// differ (one reacts fast but overshoots, another is slow but steady).
function botAbilities(r, q) {
  const k = x => clamp(x, 0, 1);
  return {
    think: lerp(0.16, 0.08, r),                                   // how often the brain re-reads the situation (s)
    react: lerp(0.4, 0.17, r) * (1 + q.react * 0.12),             // noticed -> hand starts moving (s)
    reactSd: lerp(0.07, 0.025, r),
    flickErr: lerp(0.4, 0.1, r),                                // landing error of a flick (share of its size, sd)
    flickBias: q.over * lerp(0.12, 0.04, r),                      // this player's own over- (+) or undershoot (-)
    flickA: lerp(0.09, 0.05, r), flickB: lerp(0.09, 0.045, r),    // Fitts' law: time = A + B * log2(1 + size / width)
    gain: lerp(2.8, 10, r),                                       // how hard the hand corrects toward the target (1/s)
    lag: lerp(0.33, 0.15, r) * (1 + q.react * 0.1),              // reaction delay to a change in a target's movement (s)
    speedErr: lerp(0.25, 0.08, r),                               // misjudges a target's speed by about this much (fraction)
    anticip: clamp(lerp(-0.1, 0.8, r) + q.tech * 0.1, 0, 0.85),  // how readily it reads a strafe rhythm and pre-empts the next swing
    handNoise: lerp(0.06, 0.013, r) * (1 + q.react * 0.1),       // hand's own aiming noise while tracking (rad); grows with turn speed
    maxTurn: lerp(6, 14, r),                                      // fastest turn (rad/s)
    tremor: lerp(0.035, 0.006, r),                               // hand wobble (rad)
    recoil: k(lerp(0.1, 0.75, r) + q.recoil * 0.1),              // how much kick it pulls down as it fires
    placement: k(lerp(0.12, 0.95, r) + q.sense * 0.1),            // crosshair on likely angles at head height
    head: clamp(lerp(0.62, 0.98, r) + q.head * 0.04, 0.5, 1.0),   // aim height on the body (share of eye height)
    sense: k(lerp(0.08, 1, r) + q.sense * 0.12),                  // game sense: reading the map, timing, safety
    tech: k(r * r * 0.55 + r * 0.45 + q.tech * 0.15),             // movement tech: slides, jump-shots, drop-shots
    notice: lerp(0.65, 1.3, r),                                   // how quickly it spots someone
    hear: lerp(0.75, 1.45, r),                                    // hearing range (x 15 m footsteps)
    adsTime: lerp(0.3, 0.17, r),                                  // raising the sights (you: 0.17 s)
    hipRange: lerp(10, 6, r),                                     // closer than this it fights from the hip
    discipline: k(lerp(0.12, 0.9, r)),                            // bursts at range instead of holding the trigger
    fireTol: lerp(2.8, 1.25, r),                                  // opens fire once the crosshair is within this many body-widths
    mistakes: lerp(1, 0.12, r),                                   // how prone to the classic mistakes
  };
}

// One bot's player for this match. rank: 0..1, style: a PLAYSTYLES key.
function makePersona(rank, style) {
  const q = { react: gauss(), over: gauss(), recoil: gauss(), sense: gauss(), tech: gauss(), head: gauss(), rhythm: rand(0.75, 1.3), phase: rand(0, 100) };
  return { rank, style, S: PLAYSTYLES[style], q, ab: botAbilities(rank, q), mood: 0, kills: 0, deaths: 0 };
}
function lobbyRanks(n, diff) {
  const L = LOBBY[diff] || LOBBY.regular;
  return Array.from({ length: n }, () => clamp(L.mean + gauss() * L.sd, 0.02, 0.99));
}
// Fresh lobby at the start of each match: ranks (team averages kept close, like matchmaking), playstyles (random,
// at most STYLE_CAP of one per team). Bots keep their names (Eliot likes them). The bot that plays your slot in
// Spectate (ACE) gets a player too.
function setupLobby(roster, level = game.spectate && settings.specLevel || settings.difficulty) {
  const bots = roster.filter(r => !r.player), diff = level in LOBBY ? level : 'regular';
  const ranks = lobbyRanks(bots.length, diff).sort((a, b) => b - a);
  // Snake draft, best first (A, B, B, A, A, B, ...), so the team averages come out close.
  const teams = [bots.filter(r => r.team === 0), bots.filter(r => r.team === 1)], give = [[], []];
  ranks.forEach((r, i) => { let t = [0, 1, 1, 0][i % 4]; if (give[t].length >= teams[t].length) t = 1 - t; give[t].push(r); });
  for (const T of [0, 1]) give[T].sort(() => Math.random() - 0.5);
  const styles = Object.keys(PLAYSTYLES);
  for (const T of [0, 1]) {
    const count = {}, guns = [];
    teams[T].forEach((r, i) => {
      let s; do s = styles[randInt(0, styles.length - 1)]; while ((count[s] || 0) >= STYLE_CAP);
      count[s] = (count[s] || 0) + 1;
      r.ent.P = makePersona(give[T][i] ?? lobbyRanks(1, diff)[0], s); rollGuns(r.ent.P, guns);
    });
  }
}
// A bot spawned outside a match (tests): an average player of the current difficulty.
function assignPersona(bot) {
  const L = LOBBY[settings.difficulty] || LOBBY.regular, styles = Object.keys(PLAYSTYLES);
  bot.P = makePersona(L.mean, styles[(Math.max(0, bot.rosterIndex) + bot.team) % styles.length]);
  rollGuns(bot.P);
}
// Mood: confidence after kills, tilt after deaths. Fades back toward calm over a couple of minutes.
function moodShift(bot, d) { const P = bot.P; if (P) P.mood = clamp(P.mood + d, -1, 1); }
// How aggressive this player is right now: their style, pushed by mood (tilted slayers get reckless, tilted
// anchors dig in).
function aggroNow(bot) {
  const P = bot.P, m = P.mood;
  return clamp(P.S.aggro + (m > 0 ? 0.25 * m : -0.25 * m * P.S.tilt) + rules().nerve(bot), 0.02, 1);
}

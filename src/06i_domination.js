// =====================================================================  game mode: Domination
// Three flags: A near Vanguard's start, B in the middle, C near Syndicate's (`dom` in each map). Rules as Eliot set them (2026-12-28):
//  - one step: stand on a flag and it's yours, 10 s alone, 6 with two, 4 with three or more. The old owner keeps earning until it flips
//  - progress stays where it was when you leave. The owner pushes it back to nothing by standing there; on an untaken flag the other team clears yours first
//  - both teams on it: nothing moves. Every 5 s each flag gives its team a point. First to 200, or ahead after 10 minutes; kills give the team nothing
const DOM_T = [10, 6, 4], DOM_PAY = 5, DOM_PTS = 200;   // DOM_PTS: personal score for taking a flag
const DOM_COL = { ours: '#22d3ff', foe: '#ff3b4e', none: '#f4f6ff', both: '#ffd23d' };
const DOM = { flags: [], root: new THREE.Group(), pay: 0, flip: false, team: [null, null] };   // flip: Vanguard's home is C now
scene.add(DOM.root);
const domLetter = {};
function flagTexture(letter) {   // a dark letter on a woven light, painted once per letter
  if (domLetter[letter]) return domLetter[letter];
  const c = document.createElement('canvas'); c.width = 192; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, 192, 128); g.fillStyle = 'rgba(255,255,255,.2)'; for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 192, 3);
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(4, 4, 184, 120); g.fillStyle = '#07090f'; g.font = '800 100px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 96, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return domLetter[letter] = t;
}
const poleMat = giLit(new THREE.MeshStandardMaterial({ color: 0x8d93a6, metalness: 0.85, roughness: 0.4 }));
// A slim pole with a small flag of light above head height (2.1 to 2.6 m: clear of the lowest roofs, 2.9). Nobody bumps into it.
function buildFlag(z) {
  const near = z.cells.reduce((a, c) => { const d = Math.hypot(c.x - z.center.x, c.z - z.center.z); return !a || d < a.d - 0.01 ? { c, d } : a; }, null), at = near ? near.c : z.center, grp = new THREE.Group(); grp.position.set(at.x, MAP.floorAt(at.x, at.z), at.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 2.62, 8), poleMat); pole.position.y = 1.31; const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.07, 12), poleMat); foot.position.y = 0.035; grp.add(pole, foot);
  const mat = new THREE.MeshBasicMaterial({ map: flagTexture(z.name), transparent: true, opacity: 0.85, depthWrite: false, fog: false }), geos = [false, true].map(back => { const q = new THREE.PlaneGeometry(0.75, 0.5, 8, 1); if (back) { q.rotateY(Math.PI); } q.translate(0.4, 2.35, 0); return q; });
  for (const q of geos) { const m = new THREE.Mesh(q, mat); m.frustumCulled = false; grp.add(m); }
  z.pole = { grp, mat, geos, base: geos.map(q => q.attributes.position.array.slice()) }; z.at = at.clone(); z.grp.add(grp); if (z.grp.position.y) grp.position.y -= z.grp.position.y;
}
function buildFlags() {
  clearZones(DOM.root); DOM.flags = (MAP_DEF.dom || []).map((h, i) => Object.assign(makeZone(h, i, DOM.root), { i })); DOM.ways = null;
  for (const f of DOM.flags) buildFlag(f);
  resetFlags();
}
function resetFlags() { DOM.pay = DOM_PAY; DOM.flip = false; DOM.team = [null, null]; for (const f of DOM.flags) Object.assign(f, { owner: -1, pt: -1, pv: 0, counts: [0, 0], both: false, due: false, hit: -100 }); for (const f of DOM.flags) f.grp.visible = false; }
const domHome = t => DOM.flags[(t === 0) !== DOM.flip ? 0 : 2];   // the outer flag on the side where this team comes from at the moment
const domHeld = t => DOM.flags.filter(f => f.owner === t).length;
const flagLook = (f, v) => f.both ? DOM_COL.both : f.owner < 0 ? DOM_COL.none : f.owner === v ? DOM_COL.ours : DOM_COL.foe;
const flagShape = (f, v) => f.owner < 0 ? 'square' : f.owner === v ? 'circle' : 'triangle';

function domTick(dt) {
  const v = viewTeam();
  for (const f of DOM.flags) {
    const n = [0, 0]; for (const r of game.roster) if (!r.inactive && !r.ent.dead && inHill(r.ent, f)) n[r.team]++;
    f.counts = n; f.both = n[0] > 0 && n[1] > 0;
    if (f.owner === v && n[1 - v]) { if (gameTime - f.hit > 6) f.due = true; f.hit = gameTime; }   // a new attack: one warning, however long it lasts
    if (f.both || (!n[0] && !n[1])) continue;
    const t = n[0] ? 0 : 1, step = dt / DOM_T[Math.min(n[t], 3) - 1];
    if (f.owner === t || (f.pt === 1 - t && f.pv > 0)) { f.pv = Math.max(0, f.pv - step); if (!f.pv) f.pt = -1; continue; }   // clear theirs first
    f.pt = t; f.pv += step;
    if (f.due && f.owner === v && f.pv > 0.04) { f.due = false; game.say('LOSING ' + f.name, DOM_COL.foe, true); }
    if (f.pv < 1) continue;
    f.owner = t; f.pt = -1; f.pv = 0; f.due = false; f.hit = -100;
    game.say(t === v ? `WE TOOK ${f.name}` : `ENEMY TOOK ${f.name}`, t === v ? DOM_COL.ours : DOM_COL.foe, t !== v);
    for (const r of game.roster) if (r.team === t && !r.inactive && !r.ent.dead && inHill(r.ent, f)) { r.s += DOM_PTS; r.fl = (r.fl || 0) + 1; if (r.player) game.setMedal('FLAG TAKEN'); }
    const [a, , c] = DOM.flags.map(q => q.owner);   // whoever holds only one outer flag comes from there
    if (a !== c) DOM.flip = a === 1 || c === 0;
  }
  DOM.pay -= dt;
  if (DOM.pay <= 0 && !game.over) {
    DOM.pay += DOM_PAY; for (const f of DOM.flags) if (f.owner >= 0) game.scores[f.owner]++;
    const [a, b] = game.scores; if (Math.max(a, b) >= game.limit) game.finish(a === b, a > b ? 0 : 1);
  }
}
function domVisuals(T) {
  const on = modeOn('dom'), v = viewTeam();
  for (const f of DOM.flags) {
    f.grp.visible = on; if (!on) continue;
    let col = flagLook(f, v); if (BRIGHTMAP.on && col === DOM_COL.none) col = '#3b3f63';
    f.floorMat.color.set(col); f.edgeMat.color.set(col); f.edgeMat.opacity = 0.85; f.floorMat.opacity = BRIGHTMAP.on ? 0.3 : 0.1; f.pole.mat.color.set(col);
    f.pole.geos.forEach((q, k) => { const a = q.attributes.position, b = f.pole.base[k]; for (let i = 0; i < a.count; i++) { const x = b[i * 3]; a.array[i * 3 + 2] = b[i * 3 + 2] + Math.sin(T * 3.2 - x * 7 + f.i) * 0.06 * x; } a.needsUpdate = true; });
  }
}

// ---------------------------------------------------------------- bots (Eliot's rule, every rank): hold two flags, the middle one and the one at home, and leave the third alone.
// The two are guarded and the ways out of the third one's side are watched. Only when two can no longer win do they go for all three, and stop as soon as two are enough again.
// All of it comes from what every player sees: the flags' colours and progress, the score, the clock, teammates on the map. Rank only decides how soon a player notices.
function twoWin(t, s = game.scores[t], e = game.scores[1 - t], left = game.timeLeft()) {   // would holding two against one still win?
  const mine = (game.limit - s) / 2, theirs = game.limit - e, n = left / DOM_PAY;
  return Math.min(mine, theirs) <= n ? mine < theirs : s + 2 * n > e + n;
}
// Good places to watch the way from one flag to another: near the route, 11 to 20 m before the flag, something to stand behind, a view up the route.
function domWay(from, to) {
  DOM.ways ||= {}; const key = from.i + '-' + to.i; if (DOM.ways[key]) return DOM.ways[key];
  const route = (findPath(...MAP.cellOf(from.at), ...MAP.cellOf(to.at)) || []).map(([x, y]) => MAP.toWorld(x, y)), len = [0]; for (let i = route.length - 1; i > 0; i--) len.push(len[len.length - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  const back = m => { for (let k = 0; k < len.length; k++) if (len[k] >= m) return route[route.length - 1 - k]; return route[0] || from.at; };
  const edge = Math.max(to.w, to.d) / 2, q = back(edge + 8), r = back(edge + 22), [qx, qy] = MAP.cellOf(q), [rx, ry] = MAP.cellOf(r), L = [];
  for (const edgy of [false, true]) if (!L.length) for (let y = qy - 3; y <= qy + 3; y++) for (let x = qx - 3; x <= qx + 3; x++) {
    if (!MAP.walkable(x, y) || (!edgy && VOID_NEAR[y * MAP.w + x])) continue; const p = MAP.toWorld(x, y); if (inHill({ pos: p }, to)) continue;
    const cover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => SOLID.includes(MAP.at(x + a, y + b)) || MAP.at(x + a, y + b) === 'c');
    L.push({ p, look: atFloor(r.x, 1.5, r.z), s: (cover ? 4 : 0) + (gridLOS(x, y, rx, ry) ? 5 : 0) - Math.hypot(x - qx, y - qy) });
  }
  L.sort((a, b) => b.s - a.s); const out = []; for (const c of L) if (out.length < 4 && out.every(o => o.p.distanceTo(c.p) > 4)) out.push(c);
  return DOM.ways[key] = out;
}
const guardLike = b => b.style.obj + b.style.hold + b.style.camp * 0.5 - b.style.flank - (b.weapons[0].cat === 'sniper' ? 0.7 : 0);
// Who does what, worked out again every second. A job: { f: flag, role: 'take' | 'guard' | 'watch' }
function domJobs(t) {
  const T = gameTime, old = DOM.team[t]; if (old && T < old.next && old.key === DOM.flags.map(f => f.owner).join()) return old;
  const J = { next: T + 1, key: DOM.flags.map(f => f.owner).join(), of: new Map(), third: old ? old.third : 0, alarm: old ? old.alarm : [0, 0, 0] };
  const F = DOM.flags, held = F.filter(f => f.owner === t), home = domHome(t), mid = F[1];
  const left = new Set(game.roster.filter(r => r.team === t && !r.player && !r.inactive && !r.ent.dead).map(r => r.ent)), you = game.roster.find(r => r.player && r.team === t && !r.inactive && !r.ent.dead);
  const dist = (b, f) => Math.hypot(b.pos.x - f.center.x, b.pos.z - f.center.z), was = b => old && old.of.get(b);
  const give = (n, f, role, score) => { if (you && inHill(you.ent, f)) n--; for (const b of [...left].sort((a, b) => score(b) - score(a)).slice(0, Math.max(0, n))) { left.delete(b); J.of.set(b, { f, role }); } };
  const near = f => b => -dist(b, f) + (was(b)?.f === f ? 12 : 0), keeper = f => b => near(f)(b) + guardLike(b) * 14;
  for (const f of F) J.alarm[f.i] = f.owner === t && (f.both || f.pv > 0) ? J.alarm[f.i] || T : 0;
  if (held.length < 2) {
    const miss = [mid, home].filter(f => f.owner !== t);
    if (!held.length && miss.length === 2) { give(T - game.start < 25 ? 2 : 1, home, 'take', near(home)); give(9, mid, 'take', near(mid)); }   // the way everyone opens: a few take the one at home, the rest run for the middle
    else { for (const f of held) give(J.alarm[f.i] ? 2 : 1, f, 'guard', keeper(f)); give(9, miss[0], 'take', near(miss[0])); }
  } else {
    // Enough? A margin both ways, so nobody turns round twice.
    const L = game.timeLeft(), s = game.scores[t], e = game.scores[1 - t];
    if (!J.third && !twoWin(t, s, e, L)) J.third = T; else if (J.third && twoWin(t, s - 4, e, L)) J.third = 0;
    const other = F.find(f => f.owner !== t);
    if (other && J.third) { const go = [...left].filter(b => b.ab.sense > 0.25 && T - J.third > lerp(22, 1, b.ab.sense)); for (const f of held) give(1, f, 'guard', b => keeper(f)(b) - (go.includes(b) ? 6 : 0)); for (const b of go) if (left.delete(b)) J.of.set(b, { f: other, role: 'take' }); }
    // Someone is on one of ours: those who notice go and help, the closest first.
    for (const f of held) if (J.alarm[f.i]) { const awake = [...left].filter(b => T - J.alarm[f.i] > lerp(5, 0.5, b.ab.sense)).sort((a, b) => dist(a, f) - dist(b, f)).slice(0, f.counts[1 - t] > 1 ? 4 : 3); for (const b of awake) { left.delete(b); J.of.set(b, { f, role: 'take' }); } }
    const front = other ? [...held].sort((a, b) => a.center.distanceTo(other.center) - b.center.distanceTo(other.center)) : held;
    front.forEach((f, i) => { if (!J.alarm[f.i]) give(i === 0 ? 2 : 1, f, 'guard', keeper(f)); });
    let k = 0; for (const b of left) J.of.set(b, { f: front[k++ % 3 === 2 && front[1] ? 1 : 0], role: 'watch', from: other || domHome(1 - t) });
  }
  return DOM.team[t] = J;
}
function domJob(bot) {
  if (!DOM.flags.length) return null;
  return domJobs(bot.team).of.get(bot) || { f: DOM.flags[1].owner === bot.team ? domHome(bot.team) : DOM.flags[1], role: 'take' };
}
function domObjective(bot) {
  if (!game.live || game.over) return null;
  const T = gameTime, J = domJob(bot); if (!J) return null; const { f, role } = J, on = inHill(bot, f);
  bot.hpAnchor = role === 'watch';
  if (role === 'watch') {
    const W = domWay(J.from, f); if (W.length) {
      const G = bot.guard; if (G && G.hill === f && T < G.until) return { goal: G.g, hill: f, look: G.look, anchor: true };
      const w = W.map(c => ({ c, s: c.s + rand(0, 5) - bot.crowdAt(c.p, 4) * 12 })).sort((a, b) => b.s - a.s)[0].c;
      bot.guard = { g: w.p, look: w.look, hill: f, until: T + rand(9, 16) }; return { goal: w.p, hill: f, look: w.look, anchor: true };
    }
  }
  if (role === 'take' && !on && f.owner !== bot.team) {
    // Not one at a time into a flag they hold: wait a moment for someone to go with.
    const edge = Math.max(f.w, f.d) / 2, dH = Math.hypot(bot.pos.x - f.center.x, bot.pos.z - f.center.z);
    if (bot.ab.sense > 0.55 && f.owner >= 0 && dH < edge + 14 && dH > edge + 3 && !bot.mates().some(m => Math.hypot(m.pos.x - f.center.x, m.pos.z - f.center.z) < edge + 16)) { bot.waitT ||= T; if (T - bot.waitT < 3.5) return { goal: bot.pos.clone(), hill: f, look: atFloor(f.center.x, 1.5, f.center.z), anchor: false, wait: true }; } else bot.waitT = 0;
  }
  if (role === 'take' && !on && bot.ab.sense > 0.5) { const c = clearFirst(bot, f, T); if (c) return c; }
  const foe = DOM.flags.find(q => q.owner === 1 - bot.team && q !== f) || domHome(1 - bot.team), dx = foe.center.x - f.center.x, dz = foe.center.z - f.center.z, l = Math.hypot(dx, dz) || 1, look = atFloor(f.center.x + dx / l * 30, 1.5, f.center.z + dz / l * 30);
  return { goal: zoneCell(bot, f, T), hill: f, look, anchor: false };
}

addMode('dom', {
  hold: true, stay: true, hasBox: true, icon: '<path d="M6 21.500V3M6 4h12.500l-3.500 4.250 3.500 4.250H6"/>',
  name: 'DOMINATION', title: 'Domination', limit: 200, goal: 'Hold two of the three flags. First to 200.',
  how: ['Stand on a flag to take it. More of you take it faster.', 'Every flag you hold gives a point every 5 seconds.', 'First to 200, or ahead after 10 minutes.'],
  cols: [['Flags', r => String(r.fl || 0)]],
  build: buildFlags, reset: resetFlags, tick: domTick, visuals: domVisuals, objective: domObjective,
  kill({ K, killer, victim, T }) {   // the team gets nothing for it, you do when it was about a flag
    const f = DOM.flags.find(q => inHill(victim, q) || inHill(killer, q)); if (!f) return;
    K.s += 50; if (K.player) game.objKill = { t: T, label: f.owner === K.team ? 'FLAG DEFEND' : 'FLAG ASSAULT' };
  },
  focus(bot) { const J = domJob(bot); return J ? { now: J.f, next: null, first: J.f, foe: J.f.owner === 1 - bot.team, ours: J.f.owner === bot.team, left: 99, key: 'flag' + J.f.i, name: 'flag ' + J.f.name, pull: 2.2 } : null; },
  lean: (bot, kind) => ({ push: 0, roam: 0, revenge: 0.3, perch: 0.4, power: 0.8, support: 0.6, flank: domJob(bot)?.role === 'take' ? 1 : 0 })[kind] ?? 1,   // nobody runs off to the third flag
  doing: (b, o) => o.wait ? `Waiting for a teammate to push ${o.hill.name}` : o.anchor ? `Watching the way to ${o.hill.name}` : o.hill.owner !== b.team ? `${inHill(b, o.hill) ? 'Taking' : 'Heading for'} ${o.hill.name}` : `Holding ${o.hill.name}`,
  // Back on the side of the flag at home; when a team loses that and gets the other one, it comes from there.
  spawnScore(r, p) {
    if (!DOM.flags.length) return 0; const h = domHome(r.team), o = domHome(1 - r.team), d = Math.hypot(p.x - h.center.x, p.z - h.center.z), e = Math.hypot(p.x - o.center.x, p.z - o.center.z); let s = 14 - Math.abs(d - 20) * 0.35 - Math.max(0, 40 - e) * 1.2;
    for (const f of DOM.flags) { const q = Math.hypot(p.x - f.center.x, p.z - f.center.z) - Math.max(f.w, f.d) / 2; if (q < 6) s -= f.owner === r.team && !f.both ? 12 : 50; }
    return s;
  },
  stripKey: p => DOM.flags.map(f => [f.owner, f.pt, Math.round(f.pv * 40), f.both, !p.dead && inHill(p, f)]).join() + viewTeam(),
  strip(g, w, p) {
    const v = viewTeam(); let on = null;
    DOM.flags.forEach((f, i) => { if (!p.dead && inHill(p, f)) on = f; g.save(); g.translate(w / 2 + (i - 1) * 58, 24); hud.sign(g, flagShape(f, v), 15, flagLook(f, v), f.name, false, f.pv, f.pt === v ? DOM_COL.ours : DOM_COL.foe); g.restore(); });
    if (!on) return;
    const mine = on.owner === v, text = on.both ? 'Contested' : mine ? on.pv > 0 ? `Securing ${on.name}` : `Holding ${on.name}` : on.pt === 1 - v ? `Clearing ${on.name}` : `Taking ${on.name}`, frac = mine ? 1 - on.pv : on.pt === v ? on.pv : 0;
    g.fillStyle = 'rgba(6,8,20,.6)'; g.fillRect(w / 2 - 70, 45, 140, 22); g.fillStyle = '#ffffff2b'; g.fillRect(w / 2 - 70, 64, 140, 3); g.fillStyle = on.both ? DOM_COL.both : DOM_COL.ours; g.fillRect(w / 2 - 70, 64, 140 * frac, 3);
    g.font = '700 13px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.fillText(text, w / 2, 60);
  },
  markers(p) {
    const v = viewTeam();
    return DOM.flags.filter(f => p.dead || !inHill(p, f)).map(f => ({ at: f.at, h: 3.1, shape: flagShape(f, v), text: f.name, col: flagLook(f, v), fill: f.pv, fillCol: f.pt === v ? DOM_COL.ours : DOM_COL.foe, word: f.both ? 'CONTESTED' : f.owner === v ? f.pt === 1 - v && f.counts[1 - v] ? 'LOSING' : 'DEFEND' : 'CAPTURE' }));
  },
  minimap(g, my) {
    for (const f of DOM.flags) {
      const col = flagLook(f, my); g.save(); g.globalAlpha = 0.28; g.fillStyle = col; g.fillRect(f.min.x, f.min.z, f.w, f.d); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 0.6; g.strokeRect(f.min.x, f.min.z, f.w, f.d);
      const m = g.getTransform(), k = 0.42; g.translate(f.center.x, f.center.z); g.rotate(-Math.atan2(m.b, m.a)); g.scale(k, k); hud.sign(g, flagShape(f, my), 10, col, f.name, false, f.pv, f.pt === my ? DOM_COL.ours : DOM_COL.foe); g.restore();
    }
  },
});
MODES.dom.build();

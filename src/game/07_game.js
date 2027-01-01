
// =====================================================================  match: 6v6 Team Deathmatch or Hardpoint (rules in 06h_hardpoint.js)
const ALLY_NAMES = ['KADE-7', 'NYX', 'ORION', 'JAX', 'REYES'], ENEMY_NAMES = ['VEX', 'HEX-9', 'ROOK', 'SABLE', 'ZERO', 'KRAIT'];   // 6 v 6
const player = new Player();
const game = {
  state: 'menu', spectate: false, roam: false, mode: 'tdm', over: false, draw: false, winner: 0, scores: [0, 0], limit: 75, length: 600, hpTick: -100,
  start: 0, end: 0, roster: [], feed: [], rewards: [], recon: [-1, -1], intel: Array.from({ length: CLANS }, () => ({ p: V3(), t: -100 })),
  streak: 0, multi: 0, lastKill: -100, lastVictim: '', lastHead: false, killerName: '',
  medal: '', medalT: -100, gain: '', gainT: -100, announce: '', announceCol: '#fff', announceT: -100,
  phase: 'intro', phaseT: 0, pings: [],

  setup() {
    this.roster = [{ name: 'YOU', team: 0, player: true, ent: player }];
    ALLY_NAMES.forEach(n => this.roster.push({ name: n, team: 0, ent: new Bot(0, n) }));
    ENEMY_NAMES.forEach(n => this.roster.push({ name: n, team: 1, ent: new Bot(1, n) }));
    this.roster.push({ name: 'ACE', team: 0, spare: true, ent: new Bot(0, 'ACE') });
    this.roster.forEach((r, i) => { r.home = i === 12 ? 0 : i > 5 ? i - 6 : i;   // each bot's own starting place, 0-5 (ACE has Vanguard's first)
      r.base = r.team; r.ent.rosterIndex = i; ENTITIES.push(r.ent); });
    this.reset();
  },
  reset() {
    hushBattle(); clearExplosives(); clearDebris(); clearSpawnHistory(); TEAM_INTEL.forEach(m => m.clear());
    this.mode = modeId(); SOLO = rules().solo; this.limit = rules().limit; this.length = this.roam ? 5999 : rules().length; for (const id in MODES) MODES[id].reset(); updateMapTexts();
    this.scores = [0, 0]; this.feed = []; this.rewards = []; this.recon = [-1, -1]; this.pings = []; this.intel.forEach(i => (i.t = -100));
    this.over = false; this.draw = false; this.start = gameTime; this.streak = 0; this.multi = 0; this.lastKill = -100; this.medalT = this.gainT = -100; this.announceT = -100;
    // You are drawn into one of the teams, and into one of its six starting places (Eliot, 2026-12-26). The bot whose place that is sits out (his idea). Spectate: always Vanguard's first, ACE's. Tests fix the draw (`window.__teamDraw`).
    const lobby = takeLobby(), [side, place] = window.__teamDraw || (this.spectate || SOLO ? [0, 0] : lobby ? [lobby.side, lobby.place] : [dice(2), dice(6)]), me = this.roster[0]; me.team = player.team = side; paintHands(side);
    // In a free-for-all everyone but you looks like Syndicate, so nobody is mistaken for a friend (Eliot); ACE is the one who sits out.
    for (const r of this.roster) if (!r.player) { const t = SOLO ? 1 : r.base, m = r.ent.model; r.team = r.ent.team = t; if (m && m.team !== t) { m.team = t; m.mesh.geometry = androidGeo(t, !!m.far, m.fists); } }
    this.place = me.home = SOLO ? 0 : place; for (const r of this.roster) r.spare = SOLO ? r.name === 'ACE' : !r.player && r.team === side && r.home === place;
    // A fresh lobby every match: each bot gets a skill rank around the difficulty and a playstyle (names stay).
    if (lobby) for (const q of this.roster) { const w = lobby.R.find(o => o.name === q.name); if (!q.player) q.ent.P = w ? w.ent.P : makePersona(0.5, 'slayer'); if (!q.player && !w) rollGuns(q.ent.P); }   // the players the menu showed you
    else setupLobby(this.roster);
    for (const r of this.roster) { r.k = r.a = r.d = r.s = r.streak = r.ht = r.fl = r.pl = 0; r.onHill = false; r.ent.dmgBy = new Map(); r.ent.pendingOrbital = false; r.respawnAt = -1; r.ent.dead = true; if (r.ent.model) r.ent.model.group.visible = false; }
    // Spectate: you sit out and the bot of your place (ACE) plays. Otherwise that bot sits out.
    for (const r of this.roster) { r.inactive = this.roam ? !r.player : this.spectate ? !!r.player : !!r.spare; r.ent.inactive = r.inactive; }
    this.lineUp(); this.again = false; $('countsub').textContent = 'HOLD FOR DEPLOYMENT';
    $('result').classList.add('hidden');
    if (this.roam) { this.phase = 'live'; this.phaseT = 1; this.start = gameTime; intro.hide(); return; }   // alone on the map: straight in
    this.phase = 'intro'; this.phaseT = 0; this.skipT = -1; intro.begin();
  },
  // Everyone lines up in their team's corner pen for the intro and countdown; every bot has its own place.
  lineUp() {
    const order = this.spectate ? [...this.roster.filter(r => r.spare), ...this.roster.filter(r => !r.spare)] : this.roster;
    for (const r of order) {
      if (r.inactive) { r.ent.spawn(V3(0, -200, 0), 0); r.ent.dead = true; r.ent.vel.set(0, 0, 0); if (r.ent.model) r.ent.model.group.visible = false; continue; }   // spawned once so its state is valid, then parked
      const s = rules().startAt?.(r) || startSlot(endOf(r.team), r.home); r.ent.spawn(s.pos.clone(), s.yaw);
    }
  },
  // Another round of the same match: back to the pens (rules().tick has set everything else), a short countdown, no intro.
  nextRound(text) {
    clearExplosives(); clearSpawnHistory(); TEAM_INTEL.forEach(m => m.clear()); this.pings = []; this.intel.forEach(i => (i.t = -100)); rebuildBarriers(); for (const r of this.roster) r.respawnAt = -1; this.lineUp();   // who died after the round's end is up again already
    this.again = true; this.phase = 'countdown'; this.phaseT = 0; this.lastCount = 0; $('cine').classList.remove('hidden'); $('cine').classList.add('off'); $('countsub').innerHTML = text; player.updateCamera(0);
  },
  get live() { return this.phase === 'live'; },
  get own() { return this.spectate || this.roam; },   // a map picked on the Spectate page: the next match and the rotation stay as they are
  // Skipping fades straight to black and into the countdown (which fades back in), instead of jumping to the intro's last shot.
  skipIntro() { if (this.phase === 'intro' && this.phaseT > 0.4 && this.phaseT < INTRO_LEN - 0.3 && this.skipT < 0) this.skipT = 0; },
  updatePhase(dt) {
    this.phaseT += dt;
    const t = this.phaseT;
    if (this.phase === 'intro') {
      introMusic(t);
      if (input.pressed.has('Space') || input.pressed.has('Enter') || input.pressed.has('Fire')) { this.skipIntro(); input.pressed.clear(); }
      if (this.skipT >= 0) {
        this.skipT += dt;
        if (this.skipT >= 0.3) this.phaseT = INTRO_LEN;   // fully black: hand over to the countdown's fade-in
        else { intro.update(this.phaseT); $('fade').style.opacity = clamp(this.skipT / 0.3, 0, 1); return; }   // after the intro's own fade
      }
      if (this.phaseT >= INTRO_LEN) { this.phase = 'countdown'; this.phaseT = 0; intro.end(); this.lastCount = 0; player.updateCamera(0); }
      else intro.update(this.phaseT);
      return;
    }
    if (this.phase === 'countdown') {
      if (!this.again) introMusic(INTRO_LEN + t, t <= dt ? 0.04 : 0.3);
      $('fade').style.opacity = clamp(1 - t / 0.45, 0, 1);
      setBarriers(1, t + INTRO_LEN);
      const n = Math.ceil(COUNT_LEN - t);
      if (n !== this.lastCount && n > 0) { this.lastCount = n; if (this.again) play2D('beep', 1, 1); }   // the music has a drum on every count
      const frac = 1 - (COUNT_LEN - t - (n - 1));
      $('count').textContent = n > 0 ? String(n) : '';
      $('count').style.transform = `translate(-50%,-50%) scale(${1.35 - 0.35 * Math.min(frac * 4, 1)})`;
      $('count').style.opacity = n > 0 ? clamp((1 - frac) * 3, 0, 1) : 0;
      $('countsub').style.opacity = 1;
      if (t >= COUNT_LEN) {
        this.phase = 'live'; this.phaseT = 0; this.start = gameTime;
        if (introM.s && audio.ctx.currentTime - introM.t0 < INTRO_LEN + COUNT_LEN) introMusic(INTRO_LEN + COUNT_LEN, 0.04);   // running late: the hit still lands on GO
        introM.free = true;
        if (!SOLO) for (const b of barriers) for (const w of b.children) if (w.material.map) burst(w.position.clone().setY(b.position.y + 1.5), TEAM_COLOR[b.userData.team], 40, 7, 0.7);
        for (const r of this.roster) if (!r.player) { r.ent.nextThink = gameTime + rand(0, 0.3); r.ent.nextGrenade = gameTime + rand(4, 10); }
        $('count').textContent = 'GO'; $('count').style.opacity = 1; $('countsub').style.opacity = 0;
      }
      return;
    }
    // Live: the GO flash fades and the barriers drop into the deck.
    if (t < 0.9) { $('count').style.opacity = clamp(1 - t / 0.9, 0, 1); $('count').style.transform = `translate(-50%,-50%) scale(${1 + t * 0.6})`; }
    else if (t - dt < 0.9) { $('count').textContent = ''; $('cine').classList.add('hidden'); }
    setBarriers(clamp(1 - t / 0.6, 0, 1), t + INTRO_LEN + COUNT_LEN);
  },
  spawn(r) {
    const { p } = chooseRespawn(r);
    r.ent.spawn(p, spawnFacing(p, r.ent.clan)); r.ent.dmgBy = new Map();
    r.ent.shieldUntil = gameTime + SPAWN.shield;
    if (r.player) hud.toast('SPAWN SHIELD · fire to drop it');
  },
  finale() { return this.over && gameTime < this.boardT; },   // over, but the end is still being shown: no scoreboard, vote or buttons yet
  timeLeft() { return this.phase !== 'live' ? this.length : Math.max(0, this.length - ((this.over ? this.end : gameTime) - this.start)); },
  notifyKilled(killer, victim, head, weaponName) {
    const T = gameTime, valid = killer && killer !== victim && killer.clan !== victim.clan;
    const V = this.roster[victim.rosterIndex];
    V.d++; V.respawnAt = this.over ? -1 : T + rules().respawn(V); recordDeath(victim, killer); V.streak = 0; rules().down({ V, victim, killer, valid });
    if (V.player) { this.streak = 0; this.killerName = valid ? killer.name : killer === victim ? 'YOUR OWN FRAG' : 'THE VOID'; }
    if (valid) {
      const K = this.roster[killer.rosterIndex];
      K.k++; K.s += head ? 150 : 100;
      // Assists: everyone else who damaged the victim in the last 10 s scores points equal to the damage they did.
      if (victim.dmgBy) for (const [src, rec] of victim.dmgBy) {
        if (src === killer || src.clan === victim.clan || T - rec.t > 10 || rec.d < 1) continue;
        const A = this.roster[src.rosterIndex], pts = Math.min(95, Math.round(rec.d));
        A.a = (A.a || 0) + 1; A.s += pts;
        if (A.player) { this.assistT = T; this.assistPts = pts; this.assistVictim = victim.name; }
      } K.streak = (K.streak || 0) + 1;
      if (!K.player && K.streak === 5 && !rules().fixed) killer.pendingOrbital = true;   // bots earn the orbital strike too
      rules().kill({ K, V, killer, victim, T, head, weapon: weaponName });
      if (K.player) {
        this.multi = T - this.lastKill < 3.5 ? this.multi + 1 : 1;
        this.lastKill = T; this.lastVictim = victim.name; this.lastHead = head; this.streak++;
        // The only kill anyone hears is your own, however you got it; quick multi-kills step up in pitch.
        play2D(head ? 'fraghead' : 'frag', 1, 2 ** ((Math.min(this.multi, 5) - 1) / 6), 0.04);
        const medals = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'FURY KILL', 'FRENZY KILL'];
        if (this.objKill?.first && this.objKill.t === T) this.setMedal(this.objKill.label);   // says more than any other medal
        else if (this.multi >= 2) this.setMedal(medals[Math.min(this.multi, 5)]);
        else if (weaponName === 'MELEE') this.setMedal('CLOSE QUARTERS');
        else if (head) this.setMedal('HEADSHOT');
        else if (this.objKill && this.objKill.t === T) this.setMedal(this.objKill.label);
        // One of each reward at a time: an unused one isn't stacked again when you reach that streak on a later life.
        if (this.streak === 3 && !rules().fixed && !this.rewards.includes('recon')) { this.rewards.push('recon'); this.say(`RECON DRONE READY · PRESS ${KEYH('streak')}`, '#22d3ff'); }
        if (this.streak === 5 && !rules().fixed && !this.rewards.includes('orbital')) { this.rewards.push('orbital'); this.say(`ORBITAL STRIKE READY · PRESS ${KEYH('streak')}`, '#ff7a1a'); }
      }
    }
    this.feed.push({ killer: valid ? killer.name : '', kt: valid ? killer.clan : 0, victim: victim.name, vt: victim.clan, weapon: valid ? (SOLO && killer.weapon.name === weaponName ? killer.weapon.short : weaponName) : killer === victim ? 'SUICIDE' : 'FELL', head, t: T });
    if (this.feed.length > 6) this.feed.shift();
    if (!this.over && valid && this.limit && this.scores[killer.team] >= this.limit) this.finish(false, killer.team);
  },
  setMedal(m) { this.medal = m; this.medalT = gameTime; },
  gained(n, what) { this.gain = `+${n} ${what}`; this.gainT = gameTime; },   // what you just picked up or earned, beside the crosshair (Eliot, 2027-01-01)
  say(text, col, bad) { this.announce = text; this.announceCol = col; this.announceT = gameTime; bad ? play2D('beep', 1.1, 0.7) : play2D('streak'); },   // bad news has a tone of its own
  reconActive(team) { return gameTime < this.recon[team]; },
  useReward(p, aim) {
    if (!this.rewards.length || p.dead || this.over) return false;
    const r = this.rewards.shift();
    if (r === 'recon') { this.recon[p.team] = gameTime + 25; this.say('RECON DRONE ONLINE', '#22d3ff'); }
    else { STRIKES.push(new OrbitalStrike(p, aim)); this.say('ORBITAL STRIKE INBOUND', '#ff7a1a'); }
    return true;
  },
  nextRewardAt() { return this.streak < 3 ? 3 : this.streak < 5 ? 5 : 0; },
  finish(draw, winner) {
    this.over = true; this.draw = draw; this.winner = winner; this.end = gameTime; this.boardT = gameTime + rules().outro(); this.vote = startVote(); this.next = null;
    play2D('kill');
    $('rtitle').textContent = draw ? 'Draw' : SOLO && winner !== viewClan() || game.spectate ? `${SOLO ? this.roster[winner].name : TEAM_NAME[winner]} won` : winner === viewClan() ? 'Match won' : 'Match lost';
    $('rtitle').style.color = draw || winner === viewClan() ? '#fff' : '#f0a391';
    $('result').classList.remove('hidden');
    input.fire = false;
    if (this.state === 'play') document.exitPointerLock?.();   // so the buttons can be clicked; the next match takes the mouse back
  },
  update(dt) {
    const T = gameTime;
    if (this.roam && this.timeLeft() < 60) this.start = gameTime;
    if (!this.over && this.live && this.timeLeft() <= 0 && !rules().timeUp()) { const [a, b] = this.scores; this.finish(a === b, a > b ? 0 : 1); }
    if (this.over) {
      if (this.moving) return;   // on its way to the next map
      const V = this.vote ||= startVote(), left = Math.ceil(Math.max(0, VOTE_T - (T - this.boardT))), to = V.opts.length > 1 ? null : V.opts[0]; voteTick(V, T - this.boardT); syncVote();
      const place = SOLO ? rules().rank(null).findIndex(r => r.ent === viewEnt()) + 1 : 0, rs = SOLO ? `${this.spectate ? viewEnt().name : 'You'} finished ${place}${['th', 'st', 'nd', 'rd'][place > 3 ? 0 : place]} of ${this.roster.filter(r => !r.inactive).length}` : `${TEAM_NAME[viewTeam()]} ${this.scores[viewTeam()]} – ${this.scores[1 - viewTeam()]} ${TEAM_NAME[1 - viewTeam()]}` + (rules().why() && `<br>${rules().why()}`);
      if ($('rsub').innerHTML !== rs) $('rsub').innerHTML = rs;
      const nx = to ? (this.spectate || sameMatch(to, { map: MAP_ID, mode: this.mode }) ? `The same again in ${left}` : `Next: ${MODES[to.mode].title} on ${mapName(to.map)} in ${left}`) : `Voting ends in ${left}`, eh = PAD.usingPad && PAD.active ? `${padGlyph('left')} ${padGlyph('right')} move &nbsp; ${KEYH('again')} select &nbsp; ${KEYH('menu')} main menu` : `${KEYH('again')} play again &nbsp; ${KEYH('loadout')} loadout &nbsp; ${KEYH('menu')} main menu`;
      if ($('enext').textContent !== nx) $('enext').textContent = nx; if ($('ehint').dataset.h !== eh) { $('ehint').dataset.h = eh; $('ehint').innerHTML = eh; }
      if (this.finale()) return;
      if (input.pressed.has('Enter') && !document.activeElement?.closest?.('#vote')) { input.pressed.delete('Enter'); this.reset(); grabMouse(true); } else if (T - this.boardT > VOTE_T) nextMatch(this.next = voteResult(V));
      return;
    }
    if (!this.live) return;
    for (const r of this.roster) if (r.respawnAt >= 0 && T >= r.respawnAt) { r.respawnAt = -1; this.spawn(r); }
    teamPings();
    rules().tick(dt);
    this.feed = this.feed.filter(f => T - f.t < 7);
  },
};

// =====================================================================  HUD
const SIGN_SIDES = { hex: 6, triangle: 3, square: 4 };   // circle: none
const _mmV = V3(), _tagV = V3(), _tagW = V3();
const hud = {
  cv: $('overlay'), g: $('overlay').getContext('2d'), cache: {}, w: 1, h: 1, dpr: 1,
  resize() { this.dpr = Math.min(devicePixelRatio || 1, 2); this.w = innerWidth; this.h = innerHeight; this.cv.width = this.w * this.dpr; this.cv.height = this.h * this.dpr; },
  set(id, v, prop = 'textContent') { const k = id + prop; if (this.cache[k] !== v) { this.cache[k] = v; if (prop === 'textContent') $(id).textContent = v; else if (prop === 'html') $(id).innerHTML = v; else $(id).style[prop] = v; } },
  show(id, on) { const k = id + ':vis'; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle('hidden', !on); } },
  toastT: -100,
  toast(t) { this.set('toast', t); this.toastT = gameTime; },
  esc: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),

  update() {
    document.body.classList.toggle('intro', game.state === 'play' && game.phase === 'intro');
    const T = gameTime, p = game.spectate ? specView() || player : player, alive = !p.dead && game.state === 'play';
    const t = Math.ceil(game.timeLeft());
    const my = viewTeam(), th = 1 - my, mc = viewClan();
    const duo = rules().pair && game.phase !== 'intro' ? rules().pair(viewEnt()) : null; this.set('sv', duo ? `${duo[0].n} / ${duo[0].of}` : String(game.scores[my])); this.set('ss', duo ? `${duo[1].n} / ${duo[1].of}` : String(game.scores[th]));
    this.show('snames', !!duo); if (duo) { this.set('svn', duo[0].name); this.set('ssn', duo[1].name); }
    this.set('timer', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    const full = game.limit || Math.max(1, game.scores[0], game.scores[1]), barA = duo ? duo[0].n / duo[0].of : game.scores[my] / full, barB = duo ? duo[1].n / duo[1].of : game.scores[th] / full;   // no limit: against whoever has more
    $('bv').firstChild.style.width = `${barA * 100}%`; $('bs').firstChild.style.width = `${barB * 100}%`;
    { const vt = my; this.show('recon', game.reconActive(vt)); if (game.reconActive(vt)) this.set('recon', TOUCH.on ? `calc(max(6px, env(safe-area-inset-top)) + ${rules().hasBox ? 112 : 46}px)` : rules().hasBox ? '180px' : '96px', 'top'), this.set('recon', `RECON DRONE ACTIVE · ${Math.ceil(game.recon[vt] - T)}`); }
    this.set('feed', game.feed.slice().reverse().map(f => `<div>${f.killer ? `<span style="color:${TEAM_CSS[f.kt === mc ? 0 : 1]}">${this.esc(f.killer)}</span> <span class="w">[${this.esc(f.weapon)}${f.head ? ' · HS' : ''}]</span> ` : `<span class="w">[${this.esc(f.weapon)}]</span> `}<span style="color:${TEAM_CSS[f.vt === mc ? 0 : 1]}">${this.esc(f.victim)}</span></div>`).join(''), 'html');

    this.show('vitals', alive); this.show('ammo', alive);
    if (alive) {
      const hp = p.health / p.maxHealth;
      this.set('hpnum', String(Math.ceil(p.health)));
      $('hpfill').style.width = `${hp * 100}%`; $('hpfill').style.background = hp > 0.5 ? '#22d3ff' : hp > 0.25 ? '#ffc83d' : '#ff3b4e';
      this.set('boost', p.boostUsed ? 'BOOST SPENT' : 'BOOST READY'); this.set('boost', p.boostUsed ? '#8f9bb3' : '#22d3ff', 'color');
      const w = p.weapon, a = p.mag, low = a.mag <= Math.max(1, w.mag / 4), heat = w.heat ? p.heatA() : -1, hc = heat < 0 ? '' : a.over ? (T * 5 % 1 < 0.5 ? '#ff3b4e' : '#ff9a5a') : heat > 0.75 ? '#ff5a2a' : heat > 0.45 ? '#ff9f3d' : '#ffffff';
      this.set('wname', w.name); this.set('mag', w.fists ? '' : heat < 0 ? String(a.mag) : `${Math.round(heat * 100)}`); this.set('mag', hc || (low ? '#ffc83d' : '#ffffff'), 'color'); this.set('res', w.fists ? '' : heat >= 0 ? (a.over ? '% LOCKED' : '% HEAT') : settings.infAmmo ? '/ ∞' : `/ ${a.reserve}`);
      const big = w.mag > 40 || heat >= 0; if ($('pips').classList.contains('heat') !== heat >= 0) $('pips').classList.toggle('heat', heat >= 0);
      if (w.fists) this.set('pips', '', 'html'); else if (heat >= 0) this.set('pips', `<u style="width:${(heat * 100).toFixed(1)}%"></u>`, 'html'); else if (big) this.set('pips', `<u style="width:${(a.mag / w.mag * 100).toFixed(1)}%"></u>`, 'html'); else this.set('pips', Array.from({ length: w.mag }, (_, i) => `<i class="${i < a.mag ? '' : 'e'}"></i>`).join(''), 'html'); this.set('pips', hc || (low ? '#ffc83d' : '#ffffff'), 'color');
      this.set('equip', rules().fixed ? '' : `Frag ×${p.grenades}`);
      const other = !game.spectate && p.weapons && p.weapons[1 - p.cur]; if ($('pips').classList.contains('bar') !== big) $('pips').classList.toggle('bar', big);
      this.set('slots', other ? `${other.short} · ${other.heat ? `${Math.round((1 - p.ammo[1 - p.cur].mag / other.mag) * 100)}%` : p.ammo[1 - p.cur].mag}` : ''); this.set('wname', '#' + w.trim.getHexString(), 'color');
      const reward = game.rewards[0];
      this.show('reward', !!reward);
      if (reward) { this.set('reward', `${KEYH('streak')} ${reward === 'recon' ? 'RECON DRONE' : 'ORBITAL STRIKE'}`, 'html'); this.set('reward', reward === 'recon' ? '#22d3ff' : '#ff7a1a', 'color'); $('reward').style.opacity = 0.6 + 0.4 * Math.sin(T * 6); }
      const nx = game.nextRewardAt();
      this.set('prog', rules().fixed ? '' : nx ? `Streak ${game.streak} / ${nx} · next: ${nx === 3 ? 'Recon Drone' : 'Orbital Strike'}` : `Streak ${game.streak}`);
      this.show('reload', p.reloading); if (p.reloading) $('reload').firstChild.style.width = `${p.reloadProgress() * 100}%`;
      const cook = p.gn && p.gn.cookT !== undefined && p.gn.held ? p.gn.cookT : -1;
      const prompt = cook >= 0 ? `COOKING ${Math.max(0, GREN_FUSE - cook).toFixed(1)}` : p.reloading ? (a.over ? 'OVERHEATED' : '') : a.mag === 0 && a.reserve === 0 ? 'NO AMMO · SWAP WEAPON' : low && heat < 0 && !w.fists ? `${KEYH('reload')} RELOAD` : scopeOn(p) && !game.spectate ? (p.winded ? 'OUT OF BREATH' : p.steady ? '' : `${KEYH('steady')} HOLD BREATH`) : '';
      this.set('prompt', prompt, 'html'); this.set('prompt', scopeOn(p) ? 'calc(50% + 31vh)' : a.over ? 'calc(50% + 48px)' : '', 'top'); this.set('prompt', cook >= 0 ? (GREN_FUSE - cook < 0.8 ? '#ff3b4e' : '#ffc83d') : a.over || a.mag === 0 && a.reserve === 0 ? '#ff3b4e' : '#ffc83d', 'color');
    } else { this.set('prompt', '', 'html'); this.show('reload', false); }

    const kp = T - game.lastKill, ap = T - (game.assistT ?? -100);
    if (ap < 1.6 && ap < kp) {   // assist popup (newer than our last kill)
      $('killpop').style.opacity = clamp((1.6 - ap) / 0.4, 0, 1);
      $('killpop').children[0].textContent = `ASSIST · ${game.assistVictim}`; $('killpop').children[1].textContent = `+${game.assistPts}`; $('killpop').children[2].textContent = '';
    } else $('killpop').style.opacity = kp < 1.6 ? clamp((1.6 - kp) / 0.4, 0, 1) : 0;
    if (kp < 1.6 && !(ap < kp)) { $('killpop').children[0].textContent = `ELIMINATED ${game.lastVictim}`; $('killpop').children[1].textContent = game.lastHead ? '+150 HEADSHOT' : '+100'; $('killpop').children[2].textContent = game.streak >= 3 ? `${game.streak} kill streak` : ''; }
    const gd = T - game.gainT; this.set('gain', gd < 1.5 && !p.dead ? game.gain : ''); $('gain').style.opacity = clamp((1.5 - gd) / 0.4, 0, 1);
    const md = T - game.medalT;
    this.set('medal', md < 1.8 ? game.medal : ''); $('medal').style.opacity = clamp((1.8 - md) / 0.4, 0, 1); $('medal').style.transform = `translateX(-50%) scale(${1 + 0.35 * clamp(1 - md / 0.15, 0, 1)})`;
    // Orbital strike danger: if you're inside a hostile strike's zone, the whole screen screams at you,
    // with an arrow pointing the quickest way out (straight away from the centre) and the distance to safety.
    let zone = null;
    for (const s of STRIKES) {
      if (s.done || s.team === p.team || s.fired >= s.lances || p.dead || game.state !== 'play') continue;   // your team's strikes can't hurt you: no warning
      const d = Math.hypot(p.pos.x - s.target.x, p.pos.z - s.target.z), edge = s.radius + s.blast;
      if (d < edge + 6 && (!zone || edge - d > zone.inside)) zone = { s, d, edge, inside: edge - d };
    }
    const inZone = zone && zone.inside > 0;
    // On a phone the red glow is part of the final picture: a page-wide blurred shadow pulsing over it held up the browser (Eliot, 2026-12-25).
    if (PHONE) finalPass.uniforms.uZone.value = inZone ? 0.72 - 0.28 * Math.cos(T * Math.PI * 2) : 0; else this.show('zonevig', !!inZone);
    this.show('zonewarn', !!zone);
    if (zone) {
      const s = zone.s, out = Math.atan2(p.pos.x - s.target.x, p.pos.z - s.target.z) || 0;
      // Arrow angle relative to where you're looking (0 = straight ahead).
      const ahead = Math.atan2(-Math.sin(p.yaw), -Math.cos(p.yaw)), rel = out - ahead;
      $('zarrow').style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(1)}deg)`;
      const tLeft = s.leadTime - s.age;
      this.set('zsub', inZone ? (tLeft > 0 ? `GET OUT · IMPACT IN ${tLeft.toFixed(1)}s` : 'GET OUT NOW') : 'DANGER ZONE NEARBY · STAY BACK');
      this.set('zdist', inZone ? `${Math.ceil(zone.inside)} m TO SAFETY` : `${Math.ceil(-zone.inside)} m FROM THE EDGE`);
      $('zonewarn').style.opacity = inZone ? 1 : 0.75;
      if (inZone && T - (this.zoneBeep || -9) > (tLeft > 0 ? 0.22 : 0.14)) { this.zoneBeep = T; play2D('beep', 1, 1.5); }
    }
    const an = T - game.announceT;
    const clear = !!zone;   // an orbital's warning has the middle of the screen to itself: other news waits (Eliot)
    this.set('announce', an < 2.6 && !clear ? game.announce : '', 'html'); this.set('announce', game.announceCol, 'color'); $('announce').style.opacity = clamp((2.6 - an) / 0.5, 0, 1);
    $('toast').style.opacity = T - this.toastT < 1.5 ? 1 : 0;

    this.show('death', game.state === 'play' && p.dead && !game.over);
    if (p.dead && !game.over) { this.set('dby', `Taken out by ${game.killerName}`); const r = game.roster[0].respawnAt; this.set('dtime', `Redeploying in ${Math.max(0, r - T).toFixed(1)}`); this.set('dload', rules().fixed ? '' : `${KEYH('loadout')} change loadout`, 'html'); }
    // The mode's own status box.
    const B = rules().hasBox && game.state === 'play' && game.phase !== 'intro' && !game.over ? rules().box(p) : null;
    this.show('hpbox', !!B && !(clear && (TOUCH.on || this.h < 600))); if (clear) this.show('recon', false);
    if (B) {
      this.set('hplabel', B.label); this.set('hpstat', B.stat); this.set('hpbox', B.col, 'color'); this.set('hptime', B.time);
      $('hpleft').style.width = `${clamp(B.frac, 0, 1) * 100}%`; $('hpbox').classList.toggle('locked', !!B.locked);
    }
    const S = rules().strip && game.state === 'play' && game.phase !== 'intro' && !game.over && !(clear && (TOUCH.on || this.h < 600));
    this.show('strip', !!S);
    if (S) { const c = $('strip'), key = rules().stripKey(p) + TOUCH.on; if (c.dataset.k !== key) { c.dataset.k = key; const g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, c.width, c.height); rules().strip(g, c.width / 2, p); } }
    // What you can do right here, or are doing.
    const U = game.state === 'play' && game.phase !== 'intro' && !game.over ? rules().prompt(p) : null; this.show('use', !!U);
    if (U) { this.set('uset', U.html, 'html'); this.show('useb', U.frac > 0); $('use').classList.toggle('busy', U.frac > 0); if (U.frac > 0) { $('usef').style.transform = `scaleX(${clamp(U.frac, 0, 1)})`; this.set('useb', U.col, 'color'); } }
    // Scoreboard: hold Tab any time in a match (alive, dead, intro, countdown), and always at match end.
    const board = game.state === 'play' && (game.over && !game.finale() || input.down.has('Tab'));
    this.show('board', board); this.show('boarddim', board); this.show('endbar', game.state === 'play' && game.over && !game.finale()); this.show('score', !game.over && !game.roam);
    const head = `<tr><th>Callsign</th><th>Rank</th><th>K</th><th>A</th><th>D</th>${rules().cols.map(c => `<th>${c[0]}</th>`).join('')}<th>Score</th></tr>`, line = r => `<tr class="${r.player ? 'me' : ''}"><td>${this.esc(r.name)}</td><td>${r.ent.P ? Math.round(r.ent.P.rank * 100) : '—'}</td><td>${r.k}</td><td>${r.a || 0}</td><td>${r.d}</td>${rules().cols.map(c => `<td>${c[1](r)}</td>`).join('')}<td>${Math.round(r.s)}</td></tr>`;
    if (board && $('board').classList.contains('one') !== SOLO) $('board').classList.toggle('one', SOLO);
    if (board && SOLO) { this.set('bvh', 'Everyone for themselves'); this.set('bvt', head + rules().rank(viewEnt()).map(line).join(''), 'html'); }
    else if (board) for (const team of [0, 1]) {
      this.set(team !== my ? 'bsh' : 'bvh', `${TEAM_NAME[team]} · ${game.scores[team]}`);
      const rows = game.roster.filter(r => r.team === team && !r.inactive).sort((a, b) => b.s - a.s);
      this.set(team !== my ? 'bst' : 'bvt', head + rows.map(line).join(''), 'html');
    }
    this.draw();
  },

  arc(cx, cy, angle, radius, color, width) {
    const g = this.g; g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    g.arc(cx, cy, radius, angle - Math.PI / 2 - 0.24, angle - Math.PI / 2 + 0.24); g.stroke();
  },
  draw() {
    const g = this.g, T = gameTime, p = game.spectate ? specTarget() || player : player, d = this.dpr;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (game.state !== 'play') return;
    const cx = this.w / 2, cy = this.h / 2;
    // Spectating: the watched bot's crosshair, aim and grenade warnings (first person only).
    const cp = game.spectate ? specView() || player : player;
    if (!cp.dead && !(game.spectate && SPEC.third)) {
      this.scopeView(g, cp, cx, cy);
      // Crosshair
      // Gap = where the edge of the bullet cone lands on screen. Uses the vertical FOV and screen height (exact);
      // multiplying the vertical angle by the aspect ratio overstated the view and drew the gap ~30% too tight.
      const spreadPx = Math.tan(THREE.MathUtils.degToRad(cp.spreadDeg())) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * cy;
      const alpha = cp.using ? 0 : (cp.weapon.dual || cp.weapon.braced ? 1 : 1 - cp.ads) * (cp.sprint ? 0.15 : 0.9);
      if (!game.over && alpha > 0.02) {
        const gap = spreadPx + 5, len = 10;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          g.lineCap = 'butt';
          g.strokeStyle = `rgba(0,0,0,${alpha * 0.6})`; g.lineWidth = 4; g.beginPath(); g.moveTo(cx + dx * gap, cy + dy * gap); g.lineTo(cx + dx * (gap + len), cy + dy * (gap + len)); g.stroke();
          g.strokeStyle = `rgba(255,255,255,${alpha})`; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + dx * gap, cy + dy * gap); g.lineTo(cx + dx * (gap + len), cy + dy * (gap + len)); g.stroke();
        }
        g.fillStyle = `rgba(255,255,255,${alpha})`; g.fillRect(cx - 1, cy - 1, 2, 2);
      } else if (cp.weapon.pellets > 1 && !game.over) { g.fillStyle = 'rgba(255,200,61,.9)'; g.fillRect(cx - 2, cy - 2, 4, 4); }
      // Spin-up and charge: an arc round the crosshair that fills up.
      const w = cp.weapon, fill = w.mode === 'spin' ? cp.spin || 0 : w.mode === 'charge' && cp.charging && cp.charging() ? cp.chargeA() : w.heat && cp.heatA() > 0.5 ? cp.heatA() : 0;
      if (fill > 0.02 && !game.over) {
        g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(cx, cy, w.braced ? 42 : 30, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
        g.strokeStyle = w.heat ? (cp.mag.over || fill > 0.85 ? '#ff3b4e' : '#ff9f3d') : fill >= 1 ? '#fff' : '#' + w.trim.getHexString(); g.beginPath(); g.arc(cx, cy, w.braced ? 42 : 30, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * fill)); g.stroke();
      }
      // Hitmarker
      const hs = T - cp.hitT;
      if (hs < 0.3) {
        const a = 1 - hs / 0.3, col = cp.hitKill ? `rgba(255,59,78,${a})` : cp.hitHead ? `rgba(255,200,61,${a})` : `rgba(255,255,255,${a})`;
        const i0 = 7, i1 = cp.hitKill ? 19 : 15; g.strokeStyle = col; g.lineWidth = cp.hitKill ? 3 : 2;
        for (const under of BRIGHTMAP.on ? [1, 0] : [0]) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.strokeStyle = under ? `rgba(0,0,0,${a * 0.6})` : col; g.lineWidth = (cp.hitKill ? 3 : 2) + under * 2; g.beginPath(); g.moveTo(cx + sx * i0, cy + sy * i0); g.lineTo(cx + sx * i1, cy + sy * i1); g.stroke(); }   // a dark edge on a white map
      }
      // Damage direction + grenade warnings
      for (const di of cp.dmgInd) {
        const a = 1 - (T - di.t) / 1.5; if (a <= 0) continue;
        const ang = wrapAngle(cp.yaw - yawTo(cp.pos, di.from));
        this.arc(cx, cy, ang, 140, `rgba(255,40,50,${a * 0.9})`, 6);
      }
      for (const gr of GRENADES) {
        if (gr.pos.distanceTo(cp.pos) > 6 || (gr.team === cp.team && gr.thrower !== cp)) continue;   // teammates' grenades can't hurt you; your own can
        const ang = wrapAngle(cp.yaw - yawTo(cp.pos, gr.pos)), b = 0.55 + 0.45 * Math.sin(T * 18);
        this.arc(cx, cy, ang, 105, `rgba(255,122,26,${b})`, 5);
        g.fillStyle = `rgba(255,122,26,${b})`; g.font = '700 22px "Chakra Petch",sans-serif'; g.textAlign = 'center';
        g.fillText('!', cx + Math.sin(ang) * 130, cy - Math.cos(ang) * 130 + 8);
      }
    }
    this.markers(g, T, p);
    this.nameTags(g, T, p, cx, cy);
    this.minimap(g, T, p);
  },
  // The full-screen scope: black all round, a fine cross with range marks and a red dot, blurred edge.
  scopeView(g, cp, cx, cy) {
    if (!cp.weapon || heldGun(cp).scope !== 'full' || cp.ads < 0.7) return;
    const on = scopeOn(cp), R = cy * 0.86;
    if (!on) { g.fillStyle = `rgba(0,0,0,${clamp((cp.ads - 0.7) / 0.23, 0, 1) * 0.85})`; g.fillRect(0, 0, this.w, this.h); return; }
    g.fillStyle = '#000'; g.beginPath(); g.rect(0, 0, this.w, this.h); g.arc(cx, cy, R, 0, Math.PI * 2, true); g.fill();
    const q = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.95)'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, R + 1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(190,240,255,.28)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R * 0.985, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.92)';
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + dx * 7, cy + dy * 7); g.lineTo(cx + dx * R, cy + dy * R); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(cx + dx * R * 0.52, cy + dy * R * 0.52); g.lineTo(cx + dx * R, cy + dy * R); g.stroke();
      g.lineWidth = 1.5; for (let i = 1; i <= 4; i++) { const k = R * 0.1 * i, t = i % 2 ? 5 : 9; g.beginPath(); g.moveTo(cx + dx * k - dy * t, cy + dy * k - dx * t); g.lineTo(cx + dx * k + dy * t, cy + dy * k + dx * t); g.stroke(); }
    }
    g.fillStyle = '#ff3b4e'; g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI * 2); g.fill();
    if (cp.breath !== undefined && cp.breath < 0.995) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(cx - 60, cy + R * 0.66, 120, 3); g.fillStyle = cp.winded ? '#ff7a1a' : '#bfefff'; g.fillRect(cx - 60, cy + R * 0.66, 120 * cp.breath, 3); }
  },
  // The mode's signs over things on the map (clamped to the screen edge when off-screen or behind you): a shape in the colour of whoever holds it,
  // what to do there and how far. shape: hex, circle, triangle or square; fill: 0..1 of the edge drawn thick (progress); locked: small, with a padlock.
  markers(g, T, p) {
    if (game.phase === 'intro' || game.over || game.state !== 'play') return;
    const list = rules().markers(p); if (!list.length) return;
    camera.updateMatrixWorld();
    for (const M of list) {
      const v = _tagV.set(M.at.x, MAP.floorAt(M.at.x, M.at.z) + M.h, M.at.z).project(camera), behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * this.w, y = (-v.y * 0.5 + 0.5) * this.h;
      if (behind) { x = this.w - x; y = this.h - y; }
      const m = 54, dx = x - this.w / 2, dy = y - this.h / 2;
      const k = Math.min((this.w / 2 - m) / Math.max(Math.abs(dx), 1e-3), (this.h / 2 - m) / Math.max(Math.abs(dy), 1e-3));
      if (behind || k < 1) { x = this.w / 2 + dx * k; y = this.h / 2 + dy * k; }
      const dist = Math.round(Math.hypot(M.at.x - p.pos.x, M.at.z - p.pos.z)), r = M.locked ? 12 : 15;
      g.save(); g.globalAlpha = M.locked ? 0.75 : 1; g.translate(x, y);
      this.sign(g, M.shape, r, M.col, M.text, M.locked, M.fill, M.fillCol);
      g.font = '700 12px "Chakra Petch",sans-serif'; g.textAlign = 'center';
      g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4;
      g.fillStyle = M.col; g.fillText(M.word, 0, r + 15); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(`${dist}m`, 0, r + 29);
      g.restore();
    }
  },
  sign(g, shape, r, col, text, locked, fill, fillCol) {
    const n = SIGN_SIDES[shape], R = shape === 'triangle' ? r * 1.3 : shape === 'square' ? r * 1.25 : r, turn = shape === 'square' ? Math.PI / 4 : 0, mid = shape === 'triangle' ? R / 4 : 0;   // a triangle turns round a point below its middle: set down by that much it stands level with the circle and the square
    g.beginPath(); if (!n) g.arc(0, 0, R, 0, Math.PI * 2); else for (let i = 0; i < n; i++) { const t = Math.PI * 2 / n * i - Math.PI / 2 + turn; g[i ? 'lineTo' : 'moveTo'](Math.cos(t) * R, Math.sin(t) * R + mid); } g.closePath();
    g.fillStyle = 'rgba(6,8,20,.55)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = col; g.stroke();
    if (fill > 0) { const len = n ? n * 2 * R * Math.sin(Math.PI / n) : Math.PI * 2 * R; g.save(); g.setLineDash([len * Math.min(fill, 1), len]); g.lineWidth = 5; g.strokeStyle = fillCol; g.stroke(); g.restore(); }
    g.fillStyle = col;
    if (locked) { g.fillRect(-5, -2, 10, 8); g.lineWidth = 2; g.beginPath(); g.arc(0, -2, 3.6, Math.PI, 0); g.stroke(); }   // padlock
    else { g.font = '800 13px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.fillText(text, 0, 5 + mid * 0.7); }
  },
  // Name tags. Teammates: always, in team colour, even through walls. Enemies: only while your crosshair is
  // on or near them with a clear line of sight, as a red diamond and name that fades a moment after you look away.
  nameTags(g, T, p, cx, cy) {
    if (game.phase === 'intro') return;
    camera.updateMatrixWorld();   // project with this frame's camera, not last frame's
    const v = _tagV, eye = camera.position;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (const r of game.roster) {
      const e = r.ent; if (r.player || e.dead || e === p) continue;
      v.set(e.pos.x, e.pos.y + e.height + 0.38, e.pos.z);
      const dist = v.distanceTo(eye);
      v.project(camera); if (v.z > 1 || v.z < -1) { if (e.clan !== p.clan) e.tagT = -100; continue; }
      const sx = (v.x * 0.5 + 0.5) * this.w, sy = (-v.y * 0.5 + 0.5) * this.h;
      if (e.clan === p.clan) {
        const a = clamp(1.25 - dist / 70, 0.45, 1);
        g.globalAlpha = a; g.font = '600 13px "Chakra Petch",sans-serif';
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(r.name, sx + 1, sy - 6 + 1); g.fillStyle = TEAM_CSS[0]; g.fillText(r.name, sx, sy - 6);   // on the HUD your side is always cyan
        g.beginPath(); g.moveTo(sx - 4, sy - 3); g.lineTo(sx + 4, sy - 3); g.lineTo(sx, sy + 2); g.closePath(); g.fill();
        continue;
      }
      // Enemy: is the crosshair close to them (closer is stricter far away) and can we actually see them?
      if (!p.dead && dist < 95) {
        const near = Math.hypot(sx - cx, sy + (this.h * 0.02) - cy) < Math.max(26, 1100 / Math.max(dist, 1));
        if (near && T - (e.tagCheck || -9) > 0.08) { e.tagCheck = T; e.tagSeen = lineClear(eye, _tagW.set(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z)); }
        if (near && e.tagSeen) e.tagT = T;
      }
      const age = T - (e.tagT ?? -100); if (age > 0.45) continue;
      g.globalAlpha = age < 0.2 ? 1 : 1 - (age - 0.2) / 0.25;
      const s = 6.5;
      g.fillStyle = TEAM_CSS[1]; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(sx, sy - 6 - s * 2); g.lineTo(sx + s, sy - 6 - s); g.lineTo(sx, sy - 6); g.lineTo(sx - s, sy - 6 - s); g.closePath(); g.stroke(); g.fill();
      g.font = '700 13px "Chakra Petch",sans-serif';
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(r.name, sx + 1, sy - 6 - s * 2 - 3 + 1); g.fillStyle = TEAM_CSS[1]; g.fillText(r.name, sx, sy - 6 - s * 2 - 3);
    }
    g.restore();
  },
  // Maps with height: higher floors are lighter.
  // CoD-style radar: a small circle centred on you that turns with your view and shows ~32 m around you.
  // Enemy gunfire leaves a red ping where it was fired from that fades out; the Recon Drone sweeps
  // around every 1.5 s and pings each enemy as the sweep passes them (no constant tracking).
  minimap(g, T, p) {
    const ti = TOUCH.on && TOUCH.insets, R = ti ? clamp(Math.min(this.w, this.h) * 0.125, 42, 80) : clamp(this.w * 0.075, 70, 96), cx = (ti ? Math.max(ti.l, 10) : 22) + R, cy = (ti ? Math.max(ti.t, 8) : 22) + R, range = rules().mapRange(p), k = R / range;
    const pos = p.pos, f = dirFrom(p.yaw, 0), rot = -Math.PI / 2 - Math.atan2(f.z, f.x);
    // The radar of whoever you are (or are spectating): their team's pings, teammates and recon. Bots get the same
    // information in code (teamPings in 06_bots.js), for both teams.
    const my = p.team ?? 0;
    // Ping bookkeeping: unsuppressed fire pings (throttled per shooter, shown to the shooter's enemies), recon pings.
    for (const r of game.roster) {
      const e = r.ent; if (e.dead || r.inactive) continue;
      if (e.lastFire > (e.pingFire || -9) && !e.weapon.fists && e.lastFire - (e.pingT || -9) >= 0.3) { e.pingFire = e.lastFire; e.pingT = e.lastFire; game.pings.push({ x: e.pos.x, z: e.pos.z, t: T, life: 2, for: SOLO ? -1 : 1 - r.team, by: e }); }   // -1: for everyone but whoever fired
    }
    const reconOn = game.reconActive(my), SW = 1.5, sweep = ((T % SW) / SW) * Math.PI * 2;
    if (reconOn) {
      const prev = game.lastSweep ?? sweep;
      const crossed = a => { const A = (a + Math.PI * 4) % (Math.PI * 2); return prev <= sweep ? A > prev && A <= sweep : A > prev || A <= sweep; };
      for (const r of game.roster) {
        const e = r.ent; if (r.team === my || e.dead || r.inactive) continue;
        if (crossed(Math.atan2(e.pos.z - pos.z, e.pos.x - pos.x))) game.pings.push({ x: e.pos.x, z: e.pos.z, t: T, life: 1.4, recon: true, for: my });
      }
    }
    game.lastSweep = reconOn ? sweep : undefined;
    game.pings = game.pings.filter(q => T - q.t < q.life);

    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = 'rgba(6,8,20,.7)'; g.fill(); g.clip();
    // World-space drawing: centre on the player, rotate so your view direction points up.
    g.translate(cx, cy); g.rotate(rot); g.scale(k, k); g.translate(-pos.x, -pos.z);
    const COL = { W: 'rgba(120,190,255,.9)', '#': 'rgba(96,110,140,.95)', H: 'rgba(150,163,190,.95)', P: 'rgba(60,74,100,.9)', m: 'rgba(80,86,98,.85)', c: 'rgba(80,86,98,.7)', L: 'rgba(140,51,255,.9)', j: 'rgba(51,255,115,.85)' };
    const [px, py] = [MAP.gx(pos.x), MAP.gy(pos.z)], rc = Math.ceil(range / CELL) + 1;
    // A phone paints the whole floor plan once and turns that picture: redrawing every square took a third of the display's time.
    const round = MAP_DEF.round;   // a map with a round edge (m from the middle): nothing outside it, a thin line of glass along it
    const tiles = (g, x0, x1, y0, y1) => {
    if (round) { g.save(); g.beginPath(); g.arc(0, 0, round, 0, 7); g.clip(); }
    for (let y = Math.max(0, y0); y <= Math.min(MAP.h - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(MAP.w - 1, x1); x++) {
        const c = MAP.at(x, y); if (c === '~') continue;
        const w = MAP.toWorld(x, y, 0, _mmV);
        const rim = round && BLOCK_AT.get(y * MAP.w + x)?.glass; g.fillStyle = !rim && COL[c] || (MAP.T ? levelCol(w.y) : 'rgba(22,28,42,.85)'); g.fillRect(w.x - CELL / 2 - 0.05, w.z - CELL / 2 - 0.05, CELL + 0.1, CELL + 0.1);
        const cut = BLOCK_AT.get(y * MAP.w + x); if (cut?.cut && !cut.sloped && !rim) { g.fillStyle = 'rgb(22,28,42)'; g.fillRect(w.x - CELL / 2 - 0.05, w.z - CELL / 2 - 0.05, CELL + 0.1, CELL + 0.1); g.fillStyle = COL[c]; g.beginPath(); for (const [X, Z] of cut.poly ||= blockPoly(cut)) g.lineTo(X, Z); g.fill(); }
      }
    if (round) { g.restore(); g.strokeStyle = COL.W; g.lineWidth = 0.7; g.beginPath(); g.arc(0, 0, round, 0, 7); g.stroke(); }
    };
    if (PHONE) {
      const o = MAP.toWorld(0, 0, 0, _mmV), X = o.x - CELL / 2, Z = o.z - CELL / 2, w = MAP.w * CELL, h = MAP.h * CELL;
      if (this.plan?.map !== MAP_ID) { const q = Math.min(10, 1600 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.ceil(w * q); c.height = Math.ceil(h * q); const p = c.getContext('2d'); p.setTransform(q, 0, 0, q, -X * q, -Z * q); tiles(p, 0, MAP.w, 0, MAP.h); this.plan = { map: MAP_ID, c, w: c.width / q, h: c.height / q }; }
      g.drawImage(this.plan.c, X, Z, this.plan.w, this.plan.h);
    } else tiles(g, Math.floor(px - rc), Math.ceil(px + rc), Math.floor(py - rc), Math.ceil(py + rc));
    // Recon sweep: a bright arm with a fading trail.
    if (reconOn) {
      for (let i = 0; i < 14; i++) {
        const a0 = sweep - i * 0.06; g.beginPath(); g.moveTo(pos.x, pos.z); g.arc(pos.x, pos.z, range * 1.5, a0 - 0.06, a0); g.closePath();
        g.fillStyle = `rgba(34,211,255,${0.22 * (1 - i / 14)})`; g.fill();
      }
    }
    if (game.phase !== 'intro') rules().minimap(g, my, p);
    for (const s of STRIKES) { g.strokeStyle = s.team !== my ? '#ff3b4e' : '#ff7a1a'; g.lineWidth = 0.7; g.beginPath(); g.arc(s.target.x, s.target.z, s.radius, 0, 7); g.stroke(); }
    // Enemy pings: solid, then fade.
    const edgeR = range - 1.6, offMap = [];
    for (const q of game.pings) {
      if ((q.for === -1 ? q.by === p : (q.for ?? 0) !== my) || (q.only && q.only !== p)) continue;
      const dx = q.x - pos.x, dz = q.z - pos.z, d = Math.hypot(dx, dz);
      if (d > edgeR) { offMap.push({ q, ang: Math.atan2(dz, dx) + rot, d }); continue; }
      const a = 1 - (T - q.t) / q.life, grow = 1 + (1 - a) * 0.4;
      g.fillStyle = `rgba(255,59,78,${(a * a * 0.95).toFixed(3)})`; g.beginPath(); g.arc(q.x, q.z, 1.25 * grow, 0, 7); g.fill();
      if (T - q.t < 0.25) { g.strokeStyle = `rgba(255,120,130,${1 - (T - q.t) / 0.25})`; g.lineWidth = 0.35; g.beginPath(); g.arc(q.x, q.z, 1.25 + (T - q.t) * 12, 0, 7); g.stroke(); }
    }
    // Teammates: always shown, live.
    for (const r of game.roster) { const e = r.ent; if (e.clan !== p.clan || e === p || e.dead || r.inactive) continue; g.fillStyle = '#22d3ff'; g.beginPath(); g.arc(e.pos.x, e.pos.z, 1.05, 0, 7); g.fill(); }
    g.restore();
    // Fixed overlay: your arrow (always points up), view cone, rim and a north marker that orbits as you turn.
    g.save(); g.translate(cx, cy);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.closePath(); g.fill();
    if (!p.dead) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5.5, 6); g.lineTo(0, 3); g.lineTo(-5.5, 6); g.closePath(); g.fill(); }
    g.strokeStyle = reconOn ? 'rgba(34,211,255,.95)' : 'rgba(34,211,255,.6)'; g.lineWidth = reconOn ? 2 : 1.5; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
    // Off-radar pings: a red chevron on the rim pointing toward where the shot came from.
    // Fades like a normal ping; nearer shots get a bigger chevron.
    for (const o of offMap) {
      const a = 1 - (T - o.q.t) / o.q.life, sz = clamp(9 - (o.d - range) * 0.08, 5, 9);
      g.save(); g.rotate(o.ang); g.translate(R - 2, 0);
      g.fillStyle = `rgba(255,59,78,${(a * a * 0.95).toFixed(3)})`;
      g.beginPath(); g.moveTo(sz * 0.55, 0); g.lineTo(-sz * 0.6, -sz * 0.7); g.lineTo(-sz * 0.25, 0); g.lineTo(-sz * 0.6, sz * 0.7); g.closePath(); g.fill();
      if (T - o.q.t < 0.25) { g.strokeStyle = `rgba(255,120,130,${1 - (T - o.q.t) / 0.25})`; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, sz + (T - o.q.t) * 30, 0, 7); g.stroke(); }
      g.restore();
    }
    const nA = rot - Math.PI / 2;
    g.fillStyle = '#e9eefc'; g.font = '700 11px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', Math.cos(nA) * (R - 9), Math.sin(nA) * (R - 9));
    g.restore();
  },
};

// =====================================================================  menu, pause, loop
const levelCol = y => { const k = (y - MAP.low) / Math.max(MAP.high - MAP.low, 1.25); return `rgba(${Math.round(lerp(14, 58, k))},${Math.round(lerp(18, 68, k))},${Math.round(lerp(30, 98, k))},.85)`; };
const clock = new THREE.Clock();
let attract = 0, tourCurve = null, tourYaw = null;
function enterPlay() {
  closeDropdowns(); input.pressed.clear();   // the press that got you here (Enter) must not also start a new match or skip the intro
  wasPlay = false;   // also when nothing was drawn during the pause (a hidden tab)
  initAudio(); setMusic(false); stageLeave();   // the menu's camera framing and your android there: left on, the view sat beside the crosshair
  game.state = 'play';
  $('menu').classList.add('hidden'); $('pause').classList.add('hidden'); $('hud').classList.remove('hidden');
  if (game.phase !== 'live') $('cine').classList.remove('hidden');
  if (game.spectate || game.over) return;   // spectating: no mouse capture, clicks switch bots; after the match the mouse is for the vote and the buttons
  grabMouse();
}
function grabMouse(quiet) {
  if (TOUCH.on || game.spectate || document.pointerLockElement || (quiet && PAD.usingPad)) return;
  const no = () => { if (!PAD.usingPad) hud.toast(quiet ? 'Click to grab the mouse again' : 'Mouse capture blocked: hold a mouse button and drag to look'); };
  try { renderer.domElement.requestPointerLock?.()?.catch?.(no); } catch (e) { no(); }
}
function pause() {
  if (game.state !== 'play') return;
  hud.show('boarddim', false);
  game.state = 'paused'; input.fire = input.ads = false; player.chargeT = -1; player.shotWant = 0; input.down.clear(); syncSettingsUI(); syncPause(); showControls(false);
  $('pause').classList.remove('hidden'); $('hud').classList.add('hidden'); $('cine').classList.add('hidden'); $('fade').style.opacity = 0; hud.show('death', false); hud.show('board', false); hud.show('endbar', false);
}
// The mouse cursor. Capturing the mouse hides it, but the browser refuses that when a controller starts or resumes the match, so it lay over the game (Eliot, 2026-12-28).
// Gone while a controller is in use (menus too), in a full-screen match, and in any match once it has lain still for 1.5 s. Moving the mouse brings it back for menus.
let mouseT = 0; addEventListener('mousemove', e => { if (e.movementX || e.movementY) mouseT = performance.now(); });
const FULL = matchMedia('(display-mode: fullscreen)');
function tickCursor() {
  const play = game.state === 'play', still = performance.now() - mouseT > 1500, full = document.fullscreenElement || FULL.matches;
  const off = !TOUCH.on && (PAD.usingPad || play && (still || full && !game.over && !game.spectate));
  if (document.body.classList.contains('nocursor') !== off) document.body.classList.toggle('nocursor', off);
  const keys = !!(PAD.usingPad || PAD.byKeys || TOUCH.on); if (document.body.classList.contains('keys') !== keys) document.body.classList.toggle('keys', keys);   // see shell.html
}
// Esc is left to the browser (it releases the mouse / leaves fullscreen); it never opens the menu.
// P opens and closes the pause menu. Losing the mouse just asks you to click back in.
document.addEventListener('pointerlockchange', () => {
  input.locked = !!document.pointerLockElement;
  if (!input.locked && !TOUCH.on && game.state === 'play' && !game.over && !PAD.usingPad && !game.spectate) { input.fire = input.ads = false; player.chargeT = -1; player.shotWant = 0; hud.toast('Click to grab the mouse again · P to pause'); }
});
addEventListener('keydown', e => {
  if (e.code === 'KeyP' && game.state === 'play') { e.preventDefault(); document.exitPointerLock?.(); pause(); return; }
  if ((e.code === 'KeyP' || e.code === 'Enter' && !e.target.closest?.('button,input,.dd')) && game.state === 'paused') { e.preventDefault(); enterPlay(); }
});
// Switching away from the game (another app or tab) still pauses it.
addEventListener('blur', () => { if (game.state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'play') pause(); });
async function enterFullscreen() {
  try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch (e) { /* not allowed here */ }
  updateFsUI();
}
function toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen?.(); else enterFullscreen(); }
function updateFsUI() { const t = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; $('pfs').textContent = t; $('fs').lastElementChild.textContent = t; refreshHints(true); }
document.addEventListener('fullscreenchange', updateFsUI);
$('pfs').addEventListener('click', toggleFullscreen);
updateFsUI(); document.body.classList.toggle('nofs', PHONE || !document.fullscreenEnabled);   // no Fullscreen buttons on phones and tablets: Add to Home Screen does that job
$('play').addEventListener('click', () => { game.spectate = false; game.roam = ROAM; goIn(settings.map, ROAM ? 'Roam alone' : MODES[modeId()].title); });
// Into a match, Spectate or Roam: the mouse and the sound now, which the browser only allows right after a click; then the map.
function goIn(map, what) { if (map !== MAP_ID) { initAudio(); grabMouse(true); } goMap(map, enterPlay, what, null, () => { if (!game.roster.length) game.setup(); else game.reset(); }); }
$('resume').addEventListener('click', enterPlay);
// Leaving a running match takes a second press, so a slip doesn't cost you the game.
let quitT = -1e9;
// Out of a match: everything stands still and fades to black as it is, pause screen or end screen included; the menu is put up behind the black, then it fades in (Eliot, 2027-01-01).
function toMenu() { if (window.__mapFirst) menuNow(); else if (!game.loading) { hushBattle(); document.exitPointerLock?.(); goMap('bay', null, '', menuNow); } }
function menuNow() {
  hushBattle(); clearExplosives(); clearDebris(); for (const r of game.roster) if (r.ent.model) r.ent.model.group.visible = false;   // nobody left standing in the menu's live map
  document.exitPointerLock?.(); game.state = 'menu'; intro.hide(); setMusic(true); hud.show('board', false); hud.show('boarddim', false); hud.show('endbar', false); hud.show('death', false);
  for (const id of ['pause', 'hud', 'result']) $(id).classList.add('hidden'); $('menu').classList.remove('hidden');
  // Back from Spectate: its map and mode were its own. After a match: on to the next one in the rotation.
  if (game.own) { game.spectate = game.roam = false; ROTA.lobby || rollLobby(); syncMenu(); } else if (game.over && game.vote && !game.vote.left) { game.vote.left = true; setNext(game.vote.opts[Math.max(0, game.vote.mine)] || nextUp()); } else { ROTA.lobby || rollLobby(); syncMenu(); }
}
function calmQuit() { quitT = -1e9; $('quit').classList.remove('warn'); $('quit').textContent = game.state === 'settings' ? 'Back' : game.over || game.roam ? 'Main menu' : 'End match'; }
$('quit').addEventListener('click', () => {
  if (game.state === 'settings') { closeMenuSettings(); return; }
  if (!game.over && !game.roam && performance.now() - quitT > 4000) { quitT = performance.now(); $('quit').classList.add('warn'); $('quit').textContent = 'Press again to end it'; setTimeout(() => { if (performance.now() - quitT > 3900) calmQuit(); }, 4000); return; }
  calmQuit(); toMenu();
});
$('again').addEventListener('click', () => { if (game.over && !game.moving && game.state === 'play') { game.reset(); grabMouse(PAD.usingPad); } });
$('emenu').addEventListener('click', toMenu); $('eload').addEventListener('click', () => openLoadout());
addEventListener('keydown', e => { if (e.code === 'KeyM' && game.state === 'play' && game.over) toMenu(); });
// What the pause screen says about the match.
function syncPause() {
  calmQuit(); if (!game.roster.length) return;
  const t = Math.ceil(game.timeLeft()), my = viewTeam(), me = game.roster[0], M = rules();
  if (!game.over) $('pload').classList.toggle('hidden', M.fixed); const duo = M.pair?.(viewEnt());
  if (game.roam) { $('pstat').innerHTML = `<div class="sc">Roaming<small>${MAP_DEF.name}</small></div><div>No bots, no clock<small>Walk, climb and shoot as you like</small></div>`; return; }
  $('pstat').innerHTML = `<div class="sc">${duo ? `${duo[0].n} – ${duo[1].n}` : `${game.scores[my]} – ${game.scores[1 - my]}`}<small>${duo ? `${duo[0].name} against ${duo[1].name}` : `${TEAM_NAME[my]} against ${TEAM_NAME[1 - my]}`}, ${M.target()}</small></div><div>${MAP_DEF.name}<small>${M.title}, ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} left</small></div>`
    + (game.spectate ? '<div>Watching bots<small>You are not in this match</small></div>' : `<div>${me.k} kills, ${me.a || 0} assists, ${me.d} deaths<small>Your match so far</small></div>`) + `<div class="how">${M.how.map(t => `<p>${t}</p>`).join('')}</div>`;
}
$('fs').addEventListener('click', toggleFullscreen);
// Main-menu Settings: the pause panel without Resume; Back returns to the main menu.
function openMenuSettings() {
  game.state = 'settings'; syncSettingsUI();
  $('ptitle').textContent = 'Settings'; $('pstat').innerHTML = ''; $('resume').classList.add('hidden'); $('pload').classList.add('hidden'); calmQuit(); showControls(false);
  $('menu').classList.add('hidden'); $('pause').classList.remove('hidden');
}
function closeMenuSettings() {
  closeDropdowns();
  game.state = 'menu'; $('pause').classList.add('hidden'); $('menu').classList.remove('hidden');
  $('ptitle').textContent = 'Paused'; $('resume').classList.remove('hidden'); $('pload').classList.remove('hidden'); calmQuit(); showControls(false);
}
$('msettings').addEventListener('click', () => { MENU.from = null; openMenuSettings(); });
// =====================================================================  loadout
// Pick a primary and a pistol. Opens from the main menu, the pause menu, or with L while you're down; what you pick is
// saved and used from your next spawn (straight away if the match hasn't started yet).
const LOAD = { from: 'menu' };
// The bars on each card, 0..1, worked out from the gun's real numbers.
function gunBars(w) {
  const shot = w.dmg * w.pellets, hits = Math.ceil(100 / shot - 1e-6), ttk = (hits - 1) * (w.hot ? (w.interval + w.hot) / 2 : w.interval), k = v => clamp(v, 0.05, 1);
  return [['Damage', k(shot / 110)], ['Kill speed', k(1 - ttk / 0.72 - (w.mode === 'spin' ? 0.15 : 0) - (w.mode === 'bolt' ? 0.05 : 0))], ['Range', k((w.fall0 + w.fall1) / 150)],
    ['Control', k(1 - (w.kickP + w.kickY) / (w.mode === 'auto' || w.mode === 'spin' ? 1.7 : 4.2))], ['Mobility', k((w.move - 0.9) / 0.17 * 0.6 + (0.4 - w.adsTime) / 0.3 * 0.4)]];
}
function buildLoadout() {
  $('guns').innerHTML = CATEGORIES.map(([cat, label]) => `<section><h3>${label}</h3><div class="pair">` + Object.values(WEAPONS).filter(w => w.cat === cat).map(w =>
    `<button class="guncard" type="button" data-gun="${w.id}"><b>${w.short}</b><small></small></button>`).join('') + '</div></section>').join('');
  for (const b of document.querySelectorAll('.guncard')) {
    // One change per press: a mouse button takes the gun as it goes down, a finger when it lifts (so the list can still be scrolled). Holding does nothing more.
    const id = b.dataset.gun; b.addEventListener('click', () => pickGun(id)); b.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) pickGun(id); });
    b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') lookGun(id); }); b.addEventListener('focus', () => { if (!TOUCH.on) lookGun(id); });
  }
}
// The gun you're looking at, turning slowly in front of you: the real first-person model, borrowed from your hands
// and put back when the loadout closes.
const SHOW = { id: null, root: new THREE.Group(), pivot: new THREE.Group(), g: null, t: 0, rootVis: true };
SHOW.root.visible = false; SHOW.root.add(SHOW.pivot); vmScene.add(SHOW.root);
{ const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.MeshBasicMaterial({ color: 0x0b0f11, transparent: true, opacity: 0.86, depthWrite: false })); back.position.z = -4; back.renderOrder = -1; SHOW.root.add(back); }
function showBack() { if (!SHOW.g) return; VM.root.add(SHOW.g.group); SHOW.g.group.visible = SHOW.g === VM.gun; SHOW.g = null; }
function showStart() { if (CH.rig) CH.rig.g.visible = false; SHOW.t = 0; SHOW.next = 0.4; GUN_SHOW.value = 1; SHOW.rootVis = VM.root.visible; VM.root.visible = false; SHOW.root.visible = true; }
function showStop() { GUN_SHOW.value = 0; vmScene.environmentIntensity = 1; showBack(); SHOW.id = null; SHOW.root.visible = false; VM.root.visible = SHOW.rootVis; }
function lookGun(id) {
  if (game.state !== 'loadout') return;
  if (SHOW.id !== id) {
    showBack(); const g = gunVM(id); SHOW.id = id; SHOW.g = g; SHOW.pivot.add(g.group); g.group.visible = true; if (g.pair) g.pair.forEach((q, i) => { q.mag.visible = true; q.slide.position.z = q.slideZ; q.o.position.set(i ? -0.06 : 0.06, i ? -0.05 : 0.05, i ? 0.16 : -0.16); q.o.rotation.set(0.1, 0, 0); });   // one ahead of the other, so you see both whole
    if (!g.box) { SHOW.pivot.rotation.set(0, 0, 0); SHOW.pivot.scale.setScalar(1); SHOW.pivot.position.set(0, 0, 0); SHOW.root.updateMatrixWorld(true); g.group.position.set(0, 0, 0); const b = new THREE.Box3().setFromObject(g.group).applyMatrix4(SHOW.root.matrixWorld.clone().invert()); g.box = { c: b.getCenter(V3()), l: b.max.z - b.min.z }; }
  }
  const w = WEAPONS[id], mine = WEAPONS[settings[w.slot]], same = mine === w, A = gunBars(w), B = gunBars(mine);
  for (const c of document.querySelectorAll('.guncard')) c.classList.toggle('look', c.dataset.gun === id);
  const cap = t => t.split(' ').map(q => /\d/.test(q) || ['SMG', 'LMG', 'DMR'].includes(q) ? q : q[0] + q.slice(1).toLowerCase()).join(' ');
  $('gunhead').innerHTML = `<h3>${hud.esc(cap(w.name))}</h3><p>${hud.esc(w.blurb)}</p>`;
  const shot = q => q.dmg * q.pellets, F = [['Damage a shot', shot, 1, v => Math.round(v)], ['Shots a minute', q => 60 / (q.hot || q.interval), 1, (v, q) => q.hot ? `${Math.round(60 / q.interval)}–${Math.round(v)}` : Math.round(v)], [w.heat ? 'Shots to lock' : 'Rounds', q => q.mag, 1, (v, q) => q.dual ? `2 × ${v / 2}` : v], [w.heat ? 'Cools in' : 'Reload', q => q.heat ? q.cool + q.coolT : q.reload, -1, v => `${(+v).toFixed(1)} s`], ['Time to aim', q => q.adsTime, -1, v => `${(+v).toFixed(2)} s`], ['Full damage to', q => q.fall0, 1, v => `${v} m`]];
  $('gunstat').innerHTML = `<p class="cmp">${same ? 'You carry this one.' : `Compared with your ${hud.esc(mine.short)}. The blue mark is the ${hud.esc(mine.short)}.`}</p><div class="bars">${A.map(([n, v], i) => `<span>${n}</span><u><s style="width:${(v * 100).toFixed(0)}%"></s>${same ? '' : `<i style="left:${(B[i][1] * 100).toFixed(0)}%"></i>`}</u>`).join('')}</div><table>${F.map(([n, f, up, fmt]) => { const a = f(w), b = f(mine), d = Math.abs(a - b) < 1e-6 ? 0 : (a - b) * up; return `<tr><td>${n}</td><td class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d ? (a > b ? '▲ ' : '▼ ') : ''}${fmt(a, w)}</td><td>${same ? '' : fmt(b, mine)}</td></tr>`; }).join('')}</table>`;
}
// The gun is centred as you see it, at every moment of its turn: between the middle of its outline and the middle of its visual weight.
// By outline alone a thin barrel counts as much as the heavy body, and the gun looks pushed to one side. On a phone it's also as large as the space allows.
const _fitV = V3(), _fitE = new THREE.Euler(), _fitB = [0, 0, 0, 0], SHOW_SWING = 0.2, SHOW_WEIGHT = 0.4;
// The outermost points of the gun in 160 directions, about the middle of its box: enough to know its outline from any side.
function showPoints(g) {
  if (g.pts) return g.pts; const all = [], pts = new Set(); SHOW.root.updateMatrixWorld(true); const inv = SHOW.pivot.matrixWorld.clone().invert();
  g.group.traverseVisible(o => { const q = o.isMesh && o.geometry?.attributes.position; if (!q) return; const m = inv.clone().multiply(o.matrixWorld); for (let i = 0; i < q.count; i += 2) all.push(V3().fromBufferAttribute(q, i).applyMatrix4(m).sub(g.box.c)); });
  // Its visual weight: the middle of all its surfaces, each counted by how much of it faces the side you look at.
  const mid = V3(), a3 = V3(), b3 = V3(), c3 = V3(); let sum = 0;
  g.group.traverseVisible(o => { const geo = o.isMesh && o.geometry, q = geo?.attributes?.position; if (!q) return; const m = inv.clone().multiply(o.matrixWorld), ix = geo.index, n = ix ? ix.count : q.count;
    for (let i = 0; i < n; i += 3) { const at = (v, k) => v.fromBufferAttribute(q, ix ? ix.getX(i + k) : i + k).applyMatrix4(m); at(a3, 0); at(b3, 1); at(c3, 2); const area = Math.abs((b3.y - a3.y) * (c3.z - a3.z) - (b3.z - a3.z) * (c3.y - a3.y)); sum += area; mid.addScaledVector(a3.add(b3).add(c3), area / 3); } });
  g.mid = mid.divideScalar(sum || 1).sub(g.box.c);
  for (let i = 0; i < 160; i++) { const y = 1 - (2 * i + 1) / 160, r = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.cos(a) * r, z = Math.sin(a) * r; let best = -1e9, at = null; for (const p of all) { const d = p.x * x + p.y * y + p.z * z; if (d > best) { best = d; at = p; } } if (at) pts.add(at); }
  return g.pts = [...pts];
}
// Outline on the screen (-1..1 each way: left, right, bottom, top) of the gun at size k, turned by yaw, its middle at x, y.
function showBounds(pts, k, yaw, x, y, H) {
  const b = _fitB; b[0] = b[2] = 1e9; b[1] = b[3] = -1e9; _fitE.set(0.1, Math.PI / 2 + 0.22 + yaw, 0);
  for (const q of pts) { const p = _fitV.copy(q).multiplyScalar(k).applyEuler(_fitE), z = Math.max(0.05, 1 - p.z) * H, u = (x + p.x) / z / vmCamera.aspect, v = (y + p.y) / z; if (u < b[0]) b[0] = u; if (u > b[1]) b[1] = u; if (v < b[2]) b[2] = v; if (v > b[3]) b[3] = v; }
  return b;
}
// Where the gun has to stand to look centred on cx, cy.
function showCentre(g, k, yaw, cx, cy, H, out) {
  const pts = showPoints(g), W = SHOW_WEIGHT;
  out.x = cx * H * vmCamera.aspect; out.y = cy * H;
  for (let i = 0; i < 4; i++) { const b = showBounds(pts, k, yaw, out.x, out.y, H), p = _fitV.copy(g.mid).multiplyScalar(k).applyEuler(_fitE), z = (1 - p.z) * H, u = (out.x + p.x) / z / vmCamera.aspect, v = (out.y + p.y) / z;
    out.x += (cx - (b[0] + b[1]) / 2 * (1 - W) - u * W) * H * vmCamera.aspect; out.y += (cy - (b[2] + b[3]) / 2 * (1 - W) - v * W) * H; }
  return out;
}
const _showAt = { x: 0, y: 0 };
// A photo-studio light for a phone's small picture: a big lamp from the viewer's side, a rim behind, and a lighter backdrop.
function showLight() { const L = VM.lights; L.key.position.set(-0.5, 0.9, 1); L.key.color.set(0xfff4e6); L.key.intensity = 3; L.sky.color.set(0xe6ecf4); L.sky.intensity = 1.3; L.edge.intensity = 1.4; vmScene.environmentIntensity = 1.6; SHOW.root.children[1].material.color.set(0x1f292f); }
function showFit(g, L, R, T, B, H) {   // the largest size at which the whole gun stays inside, however far it has turned
  const pts = showPoints(g), key = [SHOW.id, L, R, T, B, innerWidth, innerHeight].join(); if (SHOW.fitKey === key) return SHOW.fit; SHOW.fitKey = key;
  const cx = (L + R) / innerWidth - 1, cy = 1 - (T + B) / innerHeight, hw = (R - L) / innerWidth, hh = (B - T) / innerHeight;
  const fits = k => [-SHOW_SWING, 0, SHOW_SWING].every(yaw => { const p = showCentre(g, k, yaw, cx, cy, H, _showAt), b = showBounds(pts, k, yaw, p.x, p.y, H); return b[0] >= cx - hw && b[1] <= cx + hw && b[2] >= cy - hh && b[3] <= cy + hh; });
  let k = 2.6; while (k > 0.1 && !fits(k)) k *= 0.97;
  return SHOW.fit = k;
}
function showTick(dt) {
  const g = SHOW.g; if (!g) return; SHOW.t += dt; if (g.hot) heatLook(g, 0.55 + 0.25 * Math.sin(SHOW.t * 1.3));
  // Build the guns you haven't looked at yet, one at a time, so that choosing one never makes the picture stall.
  if (SHOW.t > SHOW.next) { const id = Object.keys(WEAPONS).find(k => !VM.guns[k]?.ready); SHOW.next = id ? SHOW.t + 0.12 : Infinity; if (id) gunVM(id).group.visible = false; }
  const H = Math.tan(vmCamera.fov * Math.PI / 360), d = 1, w = 2 * H * vmCamera.aspect * d, side = $('gunhead').getBoundingClientRect(), stat = $('gunstat').getBoundingClientRect();
  const small = PHONE && stat.top > side.bottom + 40, edge = small ? 10 : 0, L = side.left + edge, R = side.right - (small ? Math.max(10, TOUCH.insets.r) : 0), T = side.bottom + (small ? 4 : 0), B = stat.top - (small ? 6 : 0);
  const k = small ? showFit(g, L, R, T, B, H) : Math.min(1.5, side.width / innerWidth * w * 0.8 / g.box.l);
  const slow = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : Math.sin(SHOW.t * 0.45) * (small ? SHOW_SWING : 0.42); if (PHONE) showLight();
  const at = showCentre(g, k, slow, (L + R) / innerWidth - 1, 1 - (T + B) / innerHeight, H, _showAt);
  SHOW.pivot.scale.setScalar(k); SHOW.pivot.rotation.set(0.1, Math.PI / 2 + 0.22 + slow, 0, 'XYZ');
  SHOW.pivot.position.set(at.x, at.y, -d).sub(g.box.c.clone().multiplyScalar(k).applyEuler(SHOW.pivot.rotation));
}
const gunCount = w => w.heat ? 'Heat' : w.dual ? `2 × ${w.mag / 2}` : `${w.mag} rounds`;
function pickGun(id) {
  const w = WEAPONS[id]; if (settings[w.slot] === id) { lookGun(id); return; } settings[w.slot] = id; saveSettings(); syncLoadout(id);
  if (LOAD.from !== 'menu' && !game.spectate && !game.live && !player.dead) { player.give(loadoutGuns()); player.onSwitch(); }   // still in the countdown: take it now
}
function syncLoadout(show = SHOW.id) {
  const [a, b] = loadoutGuns(); for (const c of document.querySelectorAll('.guncard')) { const on = c.dataset.gun === a.id || c.dataset.gun === b.id; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); c.lastElementChild.textContent = on ? 'Carrying' : gunCount(WEAPONS[c.dataset.gun]); }
  $('mload').innerHTML = `Loadout <small>${a.short} and ${b.short}</small>`; $('lsum').textContent = `Carrying ${a.short} and ${b.short}`;
  if (show) lookGun(show);
}
function openLoadout() {
  if (game.state === 'loadout') return; if (game.state !== 'menu' && rules().fixed && !game.over) { hud.toast('GUN GAME HANDS OUT THE GUNS'); return; }
  if (game.state === 'play') { document.exitPointerLock?.(); LOAD.from = 'play'; pause(); $('pause').classList.add('hidden'); } else LOAD.from = game.state === 'menu' ? 'menu' : 'paused';
  $('menu').classList.add('hidden'); $('pause').classList.add('hidden'); $('loadout').classList.remove('hidden'); game.state = 'loadout'; showStart(); syncLoadout(); lookGun(settings.primary);
  $('lnote').textContent = LOAD.from === 'menu' ? 'Pick one main gun and one pistol.' : game.live ? 'You get these the next time you spawn.' : 'Pick one main gun and one pistol.';
}
function closeLoadout() {
  $('loadout').classList.add('hidden'); showStop();
  if (LOAD.from === 'menu') { game.state = 'menu'; $('menu').classList.remove('hidden'); }
  else if (LOAD.from === 'play') { game.state = 'paused'; enterPlay(); }
  else { game.state = 'paused'; $('pause').classList.remove('hidden'); }
}
buildLoadout(); syncLoadout();
$('mload').addEventListener('click', openLoadout); $('pload').addEventListener('click', openLoadout); $('lback').addEventListener('click', closeLoadout);
addEventListener('keydown', e => {
  if (e.code === 'KeyL' && game.state === 'play' && !game.spectate && (player.dead || game.over)) { e.preventDefault(); openLoadout(); }
  else if ((e.code === 'KeyL' || e.code === 'Enter' && !e.target.closest?.('button')) && game.state === 'loadout') { e.preventDefault(); closeLoadout(); }
});
// Pause menu: Controls toggles the key list in place of the settings.
function showControls(show) {
  $('ctrls').style.display = show ? 'grid' : 'none';
  document.querySelector('.pset').style.display = show ? 'none' : ''; $('jumps').style.display = show ? 'none' : '';
  for (const n of document.querySelectorAll('#pause .pnote')) n.style.display = show ? 'none' : '';
  $('pctrl').textContent = show ? 'Settings' : 'Controls'; document.querySelector('#pause .right').scrollTop = 0;
}
$('pctrl').addEventListener('click', () => showControls($('ctrls').style.display === 'none'));
// Jump links to each group of settings (mouse; the bumpers or Page Up / Down do the same).
const GROUPS = [...document.querySelectorAll('.pset h3')];
for (const h of GROUPS) { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.className = 'jump'; b.textContent = h.textContent; b.addEventListener('click', () => { h.parentNode.parentNode.scrollTop = h.nextElementSibling.offsetTop - 60; }); $('jumps').append(b); }
// Menu music: starts on your first click or key press on the menu (browsers block sound before that).
const kickMusic = () => { if (game.state === 'menu' && !game.loading) { initAudio(); setMusic(true); } setTimeout(() => $('soundhint').classList.toggle('hidden', audio.ctx?.state === 'running'), 300); };
addEventListener('pointerdown', kickMusic); addEventListener('keydown', kickMusic);
// Settings controls (main menu and pause menu share them; every [data-setting] control stays in sync).
const FMT = { touchSens: v => v.toFixed(2), touchAdsSens: v => `${Math.round(v * 100)}%`, touchSize: v => `${Math.round(v * 100)}%`, touchSeen: v => `${Math.round(v * 100)}%`, padSens: v => v.toFixed(2), padAdsSens: v => `${Math.round(v * 100)}%`, sens: v => v.toFixed(2), adsSens: v => `${Math.round(v * 100)}%`, fov: v => `${v}°`, ambience: v => (v ? `${Math.round(v * 100)}%` : 'Off'), music: v => (v ? `${Math.round(v * 100)}%` : 'Off'), combat: v => (v ? `${Math.round(v * 100)}%` : 'Off'), camMotion: v => `${Math.round(v * 100)}%` };
const LEVELS = { recruit: ['Recruit', 'Slow to react and easy to surprise.'], regular: ['Regular', 'An even lobby. A good place to start.'], veteran: ['Veteran', 'Quick, careful and hard to catch out.'], master: ['Master', 'The best of them. Expect to lose fights.'], varied: ['Varied', 'A mix, from beginners to experts.'] };
buildMenu();
function syncSettingsUI() {
  for (const el of document.querySelectorAll('[data-setting]')) {
    const k = el.dataset.setting;
    if (el.type === 'checkbox') el.checked = !!settings[k]; else el.value = settings[k];
    if (el.type === 'range') el.style.setProperty('--p', `${((+el.value - +el.min) / (+el.max - +el.min)) * 100}%`);
  }
  for (const el of document.querySelectorAll('[data-for]')) el.textContent = FMT[el.dataset.for](settings[el.dataset.for]);
  syncDropdowns(); syncMenu();
}
// Dropdowns: each settings <select> is shown as a button that opens a list of all its options (mouse or controller).
// The hidden <select> still holds the value, so saving and syncing work as before.
for (const o of document.querySelectorAll('[data-setting=quality] option')) if (!QUALITY[o.value]) o.remove(); else if (PHONE && o.value === 'medium') o.text = 'High';   // only offer what this build has; a phone's best is called High there (Eliot), still `medium` in the code
if (!QUALITY[settings.quality]) settings.quality = 'high';
const DROPDOWNS = [];
for (const sel of document.querySelectorAll('#pause select[data-setting]')) {
  const dd = document.createElement('div'); dd.className = 'dd';
  dd.innerHTML = '<button class="ddbtn" type="button"><span></span><i>▾</i></button>';
  const list = document.createElement('div'); list.className = 'ddlist hidden';
  for (const [i, o] of [...sel.options].entries()) { const it = document.createElement('div'); it.textContent = o.text; it.dataset.i = i; list.appendChild(it); }
  if (PHONE) {   // an open list covers the page with this, so the tap that closes it can't also press what lies underneath (it kept switching the frame rate)
    const bg = document.createElement('div'); bg.className = 'ddback'; dd.appendChild(bg);
    bg.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); closeDropdowns(); }); bg.addEventListener('touchmove', () => closeDropdowns(), { passive: true });
  }
  dd.appendChild(list); sel.after(dd);
  const D = { sel, dd, btn: dd.firstChild, list, hi: 0 };
  D.btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggleDropdown(D); });
  list.addEventListener('click', e => { e.stopPropagation(); const it = e.target.closest('[data-i]'); if (it) pickDropdown(D, +it.dataset.i); });
  DROPDOWNS.push(D);
}
function openDropdown() { return DROPDOWNS.find(D => D.dd.classList.contains('open')) || null; }
function closeDropdowns() { for (const D of DROPDOWNS) { D.dd.classList.remove('open'); D.list.classList.add('hidden'); } }
function toggleDropdown(D) {
  const was = D.dd.classList.contains('open'); closeDropdowns(); if (was) return;
  const r = D.btn.getBoundingClientRect();
  D.list.style.left = `${r.left}px`; D.list.style.width = `${r.width}px`;
  D.list.classList.remove('hidden'); D.dd.classList.add('open'); D.hi = D.sel.selectedIndex;
  const h = D.list.offsetHeight;   // open downward unless it would run off the screen
  D.list.style.top = `${r.bottom + h + 6 > innerHeight ? r.top - h - 4 : r.bottom + 4}px`;
  syncDropdowns();
}
function pickDropdown(D, i) {
  D.sel.selectedIndex = i; D.sel.dispatchEvent(new Event('change', { bubbles: true })); closeDropdowns(); syncDropdowns();
}
function syncDropdowns() {
  for (const D of DROPDOWNS) {
    D.btn.firstChild.textContent = D.sel.options[D.sel.selectedIndex]?.text || '';
    for (const it of D.list.children) { it.classList.toggle('sel', +it.dataset.i === D.sel.selectedIndex); it.classList.toggle('hi', +it.dataset.i === D.hi && D.dd.classList.contains('open')); }
  }
}
addEventListener('pointerdown', e => { if (!e.target.closest('.dd')) closeDropdowns(); });
for (const el of document.querySelectorAll('[data-setting]')) {
  el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', () => {
    const k = el.dataset.setting;
    settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    saveSettings(); syncSettingsUI();
    if (k === 'quality') { applyQuality(); if (PHONE) setTimeout(() => { for (const _ of warmUp(true)); }, 60); }   // every material is built anew: here, not during the match (dips, Eliot)
    if (k.startsWith('touch')) touchLayout();
    if (audio.vol) { audio.songs.gain.value = settings.music; audio.combat.gain.value = audio.combatFb.gain.value = settings.combat; }
  });
}
// Phones: only the box itself (and a thumb's width around it) switches a setting, not a stray tap on the words. isTrusted: a real tap, not the controller's.
if (PHONE) for (const l of document.querySelectorAll('.pset .chk')) l.addEventListener('click', e => {
  const b = l.querySelector('input'); if (e.isTrusted && e.target !== b && e.clientX < b.getBoundingClientRect().left - 36) e.preventDefault();
});
syncSettingsUI();
// Map names in the HUD, intro and menu.
function updateMapTexts() {
  const M = MODES[modeId()];
  $('ctitle').firstElementChild.textContent = MAP_DEF.title;
  $('cmode').textContent = M.name; $('climit').textContent = M.goal; syncMenu();
}
function saveLink() { try { history.replaceState(null, '', `#map=${settings.map}&mode=${modeId()}`); } catch (e) { /* ignore */ } }
updateMapTexts();
// Switch maps in place: rebuild collision, scenery, lighting, spawns, bot data and intro pens. No reload,
// so menu music keeps playing.
function switchMap(id) {
  if (id === MAP_ID || !MAPS[id] && !PLACES[id]) return;
  setMapData(id); rebuildWorld(); rebuildBotMapData(); rebuildSpawnCandidates(); rebuildBarriers(); setBarriers(0, 0); for (const id in MODES) { MODES[id].build(); MODES[id].reset(); }
  if (!game.own && MAPS[id]) { settings.map = MAP_ID; saveSettings(); saveLink(); }   // what you watch or walk through leaves the next match alone
  updateMapTexts();
}
// ---------------------------------------------------------------- the loading screen
// A picture of the map over the whole screen, drifting slowly, with its name and the mode, as in Call of Duty (his picture, 2027-01-01). The pictures lie in img/ next to index.html
// (tools/maps/pictures.py takes them; he approved each one) and are fetched once it's clear which map comes next. Everything that moves uses transform alone: that goes on while the page is busy building the map.
const PICS = {};
function mapPicture(id) { if (!MAPS[id]) return null; if (!PICS[id]) { const i = PICS[id] = new Image(); i.decoding = 'async'; i.src = `img/${id}.jpg`; i.ok = i.decode().then(() => true, () => { delete PICS[id]; return false; }); } return PICS[id]; }
function mapCard(head, map, what, mode) {
  const c = $('nextmap'), M = MAPS[map], pic = mapPicture(map);   // on the way back to the staging area there is none: a short fade through black (Eliot, 2027-01-01)
   c.classList.toggle('plain', !M); $('nmhead').textContent = head; $('nmname').textContent = M ? M.name : ''; $('nmwhat').textContent = what; setHtml($('nmicon'), M ? icon(MODES[mode].icon) : '');
  $('nmpic').replaceChildren(...(pic ? [pic] : [])); c.classList.add('on', 'go'); return pic ? Promise.race([pic.ok, new Promise(r => setTimeout(r, 1500))]) : Promise.resolve();   // a picture that won't come holds nobody up
}
const pause_ = ms => new Promise(r => setTimeout(r, ms));
// The card goes: into a match after two pictures (`firstShots` has prepared it, and its opening is already running), back in the menu once five in a row came quickly, or the fade jerks. A tab in the background draws none.
// The slide goes on while it fades (`go`): stopped first, the picture jumped back to the middle (Eliot, 2027-01-01).
function cardOff() {
  const menu = game.state === 'menu', smooth = new Promise(done => { let n = 0, was = 0; const f = t => { n = !menu || was && t - was < 24 ? n + 1 : 0; was = t; n < (menu ? 5 : 2) ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
  Promise.race([smooth, pause_(menu ? 800 : 200)]).then(() => { if (game.loading || game.moving) return; const c = $('nextmap'); c.classList.remove('on'); setTimeout(() => { if (!c.classList.contains('on')) c.classList.remove('go'); }, 800); });
}
let LOAD_MIN = 5000;   // shown this long at least (Eliot, 2027-01-01)
// After a match: Play again repeats it at once; if the countdown runs out, the match with the most votes comes next (06w_menu.js).
async function nextMatch(m) {
  if (game.moving) return; game.moving = audio.mute = true; clearExplosives(); hushBattle(); const t0 = performance.now(), fresh = m.map !== MAP_ID;
  try {
    await Promise.all([mapCard('Next match', m.map, MODES[m.mode].title, m.mode), pause_(450)]);
    if (game.loading || game.state !== 'play' || !game.over) return;   // left for the menu, the loadout or the pause screen meanwhile
    if (!game.spectate) { settings.mode = m.mode; saveSettings(); } game.still = true; if (fresh) { switchMap(m.map); for (const _ of warmUp()); await mapSounds(); if (game.loading || game.state !== 'play' || !game.over) return; } saveLink(); if (!game.spectate) ROTA.then = rotaAfter(m); game.reset(); await firstShots(); await pause_(window.__mapFirst ? 0 : LOAD_MIN - (performance.now() - t0)); game.still = false; lastTs = -1; clock.getDelta(); if (game.state === 'play') grabMouse(true); wasPlay = false;   // wasPlay: the time the building took doesn't count as slow pictures
  } finally { game.moving = audio.mute = game.still = false; cardOff(); }
}
// Draws what the match opens with once, unseen: the graphics chip prepares each soldier, gun and surface when it's first drawn at full size, and that froze the game for 0.6 s right in the fade (Eliot, 2027-01-01).
async function firstShots() {
  if (window.__mapFirst) return; const next = () => Promise.race([new Promise(r => requestAnimationFrame(r)), pause_(100)]), draw = async () => { camera.updateMatrixWorld(); composer.render(); await next(); await next(); };   // a breath in between: the slide shares the chip
  const vm = vmPass.enabled; stageLeave(); if (game.phase === 'intro') { vmPass.enabled = false; for (const t of [0.05, 1.2, 2.25, 3.4, 4.65, 6.4]) { intro.update(t); await draw(); } keyLight.intensity = 0; }
  const e = viewEnt(); vmPass.enabled = true; for (let k = 0; k < 4; k++) { camera.position.copy(e.pos); camera.position.y += 1.6; camera.rotation.set(0, e.yaw + k * Math.PI / 2, 0); await draw(); } vmPass.enabled = vm;
  if (game.phase === 'intro') intro.update(0);
}
// From the menu into a map, and back to the staging area ('bay'). `then` runs once it stands, at once if it does already.
// Nothing can be pressed meanwhile (`game.loading`; menuNav, the keys and the screen itself see to that). Asked for twice, the last one counts.
async function goMap(id, then, what = '', covered, prep) {   // covered: runs as soon as nothing can be seen any more; prep: lines the match up behind the picture
  if (id === MAP_ID && !game.loading) { covered?.(); prep?.(); then?.(); return; }
  const was = game.loading, t0 = performance.now(); game.loading = { id, then, prep }; audio.mute = true; if (MAPS[id]) setMusic(false, 0.12);   // the menu's music ends as the picture comes up (Eliot, 2027-01-01)
  const shown = mapCard(MAPS[id] ? 'Deploying to' : '', id, what, modeId()); if (was) return;
  try {
    await Promise.all([shown, pause_(MAPS[id] ? 450 : 480)]); covered?.(); game.still = true;   // once it covers everything
    let L; do { L = game.loading; if (L.id !== MAP_ID) { switchMap(L.id); for (const _ of warmUp()); await mapSounds(); } if (L === game.loading && L.prep) { L.prep(); await firstShots(); } if (MAPS[L.id] && !window.__mapFirst) await pause_(LOAD_MIN - (performance.now() - t0)); } while (L !== game.loading);
    game.loading = null; audio.mute = game.still = false; lastTs = -1; clock.getDelta(); L.then?.();
  } finally { game.loading = null; audio.mute = game.still = false; cardOff(); }
}
addEventListener('keydown', e => { if (game.loading) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
renderer.domElement.addEventListener('click', () => { if (!TOUCH.on && game.state === 'play' && !game.over && !document.pointerLockElement) { try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch (e) { /* ignore */ } } });
addEventListener('resize', resize);

// Damage screen + heartbeat + muffled hearing, driven by your health. Rises fast when hit, eases off as you heal.
const hurtFx = { h: 0, lastBeat: -9, pulse: 0 };
function updateHurtFx(dt) {
  const p = game.spectate ? specTarget() || player : player, live = game.state === 'play' || game.state === 'paused';
  const hp = live ? (p.dead ? 0 : p.health / p.maxHealth) : 1;
  const target = Math.pow(clamp((1 - hp - 0.04) / 0.96, 0, 1), 1.1);
  hurtFx.h = damp(hurtFx.h, target, target > hurtFx.h ? 12 : 3, dt);
  p.hitFlash = Math.max(0, (p.hitFlash || 0) - dt * 3.2);
  // Heartbeat below 40% health, faster the lower you go.
  const T = gameTime;
  if (live && !p.dead && hp < 0.4 && game.state === 'play' && !game.spectate) {
    const gap = lerp(0.62, 1.05, hp / 0.4);
    if (T - hurtFx.lastBeat > gap) { hurtFx.lastBeat = T; play2D('heart', lerp(1.2, 0.6, hp / 0.4)); }
  }
  hurtFx.pulse = live && !p.dead && hp < 0.4 ? Math.exp(-(T - hurtFx.lastBeat) * 7) : 0;
  const u = hurtPass.uniforms;
  u.uHurt.value = hurtFx.h; u.uHit.value = live ? p.hitFlash : 0; u.uPulse.value = hurtFx.pulse; u.uTime.value = T;
  hurtPass.enabled = hurtFx.h > 0.003 || u.uHit.value > 0.003;
  if (PHONE && game.state === 'loadout') u.uHurt.value = u.uHit.value = 0;   // on a phone you pick guns while down: show them clearly
}
// Frame timing from the display's own vsync timestamps (not the time the callback happened to run), lightly
// smoothed, so motion like the aim-down-sights zoom steps evenly instead of jittering when frames arrive unevenly.
// The game clock keeps real time: a late picture is counted once, in full, and any difference left is made up a few percent at a time. (Smoothing
// alone let the game run up to 20-30% fast after every late picture: guns sped up, Eliot, 2026-12-25.) clockOff: seconds the game is behind.
let lastTs = -1, smoothDt = 1 / 60, dueTs = 0, wasPlay = false, clockOff = 0;
// Phones: a steady 30 unless the player asks for 60 (Eliot, 2026-12-25: at 60 his got hot within a minute and then swung around 30). Never more pictures than needed (some screens ask for 120 a second), and far fewer where nothing much moves.
const phoneFps = () => (game.state === 'play' ? (phone60() ? 60 : 30) : game.state === 'paused' || game.state === 'settings' ? 15 : 30);
// Computers: at most 60 a second unless the player wants more (Frame limit), and 15 behind the pause screen. The limit is a whole number of the
// screen's own beats (120 Hz: every 2nd, 144 Hz: every 2nd = 72), because an uneven beat stutters. TICK.ms: that beat, over the last 60
// (a slow picture takes several of them, and the browser's clock wobbles a little, so the shortest one alone reads too fast).
const TICK = { ts: 0, ms: 1000 / 60, d: [] };
function deskStep(ts) {   // milliseconds between pictures; 0 = every one
  const d = ts - TICK.ts; TICK.ts = ts; if (d > 2 && d < 100) TICK.d.push(d);
  if (TICK.d.length >= 60) { const low = Math.min(...TICK.d); let sum = 0, n = 0; for (const q of TICK.d) { sum += q; n += Math.round(q / low); } TICK.ms = sum / n; TICK.d.length = 0; }
  return game.state === 'paused' ? 1000 / 15 : settings.fpsCap === 'off' ? 0 : Math.max(1, Math.floor(17 / TICK.ms)) * TICK.ms;
}
// Show FPS: pictures really drawn, over the last half second.
const fpsNow = { n: 0, t: 0 };
function countFps() {
  const on = settings.showFps && game.state === 'play', t = performance.now(); hud.show('fps', on);
  if (!on) { fpsNow.t = 0; return; }
  if (!fpsNow.t) { fpsNow.t = t; fpsNow.n = 0; return; }
  fpsNow.n++; if (t - fpsNow.t >= 500) { hud.set('fps', `${Math.round(fpsNow.n * 1000 / (t - fpsNow.t))} FPS`); fpsNow.t = t; fpsNow.n = 0; }
}
function frame(ts) {
  if (BOOT.still && $('loading').classList.contains('hidden')) BOOT.still = 0;
  if (BOOT.still && ts !== undefined) {   // the menu holds still while the loading screen fades out over it: both moving at once stuttered
    if (game.state === 'menu' && ts < BOOT.still && BOOT.drawn++ > 1) { pollPad(0); lastTs = ts; requestAnimationFrame(frame); return; }
    if (ts >= BOOT.still || game.state !== 'menu') BOOT.still = 0;
  }
  if ((game.still || game.loading && !MAPS[game.loading.id]) && ts !== undefined) { lastTs = ts; requestAnimationFrame(frame); return; }   // behind the loading screen; and on the way back to the staging area, the match's last picture stands still while it fades to black
  if (ts !== undefined) { const d = ts - perf.ts; perf.ts = ts; if (d > 2) { perf.beats++; if (d < 17.6) perf.quick++; } }
  if (perf.probe && ts !== undefined) { if (game.state !== 'play') perf.probe = null; else if (beatProbe(ts)) { lastTs = ts; requestAnimationFrame(frame); return; } }
  if (PHONE && ts !== undefined) {   // keeps a timetable, so the average is right on any screen (measuring from the last picture gave 45 on a 90 Hz screen, 40 on an 80 Hz one)
    const step = 1000 / phoneFps(), late = ts - dueTs;
    if (late < -2.5 && late > -200) { requestAnimationFrame(frame); return; }
    dueTs = Math.abs(late) < 2.5 || Math.abs(late) > step ? ts + step : dueTs + step;   // on time: follow the screen's own beat
  }
  if (!PHONE && ts !== undefined) {
    const paused = game.state === 'paused', step = deskStep(ts), late = ts - dueTs, slack = Math.min(2.5, TICK.ms / 2);
    if (step && late < -slack && late > -200) {
      if (paused) pollPad(TICK.ms / 1000);   // the controller still answers at once
      if (!paused || game.state === 'paused') { requestAnimationFrame(frame); return; }   // unless that press has just ended the pause
    }
    dueTs = Math.abs(late) < slack || Math.abs(late) > step ? ts + step : dueTs + step;
  }
  let raw = lastTs < 0 || ts === undefined ? clock.getDelta() : Math.max(0, (ts - lastTs) / 1000); lastTs = ts ?? -1;
  if (game.state === 'play' && !wasPlay) { raw = smoothDt = 1 / 60; clockOff = 0; perf.beats = perf.quick = perf.want = 0; perf.hz = Infinity; perf.checked = -1e9; }   // the slow pictures of the pause screen don't count: they ran the game 3x too fast for a moment. The screen's speed is measured afresh too: Low Power Mode is switched outside the game
  wasPlay = game.state === 'play';
  const late = raw > smoothDt * 1.6; if (raw > 0.1) { smoothDt = 1 / 60; clockOff = 0; } else smoothDt = lerp(smoothDt, raw, late ? 0.1 : 0.25);
  const dt = Math.min(raw > 0.1 ? 1 / 60 : (late ? raw : smoothDt) + clamp(clockOff * 0.15, -0.06 * smoothDt, 0.06 * smoothDt), 1 / 20); if (raw <= 0.1) clockOff = clamp(clockOff + raw - dt, -0.03, 0.03);
  touchTick(); pollPad(dt); tickCursor();
  if (game.state === 'play') trackPerf(PHONE && !phone60() ? raw / 2 : raw, player.ads > 0.01 && player.ads < 0.99 || input.fire, player.dead || game.phase !== 'live');
  if (game.state === 'play') {
    gameTime += dt;
    game.updatePhase(dt);
    if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt);
    updateExplosives(dt);
    game.update(dt);
    if (game.spectate && game.phase !== 'intro') spectateCamera(dt);
  } else if (game.state === 'menu' || game.state === 'settings' || (game.state === 'loadout' && LOAD.from === 'menu')) {
    attract += dt * 0.05; const stand = MENU.page !== 'watch' || !MAPS[MAP_ID];
    if (stand) stageTick(dt); else stageLeave();   // your android on the next map; behind the Spectate page the camera flies through it
    if (stand) { /* stageTick has placed the camera */ } else if (MAP_DEF.tour) {   // indoors: glide through the lanes and spawn rooms on a smooth closed loop
      if (!tourCurve || tourCurve.mapId !== MAP_ID) {
        tourCurve = new THREE.CatmullRomCurve3(MAP_DEF.tour.map(([gx, gy]) => gridToWorld(gx, gy).add(V3(0, 2.3, 0))), true, 'centripetal');
        tourCurve.mapId = MAP_ID; tourYaw = null;
      }
      // ~5 minutes per loop (about walking pace). The view turns gently toward where the path is heading well ahead, so corners
      // are taken with a slow pan instead of a whip.
      const u = (attract * 0.07) % 1, p = tourCurve.getPointAt(u), ahead = tourCurve.getPointAt((u + 0.035) % 1);
      const want = Math.atan2(ahead.x - p.x, ahead.z - p.z);
      if (tourYaw === null) tourYaw = want;
      tourYaw += clamp(wrapAngle(want - tourYaw) * Math.min(1, dt * 0.35), -0.22 * dt, 0.22 * dt);   // never faster than ~13°/s
      camera.position.copy(p).setY(p.y + Math.sin(attract * 1.2) * 0.05);
      camera.lookAt(p.x + Math.sin(tourYaw) * 10, p.y - 0.4, p.z + Math.cos(tourYaw) * 10);
    } else {
      const [or, oh] = MAP_DEF.orbit || [52, 22];
      camera.position.set(Math.cos(attract) * or, oh + Math.sin(attract * 2) * 4, Math.sin(attract) * or);
      camera.lookAt(0, 3, 0);
    }
    if (!stand) { camera.fov = vfov(95); camera.updateProjectionMatrix(); }
  } else stageLeave();
  setNear(game.state === 'play' || game.state === 'paused' ? (game.phase === 'intro' ? 0.3 : 0.12) : game.state === 'loadout' && LOAD.from !== 'menu' ? 0.12 : MAP_DEF.tour || STAGE.off ? 0.4 : 1);
  for (const id in MODES) MODES[id].visuals(gameTime);
  const frozen = game.state === 'paused' || (game.state === 'loadout' && LOAD.from !== 'menu');
  updateDebris(frozen ? 0 : dt);
  updateFx(frozen ? 0 : dt);
  updateTraffic(dt); updateSpace(dt);
  updateHurtFx(frozen ? 0 : dt); updateAudio(dt, hurtFx.h);
  vmScene.visible = game.state === 'play' && game.phase !== 'intro' && (game.spectate ? specVMOn() : !player.dead) && !scopeOn(game.spectate ? specView() : player);
  if (game.state === 'loadout') { vmScene.visible = true; showTick(dt); }
  vmPass.enabled = vmScene.visible; dofPass.amt = game.state === 'play' && vmScene.visible ? sightFocus() : 0;
  hud.update(); specHud();
  input.pressed.clear(); input.mdx = input.mdy = 0;
  if (PHONE) { cullProps(); if (settings.quality !== 'low' && !(game.state === 'play' && !phone60())) phoneShadows(); else renderer.shadowMap.autoUpdate = true; }
  composer.render(); countFps();
  requestAnimationFrame(frame);
}

// =====================================================================  boot
const calmUntil = performance.now() + 3000;   // a slow or busy computer: after this it stops waiting and just gets on with it
const inSteps = async g => {   // the screen gets a turn after every ~10 ms of work; phones run straight through: smooth enough, and quicker
  const gl = renderer.getContext(), ch = new MessageChannel(), soon = () => new Promise(r => { ch.port1.onmessage = r; ch.port2.postMessage(0); }); let t = performance.now(), n = 0;
  for (const _ of g) {
    if (PHONE || document.hidden || performance.now() > calmUntil) continue;
    // Wait until the graphics chip has really done this piece (reading a pixel back returns too early), but never for long.
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = performance.now() + 250; gl.flush();
    do await soon(); while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < end && !gl.isContextLost());
    gl.deleteSync(s); const now = performance.now(); BOOT.log?.push([n++, Math.round(now - t)]); if (now - t > 10) { await BOOT.breath(); t = performance.now(); }
  }
  ch.port1.close();
};
await BOOT.step('Building the map', 0.86, 1.6);
await inSteps(worldSteps());
await BOOT.step('Turning on the lights', 0.95);
// The bare address draws a match from the maps and modes you ticked, another than last time; an address that names one starts with that (Eliot, 2027-01-01).
if (!LINKED && !window.__mapFirst) { const m = rotaAfter(nextUp(), 1)[0]; settings.map = m.map; settings.mode = m.mode; saveSettings(); saveLink(); mapPicture(m.map); }
buildSky(); rollLobby(); ROTA.then = rotaAfter(nextUp()); stageReady(); menuPage('play');
if (!PHONE) await inSteps(warmUp()); else for (const _ of warmUp());
applyQuality();
window.claude?.hot?.snapshot?.(() => ({ settings }));
$('play').classList.remove('hidden'); $('fs').classList.remove('hidden'); $('msettings').classList.remove('hidden'); $('spectate').classList.remove('hidden'); $('roam').classList.remove('hidden'); railMark();
requestAnimationFrame(frame);
requestAnimationFrame(() => requestAnimationFrame(BOOT.done)); setTimeout(BOOT.done, 1500); if (!PHONE) BOOT.still = performance.now() + 2500;   // BOOT.done ends it when the fade is over   // once the first picture is there (a hidden tab draws none)
/*TEST_HOOK*/

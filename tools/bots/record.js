// Records how you move, for tuning the bots toward it (tools/bots/moveprofile.py reads the files). Only `tools/dev.py --record` adds this to
// the page, at the test hook; it is never part of index.html. Movement only: nothing here is used for aim.
// One file per match, one JSON line per piece: { h } = the match and its lobby, { r } = rows of samples, { end } = the result.
const RECORD_HZ = 30, GUN_IDS = Object.keys(WEAPONS), STANCES = ['stand', 'crouch', 'prone', 'slide'];
// One soldier right now, the same for you and for bots: what matters is where they go, not what the brain wanted.
// [0 time, 1-3 position, 4-6 speed, 7 yaw, 8 pitch, 9 stance, 10 flags, 11 ads, 12 health, 13 gun, 14 stick forward, 15 stick right, 16 enemies in view [slot, x, y, z, looking at me?]]
// flags: 1 on the ground, 2 sprinting, 4 thruster used, 8 fired since the last row, 16 reloading, 32 on a controller
function recordRow(e, st) {
  const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, me = e.isPlayer, T = gameTime;
  const stance = me ? (e.slide ? 3 : e.prone ? 2 : e.crouch ? 1 : 0) : T < e.slideUntil ? 3 : Math.max(0, STANCES.indexOf(e.stance));
  const fired = e.lastFire > (st.fire ?? T); st.fire = e.lastFire;
  const flags = (e.onGround ? 1 : 0) | ((me ? e.sprint : e.sprinting) ? 2 : 0) | (e.boostUsed ? 4 : 0) | (fired ? 8 : 0) | (e.reloading ? 16 : 0) | (me && PAD.usingPad ? 32 : 0);
  const [f, s] = me ? padMove(input.down) : [0, 0], look = dirFrom(e.yaw, e.pitch, V3()), eye = V3(e.pos.x, e.pos.y + e.eye, e.pos.z), seen = [];
  for (const o of ENTITIES) {
    if (o.team === e.team || o.dead || o.inactive || fallen(o)) continue;
    const to = V3(o.pos.x, o.pos.y + o.eye * 0.8, o.pos.z).sub(eye), d = to.length(); if (d > 90 || look.dot(to) / (d || 1) < 0.6157) continue;   // on screen: 52 degrees either side, as for bots
    if (!lineClear(eye, V3(o.pos.x, o.pos.y + o.eye - 0.1, o.pos.z)) && !lineClear(eye, V3(o.pos.x, o.pos.y + 1, o.pos.z))) continue;
    seen.push([o.rosterIndex, r2(o.pos.x), r2(o.pos.y), r2(o.pos.z), dirFrom(o.yaw, 0, V3()).dot(V3(-to.x, 0, -to.z).normalize()) > 0.97 ? 1 : 0]);
  }
  return [r3(T), r2(e.pos.x), r2(e.pos.y), r2(e.pos.z), r2(e.vel.x), r2(e.vel.y), r2(e.vel.z), r3(e.yaw), r3(e.pitch), stance, flags, r2(me ? e.ads : e.adsA || 0), Math.round(e.health), GUN_IDS.indexOf(e.weapon.id), r2(f), r2(s), seen];
}
const recordHead = () => ({ h: 1, v: 1, map: MAP_ID, mode: game.mode, level: settings.difficulty, guns: GUN_IDS, t0: game.start,
  lobby: game.roster.filter(r => !r.inactive).map(r => ({ slot: r.ent.rosterIndex, name: r.name, team: r.team, rank: r.ent.P && !r.player ? +r.ent.P.rank.toFixed(3) : null, style: r.ent.P && !r.player ? r.ent.P.style : null, gun: r.ent.weapons[0] && r.ent.weapons[0].id })) });
const recordEnd = () => ({ end: 1, over: game.over, scores: [...game.scores], secs: Math.round(gameTime - game.start), board: game.roster.filter(r => !r.inactive).map(r => ({ slot: r.ent.rosterIndex, k: r.k, d: r.d, a: r.a || 0, hill: Math.round(r.ht || 0) })) });

const RECORDER = { id: null, rows: [], queue: [], acc: 0, lastSend: 0, busy: false, ok: true, st: {} };
if (typeof RECORD_BOTS === 'undefined') {
  const R = RECORDER, tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;left:50%;bottom:6px;transform:translateX(-50%);font:600 11px system-ui;color:#ff6b81;letter-spacing:.08em;pointer-events:none;z-index:99;opacity:.75';
  document.body.appendChild(tag);
  const show = () => { tag.textContent = !R.ok ? '● NOT SAVING: is dev.py --record still running?' : R.id ? '● REC' : 'recording is on: play a match'; };
  const put = o => R.queue.push([R.id, JSON.stringify(o) + '\n']);
  const flushRows = () => { if (R.rows.length) { put({ r: R.rows }); R.rows = []; } R.lastSend = performance.now(); };
  const send = async () => {   // one at a time and in order; what doesn't arrive is kept and tried again
    if (R.busy) return; R.busy = true;
    while (R.queue.length) {
      const [id, body] = R.queue[0];
      try { const a = await fetch('/record?id=' + id, { method: 'POST', body }); if (!a.ok) throw 0; R.queue.shift(); R.ok = true; } catch (e) { R.ok = false; break; }
    }
    R.busy = false; show();
  };
  const stop = () => { if (!R.id) return; flushRows(); put(recordEnd()); R.id = null; show(); send(); };
  const start = () => {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    R.id = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}-${MAP_ID}-${game.mode}`; R.st = {}; R.acc = 0; R.lastSend = performance.now(); put(recordHead()); show(); send();
  };
  const oUpdate = game.update, oReset = game.reset, oFinish = game.finish;
  game.reset = function () { stop(); return oReset.apply(this, arguments); };
  game.finish = function () { const x = oFinish.apply(this, arguments); stop(); return x; };
  game.update = function (dt) {
    oUpdate.call(this, dt);
    if (!this.live || this.over || this.spectate) return;
    if (!R.id) start();   // from GO: no file for a match that never began
    R.acc += dt; if (R.acc < 1 / RECORD_HZ - 0.001) return; R.acc = Math.max(0, Math.min(R.acc - 1 / RECORD_HZ, 1 / RECORD_HZ));
    if (!player.dead) R.rows.push(recordRow(player, R.st));
    if (performance.now() - R.lastSend > 8000) { flushRows(); send(); }
  };
  setInterval(() => { if (R.id && game.state === 'menu') stop(); else if (R.queue.length) send(); }, 2000);   // left the match
  addEventListener('pagehide', () => { if (!R.id) return; flushRows(); put(recordEnd()); const by = {}; for (const [id, b] of R.queue) by[id] = (by[id] || '') + b; for (const id in by) fetch('/record?id=' + id, { method: 'POST', body: by[id], keepalive: true }); R.id = null; });
  show();
}

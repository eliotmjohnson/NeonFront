"""Does the lobby behave like people? Headless bot-only matches, measuring the things that give bots away:
  - who wins fights: the one who shot first (online CoD: roughly 65-75%), fight length and time to kill
  - staring at a wall (looking at a wall within 2 m while not fighting), standing on a teammate
  - deaths within 3 s of spawning (spawn traps), inhumanly fast turns while not fighting
  - reloading with an enemy in view
    .venv/bin/python tests/bots/sanity.py [--secs 150] [--level varied]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys, statistics as st
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__sanity = (level, secs) => {
  settings.difficulty = level; document.getElementById('spectate').click();
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 4) * 60; i++) logic(1 / 60);
  const R = { duels: [], spawnDeaths: 0, deaths: 0, wall: 0, bunch: 0, samples: 0, idleTurn: [], reloadSeen: 0, reloadSeenFull: 0, reloads: 0, wallWhy: {}, idleN: 0, adsIdle: 0, adsWall: 0, adsWallWhy: {}, steep: 0, steepWhy: {}, open: 0 };
  const ex = new Map(), key = (a, b) => a.name + '>' + b.name;
  const oShot = Bot.prototype.botShot;
  Bot.prototype.botShot = function () {
    const e = this.target; if (e) { const k = key(this, e), x = ex.get(k); if (!x || gameTime - x.last > 0.6) ex.set(k, { start: gameTime, last: gameTime }); else x.last = gameTime; }
    return oShot.call(this);
  };
  const oSpawn = Bot.prototype.spawn; Bot.prototype.spawn = function (...a) { this.spawnT = gameTime; return oSpawn.apply(this, a); };
  const oDie = Combatant.prototype.die;
  Combatant.prototype.die = function (killer, ...a) {
    if (!this.dead && this instanceof Bot) {
      R.deaths++; if (gameTime - (this.spawnT ?? -99) < 3) R.spawnDeaths++;
      if (killer && killer !== this && killer.team !== this.team) {
        const k = ex.get(key(killer, this)), v = ex.get(key(this, killer));
        if (k && gameTime - k.last < 1) { let other = 0; if (this.dmgBy) for (const [s, r] of this.dmgBy) if (s !== killer && gameTime - r.t < 3) other += r.d; R.duels.push({ ks: k.start, vs: v && gameTime - v.last < 0.6 ? v.start : null, t: gameTime, other }); }
      }
    }
    return oDie.call(this, killer, ...a);
  };
  const oRel = Combatant.prototype.startReload;
  Combatant.prototype.startReload = function () {
    if (this instanceof Bot && !this.reloading) { R.reloads++;
      const seen = ENTITIES.some(o => o.team !== this.team && !o.dead && !o.inactive && (this.notice?.get(o) || 0) >= 1 && this.canSee(o));
      if (seen) { R.reloadSeen++; if (this.mag.mag > 0) R.reloadSeenFull++; } }
    return oRel.call(this);
  };
  const lastYaw = new Map();
  for (let i = 0; i < secs * 60; i++) {
    logic(1 / 60);
    for (const b of ENTITIES) {
      if (!(b instanceof Bot) || b.dead || b.inactive || b.pos.y < -5) { lastYaw.delete(b); continue; }
      const ly = lastYaw.get(b); lastYaw.set(b, b.yaw);
      if (!b.target && ly != null && !(b.sprayUntil > gameTime)) R.idleTurn.push(Math.abs(wrapAngle(b.yaw - ly)) * 60 * 57.3);
      if (i % 15) continue;
      R.samples++;
      if (!b.target) { const eye0 = b.eyePos(V3()), d0 = b.aimDir(V3()), hitD = rayWorld(eye0, d0, 60), why = b.state + '/' + (b.lookWhy || '?');
        R.idleN++;
        if (b.adsA > 0.5) { R.adsIdle++; if (hitD < 5) { R.adsWall++; R.adsWallWhy[why] = (R.adsWallWhy[why] || 0) + 1; } }
        if (b.pitch < -0.35 || b.pitch > 0.35) { R.steep++; R.steepWhy[why] = (R.steepWhy[why] || 0) + 1; }
        if (hitD === Infinity && Math.abs(b.pitch) < 0.35) { R.open++; } }
      if (!b.target) { const eye = b.eyePos(V3()), d = b.aimDir(V3()); if (!lineClear(eye, eye.clone().addScaledVector(d, 2))) { R.wall++; const w = b.state + (b.cover ? '+cover' : '') + (b.wish.lengthSq() ? ' moving' : ' still') + (b.perch ? ' perch' : '') + (b.heard && gameTime - b.heard.t < 1.5 ? ' heard' : '') + (b.plan && b.plan.arrived ? ' arrived' : ''); R.wallWhy[w] = (R.wallWhy[w] || 0) + 1; } }
      if (ENTITIES.some(m => m !== b && m.team === b.team && !m.dead && !m.inactive && m.pos.distanceTo(b.pos) < 1.2)) R.bunch++;
    }
  }
  R.idleTurn.sort((a, b) => a - b); const n = R.idleTurn.length;
  R.idle = { p50: R.idleTurn[n >> 1], p99: R.idleTurn[Math.floor(n * 0.99)], p999: R.idleTurn[Math.floor(n * 0.999)], max: R.idleTurn[n - 1] }; delete R.idleTurn;
  return R;
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=150); ap.add_argument('--level', default='varied'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); res = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(h):
            pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
            res.append(await pg.evaluate('([l, s]) => window.__sanity(l, s)', [a.level, a.secs])); await pg.close()
        await few(one(h) for h in HASHES)
        await br.close()
    srv.terminate()
    duels = [d for r in res for d in r['duels']]; both = [d for d in duels if d['vs'] is not None and not d['other']]   # one on one, one exchange
    first = sum(d['ks'] < d['vs'] for d in both)
    print(f"kills from a fight: {len(duels)}; one-on-one with both firing {len(both)}: first to shoot won {100*first/max(1,len(both)):.0f}% (online ~65-75%)")
    print(f"fight length (first shot -> kill): median {st.median([d['t'] - d['ks'] for d in duels]):.2f} s, 90th {sorted(d['t'] - d['ks'] for d in duels)[int(len(duels)*.9)]:.2f} s")
    S = sum(r['samples'] for r in res); D = sum(r['deaths'] for r in res)
    print(f"looking at a wall within 2 m (not fighting): {100*sum(r['wall'] for r in res)/S:.1f}% of the time; on top of a teammate (<1.2 m): {100*sum(r['bunch'] for r in res)/S:.1f}%")
    print(f"deaths within 3 s of spawning: {sum(r['spawnDeaths'] for r in res)} of {D} ({100*sum(r['spawnDeaths'] for r in res)/max(1,D):.1f}%)")
    print('turn speed while not fighting (deg/s): ' + ', '.join(f"{k} {max(r['idle'][k] for r in res):.0f}" for k in ['p50', 'p99', 'p999', 'max']))
    from collections import Counter
    ww = Counter(); [ww.update(r['wallWhy']) for r in res]; print('wall staring by situation:', ww.most_common(8))
    N = sum(r['idleN'] for r in res); AI = sum(r['adsIdle'] for r in res); aw = Counter(); [aw.update(r['adsWallWhy']) for r in res]; sw = Counter(); [sw.update(r['steepWhy']) for r in res]
    print(f"not fighting: aiming down sights {100*AI/N:.1f}% of the time; ADS at a wall within 5 m {100*sum(r['adsWall'] for r in res)/N:.1f}% (of ADS time {100*sum(r['adsWall'] for r in res)/max(1,AI):.0f}%): {aw.most_common(6)}")
    print(f"looking steeply up/down (>20 deg) {100*sum(r['steep'] for r in res)/N:.1f}%: {sw.most_common(5)}; looking into the open void {100*sum(r['open'] for r in res)/N:.1f}%")
    rl = sum(r['reloads'] for r in res)
    print(f"reloads: {rl}; with an enemy in view {sum(r['reloadSeen'] for r in res)} (of those, mag not empty: {sum(r['reloadSeenFull'] for r in res)})")

asyncio.run(main())

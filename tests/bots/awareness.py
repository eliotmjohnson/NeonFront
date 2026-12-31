"""Minimap / team awareness by rank. Headless bot-only matches.
  - ping reaction: an enemy shows up on the team's minimap (fires unsuppressed, recon, callout) within 30 m of a bot
    that isn't fighting and can't see them: does the bot turn toward them (or where they'd appear) within 2.5 s?
  - blindsided deaths: killed by someone the bot never noticed; of those, how many killers were on the minimap
    (team knowledge) 0.5-4 s before (an awareness failure, not just bad luck)
    .venv/bin/python tests/bots/awareness.py [--secs 150] [--level varied]
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

HOOK = r'''
window.__aware = (level, secs) => {
  settings.difficulty = level; document.getElementById('spectate').click();
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 2) * 60; i++) logic(1 / 60);
  const notes = new Map(), watch = [], deaths = [];
  const oNote = noteEnemy;
  noteEnemy = (team, e, p = e.pos) => {
    oNote(team, e, p);
    const key = team + ':' + e.name, a = notes.get(key) || []; a.push(gameTime); if (a.length > 40) a.shift(); notes.set(key, a);
    const fire = gameTime - (e.lastFire ?? -9) < 0.3;
    for (const b of ENTITIES) {
      if (!(b instanceof Bot) || b.dead || b.inactive || b.team !== team || b.target || b.pos.y < -5) continue;
      if (b.pos.distanceTo(p) > 30 || b.canSee(e)) continue;
      if (watch.some(w => w.b === b && w.e === e && gameTime - w.t0 < 2.5)) continue;
      const v = b.viewToward(p, gameTime) || p, [y1] = b.anglesTo(p), [y2] = b.anglesTo(v);
      const off = Math.min(Math.abs(wrapAngle(y1 - b.yaw)), Math.abs(wrapAngle(y2 - b.yaw)));
      watch.push({ b, e, t0: gameTime, p: p.clone(), v, rank: b.P.rank, fire, off0: off, faced: off < 0.6 ? 0 : null });
    }
  };
  const oDie = Combatant.prototype.die;
  Combatant.prototype.die = function (killer, ...a) {
    if (!this.dead && this instanceof Bot && this.P && killer && killer.team !== this.team && killer !== this) {
      const noticed = (this.notice?.get(killer) || 0) >= 1 || this.target === killer || (this.lastSeen && this.lastSeen.e === killer && gameTime - this.lastSeen.t < 3);
      const a2 = notes.get(this.team + ':' + killer.name) || [];
      const onMap = a2.some(t => gameTime - t > 0.5 && gameTime - t < 4);
      const mine = this.aware && this.aware.get(killer), knewIt = !!mine && gameTime - mine.t < 4, [ky] = this.anglesTo(killer.pos);
      deaths.push({ rank: this.P.rank, noticed, onMap, knewIt, d: killer.pos.distanceTo(this.pos), off: Math.abs(wrapAngle(ky - this.yaw)) * 57.3, busy: !!this.target && this.target !== killer, why: (this.target ? 'fighting-other' : this.state + '/' + (this.lookWhy || '?')), vis: this.canSee(killer) });
    }
    return oDie.call(this, killer, ...a);
  };
  for (let i = 0; i < secs * 60; i++) {
    logic(1 / 60);
    for (const w of watch) if (w.faced == null && gameTime - w.t0 <= 2.5 && !w.b.dead) {
      const [y1] = w.b.anglesTo(w.p), [y2] = w.b.anglesTo(w.v);
      if (Math.min(Math.abs(wrapAngle(y1 - w.b.yaw)), Math.abs(wrapAngle(y2 - w.b.yaw))) < 0.6) { w.faced = gameTime - w.t0; w.why = (w.b.state === 'cover' ? 'cover:' : '') + (w.b.lookWhy || '?'); }
      else if (w.b.target) w.faced = -1;   // got into a fight with someone first
    }
  }
  return { watch: watch.map(w => ({ rank: w.rank, fire: w.fire, faced: w.faced, off0: w.off0, why: w.why })), deaths };
};
'''

async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=150); ap.add_argument('--level', default='varied'); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); W, D = [], []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(h):
            pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
            r = await pg.evaluate('([l, s]) => window.__aware(l, s)', [a.level, a.secs]); await pg.close(); W.extend(r['watch']); D.extend(r['deaths'])
        await few(one(h) for h in HASHES for _ in range(2))
        await br.close()
    srv.terminate()
    import statistics as st
    from collections import Counter
    for name, lo, hi in [('low', 0, .35), ('mid', .35, .65), ('high', .65, 1.01)]:
        bl = [x for x in D if lo <= x['rank'] < hi and not x['noticed']]
        if bl:
            print(f"  {name} blindsided: knew personally {100*sum(x['knewIt'] for x in bl)/len(bl):.0f}%, killer behind (>90deg) {100*sum(x['off'] > 90 for x in bl)/len(bl):.0f}%, in view but not noticed yet {100*sum(x['off'] < 50 and x['vis'] for x in bl)/len(bl):.0f}%, median dist {st.median(x['d'] for x in bl):.0f} m; doing: {dict(Counter(x['why'] for x in bl).most_common(5))}")
    for name, lo, hi in [('low', 0, .35), ('mid', .35, .65), ('high', .65, 1.01)]:
        w = [x for x in W if lo <= x['rank'] < hi and x['faced'] != -1 and x['off0'] >= 0.6]   # was looking away when it appeared
        f = [x for x in w if x['faced'] is not None]; fire = [x for x in w if x['fire']]
        d = [x for x in D if lo <= x['rank'] < hi]; blind = [x for x in d if not x['noticed']]; known = [x for x in blind if x['onMap']]
        print(f"{name:4}: enemy appeared on the minimap while looking away: {len(w):4}; turned toward it within 2.5 s {100*len(f)/max(1,len(w)):3.0f}% (gunfire pings {100*sum(1 for x in fire if x['faced'] is not None)/max(1,len(fire)):3.0f}%), median {st.median([x['faced'] for x in f]) if f else 0:.2f} s"
              f"  why: {dict(Counter(x['why'] for x in f).most_common(6))}"
              f"  | deaths {len(d):3}: blindsided {100*len(blind)/max(1,len(d)):3.0f}%, of those the killer was on the minimap {100*len(known)/max(1,len(blind)):3.0f}%")

asyncio.run(main())

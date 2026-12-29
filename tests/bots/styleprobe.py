"""Profile one playstyle at a set rank (the enemy team is all that style; the other team is a mixed mid lobby):
where its time goes (state, where it looks and why), how often it retreats and why, moving toward/away from the
enemies it knows about. .venv/bin/python tests/bots/styleprobe.py [--style slayer] [--rank 0.85] [--secs 150]"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from clips import page_html  # noqa: E402
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402
HOOK = r'''
window.__probe = (style, rank, secs) => {
  document.getElementById('spectate').click();
  for (const r of game.roster) if (!r.player && r.ent.P) r.ent.P = r.team === 1 ? makePersona(rank, style) : makePersona(clamp(0.5 + gauss() * 0.1, 0.1, 0.9), r.ent.P.style);
  let who = null; const acts = {};
  const oUpd = Bot.prototype.update; Bot.prototype.update = function (dt) { who = this; oUpd.call(this, dt); who = null; };
  const oAct = botAct; botAct = (k, w) => { oAct(k, w); if (who && who.team === 1) acts[k + ':' + w] = (acts[k + ':' + w] || 0) + 1; };
  const logic = dt => { gameTime += dt; game.updatePhase(dt); if (game.phase !== 'intro') for (const e of ENTITIES) if (!e.inactive && (!e.dead || e === player) && (game.live || e === player)) e.update(dt); updateExplosives(dt); game.update(dt); };
  for (let i = 0; i < (INTRO_LEN + COUNT_LEN + 2) * 60; i++) logic(1 / 60);
  const st = {}, lk = {}, mv = { toward: 0, away: 0, side: 0, still: 0 }; let n = 0, alive = 0;
  for (let i = 0; i < secs * 60; i++) {
    logic(1 / 60); if (i % 6) continue;
    for (const r of game.roster) { const b = r.ent; if (r.team !== 1 || !(b instanceof Bot) || b.inactive) continue; if (b.dead) continue; alive++;
      const s = b.state; st[s] = (st[s] || 0) + 1; const l = b.target ? 'TARGET' : (b.lookWhy || '?'); lk[l] = (lk[l] || 0) + 1;
      const ks = b.myKnown(4); let near = null, nd = 1e9; for (const k of ks) { const d = k.p.distanceTo(b.pos); if (d < nd) { nd = d; near = k.p; } }
      const sp = Math.hypot(b.vel.x, b.vel.z);
      if (sp < 1) mv.still++; else if (!near || nd > 40) mv.side++; else { const c = (b.vel.x * (near.x - b.pos.x) + b.vel.z * (near.z - b.pos.z)) / (sp * nd); if (c > 0.4) mv.toward++; else if (c < -0.4) mv.away++; else mv.side++; }
    } }
  const k = game.roster.filter(r => r.team === 1).reduce((a, r) => [a[0] + r.k, a[1] + r.d], [0, 0]);
  return { st, lk, mv, acts, alive, kd: k, mins: secs / 60 * game.roster.filter(r => r.team === 1 && !r.inactive).length };
};
'''
async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--style', default='slayer'); ap.add_argument('--rank', type=float, default=0.85); ap.add_argument('--secs', type=int, default=150); a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    open(f'{root}/tests/{PAGE}', 'w').write(page_html(HOOK)); srv = serve(); R = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def one(h):
            pg = await br.new_page(); await pg.goto(f'http://localhost:{PORT}/{PAGE}{h}'); await ready(pg)
            R.append(await pg.evaluate('([s, r, t]) => window.__probe(s, r, t)', [a.style, a.rank, a.secs])); await pg.close()
        await few(one(h) for h in HASHES)
        await br.close()
    srv.terminate()
    def agg(key):
        t = {}
        for r in R:
            for k, v in r[key].items(): t[k] = t.get(k, 0) + v
        return t
    N = sum(r['alive'] for r in R); mins = sum(r['mins'] for r in R)
    for key, title in [('st', 'state'), ('lk', 'looking because'), ('mv', 'moving relative to nearest known enemy')]:
        t = agg(key); print(f'{title}: ' + ', '.join(f'{k} {100*v/N:.0f}%' for k, v in sorted(t.items(), key=lambda kv: -kv[1])[:12]))
    t = agg('acts'); print('per bot-minute: ' + ', '.join(f'{k} {v/mins:.2f}' for k, v in sorted(t.items(), key=lambda kv: -kv[1]) if k.startswith(('cover', 'back', 'minimap', 'ads', 'hop', 'prone', 'slide'))))
    k = sum(r['kd'][0] for r in R); d = sum(r['kd'][1] for r in R); print(f'K/D {k}/{d} = {k/max(1,d):.2f}')
asyncio.run(main())

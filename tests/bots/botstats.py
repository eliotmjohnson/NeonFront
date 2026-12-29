"""How the bots actually play: headless bot-only matches, measured.

    .venv/bin/python tests/bots/botstats.py                     6 matches (TDM + Hardpoint, all maps), Varied lobby
    .venv/bin/python tests/bots/botstats.py --level veteran     lobby difficulty
    .venv/bin/python tests/bots/botstats.py --secs 300 --json   match length (game seconds); raw numbers as JSON

Reports by skill rank (low / mid / high) and by playstyle: reaction time, flick over/undershoot, aim on target in
fights, hit rate, kills and deaths, plus every move bots made and the situation that triggered it, plans and what
changed them, hill time, stuck hops, deaths from falling and CPU time.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, os, re, sys, glob
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from _maps import MAPS, HASHES, few
from _harness import PAGE, PORT, serve, ready, CHROME_ARGS  # noqa: E402

HOOK = r'''
window.__botstats = (secs, level, fair, rank, gun) => {
  settings.difficulty = level;
  if (!game.roster.length) game.setup(); else game.reset();
  game.state = 'play';
  if (rank >= 0) for (const r of game.roster) if (r.ent.P) { r.ent.P.rank = rank; r.ent.P.ab = botAbilities(rank, r.ent.P.q); }
  if (gun) for (const t of [0, 1]) game.roster.filter(r => r.team === t && r.ent.P && !r.player).slice(0, 2).forEach(r => { r.ent.P.gun = gun; r.ent.P.style = 'flanker'; r.ent.P.S = PLAYSTYLES.flanker; r.ent.give([botGun(gun), botGun(r.ent.P.pistol)]); setModelGun(r.ent.model, gun); });
  const L = { killsBy: [], eng: [], plans: {}, why: {}, onT: new Map(), fightT: new Map(), firstShot: [], cpu: 0, steps: 0 };
  const bucket = r => r < 0.33 ? 'low' : r < 0.66 ? 'mid' : 'high';
  const oNew = Bot.prototype.newEngagement;
  Bot.prototype.newEngagement = function (e, T) { oNew.call(this, e, T); this.eng.log = { rank: this.P.rank, style: this.P.style, react: this.eng.react - T, t0: T }; L.eng.push(this.eng.log); };
  const oPlan = Bot.prototype.makePlan;
  Bot.prototype.makePlan = function (why) { oPlan.call(this, why); L.plans[this.plan.kind] = (L.plans[this.plan.kind] || 0) + 1; L.why[why] = (L.why[why] || 0) + 1; };
  const oShot = Bot.prototype.botShot;
  Bot.prototype.botShot = function (charged) { const f = oShot.call(this, charged); if (f && this.eng && this.eng.log && this.eng.log.first == null) this.eng.log.first = gameTime - this.eng.log.t0; return f; };
  for (const k in BOT_STATS.acts) delete BOT_STATS.acts[k];
  L.byRank = { low: {}, mid: {}, high: {} }; let who = null;
  const oUpd = Bot.prototype.update; Bot.prototype.update = function (dt) { who = this; oUpd.call(this, dt); who = null; };
  const oAct = botAct; botAct = (kind, why) => { oAct(kind, why); if (who && who.P) { const b = who.P.rank < 0.35 ? 'low' : who.P.rank < 0.65 ? 'mid' : 'high', k = kind + ':' + why; L.byRank[b][k] = (L.byRank[b][k] || 0) + 1; } };
  L.falls = []; const oDie = Combatant.prototype.die;
  Combatant.prototype.die = function (killer, head, wn) { if (killer && killer.P && killer !== this) L.killsBy.push([wn, +killer.pos.distanceTo(this.pos).toFixed(1), this.P ? this.P.gun : 'you', this.state, killer.P.gun, this.eng && this.eng.e === killer && gameTime > this.eng.react ? 1 : 0, killer.weapon.slot]); if (wn === 'THE VOID' && this.P && !(fair && this === game.roster[11].ent)) L.falls.push(`${this.gap ? `missed ${this.gap.n}-cell jump${this.gap.late ? ' (ran off late)' : ''}${this.boostUsed ? '' : ' no thruster'} rank ${this.P.rank.toFixed(2)}, ` : ''}${this.state}${gameTime < this.fleeUntil ? ' fleeing' : ''}${this.lastAct && gameTime - this.lastAct.t < 3 ? ' after ' + this.lastAct.what : ''}${gameTime - this.lastDamage < 2 ? ' hit' : ''}`); return oDie.call(this, killer, head, wn); };
  const dt = 1 / 60;
  for (let i = 0; i < secs / dt; i++) {
    gameTime += dt; game.updatePhase(dt);
    const t0 = performance.now();
    if (game.phase !== 'intro') for (const e of ENTITIES) if ((!e.dead || e === player) && (game.live || e === player)) e.update(dt);
    if (game.live) { L.cpu += performance.now() - t0; L.steps++; }
    updateExplosives(dt); game.update(dt); updateDebris(dt); updateFx(dt);
    if (!player.dead) { player.health = 100; player.pos.set(0, -50, 0); player.vel.set(0, 0, 0); }
    if (fair) { const k = game.roster[11].ent; if (!k.dead) { k.health = 100; k.pos.set(5, -50, 0); k.vel.set(0, 0, 0); k.nextThink = gameTime + 99; } }   // 5 v 5: park one enemy too
    input.pressed.clear();
    if (game.live && i % 2 === 0) for (const b of ENTITIES) {
      if (b.isPlayer || b.dead || !b.P || !b.target || !b.eng || gameTime < b.eng.react) continue;
      const e = b.target, eye = b.eyePos(V3()), dir = b.aimDir(V3()), to = V3(e.pos.x - eye.x, e.pos.y + e.eye * 0.7 - eye.y, e.pos.z - eye.z), Ld = to.length();
      const err = Math.acos(clamp(dir.dot(to.divideScalar(Ld)), -1, 1)), w = Math.atan2(0.42, Ld);
      L.fightT.set(b, (L.fightT.get(b) || 0) + 1); if (err < w) L.onT.set(b, (L.onT.get(b) || 0) + 1);
      if (b.eng.mode === 'track' && b.eng.log && b.eng.log.over == null && b.eng.eY) b.eng.log.over = b.eng.lY / b.eng.eY;
    }
    if (game.over) break;
  }
  Combatant.prototype.die = oDie; Bot.prototype.newEngagement = oNew; Bot.prototype.makePlan = oPlan; Bot.prototype.botShot = oShot;
  const bots = game.roster.filter(r => !r.player && !r.inactive && !(fair && r === game.roster[11])).map(r => ({ name: r.name, team: r.team, rank: +r.ent.P.rank.toFixed(2), b: bucket(r.ent.P.rank), style: r.ent.P.style, gun: r.ent.P.gun,
    k: r.k, d: r.d, ht: r.ht || 0, shots: r.ent.statShots || 0, hits: r.ent.statHits || 0, heads: r.ent.statHeads || 0,
    onT: L.onT.get(r.ent) || 0, fightT: L.fightT.get(r.ent) || 0, mood: +r.ent.P.mood.toFixed(2) }));
  for (const r of game.roster) { r.ent.statShots = r.ent.statHits = r.ent.statHeads = 0; }
  const falls = L.falls.length;
  return { mode: game.mode, map: MAP_ID, level, time: Math.round(gameTime - game.start), scores: game.scores.slice(), bots,
    eng: L.eng.map(e => ({ b: bucket(e.rank), s: e.style, react: +e.react.toFixed(3), first: e.first == null ? null : +e.first.toFixed(3), over: e.over == null ? null : +e.over.toFixed(3) })),
    acts: { ...BOT_STATS.acts }, byRank: L.byRank, killsBy: L.killsBy, plans: L.plans, why: L.why, cpuMsPerGameSec: +(L.cpu / Math.max(1, L.steps * dt)).toFixed(2), kills: game.roster.reduce((a, r) => a + r.k, 0), falls, fallWhy: L.falls };
};'''


def page_html():
    src = open(f'{ROOT}/src/shell.html').read()
    js = '\n'.join(open(f).read() for f in sorted(glob.glob(f'{ROOT}/src/*/0*.js'), key=os.path.basename))
    lines = js.split('\n'); imports = [l for l in lines if l.startswith('import ')]; body = '\n'.join(l for l in lines if not l.startswith('import '))
    body = body.replace('/*TEST_HOOK*/', HOOK).replace('requestAnimationFrame(frame);\n', '')
    html = src.replace('<!--SCRIPT-->', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">\n' + '\n'.join(imports) + '\n{\n' + body + '\nwindow.__ready = 1;\n}\n</script>')
    return re.sub(r'<link[^>]*fonts\.googleapis[^>]*>', '', html)


def med(a): a = sorted(x for x in a if x is not None); return a[len(a) // 2] if a else None
def pct(a, b): return f'{100 * a / b:.0f}%' if b else '-'


def report(runs):
    bots = [b for r in runs for b in r['bots']]; eng = [e for r in runs for e in r['eng']]
    print(f"\n{len(runs)} matches, {sum(r['time'] for r in runs) / 60:.1f} min, {sum(r['kills'] for r in runs)} kills, scores " + ', '.join(f"{r['mode']} {r['map']} {r['scores'][0]}-{r['scores'][1]}" for r in runs))
    print(f"{'':10}{'bots':>5}{'react':>8}{'1st shot':>9}{'overshoot':>10}{'on target':>10}{'hits':>7}{'heads':>7}{'K/D':>7}{'K/min':>7}")
    mins = sum(r['time'] for r in runs) / 60 / len(runs)
    def row(name, bs, es):
        if not bs: return
        k, d = sum(b['k'] for b in bs), sum(b['d'] for b in bs); sh, hi = sum(b['shots'] for b in bs), sum(b['hits'] for b in bs)
        ov = med([e['over'] for e in es])
        print(f"{name:10}{len(bs):5}{med([e['react'] for e in es]) or 0:8.2f}{med([e['first'] for e in es]) or 0:9.2f}{(ov or 0) * 100:9.0f}%{pct(sum(b['onT'] for b in bs), sum(b['fightT'] for b in bs)):>10}{pct(hi, sh):>7}{pct(sum(b['heads'] for b in bs), hi):>7}{k / max(1, d):7.2f}{k / len(bs) / max(0.1, mins):7.2f}")
    for b in ('low', 'mid', 'high'): row('rank ' + b, [x for x in bots if x['b'] == b], [e for e in eng if e['b'] == b])
    for s in sorted({b['style'] for b in bots}): row(s, [x for x in bots if x['style'] == s], [e for e in eng if e['s'] == s])
    for g in sorted({b['gun'] for b in bots}): row(g, [x for x in bots if x['gun'] == g], [])
    kb, dv, ds = {}, {}, {}
    for r in runs:
        for w, d, v, st, *_ in r['killsBy']: kb.setdefault(w, []).append(d); dv.setdefault(v, []).append(d); ds.setdefault(v, {}).setdefault(st, []).append(d)
    tot = sum(map(len, kb.values())); print('Kills by weapon (share, middle distance m): ' + ', '.join(f'{w} {pct(len(d), tot)} {med(d):.0f}' for w, d in sorted(kb.items(), key=lambda kv: -len(kv[1]))))
    print('Died with (middle distance, doing what): ' + ', '.join(f'{v} {med(d):.0f} m ' + '/'.join(f'{k} {len(x)}' for k, x in sorted(ds[v].items(), key=lambda kv: -len(kv[1]))[:3]) for v, d in sorted(dv.items())))
    print('Won-lost by distance (gun fights only; blind = died to someone they had not noticed):')
    ev = [e for r in runs for e in r['killsBy'] if e[0] not in ('FRAG', 'ORBITAL STRIKE')]
    for g in sorted({b['gun'] for b in bots}):
        print(f'  {g:9}' + ''.join(f"  {lo}-{hi} m {sum(1 for e in ev if e[4] == g and lo <= e[1] < hi)}-{sum(1 for e in ev if e[2] == g and lo <= e[1] < hi)}" for lo, hi in ((0, 6), (6, 10), (10, 15), (15, 22), (22, 99))) + f"  blind {pct(sum(1 for e in ev if e[2] == g and not e[5]), sum(1 for e in ev if e[2] == g))}")
    kds = sorted(b['k'] / max(1, b['d']) for b in bots)
    print(f"K/D spread across bots: lowest {kds[0]:.2f}, median {kds[len(kds) // 2]:.2f}, highest {kds[-1]:.2f}")
    acts = {}
    for r in runs:
        for k, v in r['acts'].items(): acts[k] = acts.get(k, 0) + v
    botmin = sum(len(r['bots']) * r['time'] for r in runs) / 60
    print('Moves per bot-minute, by trigger: ' + ', '.join(f'{k} {v / botmin:.2f}' for k, v in sorted(acts.items(), key=lambda kv: -kv[1])))
    for b in ('low', 'mid', 'high'):
        n = sum(1 for x in bots if x['b'] == b)
        if not n: continue
        bm = sum(r['time'] for r in runs) / 60 * n / len(runs)
        tot = {}
        for r in runs:
            for k, v in r['byRank'][b].items(): tot[k] = tot.get(k, 0) + v
        keys = ['peek:corner-contact', 'peek:corner-sightline', 'corner:found', 'corner:step-back', 'hop:slide-cancel', 'hop:slide-cancel-fight', 'slide:speed', 'dbl:travel', 'hop:box', 'dbl:tall-box', 'hop:strafe-jump', 'hop:jump-shot', 'hop:dodge', 'dbl:air-dodge', 'prone:drop-shot', 'prone:drop-shot-losing', 'crouch:strafe-spam', 'slide:fight-entry', 'slide:entry', 'reload:cancel', 'ads:stay-for-next', 'back-off:losing']
        print(f'  fight moves per bot-minute, rank {b:4}: ' + ', '.join(f"{k} {tot.get(k, 0) / bm:.2f}" for k in keys if tot.get(k)))
    plans, why = {}, {}
    for r in runs:
        for k, v in r['plans'].items(): plans[k] = plans.get(k, 0) + v
        for k, v in r['why'].items(): why[k] = why.get(k, 0) + v
    print('Plans made: ' + ', '.join(f'{k} {v}' for k, v in sorted(plans.items(), key=lambda kv: -kv[1])) + '  |  because: ' + ', '.join(f'{k} {v}' for k, v in sorted(why.items(), key=lambda kv: -kv[1])))
    hp = [r for r in runs if r['mode'] == 'hp']
    if hp: print('Hill time per bot (s): ' + ', '.join(f"{r['map']} " + '/'.join(str(sum(b['ht'] for b in r['bots'] if b['team'] == t)) for t in (0, 1)) for r in hp))
    fw = [w for r in runs for w in r.get('fallWhy', [])]
    if fw: print('Falls: ' + '; '.join(fw[:12]))
    print(f"Stuck hops per bot-minute {acts.get('hop:stuck', 0) / botmin:.2f} · deaths from falling {sum(r['falls'] for r in runs)} of {sum(r['kills'] for r in runs)} · CPU {sum(r['cpuMsPerGameSec'] for r in runs) / len(runs):.1f} ms per game second")


async def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--level', default='varied'); ap.add_argument('--secs', type=int, default=300)
    ap.add_argument('--rank', type=float, default=-1, help='every bot the same rank, to compare guns'); ap.add_argument('--gun', default='', help='two flankers per team carry this gun'); ap.add_argument('--only', help='e.g. tdm-skydock'); ap.add_argument('--json', action='store_true'); ap.add_argument('--fair', action='store_true'); a = ap.parse_args()
    open(f'{ROOT}/tests/{PAGE}', 'w').write(page_html()); srv = serve()
    cfgs = [(q, m) for m in MAPS for q in ('tdm', 'hp')]
    if a.only: cfgs = [c for c in cfgs if '-'.join(c) == a.only]
    async with async_playwright() as p:
        br = await p.chromium.launch(channel='chrome', headless=True, args=CHROME_ARGS)
        async def run(mode, mapname):
            pg = await br.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/{PAGE}#mode={mode}' + ('' if mapname == 'skydock' else '&map=' + mapname)); await ready(pg)
            r = await pg.evaluate(f"window.__botstats({a.secs}, '{a.level}', {'true' if a.fair else 'false'}, {a.rank}, '{a.gun}')"); r['errors'] = errs[:5]; await pg.close(); return r
        runs = await few(run(m, mp) for m, mp in cfgs)
        await br.close()
    srv.terminate()
    for r in runs:
        if r['errors']: print('PAGEERROR', r['mode'], r['map'], r['errors'])
    if a.json: print(json.dumps(runs))
    report(runs)

asyncio.run(main())

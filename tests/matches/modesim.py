"""Whole bot matches of the newer modes on every map: do they finish, without errors, with the objective really played, is it fair?
    .venv/bin/python tests/matches/modesim.py [modes] [--maps skydock,spire] [--n 1] [--level varied] [--workers 4]      PASS / FAIL, and what happened in numbers. --n 25 = 200 matches, for balance."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import asyncio, os, sys
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path[:0] = [os.path.join(ROOT, 'tools/bots'), os.path.join(ROOT, 'tests')]
from arena import play  # noqa: E402
from _maps import MAPS  # noqa: E402
HOOK = r'''
let S = null; const X = {
  dom: { begin: () => ({ held: [0, 0, 0, 0], caps: 0, own: [-1, -1, -1], third: 0, jobs: {}, both: 0, flips: 0, flip: false, t: 0, spawnOwn: 0, spawns: 0 }),
    each(S, dt) { S.t += dt; const n = [domHeld(0), domHeld(1)]; S.held[Math.max(...n)] += dt; if (DOM.flags.some(f => f.both)) S.both += dt; DOM.flags.forEach((f, i) => { if (f.owner !== S.own[i]) { S.caps++; S.own[i] = f.owner; } }); if (DOM.flip !== S.flip) { S.flip = DOM.flip; S.flips++; } if (DOM.team[0]?.third) S.third += dt; if (DOM.team[1]?.third) S.third += dt;
      for (const r of game.roster) if (!r.inactive && !r.ent.dead) { const b = r.ent, k = b.state === 'obj' && b.obj ? (b.obj.anchor ? 'watch' : inHill(b, b.obj.hill) ? 'on' : 'way') : b.state; S.jobs[k] = (S.jobs[k] || 0) + dt; } },
    out: S => ({ held1: S.held[1] / S.t, held2: S.held[2] / S.t, held3: S.held[3] / S.t, caps: S.caps, flips: S.flips, both: S.both / S.t, third: S.third / S.t / 2, jobs: Object.fromEntries(Object.entries(S.jobs).map(([k, v]) => [k, Math.round(v / S.t / 12 * 100)])) }) },
  demo: { begin: o => { DEMO.force = o.force || null; return { t: 0, rounds: [], plants: 0, defuses: 0, blown: 0, hot: 0, seen: -1, n: 0, jobs: {}, why: [], len: 0, bombs: [0, 0], dead: [0, 0], split: 0, plan: 0 }; },
    each(S, dt) { S.t += dt; if (DEMO.over && S.seen !== DEMO.round) { S.seen = DEMO.round; const w = DEMO.won.at(-1) === DEMO.att; if (DEMO.att >= 0) S.rounds.push(w ? 1 : 0); else S.mid = DEMO.won.at(-1); S.why.push(Math.round(S.len) + 's' + DEMO.sites.filter(s => s.dead).length); S.len = 0; } if (!DEMO.over) S.len += dt; if (DEMO.plan && !DEMO.over) { S.plan += dt; if (DEMO.plan.split) S.split += dt; }
      DEMO.sites.forEach((s, i) => { const b = s.bomb ? 1 : 0, d = s.dead ? 1 : 0; if (S.round !== DEMO.round) { S.round = DEMO.round; S.bombs = [0, 0]; S.dead = [0, 0]; } if (b && !S.bombs[i]) { S.plants++; if (s.bomb.by.ab) (S.low ||= []).push(s.bomb.by.stance); } if (d && !S.dead[i]) S.blown++; else if (!b && S.bombs[i] && !d && !DEMO.over) S.defuses++; S.bombs[i] = b; S.dead[i] = d; });
      for (const r of game.roster) if (!r.inactive && !r.ent.dead) { const b = r.ent, k = b.using ? 'using' : b.state === 'obj' && b.obj ? b.obj.role || 'x' : b.state; S.jobs[k] = (S.jobs[k] || 0) + dt; } },
    out: S => ({ rounds: S.rounds, mid: S.mid ?? null, low: S.low, why: S.why, plants: S.plants, defuses: S.defuses, blown: S.blown, split: S.split / Math.max(1, S.plan), jobs: Object.fromEntries(Object.entries(S.jobs).map(([k, v]) => [k, Math.round(v / S.t / 12 * 100)])) }) },
  breach: { begin: () => ({ t: 0, who: { '-1': 0, 0: 0, 1: 0, 2: 0 }, last: -1, turns: 0, cuts: [0, 0], jobs: {}, u: [], next: 0, mode: {}, near: 0, spawnD: [], alive: new Map(), stuck: 0 }),
    each(S, dt) { S.t += dt; S.who[BR.who] += dt; if (BR.who === 0 || BR.who === 1) { if (S.last >= 0 && S.last !== BR.who) S.turns++; S.last = BR.who; } S.cuts = [cutBy(0), cutBy(1)]; if (S.t > S.next) { S.next += 30; S.u.push(+BR.u.toFixed(2)); } for (const P of BR.plan) if (P) S.mode[P.mode] = (S.mode[P.mode] || 0) + dt; S.extra = !!BR.extra; S.hack = BR.won;
      for (const r of game.roster) if (!r.inactive) { const b = r.ent; if (!b.dead && S.alive.get(b) === false) S.spawnD.push(Math.hypot(b.pos.x - BR.pos.x, b.pos.z - BR.pos.z)); S.alive.set(b, !b.dead); if (!b.dead) { const k = b.state === 'obj' && b.obj ? b.obj.role + (b.obj.wait ? ' wait' : b.obj.clearing ? ' clear' : '') : b.state; S.jobs[k] = (S.jobs[k] || 0) + dt; } } },
    out: S => { const d = S.spawnD.sort((a, b) => a - b), q = k => Math.round(d[Math.floor(k * (d.length - 1))] || 0); return { cuts: S.cuts, hack: S.hack, extra: S.extra, u: S.u.join(' '), who: Object.fromEntries(Object.entries(S.who).map(([k, v]) => [k, Math.round(v / S.t * 100)])), turns: S.turns, spawn: [q(0), q(0.1), q(0.5), q(0.9)], mode: Object.fromEntries(Object.entries(S.mode).map(([k, v]) => [k, Math.round(v / S.t / 2 * 100)])), jobs: Object.fromEntries(Object.entries(S.jobs).map(([k, v]) => [k, Math.round(v / S.t / 12 * 100)])) }; } },
  sing: { begin: () => ({ t: 0, step: [0, 0, 0, 0], sent: 0, lives: [], on: new Map(), spilled: 0, got: 0, half: null, tot: [], next: 0, jobs: {}, top: 0, turn: 0, lead: -1 }),
    each(S, dt) { S.t += dt; for (const r of game.roster) if (!r.inactive) { const b = r.ent; if (!b.dead) S.step[r.step] += dt; S.top = Math.max(S.top, r.pw);
        if (r.step === SENT && !b.dead) { if (!S.on.has(r)) { S.on.set(r, S.t); S.sent++; } } else if (S.on.has(r)) { S.lives.push(S.t - S.on.get(r)); S.on.delete(r); }
        if (!b.dead) { const k = b.errand && b.state === 'plan' ? 'fetch' : b.plan?.why === 'sentient' ? 'guard' : b.state; S.jobs[k] = (S.jobs[k] || 0) + dt; } }
      if (S.t > S.next) { S.next += 60; S.tot.push(game.scores.join('/')); } if (S.t > 300 && S.half === null) S.half = Math.sign(game.scores[0] - game.scores[1]); const l = game.scores[0] > game.scores[1] ? 0 : 1; if (l !== S.lead) { S.lead = l; S.turn++; } },
    out: S => ({ step: S.step.map(x => Math.round(x / S.t / 12 * 100)), sent: S.sent, life: S.lives.length ? Math.round(S.lives.reduce((a, b) => a + b, 0) / S.lives.length) : 0, maxlife: Math.round(Math.max(0, ...S.lives)), got: game.roster.reduce((a, r) => a + (r.got || 0), 0), top: S.top, turn: S.turn, held: S.half === Math.sign(game.scores[0] - game.scores[1]), tot: S.tot.join(' '), jobs: Object.fromEntries(Object.entries(S.jobs).map(([k, v]) => [k, Math.round(v / S.t / 12 * 100)])) }) },
  gun: { begin: () => ({ t: 0, at: Array(15).fill(0), first: Array(15).fill(0), back: 0, spawns: 0, seen: 0, close: 0, alive: new Map(), last: new Map(), jobs: {}, lead: 0, who: null, near: [], life: [] }),
    each(S, dt) { S.t += dt; const L = ggRank(null)[0]; if (L !== S.who) { S.who = L; S.lead++; }
      for (const r of game.roster) if (!r.inactive) { const b = r.ent, g = r.gg; S.at[g] += dt; if (g > (S.last.get(r) || 0)) { if (!S.first[g]) S.first[g] = S.t; } else if (g < (S.last.get(r) || 0)) S.back++; S.last.set(r, g);
        if (!b.dead && S.alive.get(b) === false) { S.spawns++; const O = game.roster.filter(q => !q.inactive && q !== r && !q.ent.dead); const d = Math.min(...O.map(q => q.ent.pos.distanceTo(b.pos))); S.near.push(d); if (O.some(q => q.ent.canSee?.(b))) S.seen++; if (d < 8) S.close++; r.born = S.t; } if (b.dead && S.alive.get(b)) S.life.push(S.t - (r.born || 0)); S.alive.set(b, !b.dead); if (!b.dead) S.jobs[b.state] = (S.jobs[b.state] || 0) + dt; } },
    out: S => ({ ids: GUNG.steps, at: S.at.map(x => Math.round(x)), top: Math.max(...game.roster.map(r => r.gg)), fists: game.roster.filter(r => r.gg === 14).length, back: S.back, spawns: S.spawns, seen: S.seen, close: S.close, lead: S.lead, near: Math.round(S.near.sort((a, b) => a - b)[S.near.length >> 1] || 0), short: S.life.filter(x => x < 3).length / Math.max(1, S.life.length), kills: game.roster.map(r => r.k) }) },
};
window.__begin = o => { S = X[o.mode]?.begin(o); }; window.__each = (dt, o) => { if (S && game.live) X[o.mode].each(S, dt); }; window.__out = o => S && X[o.mode].out(S);
'''
# mode: (shortest, longest typical length in s, check(stats) -> list of complaints)
def dom(rs):
    st = [r['stats'] for r in rs]; av = lambda k: sum(s[k] for s in st) / len(st); bad = []
    if av('held2') + av('held3') < 0.5: bad.append('two flags are held less than half the time')
    if av('held3') > 0.35: bad.append('all three are held far too often: the third is meant to be left alone')
    if not 3 <= av('caps') <= 60: bad.append('flags change hands %.0f times' % av('caps'))
    return bad
def demo(rs):
    st = [r['stats'] for r in rs]; R = [x for s in st for x in s['rounds']]; w = sum(R) / max(1, len(R)); bad = []; print(f"   attackers won {sum(R)} of {len(R)} rounds ({w:.0%}); a match has {sum(s['plants'] for s in st) / len(st):.1f} charges planted, {sum(s['defuses'] for s in st) / len(st):.1f} defused, {sum(s['blown'] for s in st) / len(st):.1f} machines blown up")
    if sum(s['plants'] for s in st) / len(st) < 1: bad.append('hardly anyone plants')
    if len(R) >= 60 and not 0.4 <= w <= 0.6: bad.append(f'attackers win {w:.0%} of the rounds')
    return bad
def breach(rs):
    st = [r['stats'] for r in rs]; n = len(st); av = lambda f: sum(f(s) for s in st) / n; bad = []; print(f"   the core was hacked in {sum(s['hack'] >= 0 for s in st)} of {n}, {sum(bool(s['extra']) for s in st)} went to extra time, {av(lambda s: sum(s['cuts'])):.1f} gates cut a match; the drone: nobody {av(lambda s: s['who']['-1']):.0f}%, contested {av(lambda s: s['who']['2']):.0f}%")
    if av(lambda s: s['who']['-1']) > (40 if n >= 8 else 50): bad.append('the drone is left alone too much')   # 35% on average, one match alone 25-44%
    if n >= 4 and av(lambda s: sum(s['cuts'])) < 1: bad.append('hardly any gate is cut')
    if min(s['spawn'][0] for s in st) < 15: bad.append('someone came back right at the drone')
    return bad
def sing(rs):
    st = [r['stats'] for r in rs]; n = len(st); av = lambda f: sum(f(s) for s in st) / n; bad = []; print(f"   time at each step {[round(av(lambda s: s['step'][k])) for k in range(4)]} %, {av(lambda s: s['sent']):.1f} times Sentient a match for {av(lambda s: s['life']):.0f} s (longest {max(s['maxlife'] for s in st)}), lead changed {av(lambda s: s['turn']):.0f} times, ahead at half time won {sum(s['held'] for s in st)} of {n}")
    if av(lambda s: sum(s['step'][1:])) < 15: bad.append('hardly anyone evolves')
    if av(lambda s: s['sent']) < 1: bad.append('nobody turns Sentient')
    if av(lambda s: s['step'][3]) > 25: bad.append('far too many are Sentient')
    if av(lambda s: s['jobs'].get('fetch', 0)) < 1: bad.append('nobody fetches shards')
    return bad
def gun(rs):
    st = [r['stats'] for r in rs]; n = len(st); av = lambda f: sum(f(s) for s in st) / n; bad = []; T = defaultdict(float)
    for s in st:
        for i, t in zip(s['ids'], s['at']): T[i] += t / n
    seen = sum(s['seen'] for s in st) / max(1, sum(s['spawns'] for s in st)); print(f"   {sum(s['top'] == 14 for s in st)} of {n} reached the fists ({av(lambda s: s['fists']):.1f} players), knocked back {av(lambda s: s['back']):.1f} times, lead changed {av(lambda s: s['lead']):.0f} times; spawns: {seen:.0%} in someone's view, {av(lambda s: s['close']):.1f} a match within 8 m, usually {av(lambda s: s['near']):.0f} m from the nearest; {av(lambda s: s['short']):.0%} of lives under 3 s\n   player-seconds on each step: {' '.join(f'{k} {v:.0f}' for k, v in T.items())}")
    if seen > 0.03: bad.append('people come back in view')
    if av(lambda s: s['top']) < 12: bad.append('nobody gets far')
    return bad
CHECK = {'gun': gun, 'sing': sing, 'dom': dom, 'demo': demo, 'breach': breach}
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
def short(v): return {k: short(x) for k, x in v.items()} if isinstance(v, dict) else round(v, 2) if isinstance(v, float) else v
def main():
    modes = [m for m in sys.argv[1:] if m in CHECK] or list(CHECK); maps = arg('--maps', os.environ.get('NF_MAPS', '').replace(' ', ',') or ','.join(MAPS)).split(','); n = int(arg('--n', 1)); bad = 0
    jobs = [dict(map=m, mode=o, level=arg('--level', 'varied'), old=2, force=arg('--force', None)) for o in modes for m in maps for _ in range(n)]; res = defaultdict(list)
    def each(j, r):
        res[j['mode']].append((j['map'], r))
        if n == 1 or '-v' in sys.argv: print(f"{j['mode']} {j['map']:<12}{r['scores'][0]:>4}-{r['scores'][1]:<4} {r['secs']:>4} s  kills {r['k'][0]}-{r['k'][1]}  {r['ms'] / max(1, r['secs']):.0f} ms per game second  {short(r['stats'])}", flush=True)
    done = asyncio.run(play(jobs, int(arg('--workers', 4)), each, HOOK))
    for o in modes:
        rs = [r for _, r in res[o]]; why = [] if len(rs) == len(maps) * n else ['matches missing']
        if not all(r['over'] for r in rs): why.append('a match never ended')
        why += CHECK[o](rs); w = [sum(r['won'] == t for r in rs) for t in (0, 1)]; bad += len(why)
        print(f"{o}: {len(rs)} matches, won {w[0]} - {w[1]}, {sum(r['secs'] for r in rs) / len(rs) / 60:.1f} min on average, {sum(r['secs'] >= 599 for r in rs)} of 10 min or more")
        if n > 4:
            for m in maps: q = [r for k, r in res[o] if k == m]; print(f"   {m:<12} won {sum(r['won'] == 0 for r in q)} - {sum(r['won'] == 1 for r in q)}, {sum(r['secs'] for r in q) / len(q) / 60:.1f} min")
        for x in why: print(f'FAIL {o}: {x}')
    print('MODESIM: ' + ('FAILED' if bad else 'ALL PASS')); return bad
if __name__ == '__main__': sys.exit(bool(main()))

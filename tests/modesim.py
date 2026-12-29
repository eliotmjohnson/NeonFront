"""Whole bot matches of the newer modes on every map: do they finish, without errors, with the objective really played, is it fair?
    .venv/bin/python tests/modesim.py [modes] [--maps skydock,spire] [--n 1] [--level varied] [--workers 4]      PASS / FAIL, and what happened in numbers. --n 25 = 200 matches, for balance."""
import asyncio, os, sys
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path[:0] = [os.path.join(ROOT, 'tools'), os.path.join(ROOT, 'tests')]
from arena import play  # noqa: E402
from _maps import MAPS  # noqa: E402
HOOK = r'''
let S = null; const X = {
  dom: { begin: () => ({ held: [0, 0, 0, 0], caps: 0, own: [-1, -1, -1], third: 0, jobs: {}, both: 0, flips: 0, flip: false, t: 0, spawnOwn: 0, spawns: 0 }),
    each(S, dt) { S.t += dt; const n = [domHeld(0), domHeld(1)]; S.held[Math.max(...n)] += dt; if (DOM.flags.some(f => f.both)) S.both += dt; DOM.flags.forEach((f, i) => { if (f.owner !== S.own[i]) { S.caps++; S.own[i] = f.owner; } }); if (DOM.flip !== S.flip) { S.flip = DOM.flip; S.flips++; } if (DOM.team[0]?.third) S.third += dt; if (DOM.team[1]?.third) S.third += dt;
      for (const r of game.roster) if (!r.inactive && !r.ent.dead) { const b = r.ent, k = b.state === 'obj' && b.obj ? (b.obj.anchor ? 'watch' : inHill(b, b.obj.hill) ? 'on' : 'way') : b.state; S.jobs[k] = (S.jobs[k] || 0) + dt; } },
    out: S => ({ held1: S.held[1] / S.t, held2: S.held[2] / S.t, held3: S.held[3] / S.t, caps: S.caps, flips: S.flips, both: S.both / S.t, third: S.third / S.t / 2, jobs: Object.fromEntries(Object.entries(S.jobs).map(([k, v]) => [k, Math.round(v / S.t / 12 * 100)])) }) },
};
window.__begin = o => { S = X[o.mode]?.begin(); }; window.__each = (dt, o) => { if (S && game.live) X[o.mode].each(S, dt); }; window.__out = o => S && X[o.mode].out(S);
'''
# mode: (shortest, longest typical length in s, check(stats) -> list of complaints)
def dom(rs):
    st = [r['stats'] for r in rs]; av = lambda k: sum(s[k] for s in st) / len(st); bad = []
    if av('held2') + av('held3') < 0.5: bad.append('two flags are held less than half the time')
    if av('held3') > 0.35: bad.append('all three are held far too often: the third is meant to be left alone')
    if not 3 <= av('caps') <= 60: bad.append('flags change hands %.0f times' % av('caps'))
    return bad
CHECK = {'dom': dom}
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
def short(v): return {k: short(x) for k, x in v.items()} if isinstance(v, dict) else round(v, 2) if isinstance(v, float) else v
def main():
    modes = [m for m in sys.argv[1:] if m in CHECK] or list(CHECK); maps = arg('--maps', os.environ.get('NF_MAPS', '').replace(' ', ',') or ','.join(MAPS)).split(','); n = int(arg('--n', 1)); bad = 0
    jobs = [dict(map=m, mode=o, level=arg('--level', 'varied'), old=2) for o in modes for m in maps for _ in range(n)]; res = defaultdict(list)
    def each(j, r):
        res[j['mode']].append((j['map'], r))
        if n == 1 or '-v' in sys.argv: print(f"{j['mode']} {j['map']:<12}{r['scores'][0]:>4}-{r['scores'][1]:<4} {r['secs']:>4} s  kills {r['k'][0]}-{r['k'][1]}  {r['ms'] / max(1, r['secs']):.0f} ms per game second  {short(r['stats'])}", flush=True)
    done = asyncio.run(play(jobs, int(arg('--workers', 4)), each, HOOK))
    for o in modes:
        rs = [r for _, r in res[o]]; why = [] if len(rs) == len(maps) * n else ['matches missing']
        if not all(r['over'] for r in rs): why.append('a match never ended')
        why += CHECK[o](rs); w = [sum(r['won'] == t for r in rs) for t in (0, 1)]; bad += len(why)
        print(f"{o}: {len(rs)} matches, won {w[0]} - {w[1]}, {sum(r['secs'] for r in rs) / len(rs) / 60:.1f} min on average, {sum(r['secs'] >= 599 for r in rs)} by the clock")
        if n > 4:
            for m in maps: q = [r for k, r in res[o] if k == m]; print(f"   {m:<12} won {sum(r['won'] == 0 for r in q)} - {sum(r['won'] == 1 for r in q)}, {sum(r['secs'] for r in q) / len(q) / 60:.1f} min")
        for x in why: print(f'FAIL {o}: {x}')
    print('MODESIM: ' + ('FAILED' if bad else 'ALL PASS')); return bad
if __name__ == '__main__': sys.exit(bool(main()))

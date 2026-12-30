"""Does a change to the bots win? Full bot matches, one team with it and one without (--base), otherwise the same six players and guns on both
sides, sides swapped every other match. Judge by wins, in both modes.
    nice .venv/bin/python tests/bots/brainduel.py --n 140               all maps, both modes, players around rank 0.7
    nice .venv/bin/python tests/bots/brainduel.py --n 140 --control     both teams with --base: must come out near 50%
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, math, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'tools/bots'))
import arena  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument('--n', type=int, default=140); ap.add_argument('--rank', type=float, default=0.7); ap.add_argument('--control', action='store_true'); ap.add_argument('--probe', default='', help='JSON for the one team, e.g. {"planLean": {"push": 3}} or {"leaveAt": 8}: what if they planned differently?'); ap.add_argument('--base', default='{"hillPull": 1}', help='the same for the other team; hillPull 1 = Hardpoint plans as before 2026-12-24'); ap.add_argument('--mode', default='tdm,hp'); ap.add_argument('--workers', type=int, default=6); a = ap.parse_args()
combos = [(m, q) for m in arena.MAPS for q in a.mode.split(',')]
jobs = [{'map': m, 'mode': q, 'mirror': 1, 'rank': a.rank, 'seed': i // (2 * len(combos)), 'new': i // len(combos) % 2} for i in range(a.n) for m, q in [combos[i % len(combos)]]]
for j in jobs: j['probe'] = json.loads(a.probe or '{}'); j['base'] = json.loads(a.base); j['old'] = 2 if a.control else 1 - j['new']
t0 = time.time(); done = asyncio.run(arena.play(jobs, a.workers))
def line(name, rs):
    if not rs: return
    w = sum(1 if r['scores'][j['new']] > r['scores'][1 - j['new']] else 0.5 if r['scores'][0] == r['scores'][1] else 0 for j, r in rs); n = len(rs); p = w / n; z = 1.96; mid = (p + z * z / 2 / n) / (1 + z * z / n); h = z * math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / (1 + z * z / n)
    s = sum(r['scores'][j['new']] for j, r in rs) / n, sum(r['scores'][1 - j['new']] for j, r in rs) / n; k = sum(r['k'][j['new']] for j, r in rs), sum(r['k'][1 - j['new']] for j, r in rs)
    print(f"{name:14} won {w:g} of {n} ({p:.0%}, likely {mid - h:.0%}-{mid + h:.0%})   average score {s[0]:.0f}-{s[1]:.0f}   K/D {k[0] / max(1, k[1]):.2f}")
if a.base: print('other team:', a.base)
print(('CONTROL, both teams the same' if a.control else f"{'probe ' + a.probe if a.probe else 'the new bots'} against the other team") + f', rank {a.rank}, {time.time() - t0:.0f} s')
for q in a.mode.split(','): line(q, [d for d in done if d[0]['mode'] == q])
for m in arena.MAPS: line('  ' + m, [d for d in done if d[0]['map'] == m])
print('unfinished:', sum(not r['over'] for _, r in done))

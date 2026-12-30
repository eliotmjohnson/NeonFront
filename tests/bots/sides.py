"""Is a map fair, and can you walk into its big room without dying at once? Full bot matches, the same six players on both teams (as in brainduel.py).
    NF_MAPS="foundry" .venv/bin/python tests/bots/sides.py --n 80                 wins by side, both modes
    NF_MAPS="foundry tether skydock" .venv/bin/python tests/bots/sides.py --n 24  also compares the rooms: `room` below, against the rest of the map
For every room: how often someone dies within 3 s of walking in, where from, how much of its floor one spot can see. Needs no graphics (NF_NODRAW=1). Not in the suite."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); import _paths  # noqa: E401,E402  (tests/_paths.py: the tests find each other in every folder)
import argparse, asyncio, json, math, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'tools/bots')); os.environ.setdefault('NF_NODRAW', '1')
import arena  # noqa: E402
# Rooms as cell boxes [x1, y1, x2, y2]; the first one is the room in question.
ROOMS = {'foundry': {'cradle': [9, 12, 22, 26], 'vault': [1, 1, 14, 9], 'north hall': [16, 1, 22, 9], 'casting': [24, 1, 38, 8], 'paint': [1, 11, 7, 27], 'spine': [25, 10, 29, 27], 'yard': [31, 10, 38, 30], 'loading': [1, 29, 14, 40], 'showroom': [16, 29, 29, 40], 'dispatch': [31, 32, 38, 40]},
         'tether': {'middle': [12, 12, 27, 27]}, 'skydock': {'middle': [8, 7, 19, 20]}, 'zenith': {'middle': [11, 12, 24, 25]}}
arena.HOOK += r'''
{ const play = window.__match; window.__match = o => { const M = o.rooms || {}, st = {}, now = new Map(), at = p => { const [x, y] = MAP.cellOf(p); for (const k in M) if (x >= M[k][0] && x <= M[k][2] && y >= M[k][1] && y <= M[k][3]) return k; return 'rest'; };
  for (const k of [...Object.keys(M), 'rest']) st[k] = { in: 0, quick: 0, deaths: 0, secs: 0, from: {}, spots: {} };
  const up = Bot.prototype.update, die = Combatant.prototype.die;
  Bot.prototype.update = function (dt) { up.call(this, dt); if (this.dead) return; const k = at(this.pos), w = now.get(this); st[k].secs += dt; if (!w || w.k !== k) { if (w && w.alive) st[k].in++; now.set(this, { k, t: gameTime, alive: true, walked: !!(w && w.alive) }); } };
  Combatant.prototype.die = function (killer, ...a) { const w = now.get(this); if (w && !this.dead) { const s = st[w.k]; s.deaths++; if (w.walked && gameTime - w.t < 3) s.quick++; if (killer && killer !== this) { const f = at(killer.pos); s.from[f] = (s.from[f] || 0) + 1; const [x, y] = MAP.cellOf(killer.pos), c = x + ',' + y; s.spots[c] = (s.spots[c] || 0) + 1; } now.set(this, { alive: false }); } return die.call(this, killer, ...a); };
  try { const r = play(o); r.rooms = st; r.see = Object.keys(M).length ? window.__see(Object.values(M)[0]) : null; return r; } finally { Bot.prototype.update = up; Combatant.prototype.die = die; } };
  window.__see = b => { const c = []; for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) if (MAP.walkable(x, y)) c.push([x, y, MAP.toWorld(x, y, 1.6), MAP.toWorld(x, y, 1.2)]);
    const s = c.map(([x, y, a]) => [Math.round(c.filter(q => lineClear(a, q[3])).length / c.length * 100), x + ',' + y]).sort((a, b) => b[0] - a[0]); return { cells: c.length, mean: Math.round(s.reduce((a, q) => a + q[0], 0) / s.length), top: s.slice(0, 5) }; }; }
'''


def share(w, n):
    p = w / n; z = 1.96; mid = (p + z * z / 2 / n) / (1 + z * z / n); h = z * math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / (1 + z * z / n); return f'{w:g} of {n} ({p:.0%}, likely {mid - h:.0%}-{mid + h:.0%})'


ap = argparse.ArgumentParser(); ap.add_argument('--n', type=int, default=24, help='matches per map and mode'); ap.add_argument('--rank', type=float, default=0.6); ap.add_argument('--mode', default='tdm,hp'); ap.add_argument('--workers', type=int, default=os.cpu_count() or 4); a = ap.parse_args()
jobs = [{'map': m, 'mode': q, 'mirror': 1, 'rank': a.rank, 'seed': i, 'old': 2, 'rooms': ROOMS.get(m, {})} for i in range(a.n) for m in arena.MAPS for q in a.mode.split(',')]
t0 = time.time(); done = asyncio.run(arena.play(jobs, a.workers)); print(f'{len(done)} matches, {time.time() - t0:.0f} s, unfinished {sum(not r["over"] for _, r in done)}')
for m in arena.MAPS:
    for q in a.mode.split(','):
        rs = [r for j, r in done if j['map'] == m and j['mode'] == q]; w = sum(1 if r['scores'][0] > r['scores'][1] else 0.5 if r['scores'][0] == r['scores'][1] else 0 for r in rs)
        print(f"{m:12}{q:4} Vanguard (south) won {share(w, len(rs))}, average {sum(r['scores'][0] for r in rs) / len(rs):.0f}-{sum(r['scores'][1] for r in rs) / len(rs):.0f}")
    tot = {}
    for j, r in done:
        if j['map'] == m:
            for k, s in r['rooms'].items():
                t = tot.setdefault(k, {'in': 0, 'quick': 0, 'deaths': 0, 'secs': 0, 'from': {}, 'spots': {}})
                for f in ('in', 'quick', 'deaths', 'secs'): t[f] += s[f]
                for f in ('from', 'spots'):
                    for c, n in s[f].items(): t[f][c] = t[f].get(c, 0) + n
    see = next((r['see'] for j, r in done if j['map'] == m and r['see']), None); see and print(f"    from one spot in the first room you see {see['mean']}% of its floor on average, at most {see['top'][0][0]}% ({see['top'][0][1]})")
    secs = sum(t['secs'] for t in tot.values()) or 1
    for k, t in tot.items():
        top = lambda d, n: ' '.join(f'{c}:{v}' for c, v in sorted(d.items(), key=lambda e: -e[1])[:n])
        print(f"    {k:11} time {t['secs'] / secs:4.0%}  walked in {t['in']:5}, dead within 3 s {t['quick'] / max(1, t['in']):5.1%}  deaths a minute there {t['deaths'] / max(1, t['secs']) * 60:.2f}  killed from: {top(t['from'], 4)}  | {top(t['spots'], 5)}")

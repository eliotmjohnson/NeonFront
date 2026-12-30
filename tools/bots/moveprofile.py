"""How somebody moves, in numbers: you (recordings/, from tools/dev.py --record) next to the bots by rank, counted the same way.
    .venv/bin/python tools/bots/moveprofile.py                    you against the bots of the last --bots run
    .venv/bin/python tools/bots/moveprofile.py --bots 16          first plays 16 bot matches (on the maps and modes you recorded) and records those
Movement only: nothing here is used for aim. Raw recordings stay on this Mac (git-ignored); only summary numbers go into the game (MOVE_REF)."""
import argparse, asyncio, collections, glob, json, math, os, statistics as st, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, f'{ROOT}/tools/bots')
BOTS = f'{ROOT}/recordings/bots.json'
HOOK = r'''
window.__record = o => { const rows = {}, acc = {}, sts = {}, u = Bot.prototype.update, head = {};
  Bot.prototype.update = function (dt) { u.call(this, dt); if (!game.live || game.over || this.dead || this.inactive) return; const i = this.rosterIndex; acc[i] = (acc[i] || 0) + dt; if (acc[i] < 1 / RECORD_HZ - 0.001) return; acc[i] = 0;
    head[i] = { rank: this.P.rank, style: this.P.style }; (rows[i] = rows[i] || []).push(recordRow(this, sts[i] = sts[i] || {})); };
  const m = window.__match(o); Bot.prototype.update = u; return { m: { scores: m.scores, secs: m.secs }, guns: GUN_IDS, rows, head }; };'''


def segments(rows):   # one life at a time: the recorder is silent while you're dead
    out = []
    for r in rows:
        if out and 0 <= r[0] - out[-1][-1][0] < 0.2 and math.hypot(r[1] - out[-1][-1][1], r[3] - out[-1][-1][3]) < 3: out[-1].append(r)
        else: out.append([r])
    return [s for s in out if len(s) > 15]


def measure(rows, C=None):
    """Adds one soldier's rows to the counts in C."""
    C = C if C is not None else collections.defaultdict(float); L = C.setdefault('L', collections.defaultdict(list)) if isinstance(C, dict) else None
    for s in segments(rows):
        lastSeen = lastFire = fightT0 = -9; side = 0; flipT = None; slide0 = None; wasFight = False; started = set(); stillT = 0
        for a, b in zip(s, s[1:]):
            dt = min(b[0] - a[0], 0.1); t = b[0]; sp = math.hypot(b[4], b[6]); air = not b[10] & 1; st0, st1 = a[9], b[9]
            if b[16]: lastSeen = t
            if b[10] & 8: lastFire = t
            fight = t - lastSeen < 0.5 and t - lastFire < 1.0 and bool(b[16]); k = 'f' if fight else 't'
            C[k + '_time'] += dt; C[k + '_dist'] += sp * dt
            if fight and not wasFight and t - fightT0 > 3: C['fights'] += 1; started = set(); fightT0 = t; side = 0; flipT = None
            wasFight = fight
            if sp < 0.6 and not air: C[k + '_still'] += dt
            if b[10] & 2: C[k + '_sprint'] += dt
            if air: C[k + '_air'] += dt
            if st1 == 1: C[k + '_crouch'] += dt
            if st1 == 2: C[k + '_prone'] += dt
            if b[11] > 0.5: C[k + '_ads'] += dt
            ev = []
            if a[10] & 1 and air and b[5] > 2.5: ev.append('jump')
            if b[10] & 4 and not a[10] & 4: ev.append('double')
            if st1 == 3 and st0 != 3: ev.append('slide'); slide0 = t
            if st0 == 3 and st1 != 3:
                if slide0 is not None:
                    if air: ev.append('slidejump'); L['cancel_at'].append(t - slide0)
                    else: L['slide_len'].append(t - slide0)
                slide0 = None
            elif st1 == 1 and st0 != 1: ev.append('crouchdown')
            if st1 == 2 and st0 != 2: ev.append('pronedown')
            for e in ev:
                C[f'{k}_{e}'] += 1
                if t - fightT0 < 1.2 and fight and e not in started: started.add(e); C['start_' + e] += 1
            if fight:   # sideways and towards / away from the enemy nearest the crosshair
                fx, fz = -math.sin(b[7]), -math.cos(b[7]); e = max(b[16], key=lambda q: ((q[1] - b[1]) * fx + (q[3] - b[3]) * fz) / (math.hypot(q[1] - b[1], q[3] - b[3]) or 1))
                dx, dz = e[1] - b[1], e[3] - b[3]; d = math.hypot(dx, dz) or 1; dx /= d; dz /= d; lat = b[4] * -dz + b[6] * dx; fwd = b[4] * dx + b[6] * dz
                C['lat'] += abs(lat) * dt; C['fwd'] += fwd * dt; C['fightd'] += d * dt; C['near' if d < 12 else 'mid' if d < 25 else 'far'] += dt
                if fwd > 1.5: C['in'] += dt
                if fwd < -1.5: C['out'] += dt
                n = 1 if lat > 1.2 else -1 if lat < -1.2 else 0
                if n and n != side:
                    if side and flipT is not None: C['flips'] += 1; L['flip'].append(t - flipT)
                    side = n; flipT = t
    return C


LINES = [('alive minutes', lambda C: (C['f_time'] + C['t_time']) / 60, '.1f'), ('share of time in fights %', lambda C: 100 * C['f_time'] / (C['f_time'] + C['t_time']), '.0f'), (None,) * 3]
for k, n in (('t', 'travelling'), ('f', 'fighting')):
    P = lambda key, k=k: (lambda C: 100 * C[f'{k}_{key}'] / C[f'{k}_time'])
    M = lambda key, k=k: (lambda C: 60 * C[f'{k}_{key}'] / C[f'{k}_time'])
    LINES += [(f'{n}: speed m/s', lambda C, k=k: C[f'{k}_dist'] / C[f'{k}_time'], '.2f')] + [(f'{n}: {w} % of time', P(q), '.0f') for q, w in (('still', 'standing'), ('sprint', 'sprinting'), ('air', 'in the air'), ('crouch', 'crouched'), ('prone', 'prone'), ('ads', 'aiming'))]
    LINES += [(f'{n}: {w} per min', M(q), '.2f') for q, w in (('jump', 'jumps'), ('double', 'double jumps'), ('slide', 'slides'), ('slidejump', 'slide cancels'), ('crouchdown', 'crouches'), ('pronedown', 'prones'))] + [(None,) * 3]
F = lambda key: (lambda C: C[key] / C['f_time'])
med = lambda key, q=0.5: (lambda C: sorted(C['L'][key])[int(len(C['L'][key]) * q)] if C['L'][key] else float('nan'))
LINES += [('fight: sideways speed m/s', F('lat'), '.2f'), ('fight: distance m', F('fightd'), '.0f'), ('fight: moving in %', lambda C: 100 * C['in'] / C['f_time'], '.0f'), ('fight: moving out %', lambda C: 100 * C['out'] / C['f_time'], '.0f'),
          ('fight: strafe flips per min', lambda C: 60 * C['flips'] / C['f_time'], '.0f'), ('fight: s between flips (quarter)', med('flip', .25), '.2f'), ('  (middle)', med('flip'), '.2f'), ('  (three quarters)', med('flip', .75), '.2f')]
LINES += [(f'fight starts with a {w} %', lambda C, q=q: 100 * C['start_' + q] / max(1, C['fights']), '.0f') for q, w in (('jump', 'jump'), ('slide', 'slide'), ('crouchdown', 'crouch'), ('pronedown', 'prone'))]
LINES += [('slide cancel: s into the slide', med('cancel_at'), '.2f'), ('slide without a jump lasts s', med('slide_len'), '.2f'), ('(fights / flips / slides counted)', lambda C: 0, 'n')]


def show(cols):
    print(' ' * 36 + ''.join(f'{n:>15}' for n, _ in cols))
    for n, f, fmt in LINES:
        if n is None: print(); continue
        if fmt == 'n': print(f'{n:36}' + ''.join(f"{'%d/%d/%d' % (C['fights'], C['flips'], C['t_slide'] + C['f_slide']):>15}" for _, C in cols)); continue
        print(f'{n:36}' + ''.join(f'{f(C):>15{fmt}}' for _, C in cols))


def yours():
    out = {}
    for f in sorted(glob.glob(f'{ROOT}/recordings/*.jsonl')):
        rows = []
        for l in open(f):
            o = json.loads(l)
            if 'r' in o: rows += o['r']
        out[os.path.basename(f)[16:-6]] = rows
    return out


async def bots(n):
    import arena
    arena.HOOK += '\nconst RECORD_BOTS = 1;\n' + open(f'{ROOT}/tools/bots/record.js').read() + HOOK
    jobs = [{'map': k.rsplit('-', 1)[0], 'mode': k.rsplit('-', 1)[1], 'level': 'varied', 'old': -1, 'rec': 1} for i in range(n) for k in [sorted(yours())[i % len(yours())]]]
    arena.HOOK += '\n{ const real = window.__match; let busy = 0; window.__match = o => { if (busy || !o.rec) return real(o); busy = 1; try { return window.__record(o); } finally { busy = 0; } }; }'
    out = []
    await arena.play(jobs, workers=8, each=lambda j, r: out.extend({'map': j['map'], 'mode': j['mode'], **r['head'][i], 'rows': rows} for i, rows in r['rows'].items()))
    # only the counts are kept, not every step
    res = []
    for o in out:
        C = measure(o['rows']); res.append({k: o[k] for k in ('map', 'mode', 'rank', 'style')} | {'C': {k: v for k, v in C.items()}})
    os.makedirs(os.path.dirname(BOTS), exist_ok=True); json.dump(res, open(BOTS, 'w'))


def add(cs):
    T = collections.defaultdict(float); T['L'] = collections.defaultdict(list)
    for c in cs:
        for k, v in c.items():
            if k == 'L':
                for a, b in v.items(): T['L'][a] += b
            else: T[k] += v
    return T


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--bots', type=int, default=0); ap.add_argument('--split', action='store_true', help='your matches one by one'); a = ap.parse_args()
    if a.bots: asyncio.run(bots(a.bots))
    me = {k: measure(r) for k, r in yours().items()}; cols = [('YOU', add(me.values()))]
    if a.split: cols += [(k[:14], add([c])) for k, c in me.items()]
    elif os.path.exists(BOTS):
        B = json.load(open(BOTS)); cols += [(f'{lo:.2f}-{hi:.2f}', add([b['C'] for b in B if lo <= b['rank'] < hi])) for lo, hi in ((0, .3), (.3, .55), (.55, .75), (.75, .9), (.9, 1.01))]
    show(cols)

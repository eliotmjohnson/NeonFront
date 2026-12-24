"""Practice data for fight sense: bots play full matches and now and then try a random option; what followed for them and their team
is saved with the situation. Only those random tries are kept, so the model learns what a choice causes, not who tends to make it.
    nice .venv/bin/python tools/brain/simulate.py --n 140 --out r1       matches; saved to tools/brain/data/r1.npz (git-ignored)
"""
import argparse, asyncio, os, random, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arena  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument('--n', type=int, default=140); ap.add_argument('--out', default='r1'); ap.add_argument('--explore', type=float, default=0.35); ap.add_argument('--workers', type=int, default=6); a = ap.parse_args()
combos = [(m, q) for m in arena.MAPS for q in ('tdm', 'hp')]; random.seed(a.out)
jobs = [{'map': combos[i % len(combos)][0], 'mode': combos[i % len(combos)][1], 'explore': a.explore, 'level': random.choice(['varied', 'varied', 'veteran', 'master', 'regular'])} for i in range(a.n)]
X, can, arm, out, mid, info = [], [], [], [], [], []; t0 = time.time()
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data'); os.makedirs(d, exist_ok=True)
def save(): np.savez_compressed(f'{d}/{a.out}.npz', X=np.array(X, 'f4'), can=np.array(can), arm=np.array(arm), out=np.array(out, 'f4'), match=np.array(mid), info=np.array(info, dtype=object).astype(str))
def each(j, r):
    m = len(info); info.append((j['map'], j['mode'], j['level'], r['secs'], r['ms'], *r['scores']))
    for x, c, k, o in r['S']: X.append(x); can.append(c); arm.append(k); out.append(o); mid.append(m)
    if m % 40 == 39: save(); print(f"{m + 1} matches, {len(X)} choices, {time.time() - t0:.0f} s; last {j['map']} {j['mode']} {r['scores']} {r['secs']} s of play in {r['ms'] / 1000:.1f} s", flush=True)
asyncio.run(arena.play(jobs, a.workers, each)); save()
print('saved', f'{d}/{a.out}.npz', 'choices per option', np.bincount(np.array(arm), minlength=5), 'inputs', len(X[0]))

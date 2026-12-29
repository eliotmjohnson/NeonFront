#!/bin/bash
# NEON FRONT wall-hack regression test.
# Plays real bot matches (both modes, all maps) and checks, at the moment it happens, that every piece of enemy
# position knowledge a bot or team gets has a reason (seen, gunfire/minimap ping, footsteps, being shot, recon),
# that bots only ever target enemies they can see, and that they don't aim at or hunt toward hidden enemies more
# often than chance. Then runs the direct scenario checks (silent enemy behind a bot, etc.).
cd "$(dirname "$0")"
# macOS has no `timeout`; this does the same with perl.
to() { perl -e 'alarm shift; exec @ARGV' "$@"; }
fail=0
PY="${PY:-../../.venv/bin/python}"   # needs playwright (pip install playwright in .venv)
# Every map in both modes and the scenario checks, JOBS at a time (7) (each has its own page and port), then report in order.
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
cfgs=(); new=(dom demo breach sing gun); k=0
# The newer modes: one per map, in turn; WH_ALL=1 plays every one of them on every map.
for m in $(python3 ../_maps.py); do cfgs+=("$m" "hp $m"); k=$(python3 -c "print(sum(map(ord, '$m')) % 5)"); if [ -n "$WH_ALL" ]; then for q in "${new[@]}"; do cfgs+=("$q $m"); done; else cfgs+=("${new[$k]} $m"); fi; done
for i in "${!cfgs[@]}"; do while [ "$(jobs -rp | wc -l)" -ge "${JOBS:-7}" ]; do sleep 0.2; done; ( to 300 $PY wallhack_run.py ${cfgs[$i]} > "$OUT/m$i.log" 2>&1 ) & done
( to 200 $PY intel.py > "$OUT/intel.log" 2>&1 ) &
wait
for i in "${!cfgs[@]}"; do
  line=$(grep "^{" "$OUT/m$i.log")
  res=$(echo "$line" | python3 -c "
import sys,json
try: j=json.loads(sys.stdin.read())
except Exception: print('FAIL config [${cfgs[$i]}]: no result (crashed or timed out)'); sys.exit()
import math
def hunts(j):
    # Hunts that end on a hidden enemy: a few happen by luck (they're rare, and a chance baseline of 0% on a small
    # sample doesn't mean impossible). Fail only if this many would happen by chance less than 1 time in 1000,
    # assuming the true rate is the chance level or 0.5%, whichever is higher. A real wall-hack gives dozens.
    # One hunt is sampled many times (10 a second), so count hunts, not samples: the expected number is scaled down
    # by how many samples a hunt gives here.
    sus = j['huntSusHunts']; per = max(1, (j['huntSus'] + j['baseSus']) / max(1, sus + j['baseHunts']))
    lam = max(j['chanceBaselinePct'], 0.5) / 100 * j.get('huntChecks', 0) / per
    return sus, lam
def too_many(sus, lam):
    return 1 - sum(math.exp(-lam) * lam ** k / math.factorial(k) for k in range(sus)) < 0.001   # P(X >= sus)
ok = j['unjustifiedNotes']==0 and j['unjustifiedShares']==0 and j['targetsWithoutSight']==0 \
     and not too_many(*hunts(j)) and j['aimAtHiddenPct'] <= max(2*j['aimChancePct'], 0.5)
print(('PASS' if ok else 'FAIL'), f\"{j['mode']:>3} {j['map']:<8} knowledge events {j['notes']+j['shared']}, unexplained {j['unjustifiedNotes']+j['unjustifiedShares']}, targets w/o sight {j['targetsWithoutSight']}/{j['targetAcquisitions']}, aim-at-hidden {j['aimAtHiddenPct']}% (chance {j['aimChancePct']}%), hunt-to-hidden {j['huntToHiddenPct']}% of {j.get('huntChecks')} (chance {j['chanceBaselinePct']}%), {j['huntSusHunts']} hunts\")
open('$OUT/hunts','a').write('%d %f\n' % hunts(j))
for s in j['badNoteSamples'][:3]+j['badShareSamples'][:3]: print('   ', s)
")
  echo "$res"; echo "$res" | grep -q "^FAIL" && fail=1
done
# All matches together: a small leak that no single match can prove still shows up in the total.
python3 - "$OUT/hunts" <<'PY' || fail=1
import math, sys
rows = [l.split() for l in open(sys.argv[1])]; n = sum(int(a) for a, _ in rows); lam = sum(float(b) for _, b in rows)
ok = 1 - sum(math.exp(-lam) * lam ** k / math.factorial(k) for k in range(n)) >= 0.001
print('PASS' if ok else 'FAIL', f'all matches: {n} hunts onto hidden enemies, about {lam:.0f} expected by chance'); sys.exit(not ok)
PY
sc=$(cat "$OUT/intel.log")
check() { echo "$sc" | grep -q "$1" && echo "PASS scenario: $2" || { echo "FAIL scenario: $2"; fail=1; }; }
check "still enemy 6 m behind, silent -> noticed: false" "silent enemy standing behind a bot goes unnoticed"
check "same enemy walking -> noticed: true" "same enemy walking is heard"
check "same enemy firing -> noticed: true" "same enemy firing is heard"
check "same enemy venting an Ember -> heard: true" "an Ember letting its heat out is heard"
check "known enemies before any contact: 0, hill enemy guess: null" "a team with no contact knows nothing"
check "team knows 2 enemy" "gunfire pings the shooter like the minimap"
echo "$sc" | grep "guess off by" | sed 's/^/INFO: /'
grep -q "noticed" "$OUT/intel.log" || { echo "scenario log:"; tail -20 "$OUT/intel.log" | sed 's/^/   /'; }
[ $fail = 0 ] && echo "WALLHACK TEST: ALL PASS" || echo "WALLHACK TEST: FAILURES"

#!/bin/bash
# NEON FRONT wall-hack regression test.
# Plays real bot matches (both modes, both maps) and checks, at the moment it happens, that every piece of enemy
# position knowledge a bot or team gets has a reason (seen, gunfire/minimap ping, footsteps, being shot, recon),
# that bots only ever target enemies they can see, and that they don't aim at or hunt toward hidden enemies more
# often than chance. Then runs the direct scenario checks (silent enemy behind a bot, etc.).
cd "$(dirname "$0")"
# macOS has no `timeout`; this does the same with perl.
to() { perl -e 'alarm shift; exec @ARGV' "$@"; }
fail=0
PY="${PY:-../ml/.venv/bin/python}"   # needs playwright (pip install playwright in ml/.venv)
# All six matches and the scenario checks run at the same time (each has its own page and port), then report in order.
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
cfgs=("" spire hp "hp spire" trained "hp spire trained")
for i in "${!cfgs[@]}"; do ( to 300 $PY wallhack_run.py ${cfgs[$i]} > "$OUT/m$i.log" 2>&1 ) & done
( to 200 $PY intel.py > "$OUT/intel.log" 2>&1 ) &
wait
for i in "${!cfgs[@]}"; do
  line=$(grep "^{" "$OUT/m$i.log")
  res=$(echo "$line" | python3 -c "
import sys,json
try: j=json.loads(sys.stdin.read())
except Exception: print('FAIL config [${cfgs[$i]}]: no result (crashed or timed out)'); sys.exit()
import math
def too_many(sus, checks, chance_pct):
    # Hunts that end on a hidden enemy: a few happen by luck (they're rare, and a chance baseline of 0% on a small
    # sample doesn't mean impossible). Fail only if this many would happen by chance less than 1 time in 1000,
    # assuming the true rate is the chance level or 0.5%, whichever is higher. A real wall-hack gives dozens.
    lam = max(chance_pct, 0.5) / 100 * checks
    p = 1 - sum(math.exp(-lam) * lam ** k / math.factorial(k) for k in range(sus))   # P(X >= sus)
    return p < 0.001
ok = j['unjustifiedNotes']==0 and j['unjustifiedShares']==0 and j['targetsWithoutSight']==0 \
     and not too_many(j['huntSus'], j.get('huntChecks', 0), j['chanceBaselinePct']) and j['aimAtHiddenPct'] <= max(2*j['aimChancePct'], 0.5)
print(('PASS' if ok else 'FAIL'), f\"{j['mode']:>3} {j['map']:<8} knowledge events {j['notes']+j['shared']}, unexplained {j['unjustifiedNotes']+j['unjustifiedShares']}, targets w/o sight {j['targetsWithoutSight']}/{j['targetAcquisitions']}, aim-at-hidden {j['aimAtHiddenPct']}% (chance {j['aimChancePct']}%), hunt-to-hidden {j['huntToHiddenPct']}% of {j.get('huntChecks')} (chance {j['chanceBaselinePct']}%)\")
for s in j['badNoteSamples'][:3]+j['badShareSamples'][:3]: print('   ', s)
")
  [ -n "${cfgs[$i]}" ] && grep -q "trained" <<< "${cfgs[$i]}" && grep -h "neural model\|MISSING" "$OUT/m$i.log" | sed 's/^/INFO: /'
  echo "$res"; echo "$res" | grep -q "^FAIL" && fail=1
done
sc=$(cat "$OUT/intel.log")
check() { echo "$sc" | grep -q "$1" && echo "PASS scenario: $2" || { echo "FAIL scenario: $2"; fail=1; }; }
check "still enemy 6 m behind, silent -> noticed: false" "silent enemy standing behind a bot goes unnoticed"
check "same enemy walking -> noticed: true" "same enemy walking is heard"
check "same enemy firing -> noticed: true" "same enemy firing is heard"
check "known enemies before any contact: 0, hill enemy guess: null" "a team with no contact knows nothing"
check "team knows 2 enemy" "gunfire pings the shooter like the minimap"
echo "$sc" | grep "guess off by" | sed 's/^/INFO: /'
grep -q "noticed" "$OUT/intel.log" || { echo "scenario log:"; tail -20 "$OUT/intel.log" | sed 's/^/   /'; }
[ $fail = 0 ] && echo "WALLHACK TEST: ALL PASS" || echo "WALLHACK TEST: FAILURES"

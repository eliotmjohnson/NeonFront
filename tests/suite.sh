#!/bin/bash
# Full test suite. Runs JOBS tests at a time (default: 5, more makes pages time out; each test has its own page and port), then prints every
# result in a fixed order. Usage: tests/suite.sh            JOBS=8 tests/suite.sh            PY=python3 tests/suite.sh
cd "$(dirname "$0")"
# macOS has no `timeout`; this does the same with perl.
to() { perl -e 'alarm shift; exec @ARGV' "$@"; }
export PY="${PY:-../.venv/bin/python}"   # needs playwright (pip install playwright in .venv)
JOBS="${JOBS:-5}"
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
start=$(date +%s)
# Slowest first, so the long ones overlap everything else instead of finishing last.
TESTS="weapons soldiers movement audio audiolive audioload endpad nextmap teamdraw mapmemory ledgeview padreach holes slivers screenlines backs opening menus spec sim2 sim2_sp sim3b bunch diff2 boom borb gr gr2 cam2 hp over stance pshot rl rate cad switch tags tags2 zone music ui3 pad2 pad4 pad5 pad8 dd intel s6 s6sp cam mm2 tourrate zenith mapmodels caps phantom shapes maps coplanar framelimit slips showfps warntext taps pro2 marks rhythm shaders"
run() { local name=$1; shift; ( s=$(date +%s); to 300 "$@" > "$OUT/$name.log" 2>&1; echo "$(( $(date +%s) - s ))s $name" > "$OUT/$name.time" ) & }
throttle() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.2; done; }
# The wall-hack test runs its 7 parts at once by itself, so it starts first and counts as one job.
( s=$(date +%s); ./wallhack.sh > "$OUT/wallhack.log" 2>&1; echo "$(( $(date +%s) - s ))s wallhack" > "$OUT/wallhack.time" ) &
MAPS=$(python3 _maps.py)   # NF_MAPS="a b" tests only those maps where a test goes through all of them
for m in $MAPS; do throttle; run hpsim_$m $PY hpsim.py $m fair; done
run touch node touch.mjs
throttle; run nooks env JOBS=2 node nooks.mjs
for t in $TESTS; do throttle; run "$t" $PY "$t.py" $([ "$t" = movement ] && echo --quick); done
wait
for t in touch nooks $TESTS; do
  echo "=== $t"; grep -v "Failed to load resource" "$OUT/$t.log" | tail -14
done
echo "=== wallhack"; cat "$OUT/wallhack.log"
for m in $MAPS; do
  echo "=== hpsim $m"; python3 -c "
import sys,json
t=open(sys.argv[1]).read()
try: j=json.loads(t[:t.rindex('}')+1]); print({k:j[k] for k in ['final','over','time','share','states']})
except Exception: print('FAIL: no result'); print(t[-1500:])" "$OUT/hpsim_$m.log"
done
echo "slowest: $(cat "$OUT"/*.time | sort -rn | head -6 | tr '\n' ' ')"
echo "SUITE DONE in $(( $(date +%s) - start ))s"

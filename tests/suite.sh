#!/bin/bash
# Full test suite. Runs JOBS tests at a time (default 5; each test has its own page and port), then prints every
# result in a fixed order. Usage: tests/suite.sh            JOBS=8 tests/suite.sh            PY=python3 tests/suite.sh
cd "$(dirname "$0")"
# macOS has no `timeout`; this does the same with perl.
to() { perl -e 'alarm shift; exec @ARGV' "$@"; }
export PY="${PY:-../ml/.venv/bin/python}"   # needs playwright (pip install playwright in ml/.venv)
JOBS="${JOBS:-5}"
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
start=$(date +%s)
# trained first: it rebuilds tests/nn_test_model.json, which the wall-hack test's Trained runs load.
TESTS="trained devloop sim2 sim2_sp sim3b bunch diff2 boom borb gr gr2 cam2 hp over stance pshot rl rate cad switch tags tags2 zone music ui3 pad2 pad4 pad5 pad8 dd intel s6 s6sp cam mm2 tourrate spec"
run() { local name=$1; shift; ( to 300 "$@" > "$OUT/$name.log" 2>&1 ) & }
throttle() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do sleep 0.2; done; }
# The wall-hack test runs its 7 parts at once by itself, so it starts first and counts as one job.
( ./wallhack.sh > "$OUT/wallhack.log" 2>&1 ) &
run hpsim_skydock $PY hpsim.py fair
run hpsim_spire $PY hpsim.py spire fair
for t in $TESTS; do throttle; run "$t" $PY "$t.py"; done
wait
for t in $TESTS; do
  echo "=== $t"; grep -v "Failed to load resource" "$OUT/$t.log" | tail -14
done
echo "=== wallhack"; cat "$OUT/wallhack.log"
for m in skydock spire; do
  echo "=== hpsim $m"; python3 -c "
import sys,json
t=open(sys.argv[1]).read()
try: j=json.loads(t[:t.rindex('}')+1]); print({k:j[k] for k in ['final','over','time','share','states']})
except Exception: print('FAIL: no result'); print(t[-1500:])" "$OUT/hpsim_$m.log"
done
echo "SUITE DONE in $(( $(date +%s) - start ))s"

#!/bin/bash
# The full test suite: see run.py. Skips what already passed with exactly this code; `tests/suite.sh --all` runs everything.
cd "$(dirname "$0")" && exec "${PY:-../.venv/bin/python}" run.py "$@"

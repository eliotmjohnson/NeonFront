# NEON FRONT (browser version)

A Call of Duty–style arena shooter in the browser.

**Play it: https://eliotmjohnson.github.io/NeonFront/**

You can also open `index.html` in Chrome or Safari (it needs an internet connection because it loads three.js from a CDN).
Every push to `main` deploys `index.html` to that address.

- Source is in `src/`. `python3 build.py` makes the production `index.html` (best Trained model built in).
- Dev mode with automatic training of the Trained bots: `ml/.venv/bin/python ml/serve.py`, then play at http://localhost:8800.
- Tests are in `tests/` (`tests/suite.sh` runs everything; see `CLAUDE.md` for setup).
- `CLAUDE.md` describes the project for Claude Code: build, tests, source map, rules for bot changes.
- `docs/neural-bot-plan.md` is the plan for neural "plays like Eliot" bots; `ml/train.py` trains them from your recorded play.

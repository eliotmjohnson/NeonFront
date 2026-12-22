# NEON FRONT (browser version)

A Call of Duty–style arena shooter in the browser.

**Play it: https://eliotmjohnson.github.io/NeonFront/**

You can also open `index.html` in Chrome or Safari (it needs an internet connection because it loads three.js from a CDN).
Every push to `main` deploys `index.html` to that address.

- Source is in `src/`. `python3 tools/build.py` makes `index.html`.
- Dev server (rebuilt from `src/` on every page load): `python3 tools/dev.py`, then play at http://localhost:8800.
- Tests are in `tests/` (`tests/suite.sh` runs everything; see `CLAUDE.md` for setup).
- `CLAUDE.md` describes the project for Claude Code: build, tests, source map, rules for bot changes.

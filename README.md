# NEON FRONT (browser version)

A Call of Duty–style arena shooter in the browser.

**Play it: https://eliotmjohnson.github.io/NeonFront/**

You can also open `index.html` in Chrome or Safari (it needs an internet connection because it loads three.js from a CDN).
Every push to `main` deploys `index.html` to that address.

- Source is in `src/`, sorted by topic (`maps`, `bots`, `modes`, `weapons` ...). `python3 tools/build.py` makes `index.html`.
- Dev server (rebuilt from `src/` on every page load): `python3 tools/dev.py`, then play at http://localhost:8800.
- Tests are in `tests/`, in folders by topic; `tests/README.md` lists them by topic.
- `CLAUDE.md` describes the project for Claude Code (build, rules, source map); `docs/` holds the details by topic.

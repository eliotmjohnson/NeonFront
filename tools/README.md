# Tools

Every day:
| | |
|---|---|
| `build.py` | Makes `index.html` from `src/` (the git hooks do it too) |
| `dev.py` | Play at http://localhost:8800, rebuilt on every load; `/sounds` is the sound board; `--lan` for a phone, `--record` to record how you move; the N key ends a match at once (only here, never in `index.html`) |

For making things. They write into `src/`, so look at `git diff` afterwards:
| Folder | |
|---|---|
| `sound/` | `sfx_design.py` builds every sound (`--fetch` gets the recordings into `sfx-src/`, git-ignored, ~370 MB); `sounds.*` and `sfx_alts.js` are the sound board |
| `models/` | `models.py` packs movement, props and scans; the others prepared them (`models/README.md`) |
| `maps/` | `pictures.py`: the maps' loading pictures, into `img/` (~25 s for all) |
| `poses/` | `grips.py`: hands on every gun (new gun, changed handguard); `gestures.py`: your android's moves in the menu (changed pose) |
| `bots/` | `arena.py`: whole bot matches at once, used by the tests; `moveprofile.py`: how you move next to the bots; `record.js`: the recorder for `dev.py --record` |

# NEON FRONT

A Call of Duty–style arena shooter that runs in the browser (year-3000 setting, 6v6 vs bots).
Three.js 0.180, loaded from cdn.jsdelivr through an import map. The whole game ships as one
self-contained `index.html`.

Owner: Eliot. He wants Claude to do the building; explain results plainly. Keep this file up to date: when something
important changes or a lesson is learned, add it here (especially to "Things to remember").

## Build and run (two modes)
- Source lives in `src/`; `build.py` concatenates `src/0*.js` (sorted by name) into `src/shell.html`. The mode reaches the
  game as `window.NF_BUILD` (`NF`/`DEV` in `07n_neural.js`); a page without it (tests, `--dev`) is dev mode.
- **Production** (what Eliot plays): `python3 build.py` writes `index.html` (project root) and `dist/index.html` with the
  best model (`ml/neonfront-model.json`) and habits (`ml/data/habits.json`) built in. Nothing is recorded or saved,
  the record checkbox and training panel (`.devonly`) are hidden, and the Trained difficulty stays in the menu
  unchanged. Rebuild after a new model to ship it.
- **Dev** (recording + automatic training): `ml/.venv/bin/python ml/serve.py`, then play at http://localhost:8800.
  It rebuilds the dev page from `src/` on every load. `python3 build.py --dev` writes a standalone `dist/dev.html`
  (manual Export / Load model, no helper).
- **Deploy**: GitHub repo `eliotmjohnson/NeonFront` (public, branch `main`). `.github/workflows/pages.yml` publishes the
  committed root `index.html` to https://eliotmjohnson.github.io/NeonFront/ on every push to `main`. CI doesn't build
  (it has no `ml/data` or model). Git hooks in `.githooks/` (`git config core.hooksPath .githooks`, set on this Mac)
  make sure it's fresh: pre-commit runs `build.py` and adds `index.html` to every commit; pre-push to `main` rebuilds and
  refuses if the committed `index.html` differs (e.g. a new model since the last commit). `ml/data/` and
  `ml/sim/` are git-ignored: never commit recordings. The built page includes Eliot's habit stats (public).
- Syntax check: `cat src/0*.js > /tmp/all.mjs && node --check /tmp/all.mjs`.
- `#map=spire&mode=hp` in the URL picks the map and mode. three.js comes from the CDN, so the game needs internet.
- A copy also runs as a Claude artifact (dev-style, manual Export / Load model; it can't reach the helper). Browser data
  (habits in localStorage, recordings and loaded model in IndexedDB) is per browser and per origin.

## Neural Trained bots (ml/)
- `ml/.venv` is a Python venv with PyTorch, NumPy and Playwright (Homebrew Python refuses global pip installs).
  Setup: `python3 -m venv ml/.venv && ml/.venv/bin/pip install torch numpy playwright`.
- Automatic loop (`ml/serve.py`): each finished match is POSTed to `/api/match` and saved in `ml/data/matches/`
  (habits in `ml/data/habits.json`). After `--train-after` minutes (default 15) of play the current model hasn't seen,
  it runs `train.py` at low priority on the CPU (GPU stays free for the game); log in `ml/data/train.log`. The game
  polls `/api/status`, loads a new model in the menu, or holds it (`SRV.pending`) until the next match starts
  (`nnMatchStart`), never mid-match. Matches recorded while the helper was off are uploaded on the next connection.
- `ml/data/` is Eliot's recorded play: irreplaceable, never delete it. Back it up before risky changes.
- Training weights recent play more (`--half-life`, default 300 min of play: a match counts half as much after 5 h
  of newer play, never below 0.2). Age is play time, not calendar days, so a break doesn't age matches.
- `ml/simulate.py`: practice data and behaviour checks from headless bot-only matches. `record --level master --hours 10
  --out ml/sim/master` records every bot through the same recorder (about 10 h of play per minute of wall time);
  `compare --model …` measures fight movement, ADS by range, sprint and push-vs-hold for a tier vs Trained with and
  without the model. `ml/sim/` is test data only; never mix it into `ml/data/`.
- `train.py` run: hold out the newest matches the current model hasn't seen, train on the rest, compare with the current
  model on those (replace unless it's more than 2% worse, `--margin`), then retrain on everything for the same number
  of rounds and save it (with `meta.matchIds`). A rejected model goes to `neonfront-model.candidate.json`. Manual use:
  `ml/.venv/bin/python ml/train.py [export.json …] [--force]`; with no `ml/data/` it reads the newest
  `~/Downloads/neonfront-training*.json`. Its last line starts with `RESULT:` (the helper shows that in the game).
- The network is written twice: PyTorch in `ml/train.py`, hand-written JS in `src/07n_neural.js`. Change both together;
  `tests/trained.py` checks they agree (parity). The observation layout (`nnObs`) is the contract: changing it means
  bumping `NN_VERSION`, and old recordings and models stop loading (now v2: 79 inputs, the last 3 are own burst time,
  time since last shot, sliding; 11 action heads incl. `slide`). Older match files are kept but skipped.
- What the net controls for a Trained bot with a model (`nnNow()` / `nn.pick`): fight movement, sprint, stance, ADS,
  push-vs-hold, fire, grenades, jumps, slides. Learned but unused: reload, yaw, pitch (aim stays with the measured aim
  skill). Fire only after reaction time, on target, line clear; a clean shot held 1.5 s hands the trigger to the
  standard burst logic for 1 s. Grenades only at a seen or legally known enemy. Without a model, or when unfamiliar:
  habit rates (bursts, slides/min, jumps/min, grenade chance) as before.

## Tests (headless Chrome via Playwright)
- One-time setup: the venv above, and `cd tests && npm install` (installs three.js for the test pages).
  Run tests with `ml/.venv/bin/python` (system `python3` has no Playwright). The tests use the installed Google Chrome.
- Full suite: `tests/suite.sh` (about 2.5 min: 5 tests at a time, `JOBS=8` for more). Run it before shipping
  bot/gameplay changes. `wallhack.sh` runs its 7 parts at once (about 35 s).
- Key tests:
  - `tests/wallhack.sh`: bots must never know enemy positions without a legal reason (sight, gunfire/minimap
    ping, footsteps, being shot, recon). Must always pass. The hunt-to-hidden metric is a bit noisy on small samples.
  - `tests/trained.py`: the Trained tier end to end. A scripted player is recorded, `ml/train.py` trains on it, and the test
    checks JS/PyTorch parity and that bots follow the habits; then it runs full matches. It writes `tests/nn_test_model.json`,
    which `wallhack.sh` loads for its Trained runs (with the unfamiliar-situation fallback off, so the net drives everywhere).
  - `tests/devloop.py`: the helper loop (upload, auto-training, model pickup, mid-match hold, offline catch-up) with a
    temp data folder, and the production build (hidden controls, built-in model and habits, nothing recorded).
  - `tests/spec.py`: Spectate mode.
- Each test builds its own page from `src/` with a test hook injected at `/*TEST_HOOK*/`, and drives the game with
  `window.__xxx()` functions. `tests/_harness.py` gives every test process its own page file (`PAGE`) and port
  (`serve()`, bound at import), so tests can run in parallel, and `ready(pg)` waits for `window.__ready` (set at the
  end of the injected script) instead of a fixed sleep. New tests should use it the same way. Inside Python non-raw strings, a JS `'\n'`
  breaks the page; use `String.fromCharCode(10)`.

## Source map
| File | What it holds |
|---|---|
| `00_sfx.js` | Embedded sound effects |
| `01_core.js` | Settings, weapons, maps (Skydock, Spire), collision, pathfinding (`findPath` with cost) |
| `02_render.js` | Renderer, bloom chain (RenderPass, viewmodel, UnrealBloom, hurt, output), materials, skyline |
| `03_audio.js` | Audio (`play2D`, `playAt`) |
| `04_combat.js` | Shared soldier logic: firing, hitboxes (`rayHit`), damage, melee, grenades |
| `05_player.js`, `05c_camera.js`, `05r_reload.js` | Player controls, stances (tap crouch, hold for prone), camera bob, reload animations |
| `05g_pad.js` | Controller support (Switch Pro), menu navigation, button glyph hints |
| `06_bots.js` | Bot brain: skill table `DIFFICULTY`, TEAM_INTEL (legal knowledge), dangerGrid, findFightPos, search (hold vs push), callouts |
| `06h_hardpoint.js` | Hardpoint mode rules, visuals, bot objective logic |
| `06y_spawn.js`, `06z_intro.js` | Spawns, match intro |
| `07_game.js` | Game loop, modes (TDM 75, Hardpoint 250), HUD, scoreboard, menus, settings, killstreaks |
| `07s_spectate.js` | Spectate (bot testing) mode: watch any bot first or third person |
| `07n_neural.js` | Trained tier's neural brain: observation (legal info only), 10 Hz recorder, IndexedDB storage, export, model loading, JS inference (encoder + GRU), bot picks, fallback when unsure or unfamiliar |
| `07t_trained.js` | Trained tier habits (reaction, accuracy calibration, trigger bursts, movement tech, heatmap, hill rotation), settings panel |
| `shell.html` | Page layout, HUD, menus, CSS |

## Rules for bot changes
- Bot tiers: Recruit, Regular, Veteran, Master, Varied (random per bot, fixed per match, excludes Trained) and **Trained**
  (learns from Eliot). Trained-only logic must be gated on `this.lvl === 'trained'`; the other tiers must not change
  unless Eliot asks.
- Bots get no wall-hack information. Any new knowledge source needs a legal reason and must pass `tests/wallhack.sh`.
- Bot AI must play the objective per mode (Hardpoint: hill, anchors, rotations; TDM: kills, callouts).
- After gameplay changes, run the related tests and the wall-hack test; run the full suite before shipping.

## Things to remember
- Bot tiers other than Trained must behave exactly as before; check with the Veteran lines in `tests/trained.py`.
- Neural net "copycat" problem: the net's own stance / ADS / sprint / velocity inputs predict its next action so well that
  it learns momentum and drifts (e.g. sprinting at an enemy). `train.py` scrambles those inputs on 30% of training
  frames (`--own-noise`). Judge bots in the closed loop (their choices feed their next inputs), not just by held-out accuracy.
- The net's odds are per 0.1 s step and depend on what the bot is doing now ("raise the gun in the next tick, given I'm
  on the hip"), not "how often to do X". Follow its picks every step (stance, ADS, movement do); rolling them on a
  slower timer made Trained bots aim far less than the player they learned from.
- Rare one-off actions (grenade, slide, jump): the net's rates match on recorded play (checked: predicted vs actual
  within ~10%), so don't "calibrate" them. They were lost in live play because a "do it now" came when the game didn't
  allow it; `nnWants` keeps it for a moment (`NN_HOLD`). A throw at an enemy in view needs a fresh pick, else the memory
  turns "throw where he was" into "throw at him". The rest of the gap is fewer chances (Trained bots push less).
- Synthetic test data is narrow, so the "unfamiliar situation" fallback fires constantly in real matches with the
  test model; tests that need the net in control set `NN.model.ood = Infinity`.
- The player's `eyePos()` is the camera (with bob); for anything shared between player and bots use the body eye
  `pos.y + eye` (as `nnSees` does).
- Hiding a test enemy by dropping it below the map doesn't hide it on Skydock (open void); move it far away instead.
- `Bot.trainedBody` sets stance to stand when there's no model; temporarily set `lvl` to another tier to test stances.
- Wall-hack hunt-to-hidden: a few hunts onto a hidden enemy happen by luck (seen with Veteran bots too), so it fails
  only if the count is too high to be chance (Poisson, p < 0.001 at max(chance, 0.5%); e.g. 8+ of 367). The strict
  checks (unexplained knowledge, targets without sight) must always be exactly 0.
- `tests/trained.py` is deterministic: the page's `Math.random` is a seeded generator and training is seeded on the
  CPU, so every run gives identical numbers. If it fails, it's a real change, not luck. Its "no enemy in view" trial
  starts just after losing sight (as the scripted recordings do); with no last contact it was an unfamiliar situation.
- Test servers need a big connection queue (`request_queue_size = 128`): Python's default of 5 drops connections when
  Chrome loads three.js's modules in a burst, a module fails, and the page never starts (looks like a random timeout).
- zsh doesn't split `$var` into words; use `${=var}` or bash when a variable holds several arguments.
- The project is a git repo (since 2026-12-20); commit before big rewrites. Old pre-git copy: `../NeonFront-backup-2026-12-20-preneural`.

## Planned next
- Neural bots: steps 1–4 of `docs/neural-bot-plan.md` are built; what's left is real data (Eliot's play) and the
  optional RL polish. Master-bot test (v2): bursts and jumps copied closely; grenades ~1/2 of target, slides ~3/4,
  ADS low. Ideas: "plays like me" report vs Eliot's recordings,
  pre-train on bot data then fine-tune (keep encoder, fresh heads), train after every match.
- Trained-tier ideas not done yet: fade old map-heatmap positions; a plain-language "what it learned" panel.

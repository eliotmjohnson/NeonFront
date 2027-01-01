# NEON FRONT: tests

How testing works here, and what each larger test told us. The full list by topic: `tests/README.md`.

## Tests (headless Chrome via Playwright)
- One-time setup: `python3 -m venv .venv && .venv/bin/pip install playwright` and `cd tests && npm install` (installs
  three.js for the test pages). Run tests with `.venv/bin/python`. The tests use the installed Google Chrome.
- **The runner** (`tests/run.py`, reworked 2026-12-27; Eliot: testing was far too slow, and must not blast the Mac): runs only what a change can have broken. Each test lists the files it depends on (`AREAS`), map tests run map by map, and a pass is
  remembered (`tests/out/passed.json`) until one of those files, the test or Chrome changes; comments don't count. One map's files: ~20 of 156 runs, instead of everything (9 min before). `run.py --list` shows what would run; `run.py foundry`, `run.py weapons slips`;
  `--quick` while working (shared changes on two maps only); `--all` ignores what passed. `tests/suite.sh` is the same thing. Before going live, plain `tests/run.py` must say ALL PASS. Failures: `tests/out/log_<test>.txt`.
  - What slowed it was memory, not the processor: a game page takes about 1 GB, and "5 tests at once" were 15 pages and more, so the Mac swapped (and `audiolive` and `zenith` failed for no reason). All tests together now have at most 4 pages open (`slots`, `NF_PAGES`; `few` in a test, never a bare `asyncio.gather` over pages).
  - Tests that only count set `draw=False`: no light bake, pages start almost twice as fast. A page that crashes or doesn't load gets one more try, alone; a FAIL never does.
  - `tests/expect.py`: about 30 tests only printed numbers and could never fail. A new test needs PASS / FAIL lines or an entry there, and an entry in `run.py`. If a test starts using files its area leaves out, change its area.
  - Prove a test by breaking the game in a copy. The wall-hack test asked the bots' own `canSee` whether they could see: it now looks for itself (`sees`). Bots have two separate wall checks (`canSee`, `exposure`): breaking only one gives them nothing.
- Tests render on the GPU (Metal) via `CHROME_ARGS` in `tests/_harness.py`; software rendering (SwiftShader) made the
  suite CPU-bound (89 s+, spectate alone 34-81 s). `NF_SOFTGL=1` switches back to software.
- Key tests:
  - `tests/bots/brainduel.py`: **does a change to the bots win matches?** New against old, the same six players on both sides, full matches (280 take ~8 min). `--control` must read ~50%. `--probe '{"planLean": {"push": 3}}'` gives one team
    a blunt habit, to see if a choice matters before building anything. 70 matches are off by up to 12 points (66% became 53% with 406), 280 by 6: confirm a winner with fresh matches. Not in the suite.
    `--base '{"plainMove": 1}'` = the other team without Eliot's movement (use `--rank 0.9`), `'{"hillPull": 1}'` (default) = without the hill lean. One map in 30 matches means nothing (Zenith 30%, then 59% of 150).
  - `tests/bots/wallhack.sh`: bots must never know enemy positions without a legal reason (sight, gunfire/minimap
    ping, footsteps, being shot, recon). Must always pass. Scenarios (`intel.py`) run the bot's own loop: a silent
    enemy behind stays unnoticed; walking or firing is heard, then spotted after turning.
  - `tests/bots/botstats.py`: headless bot-only matches, measured by rank and playstyle (reaction, first shot, overshoot,
    aim on target, hits, headshots, K/D), moves per bot-minute by trigger, plans and why, hill time, falls, CPU.
    `--fair` parks one enemy (5v5, since the parked test player leaves team 0 one short). First tuning (Varied, 5v5):
    reaction 0.29/0.24/0.20 s and K/D 0.63/0.95/1.66 for low/mid/high rank, hits 41-55%, aim on target ~25%,
    slides ~2 per bot-minute, CPU ~9 ms per game second.
  - `tests/player/weapons.py`: every gun against its card: hits to kill by distance, zones in every stance, reload / cancel / swap, ricochets, spin-up,
    charge, scope, loadout saved and used, what bots roll. In the suite; run after any weapon change.
  - `tests/bots/duel.py scatter rebound --vs rifle`: one bot against another of the same rank at set distances (win share, first shot, damage per shot).
    Check rifle against rifle reads 45-56% before trusting it.
  - `tests/bots/botstats.py --rank 0.5` puts every bot at one rank to compare guns (K/D per gun, won-lost by distance); `--gun scatter` gives two bots per
    team that gun, which is the only way to get a sample for one gun (a normal lobby has 2-8 of each).
  - `tests/player/gunshots.py [ids] [--bots] [--menu]`: pictures of every gun (hip, aiming, reloads, firing), soldiers holding them, the loadout screen.
  - `tests/bots/aimshape.py`: frame-by-frame aim shape by rank (reaction, flick time and peak speed, overshoot, corrective
    moves, time onto the body, turning before reacting and why). Last run: reaction 0.30/0.23/0.18 s, flick ~0.25 s,
    overshoot 30-35%, 1 correction, on body 0.30-0.42 s after reacting. Not in the suite (a measurement).
  - `tests/bots/shots.py`: every bot shot with its situation: hit rate by distance, ADS, movement, time into the fight,
    target strafe reversals, crosshair error in degrees vs body size. Last (reaction-delay model): 44% overall, by rank
    ~33/45/49%; 14% in the 0.15 s after a target reverses; ADS on 85-96% of shots beyond 8 m.
  - `tests/bots/ranks.py`: teams of set ranks against each other (both maps/modes, sides swapped). Last: 0.15 vs 0.85 ->
    the better team won 8/8 (K/D 0.22 vs 4.45); 0.4 vs 0.6 -> 7/8 (0.63 vs 1.57); 0.5 vs 0.5 -> 3/8 (control).
    `botstats.py` also prints fight moves per bot-minute by rank.
  - `tests/bots/awareness.py`: minimap / sound reaction by rank and blindsided deaths (killed by someone never noticed;
    ~15-18%, mostly crossfire while fighting someone else). Most turns toward pings are from hearing the gunfire.
  - `tests/bots/jitter.py`: back-and-forth looks, running back and facing walls, with causes (numbers above). Not in the suite.
  - `tests/bots/styleprobe.py --style slayer --rank 0.85`: one playstyle at a set rank: time by state, why it looks where
    it looks, retreats per minute by reason, moving toward/away from known enemies.
  - `tests/bots/vsplayer.py`: bots vs a test player (invulnerable, not shooting) that stands still, strafes steadily,
    ADADs randomly or jumps, per difficulty. Bot hit rate on you, last: Recruit 55% still -> 25% jumping, Master
    67% -> 55%. (Its "lives/min" is inflated: an invulnerable player draws the whole enemy team.)
  - `tests/matches/soak.py`: full matches at every difficulty x map x mode, played to the end: all finish, no errors, no
    build-up (scene objects, grenades), heap +0-40 MB per match. Real rendering (spectate, 1440x900, GPU): 60 fps.
  - `tests/bots/sanity.py` (also ADS-at-a-wall and steep-look checks): lobby sanity: first shooter wins (~68-71%; online ~65-75%), fight length, staring at walls
    (~4.6% of non-fight time, mostly walking past corners), standing on teammates, spawn deaths, idle turn speeds,
    reloads with an enemy in view.
  - `tests/bots/clips.py`: records captioned GIFs (+ contact sheets) of bots in Spectate doing specific things into
    `tests/out/clips/` (git-ignored): aim at high/low rank, movement tricks, patient players, the hill. For eyeballing "does it look
    human"; read the `_sheet.jpg` files to review quickly. About a minute.
  - `tests/picture/gfx.py --tag x`: fixed views on every map to `tests/out/gfx_*_x.png` and GPU ms per frame by quality. Compare against
    the old build in back-to-back runs: a single run varied by 50% with other load on the Mac.
  - `tests/maps/zenith.py`: Zenith's layout (symmetry, reachability, pens), the player and bots clearing every jump link, missed
    jumps fatal; `--shots` saves views to `tests/out/zen_*.png`. Run it after any change to the layout or movement.
  - `tests/sound/audio.py`: runs the real mixer offline: clipping and loudness in bot matches, whether hits / steps / grenades stand out in a firefight, direction, walls,
    distance. In the suite. Saves WAVs to `tests/out/audio/`. "Stands out" compares a sound with what's left over it after ducking, not with the undisturbed mix.
  - `tests/menus/spec.py`: Spectate mode. `tests/matches/hardpointsim.py`: Hardpoint bot matches.
- **Folders** (Eliot, 2026-12-29): `src/` and `tests/` are sorted by topic. A new test goes into its topic's folder and starts with the `_paths` line of the others; `run.py` finds it by name in any folder.
- **All tests by topic: `tests/README.md`** (add new ones there). Give them names that say what they check (27 like `s6`, `dd`, `borb` were renamed 2026-12-29 at Eliot's wish).
- `tests/maps/maps.py`: every map, the same checks; `tests/matches/same.py`: with fixed random numbers, whole matches and pictures of a new build against a saved one; `tests/_maps.py`: the one list of maps.
- `tests/picture/shaders.py` (in the suite): every shader builds, every map and quality, computer and phone. One that doesn't just leaves its things invisible: a fix once hid every soldier, on Low only. `--plant` must fail.
- `tests/maps/coplanar.py` (surfaces in the same place), `tests/maps/zfight.py` (surfaces too close to tell apart), `tests/picture/framelimit.py`: in the suite.
- `tests/player/soldiers.py` (stances, falls, head in the hit area), `tests/maps/mapmodels.py` (nothing stands out of its block), `tests/menus/menus.py`: in the suite.
- Test output (screenshots saved with a bare file name, clips) goes to `tests/out/` (git-ignored; `_harness.py`
  redirects `page.screenshot`), so the project folder stays clean.
- Each test builds its own page from `src/` with a test hook injected at `/*TEST_HOOK*/`, and drives the game with
  `window.__xxx()` functions. `tests/_harness.py` gives every test process its own page file (`PAGE`) and port
  (`serve()`, bound at import), so tests can run in parallel, and `ready(pg)` waits for `window.__ready` (set at the
  end of the injected script). New tests should use it the same way. Find bots by
  roster slot (`game.roster[6]`: first enemy; 1-5 allies, 6-11 enemies, 12 the spare ACE), never by name.
- Test pages start on the map in the link, already built (`window.__mapFirst`, put in by `_harness.py`), and Deploy on that map is instant; another map loads first (wait for `!game.loading`). `?bay` starts like the real game.
- **Shared Chromes** (Eliot, 2027-01-01): every Chrome shows in the Dock for 0.05 s when it starts, so `tests/run.py` opens four (`tests/_browsers.py`) and each test borrows one; its pages are thrown away afterwards. Tests with flags of their own still start their own; `--own` does that for all, to tell whether a failure comes from sharing.

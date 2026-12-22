# NEON FRONT

A Call of Duty–style arena shooter that runs in the browser (year-3000 setting, 6v6 vs bots).
Three.js 0.180, loaded from cdn.jsdelivr through an import map. The whole game ships as one
self-contained `index.html`.

Owner: Eliot. He wants Claude to do the building; explain results plainly. Keep this file up to date: when something
important changes or a lesson is learned, add it here (especially to "Things to remember").

## Build and run
- Source lives in `src/`; `build.py` concatenates `src/0*.js` (sorted by name) into `src/shell.html`, all inside one
  module block (so `game`, `Bot` etc. are not globals; page scripts can't reach them, only test hooks can).
- `python3 build.py` writes `index.html` (project root) and `dist/index.html`.
- Dev: `python3 tools/dev.py`, then play at http://localhost:8800 (the page is rebuilt from `src/` on every load).
- **Deploy**: GitHub repo `eliotmjohnson/NeonFront` (public, branch `main`). `.github/workflows/pages.yml` publishes the
  committed root `index.html` to https://eliotmjohnson.github.io/NeonFront/ on every push to `main`. Git hooks in
  `.githooks/` (`git config core.hooksPath .githooks`, set on this Mac): pre-commit runs `build.py` and adds
  `index.html` to every commit; pre-push to `main` rebuilds and refuses if the committed `index.html` is stale.
- Syntax check: `cat src/0*.js > /tmp/all.mjs && node --check /tmp/all.mjs`.
- `#map=spire&mode=hp` in the URL picks the map and mode. three.js comes from the CDN, so the game needs internet.
- No machine learning any more (removed 2026-12-21 at Eliot's request: he didn't want to train bots, and had the
  backup patch and recordings deleted). The old neural Trained tier survives only in git history (`d269a88`).

## Bot brain (rebuilt 2026-12-21): a lobby of human-like players
Goal (Eliot): bots that play like real people in an online lobby. Human error, not bot perfection, but consistent;
the full moveset; a random playstyle each match; a plan for each life; and no action that looks random.
- **Lobby** (`06a_persona.js`): every match (`setupLobby` in `game.reset`) each bot (fixed names: KADE-7, VEX ...;
  Eliot prefers them to gamertags) gets a skill rank 0..1
  (difficulty = lobby average, spread like matchmaking; Varied spreads wide; snake draft keeps team averages close)
  and a playstyle (slayer, anchor, flanker, objective, lurker, support; at most `STYLE_CAP` 2 of one per team).
  `botAbilities(rank, quirks)` turns rank into human numbers (reaction, flick error, tracking lag, recoil control,
  crosshair placement, game sense, movement tech ...). Quirks are fixed per match, so errors are the player's own
  habit (e.g. tends to overshoot), not fresh dice. Mood (`P.mood`) rises with kills, falls with deaths; `tilt` decides
  whether a tilted player gets reckless or careful (`aggroNow`).
- **Perception** (`06p_perceive.js`): a noticing meter per enemy instead of instant sight. On screen only (±52°),
  faster near the crosshair, close, fully visible, moving or shooting; slower while busy. Sounds give a place to
  remember and a reason to turn round, never a target. `findTarget` only returns noticed AND visible enemies.
- **Aim** (`06m_aim.js`): the gun fires where the bot looks (`aimDir` = yaw/pitch) with your rifle (`BOT_RIFLE`), spread
  and recoil. A hand model moves the crosshair: reaction, then a Fitts'-law flick that over/undershoots, then tracking
  of a target position seen `lag` seconds late (ADAD beats weaker players), recoil pull-down by skill, constant wobble.
  A flick that lands off the body gets up to 2 corrective sub-moves after a short pause (`dwell`), as people make.
  During the reaction time the hand keeps doing what it did before (`eng.pre`), never turns toward the new enemy early.
  Tracking is a reaction-delay model (Eliot's idea, 2026-12-21): the bot sees the target's movement `lag` s late
  (0.25 -> 0.15 by rank) and extrapolates it (anticipation, with speed misjudged by `speedErr` per perceived change),
  so steady movement is tracked smoothly but a reversal, stop or jump isn't noticed until `lag` later; then the aim
  point jumps and the hand makes a corrective flick (can overshoot), not a glide. Good players read a regular ADAD
  rhythm (`anticip`, logged as `read:strafe-rhythm`) and swing with it; a broken rhythm fools them. `handNoise`: an
  angular wander (more when turning fast), so long range is harder. Flinch: being shot shakes a bot's gun exactly
  like your camera (`trauma`, `aimDir`), so whoever shoots first usually wins (~68%, as online). `trigger`: at range
  it waits for the sights (ADS) before opening fire, then holds the trigger until the kill (lets go only when clearly off target, the target
  dies or vanishes, a teammate is in the line, the mag is empty or it backs off); bursts only beyond 45 m; keeps
  firing a moment after the target vanishes (`sprayUntil`); knifes up close. Backing off (`fightThink`): only when
  the enemy saw it first and it's losing on damage dealt vs taken (own hitmarkers), by sense and aggression.
- **Rank theme** (Eliot, 2026-12-21): low ranks barely understand the game (slow, aloof, miss live grenades and
  orbitals: `findDanger` notices late or not at all by sense); high ranks play smart and win: clear an enemy-held
  hill from outside first (`clearingSpot` in `06h_hardpoint.js`, logged `hill:clear-from-outside`), don't chase
  into someone else's advantage (outnumbered, or they're aiming at you), cancel a reload to fight when the mag has
  enough (`reload:cancel`), stay in the sights after a kill and swing to the next (`ads:stay-for-next`), and use far
  more fight tech (strafe jumps, dodge jumps, drop-shots: chances scale with tech squared). Bots keep ADS in the air.
  The fight-start move is picked by situation: jump-shot over low cover or at someone above, drop-shot close on open
  level ground, else habit; holding behind low cover, good players jump-peek over it (`hop:jump-peek`).
- **Minimap and awareness** (`06p_perceive.js`): each bot has its own picture (`aware`, `know`, `myKnown`): what it
  saw, heard or was shot by, plus what it caught on minimap glances (`glanceMap`: every ~0.7 s at high sense, ~4.5 s
  at low, less often mid-fight; a ping that comes and goes between glances is missed). Decisions use `myKnown`,
  not the team's `knownEnemies` (only danger paths and enemy centroid stay team-level). A nearby threat on a glance
  makes good players watch where it would appear (`watchThreat`, `minimap:watch-threat`); weak ones often don't.
  Acting on a heard sound needs `heard.look` (noticed, by sense); callouts need a glance after them.
- Outside a fight bots ADS only at a spot in view and > 6 m away; hill / hold looks use `viewToward` (where the enemy
  would appear). `lookWhy` records why a bot looks where it does (spectate/test debugging). `viewToward` never picks
  a route point more than 80 deg off the real direction (routes that double back made bots look backwards).
- Spectate shows everything from the watched bot's side (`viewTeam()`, `viewEnt()` in `07s_spectate.js`): minimap
  and recon (pings carry `for: team`), scores (its team on the left), kill feed colours, hill colour, DEFEND/ATTACK
  text and Hardpoint callouts; friendly is always cyan. Bots get the same info for both teams in `teamPings`. The
  Spectate camera gets your camera motion (`specRig` feeds `cameraRig`: bob, lean, landing dip, slide tilt, shake
  when shot or near an explosion; softer and no bob in third person).
- Danger warnings only for what can hurt you: enemy grenades and your own (teammates' can't), enemy orbitals (yours
  never hurt your team). Friendly orbitals still get an "inbound" callout and an orange minimap circle.
- The scoreboard shows each bot's rank (0-100, `P.rank`) this match.
- Retreating scales with playstyle as well as sense (`aggroNow`): slayers fight on to ~25 HP, anchors back off ~55;
  "hurt" retreats need damage in the last 1.5 s. Every retreat is logged (`cover:hurt / low-in-fight / losing /
  reload-in-fight / reload-after-kill`). Only close gunfire (18-28 m by sense) and footsteps turn a bot around;
  distant gunfire is only noted.
- **Decisions** (`06b_brain.js`): `makePlan` on spawn (hill / anchor / push / flank / power position / perch /
  revenge / support / roam, weighted by playstyle and mood); `runPlan` follows it; `interrupts` change it (shot by an
  unseen enemy, heard someone, a nearby callout, the hill about to move); fights (`fightStart`, `fightThink`,
  `fightMove` with per-style strafing), hold-or-push after losing sight (`decideSearch`), peeking in style
  (`holdMove`), cover and reloads. Map sense (`computeMapSense`, once per map): `ANGLES` (corners and doorways where
  people appear, for crosshair placement) and `POWER` (long sightlines with cover).
- **Moves are triggered by situations, never timers** (`moveTricks`): slides (fight entry, diving to cover, speed on
  long straight runs, through a doorway), jumps (jump-shot when surprised close, dodge when losing a close fight,
  bunny hops on open runs, stuck), double jump (air dodge, perches), crouch (holding, low cover, strafe spam in close
  fights, in cover), prone (drop-shot, long holds), grenades (`nadeCheck`: dug in behind cover, bunched up, camper,
  clearing the hill; the bot turns to face the spot first, `windup`). Every one is logged with its trigger in
  `BOT_STATS.acts` (`botAct`). Held spots face where enemies come from (`threatLook`: hill, sightings, enemy side).
  Looking toward an unseen enemy (heard, shot from, callout, hunt) uses `viewToward`: where they'd come into view
  along the walk to them, never the wall in between. Casual look-around turns are slower than urgent ones.
- Kept from before: team knowledge (`TEAM_INTEL`, `noteEnemy`, minimap parity `teamPings`, `roughGuess`),
  `dangerGrid` tactical paths (weight = game sense), `findCover`, `findFightPos`, perches, Hardpoint objective logic
  (`hpObjective`; anchors come from the bot's plan via `bot.hpAnchor`).
- Spectate shows each bot's playstyle, rank and current plan.

## Tests (headless Chrome via Playwright)
- One-time setup: `python3 -m venv .venv && .venv/bin/pip install playwright` and `cd tests && npm install` (installs
  three.js for the test pages). Run tests with `.venv/bin/python`. The tests use the installed Google Chrome.
- Full suite: `tests/suite.sh` (about 45 s: one test per CPU core, slowest first; prints the slowest tests). Run it
  before shipping bot/gameplay changes. `wallhack.sh` runs its 5 parts at once.
- Tests render on the GPU (Metal) via `CHROME_ARGS` in `tests/_harness.py`; software rendering (SwiftShader) made the
  suite CPU-bound (89 s+, spectate alone 34-81 s). `NF_SOFTGL=1` switches back to software.
- Key tests:
  - `tests/wallhack.sh`: bots must never know enemy positions without a legal reason (sight, gunfire/minimap
    ping, footsteps, being shot, recon). Must always pass. Scenarios (`intel.py`) run the bot's own loop: a silent
    enemy behind stays unnoticed; walking or firing is heard, then spotted after turning.
  - `tests/botstats.py`: headless bot-only matches, measured by rank and playstyle (reaction, first shot, overshoot,
    aim on target, hits, headshots, K/D), moves per bot-minute by trigger, plans and why, hill time, falls, CPU.
    `--fair` parks one enemy (5v5, since the parked test player leaves team 0 one short). First tuning (Varied, 5v5):
    reaction 0.29/0.24/0.20 s and K/D 0.63/0.95/1.66 for low/mid/high rank, hits 41-55%, aim on target ~25%,
    slides ~2 per bot-minute, CPU ~9 ms per game second.
  - `tests/aimshape.py`: frame-by-frame aim shape by rank (reaction, flick time and peak speed, overshoot, corrective
    moves, time onto the body, turning before reacting and why). Last run: reaction 0.30/0.23/0.18 s, flick ~0.25 s,
    overshoot 30-35%, 1 correction, on body 0.30-0.42 s after reacting. Not in the suite (a measurement).
  - `tests/shots.py`: every bot shot with its situation: hit rate by distance, ADS, movement, time into the fight,
    target strafe reversals, crosshair error in degrees vs body size. Last (reaction-delay model): 44% overall, by rank
    ~33/45/49%; 14% in the 0.15 s after a target reverses; ADS on 85-96% of shots beyond 8 m.
  - `tests/ranks.py`: teams of set ranks against each other (both maps/modes, sides swapped). Last: 0.15 vs 0.85 ->
    the better team won 8/8 (K/D 0.22 vs 4.45); 0.4 vs 0.6 -> 7/8 (0.63 vs 1.57); 0.5 vs 0.5 -> 3/8 (control).
    `botstats.py` also prints fight moves per bot-minute by rank.
  - `tests/awareness.py`: minimap / sound reaction by rank and blindsided deaths (killed by someone never noticed;
    ~15-18%, mostly crossfire while fighting someone else). Most turns toward pings are from hearing the gunfire.
  - `tests/styleprobe.py --style slayer --rank 0.85`: one playstyle at a set rank: time by state, why it looks where
    it looks, retreats per minute by reason, moving toward/away from known enemies.
  - `tests/vsplayer.py`: bots vs a test player (invulnerable, not shooting) that stands still, strafes steadily,
    ADADs randomly or jumps, per difficulty. Bot hit rate on you, last: Recruit 55% still -> 25% jumping, Master
    67% -> 55%. (Its "lives/min" is inflated: an invulnerable player draws the whole enemy team.)
  - `tests/soak.py`: full matches at every difficulty x map x mode, played to the end: all finish, no errors, no
    build-up (scene objects, grenades), heap +0-40 MB per match. Real rendering (spectate, 1440x900, GPU): 60 fps.
  - `tests/sanity.py` (also ADS-at-a-wall and steep-look checks): lobby sanity: first shooter wins (~68-71%; online ~65-75%), fight length, staring at walls
    (~4.6% of non-fight time, mostly walking past corners), standing on teammates, spawn deaths, idle turn speeds,
    reloads with an enemy in view.
  - `tests/clips.py`: records captioned GIFs (+ contact sheets) of bots in Spectate doing specific things into
    `tests/out/clips/` (git-ignored): aim at high/low rank, movement tricks, patient players, the hill. For eyeballing "does it look
    human"; read the `_sheet.jpg` files to review quickly. About a minute.
  - `tests/spec.py`: Spectate mode. `tests/hpsim.py`: Hardpoint bot matches.
- Test output (screenshots saved with a bare file name, clips) goes to `tests/out/` (git-ignored; `_harness.py`
  redirects `page.screenshot`), so the project folder stays clean.
- Each test builds its own page from `src/` with a test hook injected at `/*TEST_HOOK*/`, and drives the game with
  `window.__xxx()` functions. `tests/_harness.py` gives every test process its own page file (`PAGE`) and port
  (`serve()`, bound at import), so tests can run in parallel, and `ready(pg)` waits for `window.__ready` (set at the
  end of the injected script). New tests should use it the same way. Find bots by
  roster slot (`game.roster[6]`: first enemy; 1-5 allies, 6-11 enemies, 12 the spare ACE), never by name.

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
| `06_bots.js` | Bot body and core: model, team knowledge (TEAM_INTEL, pings, dangerGrid), map data, `Bot` (spawn, gun, damage, cover, paths, perches, update loop, your movement speeds) |
| `06a_persona.js` | Lobby: ranks, playstyles, abilities, mood |
| `06b_brain.js` | Decisions: plans per life, interrupts, fights, search, moves with triggers, crosshair placement, map sense |
| `06h_hardpoint.js` | Hardpoint mode rules, visuals, bot objective logic |
| `06m_aim.js` | The hand: reaction, flick, tracking, recoil control, trigger |
| `06p_perceive.js` | Noticing, hearing, target choice |
| `06y_spawn.js`, `06z_intro.js` | Spawns, match intro |
| `07_game.js` | Game loop, modes (TDM 75, Hardpoint 250), HUD, scoreboard, menus, settings, killstreaks |
| `07s_spectate.js` | Spectate (bot testing) mode: watch any bot first or third person |
| `shell.html` | Page layout, HUD, menus, CSS |
| `tools/dev.py` | Dev server |
| `tools/sfx_design.py` | Builds the sound effects (CC0 Kenney samples + synthesis) that go into `00_sfx.js` |

## Rules for bot changes
- Difficulty (Recruit, Regular, Veteran, Master, Varied) sets the lobby's average rank; every bot runs the same brain.
- No action on a random timer: every move needs a situation that triggers it; rank and playstyle set how likely and
  how well. Misses must come from where the crosshair is, not hidden accuracy rolls (Eliot's design rules).
- Bots get no wall-hack information. Any new knowledge source needs a legal reason and must pass `tests/wallhack.sh`.
- Bot AI must play the objective per mode (Hardpoint: hill, anchors, rotations; TDM: kills, callouts).
- After gameplay changes, run the related tests, `tests/botstats.py` and the wall-hack test; the full suite before shipping.

## Things to remember
- Game variables (`game`, `settings` ...) live inside the module: a test can't reach them with `page.evaluate`;
  put the code in the injected hook and expose a `window.__xxx` function.
- A corrective flick that fires whenever the crosshair is off also cancels the hand's own noise (Recruits hit a
  still player 84% with 3.4 deg of hand wobble). Drift is only corrected after the reaction time (`corrNeeded`).
- Hit rate hid behind the trigger: added aim noise only cut fire time, because bots stopped firing whenever the
  crosshair drifted. Measure where shots go (`shots.py`), not just hits; people hold the trigger through drift.
- Watch the bots, don't only count: the counts said grenades and holds were fine, the clips showed a bot lobbing
  grenades sideways and camping prone in the open facing its own team. A JS statement glued onto the end of a `//`
  comment line never runs (the grenade repeat check was lost that way).
- Test hooks are often one long line inside a Python string: a JS `//` comment there swallows the rest of the line
  and the page never starts (looks like a 30 s timeout). Use `/* */`. Inside non-raw strings a JS `'\n'` breaks the
  page too; use `String.fromCharCode(10)`.
- Rendering every frame in a test loop is slow and can skew time-based checks (spec's reload check reported
  `reloading=false` until it rendered only a few frames); simulate with `gameTime` and render only to look.
- Below the floor (falling into the void) nothing blocks a line of sight: don't let anyone fallen below y -1.5 count
  as seen (the old net brain leaked this; `canSee` is the shared check).
- Anything a bot reports to its team must be checked at that moment, not reused from an old sighting.
- The player's `eyePos()` is the camera (with bob); for anything shared between player and bots use the body eye
  `pos.y + eye`.
- Hiding a test enemy by dropping it below the map doesn't hide it on Skydock (open void); move it far away instead.
  Parking a bot at y -50 kills it by the void every frame: exclude it from fall counts.
- Wall-hack hunt-to-hidden: a few hunts onto a hidden enemy happen by luck, so it fails only if the count is too high
  to be chance (Poisson, p < 0.001 at max(chance, 0.5%)). The strict checks (unexplained knowledge, targets without
  sight) must always be exactly 0.
- Test servers need a big connection queue (`request_queue_size = 128`): Python's default of 5 drops connections when
  Chrome loads three.js's modules in a burst, a module fails, and the page never starts (looks like a random timeout).
- zsh doesn't split `$var` into words; use `${=var}` or bash when a variable holds several arguments.
- The project is a git repo (since 2026-12-20); commit before big rewrites. Old pre-git copy: `../NeonFront-backup-2026-12-20-preneural`.

## Planned next
- Eliot plays the new brain at several difficulties; tune from what feels off (nothing committed until he says so).
- Bot-vs-bot hit rate ~44% (above online ~20-35%), but bots move more predictably than people; judge from Eliot's
  playtests how lethal they feel against him before adding error (only human sources: reaction, hand noise, flinch).
- Ideas: peeks that use real corner geometry; team pushes timed together; killstreak choice by situation.

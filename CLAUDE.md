# NEON FRONT

A Call of Duty–style arena shooter that runs in the browser (year-3000 setting, 6v6 vs bots).
Three.js 0.180, loaded from cdn.jsdelivr through an import map. The whole game ships as one
self-contained `index.html`.

Owner: Eliot. He wants Claude to do the building; explain results plainly. Keep this file up to date: when something
important changes or a lesson is learned, add it here (especially to "Things to remember").

## Build and run
- Source lives in `src/`; `tools/build.py` concatenates `src/*/0*.js` (sorted by file name, whatever the folder: the number in the name is the build order, the folder only says what it's about) into `src/shell.html`, all inside one
  module block (so `game`, `Bot` etc. are not globals; page scripts can't reach them, only test hooks can).
- `python3 tools/build.py` writes `index.html` (project root).
- Dev: `python3 tools/dev.py`, then play at http://localhost:8800 (the page is rebuilt from `src/` on every load). `--lan` also lets a phone on the same Wi-Fi in.
- **Deploy**: GitHub repo `eliotmjohnson/NeonFront` (public, branch `main`). `.github/workflows/pages.yml` publishes the
  committed root `index.html` to https://eliotmjohnson.github.io/NeonFront/ on every push to `main`. Git hooks in
  `.githooks/` (`git config core.hooksPath .githooks`, set on this Mac): pre-commit builds `index.html` from
  exactly what is being committed (not from unfinished edits in the folder; since 2026-12-25) and adds it; pre-push to `main` builds the pushed commit and refuses if its `index.html` is stale.
- Syntax check: `python3 tools/build.py`, then `.venv/bin/python tests/run.py shaders`.
- `#map=spire&mode=hp` (maps: skydock, spire, zenith, asteroid, dreadnought, tether, undercity, foundry) in the URL picks the map and mode. three.js comes from the CDN, so the game needs internet.
- No machine learning any more (removed 2026-12-21 at Eliot's request: he didn't want to train bots, and had the
  backup patch and recordings deleted). The old neural Trained tier survives only in git history (`d269a88`).
  Tried again 2026-12-24 (Eliot agreed), only for "fight on or back off": a small model trained on 175,000 random tries won 48-49% against the rules, so it was removed too
  (code in `a4b0cea`). Blunt habits (always stay, always take cover ...) moved wins just as little: that choice isn't what decides matches. Never use ML for aim (Eliot: the worst part of the first version).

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
- **Aim** (`06m_aim.js`): the gun fires where the bot looks (`aimDir` = yaw/pitch) with your guns (`botGun`), spread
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
- **Leaning to the hill** (`HILL_PULL` 1.3, 2026-12-24): in Hardpoint what decides matches is how many play the hill, not kills. At 1.6 a team won 62%, but flankers stopped flanking (66% of plans -> 16%);
  1.3 wins 56% (of 560 matches) and keeps a third of their flanks. Sending players only when the hill was short of them did worse (37% against 1.6). What hardly mattered: when to leave a hill, more anchors, pushing, flanking or
  roaming in TDM, staying in or leaving a fight.
- **The best bots move like Eliot** (`MOVE_REF`, `moveLike`, 2026-12-24; not ML): measured over four matches he recorded on his controller (K/D 1.77, level with the top bots), so it fades in from rank 0.65 to 0.9; weaker bots move as
  before. Him: ~15 jumps a minute while running, nearly every slide cancelled 0.17 s in, almost never crouched or prone, plain quick strafing in fights with hardly any thruster. Each move keeps its trigger and playstyle. Against the same bots
  without it: 53% of 210 in TDM, 58% of 210 in Hardpoint. Still unlike him: fewer strafe changes (53-62 a minute, he 80), more jumps in fights (7, he 4), more standing (26%, he 11%), sights up less in fights (left alone: that's aim).
  To redo: `python3 tools/dev.py --record`, he plays, then `.venv/bin/python tools/moveprofile.py --bots 16` (him next to the bots by rank; ~2 min). Recordings stay in git-ignored `recordings/`.

## Game modes and menu (built 2026-12-28; Eliot approved every rule, one by one)
Seven modes: TDM, Hardpoint, Domination, Demolition, Breach, Singularity, Gun Game. `#mode=tdm|hp|dom|demo|breach|sing|gun`. All numbers of a mode sit at the top of its file; don't change a rule without asking him.
- **One rulebook per mode** (`addMode(id, {...})` over `MODE_BASE` in `06g_modes.js`): the game never asks which mode it is, it asks `rules()`. Every hook is listed there. A new mode = one file + an entry in the tests. TDM and Hardpoint
  must stay exactly the same: `tests/matches/same.py` (run it alone: beside other tests it fails for no reason).
- **Friend or foe is `clan`, never `team`**: `team` is only armour and colours. In team modes they are equal; in Gun Game (`SOLO`) everyone has their own. Never write `1 - team` in anything Gun Game uses.
- **Domination** (`06i_`): 10 / 6 / 4 s to take a flag in one step, progress stays, contested = yellow, 200 points. Bots hold two flags (middle and their current home), go for the third only when two can't win any more. On Foundry B is in the Cradle.
  No flag lies over the void (Eliot, 2026-12-29): Skydock's B went round the pit, now it's beside it. The exact row matters: two rows nearer to Syndicate they won 24-15, one row 40-20, here 33-26 (luck). Equal walks alone don't make a spot fair: play 60 matches.
- **Demolition** (`06j_`, looks `02w_`, `02x_`, `05v_charge.js`): plant 5 s, defuse 5 s, 45 s fuse, 2:30 + 2:30, ends swap, third round at 1-1. **Round three** (Eliot, 2026-12-29): one neutral machine C in the middle, both teams plant, kills decide if time runs out. Sites sit near the middle, one covered and one open, as in Call of Duty. Attackers win ~55-60% of rounds; the lever is `DEMO_SPAWN`, then the site itself (Tether A).
  Bots plant by skill (`workSpot`, `workLow`): good ones prone behind the machine, weak ones standing in the open. A machine of its own per map with its own wreck, built only when played. Bots' attack is judged during the match: together, split or the other site.
- **Breach** (`06k_`, looks `02v_`): push the hacking drone through gates (three, two on Skydock, Spire, Undercity) to the enemy's AI core; hacked, the losing androids shut down one by one.
  Gates (Eliot, 2026-12-29: never into a wall): `gateFit` moves each up to 5 m to a real passage, turns it square to the walls and measures how far it may reach (`span`); `modemaps.py` checks that nothing is cut and the floor is level.
  The rules move the drone at once; what you see follows with some weight (`glide`, `GLIDE`; Eliot asked, 2026-12-29: it started and stopped in one picture and spun round at 390 degrees a second). `tests/matches/dronemove.py` (`--plant` must fail).
  Zenith: which side of the reactor block it passes decides who wins (east 61-26 for Vanguard, west 67-89), north is even (`from`). A map that is the same after a half turn can still have a lopsided route: play 80 matches or more, and confirm a pick with fresh ones.
  **The drone never goes over a gap** (Eliot, 2026-12-29; it cut across the void on Zenith and started over Skydock's pit): `droneRoom` wants deck under its whole width (`overDeck`); `modemaps.py` checks every map. Round Skydock's pit one side favours one team
  (66% of 107 matches, neither the walk nor the start explains it), so the side is drawn by lot every match (`sides`; exact mirror images; `window.__breachSide` pins it).
  Bot matches 2026-12-29, Vanguard first: Spire 20-20, Undercity 21-19, Dreadnought 19-20, Tether 18-21, Asteroid 56-44, Foundry 58-42, Skydock 69-51 (all within luck); **Zenith 101-66, a real lean**, also in Hardpoint (28-12), hardly in TDM (22-18). Cause unknown: not the
  route (mirrored: 34-22), gates, walks or kills, and the map is identical after a half turn. 40 matches swing between 11-16 and 30-10: judge from 100 or more.
- Everyone gets a new body when they come back: whatever is hooked onto a soldier's model must be hooked on again (`lampHook`; the power lights were gone after the first death). `outro()` = seconds before the scoreboard and vote come up (Breach: until the androids are dark; it once covered them). `why()` = one line under the result when the score alone doesn't explain it.
- **Singularity** (`06m2_`): kills spill power, 300 / 600 / 1,000 make you faster on foot, reload quicker and heal sooner (no extra damage or health), at 1,000 (Sentient) everyone sees you, and you pulse gold. One shard per kill, colour and size by value, the same colours on every map. The victim's power: half in the shard, a quarter burns up; without that power only grew and 30% of the lobby was Sentient (now ~6%, ~40 times a match for 10 s). Double power in the last 2 minutes doubles only the 100 new, not the victim's half: with both, one player ran up to 45,000.
  **Bots and shards** (Eliot, 2026-12-29: not urgent enough): routes end in the middle of a 3 m cell, but a shard is taken within 1.3 m, so bots stood right beside it until it faded. `runPlan` now goes on to the thing itself; they sprint for it (`run`) unless an enemy is within 9 m or they
  hold 600 or more. Picked up 90% -> 96%, median 5.6 -> 4.6 s. The camping he saw is general (more in TDM: anchors and lurkers with an LMG or sniper sit ~21 s at a `power` spot); he said to leave it. A lower plan weight does nothing there, shorter stays (`P.hold`) do.
- **Gun Game** (`06m3_`): everyone for themselves, 14 guns, then fists. Categories in fixed order, guns within them shuffled every match. Melee knocks back one. Nobody is told that someone is on fists, so a punch counts nowhere as a gunshot (`shotAgo`).
- **Fists** (`05w_fists.js`): `WEAPONS.fists` is not enumerable, so loadouts, bots' guns and tests that go through all guns don't see it. Two punches kill, 10% faster on foot. The movement is measured from two videos (named in the file). Effects half a metre from your eyes must be tiny: the first burst turned the screen white.
- **Coming back in Gun Game** (2026-12-28): never in anyone's view. The shared check looks at chest height (a head over a desk counted as hidden) and only at its best few spots; Spire has ~26 hidden spots of 488, so there it searches all (`headSeen`, only when `SOLO`). 13% in view -> 0.
- **Their sounds** (13, picked by Eliot on the sound board 2026-12-28, in `CHOSEN`: don't change them). Loops need their length in `LOOP_LEN`. Punches, a charge clamping on and evolving are heard by bots too (`noise`, `noisyTill`), like by you; the wall-hack test knows them.
- **What a map must define for them**: `dom` (3 flags), `demo` (2 sites on Syndicate's half), `breach` (route, gates). `tests/matches/modemaps.py` checks them. Gun Game finds its own starting places (`spreadOut`).
- **Capture floors** (Hardpoint, Domination; Eliot, 2026-12-29): `zonePaint` paints both. A tint, never added light: white added in all three colours at once was far brighter than cyan and red, and burnt out where the floor was lit. Nobody's stays **white, on every map, Foundry too** (his wish; a pale blue-grey was turned down), laid on more strongly than the team colours so it looks alike everywhere.
- **Your android in the menu** (`06x_gestures.js`; Eliot: slow, nonchalant, now and then something funny): a gesture = poses in time, 7-15 s of standing in between, a funny one after every 3 to 5. With the Gemini only head and body move. `tests/menus/gestures.py`.
  Only the breathing is slow (`STAGE_SLOW`); the moves run at a person's speed (`G_PACE`; Eliot, 2026-12-29). His find the same day: the arms went 9-30 cm into the chest armour. `tools/gestures.py` (~1 min) now works out elbows, gun and free hand for every 0.4 s of each move against the armour's real shape
  (`G_FIT`, built; three guns, since the left hand sits elsewhere on each): **run it after changing a pose**. Avoiding the armour alone stuck the elbow out like a wing, so a raised elbow costs too. An elbow told to point down flips inwards once the hand is overhead: there it points outwards.
  **Its hands open** (same day; he wanted the shoulder brushed with an open hand and the gun really strummed): everybody else's fingers are fixed round a gun, the menu's android has its own copy of the shape (`ownGeo`, `bendFingers`; `h` in a pose). The strum is worked out from the fingertips onto the gun's side (`strumHand`),
  the brush from the shoulder itself (`on`): the chest stands turned ~50 degrees, so places measured from the head miss it. The recorded stance pulls the right shoulder back behind a rifle; in the menu `squareShoulders` undoes that, which also ended most of the clipping. A test that measures the calculated fingertip says nothing about the drawn one.
- **Hover shading and the controller's outline** go by the last device used (`body.keys`): with a controller plugged in, its highlight stayed on a tile while he used the mouse.
- `warmUp` must not replace the map's captured surroundings (`envShot`): every match after the first was too bright with wrong reflections (Eliot, 2026-12-29). `rotation.py` checks it.
- **Menu** (`06w_menu.js`): icon rail (opens on highlight), Play with the lobby and your android on the next map, Maps & modes (rotation; at first all maps, but only TDM, Hardpoint and Domination), Spectate with a pick of its own. After a match a vote between three, bots vote too, unevenly in time and by taste.
  Anything random outside a match goes through `luck` / `dice` / `aside`: `Math.random` belongs to matches, or `same.py` differs.
- Things that glow stay low or flat and never hide enemies. Colours always from the viewer's side (`viewTeam()`), also in Spectate.
- **Tests**: `modes.py` (rules by the numbers; `--plant` breaks each once and must be noticed), `modemaps.py`, `modesim.py <mode> [--maps a,b] [-v]` (whole bot matches), `rotation.py`, `plant.py`; `wallhack.sh` plays one new mode per map, `WH_ALL=1` all of them. `notifyKilled(killer, victim, head, weapon)`: mind the order in tests.

## Weapons (2026-12-22): 6 categories, 14 guns (Ember and Gemini added 2026-12-23), loadout = primary + pistol
Eliot's choices: AR and SMG classic CoD; shotgun and pistol one normal, one wild; LMGs differ in firing style; snipers bolt-action + marksman.
- AR VX-9 `rifle`, Kodiak, Ember · SMG Wasp-7, Hornet, Gemini · shotgun ARC-12 `scatter`, Rebound (pellets bounce twice) · LMG Bastion, Cyclone (0.95 s
  spin-up; no sight since 2026-12-24, Eliot: `braced`, aiming tightens the spread 3 -> 1.3 deg with only a slight zoom and keeps it spinning) · sniper Longbow (full-screen scope, sway, hold breath with Shift / L-stick), Lancer (scope on the gun) ·
  pistol P-20 `sidearm`, Judge (tap, or hold 0.7 s for a 120 damage shot that costs 2 rounds and hums). All numbers and modes: `WEAPONS` in `01_core.js`.
- Hit zones (`zoneAt`: head, chest, torso, arm, leg; by where the shot passes closest to the body's middle) only matter for guns with `zones`:
  Longbow kills on any torso or head hit, not arms or legs; Lancer only on upper chest or head. Both weaken with range (Longbow one-shots to
  ~90 m, Lancer's chest shot to ~40 m). The VX-9 is unchanged on purpose (so was the ARC-12, until Eliot found shotguns only worked point-blank).
- **Ember** (`heat: true`; Eliot: an AR that overheats): no magazine and **no reload at all** (Eliot, 2026-12-23: you always wait for it to cool). `mag` counts down as heat: 28 shots in a row lock it for 2.7 s (`over`); it cools by itself
  0.4 s after the last shot, 2.3 s from hot to cold; hotter = faster fire. `tickHeat`, `startVent` (only when it locks itself), `venting`, `heatLook`. Everyone near hears it lock, so bots may react to it (wall-hack test knows). Bots let go before it
  locks, better with rank (`cool:before-it-locks`), or swap to the pistol up close (`swap:too-hot`). No reload button on phones while you hold it.
- **Gemini** (`dual: true`; Eliot: dual wield): left and right in turn (`side`, `G.pair`, `twinMuzzle`); aiming only tightens the spread, no zoom, but it does switch to your aiming sensitivity like every gun (Eliot, 2026-12-23). 18 damage, fades from 12 m, loses clearly beyond 22 m on purpose
  (`closeOnly(w)`). Its hit tick comes 22 ms after the shot (others 45), to fit between shots.
- Three guns in a loadout row need the narrow phone rules in `shell.html`. K/D at rank 0.5: Ember ~1.0, Gemini ~0.83. Sounds picked by Eliot (2026-12-23): Plasma burner, Twin zip.
- Each gun has its own move speed (0.92-1.06), aim time, swap time, reload times. Loadout screen (`openLoadout`, `LOAD`): menu, pause, or L / d-pad left
  while down; saved in `settings.primary/pistol`; used from the next spawn (at once during the countdown).
- **New guns must look like the old ones** (Eliot, said twice): same `GunBuilder` parts and `GUN_MAT`, rails, screws, neon strips, ~2,300-7,400
  triangles; only the silhouette and one accent colour differ. `gunVM(id)` builds on first use; `worldGun(id)` is the soldiers' version
  (`setModelGun`). Reloads run off each gun's record (`rest`, `grab`, `handle`, moving parts).
- **Bots** roll a gun per match from `STYLE_GUNS` (by playstyle; at most one Longbow per team; no repeats on a team if it can be helped) plus a pistol.
  How they use them: `ideal` / `reach` set fight distance; short guns take covered routes (`EXPOSED`), break off fights out of range and wait round the
  corner (`lieInWait`), or run at someone who hasn't noticed (`rush:*`); snipers and LMGs like `POWER` spots; snipers stand still, unscope to work the
  bolt and step behind cover; rushed snipers and out-ranged shotguns swap to the pistol (`swap:*`); Cyclone pre-spins and Judge pre-charges at a
  corner; Rebound banks shots only at its own known contacts (`bank:*`). Single-shot guns fire a human moment after the crosshair is on
  (`clickAt`), wherever it has got to by then: without it snipers hit 85-94%.
- Balance at equal rank 0.5 (K/D over full matches): most guns 0.8-1.4, Longbow 0.85, Lancer 0.95, Cyclone ~0.9 (20 damage; no sight and a longer spin-up since 2026-12-24), ARC-12 and Rebound ~0.7 (were ~0.5; at rank 0.85 0.65-0.7, was 0.23-0.53).
- **Shotgun fix (2026-12-22)**: the pellets spread too wide (aiming 3.6 -> 2.1 deg, hip 5 -> 3.6; Rebound 2.3 -> 1.5) and faded too early. With perfect aim the ARC-12 now
  kills in one to ~12 m (was 7) and in two to ~18 m (was 11); the Rebound in two to ~20 m (was 13). Up to 15 m shotgun bots now break even or win; nearly half their deaths come from
  beyond 22 m while crossing the open. A stronger pull to covered routes (`EXPOSED` 1.6 -> 3.2) changed nothing measurable, so it was undone.

## Zenith Station (third map, 2026-12-21)
- In orbit above the planet Skydock and Spire are on. Eliot's wishes: a very large planet below that is *just a planet*
  (no visible city or maps; the elevator cable is fine), a bit larger than the others, long range and close quarters,
  gaps you must jump or die, ships overhead, same gravity. Two islands are jump-only; everything else is walkable.
- Map flags (`MAPS.zenith`): `space` (scenery in `02s_space.js`, no fog/city), `jumps` (bots may jump the void), `voidR`
  (how near an edge counts as `nearVoid`), `noSpawn` rects (the islands), `shadow` (half-width with shadows), `orbit` (menu camera).
- **Jump links** (`JUMP_LINKS`, built in `setMapData`): straight over 1-3 void cells with a run-up cell and a spare cell
  behind the landing. 2 cells = sprint jump, 3 = needs the thruster. `findPath` uses them at an extra cost (`jumpK`, higher
  for weak movers). `gapMove` (`06_bots.js`) does the jump; late take-off and slow thruster reaction (by `tech`) make
  weak bots fall now and then (~95-97% made at rank 0.1, ~100% from 0.5). Logged `hop:gap`, `dbl:gap`.
- **Boxes and double jumps** (all maps; Eliot, 2026-12-21: more double jumps, and over boxes): `JUMP_LINKS` with `box` cross
  a single box (`boxMove`: 'c' jump, 'm' double jump; not toward a ledge). Double jumps also for travel on long quiet
  runs (`dbl:travel`), dodging when hit or aimed at in the air (`dbl:air-dodge`), peeking over a tall box (`dbl:peek`) and
  perches. The perch plan used to lose to `power` every time (0 climbs on any map); check `dbl:perch` stays above 0.
- **Slide cancels** (Eliot, 2026-12-21; high ranks only, from `tech` 0.45 up): a jump 0.2-0.4 s into a slide keeps the slide's
  ~11 m/s, chained along long stretches (`hop:slide-cancel`) or into a fight (`hop:slide-cancel-fight`). Same rule as your slide jump.
- **Where bots look** (Eliot, 2026-12-21: always toward where enemies might be, the hill, the other spawn; never off the map):
  `watchPoint` scores 24 directions by how much floor is in view (`VIEW`, once per map) times `threatSpots` (own contacts,
  hill / next hill, the far side from the team = likely enemy spawn, no real positions). `pickLook` turns away from any
  look at empty space (`lookWhy` ends in `+turned`). The old rule took any wall corner, and at a ledge that faced space.
- **Steady looks, no running back** (Eliot, 2026-12-21: jostling views, looking at walls because of pings, random running back).
  A ping never makes a bot look through a wall: `viewToward` returns the opening they'd come through, or null (then they just
  know); `watchOpening` skips far ones and ones behind them on the move. On the move they look along the route and into the next
  turn (`routeAhead`, `lookRange`), dropping a point as they pass it; `pickLook` commits to a view (`lookCommit`, `lookPend`).
  Running: `followPath` skips to the furthest waypoint with a clear walk (it used to run back to touch missed ones), `pathTo`
  keeps the current route unless the new one is much shorter, `onward` / `keepGoing` choose goals ahead. Objective players go
  back to the hill after holding an angle, not off after someone. `tests/bots/jitter.py`, before -> after per bot-minute: views
  swung away and back ~8 -> ~4, over 70 deg ~2.4 -> ~1, running back 0.6 -> 0.4 (HP) and 2.1 -> 0.4 (TDM), facing a wall ~8.5% -> ~5.7%.
- A committed view must yield to someone close (`lookNear`, under 14 m): without it weak bots missed an enemy walking up behind
  them 5-35% of the time (caught by the wall-hack suite's "walking is heard"; that failure was real, not a flake). New per-life
  look or route state must be cleared in `spawn`.
- **Why bots looked off the map** (measured case by case): fleeing a grenade straight away from it, even over the edge (now
  `escapeDir`: along open deck with room); a route about to end extended 9 m past the edge; "hold this spot" points with no floor.
  `OFFMAP` (per cell and direction, built with `VIEW`) marks views that run out into space; `settleLook` and `watchPoint` avoid
  them. What's left is mostly turning the short way round past the edge, or running along the last bit of deck.
- **Corner peeks** (Eliot, 2026-12-21; more with rank, none below sense 0.25): `cornerThink` walks the bot's own next 4.5 m of
  route and finds the step where a *suspected* spot (`suspects`: own contacts, shot-from, enemy-held hill, `POWER` sightlines
  on the enemy side; never real positions) would first see it. `cornerMove`: stop short, gun up, step out, back, go if clear
  (by `style.peek`; aggressive players skip it more). Finding someone starts `cornerFight`: fight from the edge, step back behind
  it when losing or reloading. Without that, peeking didn't help at all (measured rank 0.85 with vs without, 24 matches:
  K/D 1.12 vs 0.89 TDM, 1.20 vs 0.83 HP). In Hardpoint it cost wins despite the better K/D (9/24): `rush` now makes hill players
  mostly skip it unless their team holds the hill (then 18/30 at 0.85, 14/30 at 0.5). Judge by wins, not K/D. `P.noCorner` switches it off for such tests. Logged `peek:corner-*`, `corner:*`.
- **Grenades**: `nadeCheck` reasons: behind-cover, bunched-up, camper, flush-out (they ducked away from me), before-push,
  hill-clear. Only thrown if the arc is clear (`throwArc`); lands off by rank (`nadeSpot`). ~0.8-2.3 per bot-minute (Zenith lowest), lower
  weight in Hardpoint, where crowded hills give many more chances (frags were a third of all kills without it).
- Helpers in `06b_brain.js` used by `computeMapSense` must be `function`s: it runs from `06_bots.js`, before 06b's `const`s exist.
- `makePlan` picks the highest weight, so a plan with a low weight is never chosen, not rarely chosen.
- Zenith's layout is symmetric by rotation: when editing rows 18/19 set both sides, or one half overwrites the other (the
  side bridges once ended up one lane wide with a crate on it, and no bot could use them).
- **Edge guard** (`floorStep` in `locomotion`, all maps): without a planned jump a bot never steps where there's no floor.
- Missing a ledge you hit the side of the hull (`sunk` in `moveBody`), and falling players don't count on a hill.
- No windows on Zenith (Eliot disliked them, 2026-12-21; now solid walls). Glass (`W`) inside a map is a full solid block, as thick as its collision; on the border it's a thin pane.
- The planet is tilted (`PLANET_TILT`) so its edge rises above eye level in the east; painted once into textures.

## Graphics overhaul (2026-12-22/23): real light, scanned surfaces, reshaped maps, our own soldiers and guns
Eliot: "3D models, movements, animations are making the game look bad"; he wants photorealism, but **the dark purple / cyan / pink colours stay** (a sunny beige
version was rejected). Free assets only, no logins. All assets are CC0, packed into `src/assets/00_models.js` by `tools/models.py`; how they were prepared: `tools/assets/README.md`.
- **Our own androids and guns, not downloaded ones** (Eliot, 2026-12-23): he had the downloaded soldier and 11 real-world guns taken out again. "The same treatment we did to the maps, starting with the
  old models": the 2026-12-21 designs, built in code, with scanned steel, the maps' baked light and shaped plates instead of boxes. Same on every device and quality level. Don't bring downloaded ones back.
- **Soldiers** (`05s_soldier.js`): `androidShape(team, lod)` puts rigid armour pieces on each bone, merged into one skinned mesh with one material (near ~15,600 triangles, far ~4,700). The recorded human
  movement (Int16 clips written straight into the skin matrices) was kept for the body (the legs step by rule since 2026-12-25), with arms bent onto the gun, the head inside the head hit area, and falls that depend on where the shot came from.
- **Guns** (`04g_guns.js`, `04h_arsenal.js`): `slab` makes a plate from any outline (receivers, stocks, grips), `hull` is the plating texture, `used()` lays the scanned steel over it. Accent strips are lamps
  baked into the mesh. `worldGun(id)` is the same gun with fewer parts (`new GunBuilder(1)`) merged into one mesh. Hands in first person are the soldier's own gauntlets, fitted per gun in `04r_hands.js`.
  The forearms run from the wrist to `VM.lElbow` / `VM.rElbow`; they were once built back to front, so Eliot saw a hand without an arm (`tests/player/weapons.py` now checks).
- **City towers' neon** (Eliot, 2026-12-23: the tops flickered): the glowing ring had a lid exactly level with the roof, so the two fought over the same pixels. It's now a ring that stands proud of wall and roof and never gets
  thinner than ~2 pixels (`cityGlow`). To find flicker: move the camera about a tenth of a pixel per frame and count pixels that jump back and forth; faster movement also flags plain texture.
- **Loading screen** (`BOOT` in `shell.html`, all devices; Eliot, 2026-12-23): follows how much of the page has arrived, then `await BOOT.step(text, share)` before each slow part of start-up. The skyline surges up row by row, then its
  lights come on (he wanted it smoother and more dramatic). Each row is a plain `<div>` with an `<svg>` in it, moved only by `transform` / `opacity`. Never animate the `<svg>` itself: Chrome then moves it on the page's
  thread (`compositeFailed` 1024 in a trace) and it freezes while the map is built. Only on a real Retina scale (`--force-device-scale-factor=2` or a real window; Playwright's `device_scale_factor` doesn't show it),
  and counting drawn frames hid it too: Eliot saw it twice before the tests did. Check that things move, on his kind of screen. `tests/menus/menus.py` now checks it. Says what's wrong if three.js doesn't load.
  It was choppy on desktop only (he saw it, 2026-12-23): the light bake and the first picture each held the graphics chip for ~150-200 ms, and the menu ran at full cost under the fade. So on a computer `inSteps` runs `worldSteps()` and `warmUp()`
  in ~10 ms pieces (generators: `yield` = the screen may draw), and the menu holds still until the fade is over (`BOOT.still`). Wait with `fenceSync`: reading a pixel back returned before the work was done. It stops waiting after 3 s (`calmUntil`), or a busy computer would load for ever. Phones run it straight through. No `BOOT.step` between files 05 and 07: input is already listening there. `build.py` preloads three.js alongside the page.
- **Loadout presses** (Eliot, 2026-12-23): one change per press, nothing while holding: a mouse takes the gun on the way down, a finger on lifting (the list scrolls). Unseen guns are built one by one in the background.
- **Loadout guns are centred by eye** (`showCentre`, every frame, all devices; Eliot, 2026-12-23), between the title and the stats box: 60% the middle of the outline, 40% the middle of the visual weight (`SHOW_WEIGHT`). By outline alone he still saw
  them off centre: thin barrel, heavy body. The stats box is compact and centred; the description under the gun's name is narrow, at the left (both his wish).
- **Loadout screen**: `GUN_SHOW` swaps the map's baked light for neutral studio light there; without it every gun looked purple.
- `gunSpring` (`05_player.js`) gives the first-person gun weight; anything that drives the view model (Spectate's `SV`) must have `yaw` and `vel`, or the gun vanishes.
- **How the gun moves on screen** (`gunPath`, `PATH`, `heldAt` in `05_player.js`, 2026-12-28; not tried by Eliot yet): measured frame by frame from a 60 fps video he sent (muzzle position in shares of the screen). Sights up: rises first, then slides in from
  the right, leaning until it's there; down: right first, then drops. Sprint and walk come from his second, better video: the gun runs round a measured loop (`LOOP`, 0.53 s: one sharp dip, one small one, 12% of the screen from side to side; dips cut to 60% because the full ones were too much for him; as the sprint goes on the gun shifts from low and flat to higher, muzzle up, with twice the swing: `GP.late`, 0.4 to 1.4 s after setting off);
  walking is a small figure of eight every 0.57 s. The gun has its own beat (`GP.ph`), not the footsteps' (tied to the feet it was "much too slow" for Eliot). Each gun keeps its own aiming time (`p.ads`, which spread and
  scope still use) and its own zoom, and the zoom moves with the gun. `heldAt` places any gun by its muzzle, so new guns need nothing. **Crawling** (Eliot, 2026-12-28; `CRAWL`): the gun lies on its side and is dragged along elbow by elbow, and comes up as soon as you aim, fire, reload, throw or lie still. How much each gun zooms must stay as it is (his wish; checked against the old build). **Later in a sprint the loop moves the middle of the gun, not its muzzle** (`swungAt`; Eliot, 2026-12-27: bobbed too much after the muzzle comes up): the path was measured on the sight in the video but had been put on our muzzle, so the body swung 20% of the screen instead of 13%,
  the rear 31% up and down (now 8), and was lowest where it should be highest. Put a measured path on the part it was measured on. **Strafing** is slight and eased twice, in the gun (`gunSpring`) and the view (`cameraRig`): its spring used to swing past, 0.6 degrees in one picture (now 0.14). What still jerked when changing sides, aiming too: anything driven by the speed itself, which passes through 0 for a moment (the walking sway, the breathing). Ease it first (`bobS`, `c.still`, `GSP.sa`): 10.5 -> 1.3 pixels of jolt from the hip, 1.3 -> 0.1 aiming. Test with quick left-right strafes, not one long one. The sprint pose sits lower than in the video, his wish. The slide's tilt was switched on and off (12 degrees in one picture); every pose needs a blend of its own (`slideA`). The Gemini keeps its own sprint pose (`poseTwins`): each gun in turn punches up from the lower outer corner to mid-height and drops out of sight while the other comes (`TWIN_PATH`, 0.435 s a round there; toned down at his wish to 58% of the swing, `TWIN_RUN.calm`, and 0.5 s), measured frame by frame from akimbo SMGs in Modern Warfare III (YouTube `hcS34cB6p3w`, 62-65 s and 79-81 s; Eliot, 2026-12-27). A swing I made up first was "awful": for a movement, find footage and measure it. How: open the video in Chrome, step `currentTime` by 1/60 s, draw it on a canvas and find the gun by its colour.
  **Camera shake goes with the gun** (Eliot, 2026-12-28; `SHAKE` in `05c_camera.js`, one row per stance): in the videos the view is almost still, but he wanted some shake for walking, crouching, sprinting and crawling that complements the gun. It runs on `GP.ph`,
  dipping just before the gun. The old bob ran on the footsteps, twice as fast as the gun and against it (3 degrees of roll at a sprint; now 1.2). Landings, hits and explosions as before.
  **Stopping after a sprint** (Eliot, 2026-12-27: too fast and abrupt): the gun settles in ~0.25 s (was 0.1; `PATH.stop`) (0.4 was too slow for him). Every new sprint starts with the low stage again, also after a pause of 0.1 s (`GP.gone`): tied to the gun having settled, the slower stop made it skip straight to muzzle up, and he missed it at once, but comes up as fast as ever when the hands are needed (`quick`: aim, fire, reload, swap, slide ...). `SHAKE` is a quarter stronger since the same day, his wish.
  **Depth of field on the gun while aiming** (Eliot, 2026-12-27; `SightBlurPass`, `DOF` in `02_post.js`): sharp at the red dot or front post (`K.focus`, set by the sight helpers; no sight = the muzzle), softer the closer the gun is to your eye; the world is never blurred.
  Computers from Medium up, not on phones or Low; 0.5-0.8 ms (was 1.2-1.5), only while aiming. Not for the Gemini (nothing to focus on) or the Longbow's full scope. A gun with a sight of its own needs its own `K.focus`. It writes straight into the merged picture (`samples = 0`), so no second merge.
  Made cheaper the same day, same picture: it works only in the box round the gun (`gunBox`) and only near something blurred (`tile`, blocks of 16 pixels, so the blur may reach at most 7). 16 samples instead of 32 saved nothing more and looked different: undone. `whole` lets `warmUp` build its shaders with no gun on screen.
  A test page that draws the game itself must call `setNear(0.12)`: without it the floor close to a prone player is cut away, which looks as if they sink into it.
- **Poses flow into each other** (Eliot, 2026-12-28; `tests/player/transitions.py`, in the suite, `--shots` for film strips): sprint into a slide now eases like sprint into a walk (a slide no longer counts as `quick`, and the gun's swing dies away instead of being cut off); after a reload the left elbow comes home together
  with the gun (`elbowStay`; it used to set off only when the reload was over); the grenade's pin is tugged out and falls while the band runs from cyan to red (`fragHot`), the empty hand follows through after the throw, and a grenade out of a reload no longer snaps the hands.
  Same day: thrown at once (no cooking), the pin swung along with the throwing hand and vanished in mid-air; it now falls by itself (`VM.pinRig`), the same however long you hold. The overheating Ember's left wrist bent 103 degrees sideways on the lever: only the magazine
  grips had been refitted when the reload arm went low. Its lever hold (`ventElbow` in `tests/_grip.js`) and the turns on the way (`pullLever`) now fit that arm (under 30); `home` = when the elbow is back. Too early, and the forearm swings up across the screen.
  **The throw** (same day; "abrupt": the hand only cocked back and dropped): overhand like a ball, palm forward, his wish. `TOSS` is one smooth path given by which way palm and fingers point; the grenade leaves in mid-swing at the same moment as before (`WIND_T`), the hand opens and swings through, gone before the gun is up.
  Turns run through quaternions: blending the directions themselves flipped the wrist 33 degrees in one picture. The forearm keeps pointing at `TOSS_ELBOW`. `transitions.py --shots` films it (`toss`).
  Anything that changes at one moment (visible, colour, a pose going to null) shows as a jerk: give it a blend. A pulse that changes speed needs its own phase, not `sin(T * rate)`.
- **Surfaces**: `worn()` lays photo scans (`SCAN`: painted steel on walls and crates, hangar concrete on floors) over the drawn panels by world position, so they never
  repeat with the panels. The scans hold brightness, rust and roughness only; the colour is still the map's paint (`PALETTE`).
- **Map models** (`02m_models.js`): walls, towers, crates built from parts; ~70% of low cover is a stack of 8 scanned military cases (`caseStack`), some walls have a scanned
  power box. Looks only: collision is the plain blocks, nothing may stand out more than 5 cm (`tests/maps/mapmodels.py`).
- **Light** (`02_gi.js`): neon, lamps and sky baked into a 3D grid when a map is built. Every new lit material needs `giLit(...)`, or it won't get the neon light.
- **Final image** (`02_post.js`): corner shading (SSAO), bloom, filmic curve (ACES), one `GRADES` entry per map. Quality has a new top level, Ultra.
- Cost in a crowded scene, 1440x900 at 2x on the M1 Pro (`tests/picture/cost.py`): High ~16.2 ms on Skydock (Spire 16.0, Zenith 14.5), Ultra ~21.6 ms. High must stay under 16.7 (its corner
  shading went from 8 to 6 samples and its pixel limit from 2.9 to 2.75 MP to pay for the round shapes). On battery the graphics chip can run at half speed: time old and new in turns. Page ~5.7 MB (12.9 with the downloaded models).
- **Not so boxy, on every map, new ones too** (Eliot, 2026-12-23: "for new maps this is how it should be by default"): `shapeBlocks` in `01_core.js` cuts pieces off
  the blocks (`b.cut` planes, `b.corners`, `b.sloped`, `b.pod`). No flag needed: `mapStyle()` picks the style from the kind of map, sizes are in `CORNERS`, looks in `02k_shapes.js`:
  - `dock` (Skydock): round wall ends and towers, tanks, scanned concrete barriers, barrel roofs and domes (`dockRoofs`).
  - `office` (Spire, `indoor`): round columns, ribs of dark brushed metal with thin violet light lines, data screens behind frosted glass, round pods, curved desks (`officeWall`, `podParts`,
    `officeMat`). First tried with wood slats and blinds: read as an office of today, not the year 3000. Eliot compared both side by side and chose the metal: leave it.
  - `space` (Zenith, `space`): corners cut at 45 degrees like ship armour, sloped plates and equipment on the walls (`hullRoof`, `spaceRoofs`), eight-sided pods, bevelled low cover.
  A map with another theme needs its own entry in `CORNERS`, its own walls / cover and roofs. Movement, bullets, grenades, sight, corner shading, shadows, minimap and models all use the same cut shape
  (`tests/maps/shapes.py`, all maps, in the suite). Only ever cut away from a block, never add: then every path in the grid stays open and bots need no changes. Roofs above 5 m are looks only.
- **Zenith's warships** (`buildWarship`, `loft`, `hullMat` in `02s_space.js`): lofted hull, armour belts, hangar, engine bells. The old hull read as brick because its plates sat in staggered
  rows: split each cell its own way instead.
- **Team signs** (`teamSign`, all maps; the old glowing banners were "cheeseball"): steel panel on posts, plain Helvetica-style raised letters lit from behind, a small team mark. Keep them calm.
- The city has eight tower shapes (`CITY_KINDS`).
- Small props stacked in rows read as brick from a distance; use a few big ones. Match pictures: `tests/bots/matchshots.py`.
- The sections below add detail about surfaces, guns and soldiers; where they differ, this one is right.

## The four new maps (2026-12-23; Eliot's choices), all the same under a half turn, five hills each
- **Asteroid** (just "Asteroid", his wish): a mine cut into a rock near Zenith. Stepped pit with a drill rig, winding tunnels, crystal cavern, refinery, rail depot, two open landing pads. Zenith and its warship in the sky;
  from Zenith you see one far asteroid with mine lights (`farAsteroid`). Irregular rock outlines: `b.poly`.
- **Dreadnought**: inside Zenith's warship. Hangar across the middle, open to space on both sides (a fall kills), bridge north (red), engineering south (cyan), control decks at +2.5 m.
- **Tether**: round, on top of a megatower: outer ring, anchor ring (+1.25 m), core on an island in an open shaft. The longest views (up to ~70 m).
- **Undercity**: rainy night market under Skydock; canals, metro platforms, shops you fight through. Short views, the darkest map.
- Bots, physics and light cost more on maps with height: ~14-17 ms per game second against 12 on Skydock (was 30 before `blocksNear`).

## Foundry (eighth map; live since 2026-12-26, at his word)
- The factory that builds the androids, in the city at dusk. Not symmetrical (`lopsided`, own Syndicate start in `enemy`), heights but no deadly drops. The Cradle: a round hall ~46 m across with a ring machine in the middle; he wants it grand, just not a death trap.
- **Eliot's rule for its looks**: in the bright rooms (Cradle, Showroom, Loading, Dispatch) the shiny white is the star, clean-room bright, and neon the seasoning; in the others (Vault, Parts, Casting, Paint, corridor) the opposite. One table: `FD_ZONE` in `02u_foundry.js`.
- **White swallows light effects**: `LOOKS.<map>.solid` sets `BRIGHTMAP`: tracers, sparks, fireballs, hill and orbital ring are drawn as solid, deep colour there. Half see-through glows drown too (`uDense`). Anything new that adds light needs `solidMat` or its own case.
- `LOOKS.floor` / `roof` set what the baked light bounces off floor and ceiling; `b.slim` lets light reach the faces of strongly cut blocks. The outside dome's wall starts on top of the roofs beside it, or it hangs into the rooms.
- **Low draws no shadows, so the sun shines through every roof**: on white that turned the rooms orange on his phone's Low. `giLit` stops it by the roof height kept per cell (`uGIt` 2, set by `LOOKS.solid`). Look at Low on every roofed map.
- The filled corners inside the ring machine must stay out of the cells behind its gates (`fdFill`): they left 30 cm, and bots got caught 0.6 times a minute. `hop:stuck` per cell in whole matches shows such places; `traps.py` hardly did.
- **The floor mirrors what is really there** (Eliot, 2026-12-26: the reflections had nothing to do with the room): the shine came from one picture taken at one spot of the map, so its lamps and windows showed up everywhere (and tinted the white walls pink and cyan). `polish` in `giLit` now gives a smooth
  floor only the baked light from that side, without shapes; what stands there is mirrored out of the finished picture (`uPolish` in `CornerShadePass`, `LOOKS.<map>.polish`; computers, High and Ultra): it replaces part of the floor's colour, so dark things show too. +0-0.3 ms on High, Ultra got 0.4 faster.
  Lamps and tubes off screen: the painted ones (`fdMirrors`, not on a computer's Low). A phone's High gets no more than that: speed first (his wish); its Low has its own way, see below. A second drawing of the room from below was tried: cost 2.5 ms at any resolution (it's the geometry), High went over 16.7. Never use the captured picture on a smooth floor.
  The other maps' floors were compared with a true mirror: rough metal, nothing false to see; Undercity's didn't (see 2026-12-27).
- **A phone's Low has a shiny floor too, as cheap as possible** (Eliot, 2026-12-27; Low only, he has yet to judge it on his phone): `fdGloss`, inside the floor's own shader, no extra pass. One look-up in a map of all ceiling lamps seen from above (`fdLampMap`), and the mirrored ray through the map's grid for just 3 cells (`FD_GLOSS.cells`, `fdMeet`; faded out by 2.9 m. With 2 cells squares at a corner mirrored nothing, his find; and the lamps now follow the ceiling where the ray ends, else they broke off in doorways):
  blocks show near their foot, with their light lines. +2-4% a picture drawn in software; not measured on a real phone. The first version (7 cells, plus the `fdMirrors` layers) cost up to 36%: the overlapping see-through layers were the dear part, not the ray. Lamps aren't hidden by what stands further off; soldiers aren't mirrored.
  Lamps and light lines blur with distance and are ~4 times as strong as on the phone's High when you look down (High is true to life there, 5%, and easy to miss). Crisper looked like stickers, blurrier made the lamps vanish.
  New block shapes must go into `fdGlossMap`. Time versions one at a time: two jobs at once gave nonsense.
- **Foundry's whites are blue-grey in dimmer rooms on every device** (same day): cool shadows of the grade and the floor's paint; phones also have half contrast. Not a bug. A correction that made them whiter was tried on Low: he didn't love it, taken out. Leave the colours.
- **Slabs out of the round roof, gaps high up** (Eliot, 2026-12-26, seen from the yard): solid cells behind the hall's wall had its 15 m roof (`5`), so closing panels stood outside the drum, drawn on the inside only. They now have the roof of the room beside them. Also closed: walls between a low and a taller
  roof (`fdModels`), rounded wall corners under the hall's roof (`fdCeilings`), the ring's top (lids sunk 55 cm behind a mitred rim). `tests/maps/backs.py` (in the suite; `--plant` must fail) stands on every spot, also at the top of a jump, and finds any face seen from behind. `slivers`, `holes` and pictures from above all missed these.
- **Flicker at the roof edges, slits at wall ends** (Eliot, 2026-12-26, from the yard): the panel over an opening was level with the lower roof's slab, two layer steps apart, and flickered in blocks, in the rooms too; it now stands 2 cm in front (`edge` in `fdCeilings`). `coplanar.py` trusted two layer
  steps; it now wants three on every map. Skydock, Tether, Undercity and Dreadnought had such spots too, now spaced out (floor -7, walls -3, towers 0). Beside a wall of another height the panels were open at the end (`fdEnd` closes them). A step up to a taller roof is a dark finned band, the lit roof edge (`fdEave`) runs on over walls:
  Eliot found the plain wall that first closed the gap weird. Closing pieces must not reach into the room behind (the first ones stuck through its ceiling).
- Reflected light strips were wobbly (Eliot, 2026-12-26; he took it for low resolution): the ray was refined only 4 times, up to 30 cm off far away. 9 times on polished floors, almost free. On Ultra the reflections are drawn at 75% size (`POST.polishSize`; others 50%): Ultra +0.2-0.4 ms against before.
- **Foundry from above** (same day): square roof cells stuck out of the round drum (now a disc), the hall's light lines followed the gallery's floor and came out of the dome (`FD_HALL_Y`). The menu walks through the map (`tour`), as on Spire and Dreadnought. When moving points, look for walls within 0.75 m of the curve.
- **Slits in round walls** (same day, his find in the ring): blocks cover each other's sides in part, and a side was drawn or left out by its middle alone. `fdOpen` draws just the open stretches, in the ring and the hall; the panel above each display window was missing too.
  `tests/maps/slivers.py` (in the suite, `--plant` must fail). In `seethrough.py` Foundry's display windows count as looks through a wall: look at the pictures there, or use `--narrow`.
- Test pages never run `updateTraffic`: the flying cars all sit at the map's centre there (a bright box). Not a fault of the game.
- `tests/bots/sides.py`: is one side stronger, who dies right after entering a room. `NF_NODRAW=1`: tests that only count start 2x faster (3x without a graphics chip); `NF_NODRAW=2`: no pictures at all; `NF_PAGES=n`: at most n pages at a time (timeouts on a slow machine are usually too many pages).
- **Rounded corners are smooth on every map** (Eliot, 2026-12-26): corners with 3 steps or more get 8 (`cutCorners`); one or two steps are meant to be edges and stay: never round what was square. Costs 6-15% more triangles on Skydock, Spire, Tether, Undercity, nothing measurable for bullets
  or bodies; the graphics chip still has to be measured on his Mac.
- **You stand on the roofs you see** (Eliot sank into Skydock's caps): `roofTops` turns the models on walls and towers into a height grid (`TOPS`, `topAt`), for feet only. `tests/maps/caps.py` (in the suite; `--off` must fail). Its height limit was once 2.2 m, and one still sank into the big domes and tanks.

## Adding a map (groundwork 2026-12-23)
- **Two files per map**: `src/maps/00m_<id>.js` = layout (`MAP_FILES.<id> = {...}`, same fields as the maps in `01_core.js`, plus `theme: '<id>'`), `src/maps/02u_<id>.js` = looks (`THEMES.<id> = {...}`, also
  `LOOKS.<id>`, `PALETTE.<id>`, `GLOSS.<id>`, `GRADES.<id>`, `CORNERS.<id>`; the reverb is `THEMES.<id>.room`, as in `ROOMS`). Shared files stay untouched, or a map's change shows up on every map. The menu button, minimap and tests pick a new map up by themselves.
  `tests/maps/provemap.js` is the shortest full example. The file name decides the load order: `02u_` can use everything in 00-02 at load, later files only inside functions.
- **Height**: `floor` rows ('.' 0, `1`-`4` up 1.25 m each, `a`-`d` down 1.25 m each, `^ v < >` ramps that climb that way, at most 1.25 m a cell, nothing on them). `MAP.floorAt(x, z)`, `atFloor(x, h, z)`, `MAP.toWorld(x, y, h)` (h above the floor there),
  `MAP.pass` (1 walk, 2 only down, 0 no), `fallen(e)`. Never write a height as if the floor were 0. No floor above another floor. `MAP.T` is null on flat maps, which must take exactly the old path (`tests/matches/same.py`).
- **Roofs**: `roof` rows (`1`-`5`: underside at 3.5 / 5 / 7 / 9 / 12 m measured from 0, 0.6 thick; `roofH` changes them). At least 2.9 m above the floor. Walls under a roof reach up to it. Shots, light, sound and grenades all stop at it; `pierce: true` lets orbital strikes
  through (for mostly roofed maps). Reverb: `tight` under a roof, `wide` in the open.
- **Looks** (list of what a theme can set: above `themeNow` in `02_render.js`): `models(K, X, M)` replaces walls, cover, ledges and roofs (`standardModels` for the parts you don't draw), `scenery()`, `update(dt)`, `signs()`, `sky`, `sun`. Helpers: `eachSide`, `eachFacet`, `eachLedge`,
  `roofSlabs`, `rampMeshes` (already drawn), `buildVista(id)` (another map as scenery), `emitLight` for everything that glows, `instanced`, `GunBuilder`-style `PartKit`. New lit materials: `giLit`. Models may stand out at most 5 cm from what's solid.
- More theme options (list above `themeNow`): `plain` / `trim: false` (no standard light strips), `pod(K, X, b, theme)` (own cover; return false to leave one to `podParts`), `aboard` (no passing warship), `scenery` may be a
  generator (`yield` keeps the loading screen moving). On blocks: `b.bare` (no strips), `b.slim` (lets light past), `b.poly` (own outline).
- Between a high roof and a lower one the wall is closed for shots, grenades and bodies; tests that march rays must know it too.
- **`shape(b, tools)`** on the map gives blocks their own form (cut away only; return true when decided).
- **Tests**: `tests/maps/maps.py <id> --shots` (layout, physics, ramps, cameras, bots, pictures); `NF_MAPS="<id>" ` before any test that goes through all maps limits it to those; `tests/matches/same.py` proves the other maps didn't change (`--save` first, on the old build).

## Graphics: surfaces (2026-12-21, the "cheap step" towards a PS5 look; all in code, no downloads)
- `makeSurface` paints colour, height (-> normal map) and roughness together with a fixed seed, for deck/wall/tower/plat/cover.
  Roughness maps multiply `material.roughness` (map average ~0.57), so material values look high on purpose.
- `worn()` adds world-position stains (no visible repeats) and corner shading to a material. The corner shading is baked from
  the map grid in `bakeCorners` on each map build; walls darken near the floor. No per-frame AO pass.
- Reflections: `ENVS` (city / office / space), one small baked scene per map kind. They're also the main fill light on
  metal: too dark an environment turns everything black, a saturated one tints every wall.
- Cost: +0.5-0.9 ms per frame on High, ~+0.15 s start, +13 KB.

## Graphics: guns (2026-12-21, reshaped 2026-12-23)
- `04g_guns.js`: `GunBuilder` makes bevelled boxes (`box`; bevels are brighter through vertex colours = worn edges, undersides darker)
  and turned parts (`tube`, with bores), in cm as (forward, right, up), merged into one mesh per material. Materials in `GUN_MAT`; soldiers carry simplified versions (`worldGun`).
- A `tube` along `r` drawn right to left used to come out inside out (black screws on the left side); `way` in `tube` fixes it.
- **No see-through barrels** (Eliot, 2026-12-27, the Hornet): a tube that began in the open had no back wall. `tube` now closes long ones and gives short rings an inside wall, below u -2.5 only (sights stay open). To check: draw the guns two-sided with back faces in red.
- **Hands stay out of the gun** (same day): after racking, the left hand went straight through the receiver (43% of it inside). `handPath` now leads it out to the left and below, and `rest` / `grab` were moved so fingers close round the handguard and the big magazines. A new gun: check hands against its solid parts, at rest and through both reloads.
- **Every gun has its own grip** (Eliot, 2026-12-27: fingers went into the gun, the Wasp's for one; future guns too): one fixed curl can't fit both a slim and a thick handguard. `GRIPS` (`04f_grips.js`, built, don't edit) bends each finger joint by joint until it touches that gun.
  His picture of a real grip: the left hand lies across the underside, fingers up the far side, **thumb along the side pointing forward**, not round the gun; the right hand's last three fingers go round the grip under the trigger guard. **New gun, or a changed handguard or `rest`: `.venv/bin/python tools/grips.py [gun]`**
  (~50 s for all). `tests/player/grips.py` (in the suite; `--plain` must fail) fails for a gun without a grip or a finger more than 4 mm deep.
- **Hands change shape while reloading** (Eliot, 2026-12-27: one stiff shape "looks dumb"): each finger bends at its joints (`bendHand`, a pose = 17 angles). `handShapes` sets the order: on the gun, open to reach, round the magazine, open, hooked on the handle, open, on the gun; a shell sits between thumb and
  fingertips. `tools/grips.py` works these out per gun as well (`m`, `h`, `shell`). A side handle is hooked with the fingers across the gun and the palm facing back; with the fingers along the gun they couldn't close. To judge it, look at a film strip of the whole reload, not single measurements.
- Keep fixed: each gun's muzzle, sight openings and dot (aim line x = y = 0), and the moving parts' and hands' origins in `VM.guns[id]`
  (the reload animations move them). Nothing may stick up above u -1.5 in front of the sights.
- Look at aiming and both reloads after changes, not just the hip view: large plain areas only show up close while aiming.

- **Wrists** (Eliot, 2026-12-27: the snipers' hands looked "so cranked"): the left wrist was bent up to 50 degrees sideways, the right one 70. A wrist does about 20-30 sideways. Elbows now sit behind and outside (`VM.lElbow`, `rElbow`, `pElbow` for pistols), and `tools/grips.py` counts the bend and prints it
  (`wrist [sideways, up]`). Fingers must end on the far side of the handguard: on Wasp and Lancer the index finger had curled up on the near side.
- **Pistols are held by the front** (his wish, fourth try: not round the other hand, not under the trigger guard): the left hand lies under the front of the gun like on a rifle, ahead of the guard (P-20) or of the energy cell (Judge), never past the muzzle. `rest` in the gun's record places it (`front: true`).
  An old line in `04r_hands.js` overwrote every pistol's `rest`, so earlier tries did nothing: when a number changes nothing on screen, look for who else sets it. A magazine in a grip slides straight along it until it's out (`well`, `inWell`); it used to swing through the grip.
- **Trigger finger and left thumb** (Eliot, 2026-12-27): no gun had a finger on the trigger, and thumbs floated below the handguard. A finger needs 2 cm of room at the trigger: `K.grip(b, w, drop, back)` sets grip, guard and trigger lower or further back where the body or magazine is in the way
  (8 guns left too little room, or none), and passes on where the trigger is (`trig`); soldiers' right hands follow (`worldGun().grip`). When a tool reworks something Eliot approved, compare it with the approved version before going live. `tools/grips.py` prints how far the finger is from the trigger: up to ~3 mm is on it (Bastion and Cyclone 6-7). The left thumb must touch the gun's side (`sideOn`) at least 2 cm above its underside (`belly`), pointing forward; the thumb you see is 2 mm thinner than the one the tool works with (`SKIN`), and `__thumbGap` measures the real gap. **Every gun's left thumb has the Ember's shape** (Eliot, 2026-12-28: "super relaxed"): `THUMB` with a few degrees of play (`T_PLAY`), and every left hand the Ember's angle (`EMBER`); the hand slides to fit the gun, it never turns, and no fingertip goes past the muzzle. On short guns (Wasp, P-20, Judge) the elbow moves back with the hand (`g.elbow`): with one fixed elbow the forearm swung out sideways and the hand was twisted to make up for it, which Eliot saw at once. **Reloading, the left elbow stays low at your side** (`ARM_LOW`, seen from your eyes; same day): fixed to the gun it was swung up with every tilt. How the hand takes the magazine is worked out for that low arm too (`reloadElbow`, `magWays`): the old hand turns belonged to the raised elbow and bent the wrist 75-110 degrees sideways, now under 30. Change the arm, and the hand must be refitted. The Judge has rules of its own (`id === 'judge'`, `CUP`, `armLow`): fingers round the far side, and in a reload the hand cups the cell from below; a flat hand against it looked awful to him. Its thumb lies higher (`PLUS`). On both pistols the fingers go round the far side; with the tips closed onto the gun: they once stood out in the air there, and passed the check, which only finds fingers that go in. Look at a hold from the front, below and above too. The P-20 takes its magazine with the palm on its left side, fingers closed together (a cupped hand cranked the wrist). The Judge's energy cell sits 3 cm further back, so the hand could come back too (his wish). The Ember's own left hand is never worked out again (`KEEP`). `tools/grips.py --all --only=l` redoes just the left hands (13 s).
- A pistol's left hand goes straight to the magazine (`near` in `handPath`), half open: the rifles' wide reach made it flick up and past it on the Judge.
- **No lost trigger presses** (Eliot, 2026-12-27: the pistols didn't fire when he clicked): a press only counted while the button was still down when the gun was ready, so quick clicks between shots, in a sprint or within one picture did nothing. On single-shot guns a press is now kept for 0.25 s (`shotWant`, `PRESS_KEEP`; emptied on
  death, swap and pause). The P-20 fires up to 11 a second (was 8.3), the Judge 4.5 (was 3.3); bots keep the old pace (`botGap`).
- Guns with nothing to pull (`canRack`: Longbow, Cyclone, Judge) keep the left hand off the top of the gun in an empty reload; the Longbow works its bolt with the right hand (`workBolt`).
- **Switching guns** (same day; `tickSwap`): the old gun goes down, they change places out of view, the new one comes up, within the new gun's own `swap` time (when it can fire is unchanged). Sights come down at once; still holding aim, they come up again once it's ready. What's drawn belongs to
  `heldGun(p)` (the gun you see), not `p.weapon` (already the new one): scope, zoom, bolt, pump. `onSwitch()` without `true` changes guns at once (spawn, loadout).

## How soldiers move (2026-12-25; Eliot: the walk looked like "effing prancing", crouch and prone needed better)
- It was the recorded jog, which bots play almost all the time (5.2 m/s): hips bouncing 25 cm, knees nearly hip high, feet sliding 25-38 cm a step, leaning back. No free (CC0) rifle set with crouch and prone moves exists; the paid ones do.
- **Feet are placed by rule now** (`STEPS`, `stepsAt`, `stepFoot`, `placeFeet` in `05s_soldier.js`): on the floor a foot moves back exactly as fast as the body goes on, in any direction, so it can't slide (now 1 cm); the hips move 2-7 cm. One row per speed
  (stride, share on the floor, lift, lean ...): change the look there. Used for walking, running, sprinting, strafing, backing up and crouch-walking; the clips `walk`, `jog`, `sprint`, `cwalk` are no longer played, only the standing, crouched, jumping and falling ones.
- **Stance changes** (`wayOf`): crouch 0.25 s (right foot steps back, chest dips, small spring); prone 0.5 s after the Army manual (knees, left hand on the floor, chest, legs back, hand to the gun); up 0.54 s (push up, knee, step). Down and up have their own curves over one time line, so they can be broken off anywhere.
- The hit area still changes at once (`height` in `06_bots.js`), so the head goes first and never trails it more than before. A slower-looking change must keep that, or shots at a visible head miss.
- Legs are turned by where the knee points (`turnLeg`), never by the shortest rotation from the old pose: that spun thighs by 140 degrees. The bend of a knee follows its leg: forwards standing, to the floor once the foot is behind.
- `tests/player/movement.py` (in the suite with `--quick`; without it, film strips `tests/out/move_*.jpg`): sliding, bounce, floor, jumps, broken-off changes, quick strafes, head against hit area. Looks only: `tests/matches/same.py` stayed identical.

- **The fallen lie on the floor** (Eliot, 2026-12-27: in the floor right after dying): the recorded falls know neither armour nor pack, so backs lay 20-30 cm deep and folding forwards dipped 35 cm. `layDown` tips the body about the feet until shoulders and head lie on the floor
  (up and down ramps too) and lifts what is still too low; `HULL` = the outermost points per bone. The pack may press in (`PACK`), or it props them up. Sinking away after 6 s is wanted.

## Graphics: soldiers
- `androidShape` builds with `GunBuilder` (`b.frame` places pieces on a bone); one armour material, colours painted per vertex (`b.tint`), shoulders and forearms in team paint.
- Hit areas (`rayHit`) don't follow the model: after changing size, head or stances, check the head mesh still sits in the head sphere.

## Sound (2026-12-22, rebuilt: Eliot wants unique sci-fi, but realistic, punchy, "like you're really there")
- **Samples** (`tools/sfx_design.py` -> `00_sfx.js`, ~1.8 MB): real recordings, all CC0 (guns: The Free Firearm Sound Library, near and mid microphones; the rest from
  opengameart.org; `--fetch` gets them again into git-ignored `tools/sfx-src/` and refuses anything not CC0) + sub punch + moving metal + an energy layer per gun (`e_*`),
  which gives each gun its character. 3 takes per gun, never the same twice in a row. `balance()` puts the energy where it should be per type of sound: the first try
  had 90% below 120 Hz (mud on headphones, silence on a laptop). Needs numpy, scipy, soundfile in `.venv`. No synth fallbacks any more.
- **Engine** (`03_audio.js`): `MIX` = how loud every sound is in dB (the build measures each sample, `SFX_LOUD`); change levels there, not at the call sites (their `vol` is
  only for situations). `play2D` yours, `playAt` in the world, `gunSound`, `boomSound`, `whizBy`, `impactSound`, `sustain` (loops: barrels, charge).
  Buses own / front (enemies) / back (allies, far) / room / fb (hits, kills, warnings: never muffled). `duck()` makes room for what matters.
- Being there: 3D ear model plus some plain panning (`place`), sound travels at 343 m/s, far shots turn into a dull thump (`FAR_OF`), walls muffle (`occlusion`: half when it
  comes over the top), reverbs blended by rays from where you stand (`senseRoom`, see below) and echoes of your shots off the real walls around you.
- **Reverb per map** (Eliot, 2026-12-22: far too much on his own gun, and it should fit each map): `ROOMS[map]` has `tight` and `wide`: Skydock = open air (slaps, faint dark
  roll, ~1.3 s), Spire = glass offices (short, bright, ~0.7 s), Zenith = steel hull (long, hollow, rings, ~3 s). Your own gun is dry: `OWN_ROOM`, `OWN_SLAP` keep the room well
  under the shot (14-19 dB, then +6 by his choice, `TRIM.ownEcho`). Others: close is dry (~-15 dB), far (50 m) is about half room. Don't bake echoes into the recordings: the map adds them.
- **Every sound is picked (Eliot, 2026-12-22)**: don't change any of them unless he asks. The ones he chose from ideas are in `CHOSEN` (`sfx_design.py`). Builds are seeded per sound, so changing one never
  changes another. To offer new ideas for a sound, put them in `ALTS`: the board then shows a picker (`tools/sfx_alts.js`, generated). Guns he rejected were thin (peak 17-19 dB over loudness); the
  ones he likes are 12-15.
- **Levels**: the sound board's "Check the levels" scenes loop match moments at the game's own volumes with − / + per sound. "Copy my marks" gives the dB changes: add them to `MIX`, or to `TRIM` for
  yours against others' (`own`, `ownEcho`, `guns`, `ownStep`, `step`).
  His levels are in (2026-12-22): own gun +10, its echo +6, beep -12, hurt -10. So under your own fire the beep and "you are hit" are masked, by his choice. The Longbow is +10, not the +20
  he pressed: with your gun already at +10 the limiter turned the rest into 0.6 dB. Past about +10 a gun only gets squashed, not louder.
- **Opening music** (Eliot, 2026-12-22: hated the sound effects there; wants eerie intro music that sets up the match): one 15 s piece, `score` in `sfx_design.py`, cut to the camera shots, a drum on every
  count, the hit on GO; no other sounds. `introMusic(t)` keeps it in step (skip, pause, late load). Changing `INTRO_LEN`, `COUNT_LEN` or the shots means changing the score's times. `tests/sound/opening.py`.
- **Kills** (same day): the open-hand pound he picked, but explosive and smashed into saturation on purpose (`killhit`, `frag`): peaks only ~5 dB over the average, where other sounds have 12+. The kill ducks
  everything hard. A headshot kill is the same hit with a short glass-and-spark ping on top (`fraghead`); he turned down pure rings, struck steel and a pure tone.
- Metal (same day): the hitmarker and headshot are real struck metal (`clank`), and metal torn open (`torn`) goes into both kills before the saturation. EQ after saturation brings thin peaks back: saturate last.
- No sound for assists (Eliot, 2026-12-22). Slide and thruster failed four rounds while built from shaped noise; now real scrapes and steam bursts (`scrape`, `steam`). Jumping has a sound (`jump`, yours only). He wants all three low in the mix, and a little reverb on the thruster (`OWN_BOOST`).
- **Footsteps** (Eliot, 2026-12-22: enemies' carried too far and dominated; he doesn't want to hear his own or his team's): enemies' stop at `STEP_RANGE` 18 m (was 36), fade fast, and no longer duck the
  battle; own and team steps are ~25-30 dB under an enemy's close by.
- **Audio stopping mid-match** (Eliot, 2026-12-22 and again 2026-12-23: gone for minutes, then back). Cause found by measuring: finished sounds stayed plugged into the mixer, so the work per second of sound grew
  from ~70 ms to over 700 ms in a minute (1000 = can't keep up) until the browser happened to clean up. Every sound now unplugs its parts when it ends (`freeAfter`): flat at ~60-150 ms. **Anything new that makes audio nodes
  must go through `freeAfter`** (`tests/sound/audioload.py`). `checkAudio` also watches 4x a second for a stopped, frozen, broken or too slow stream (state "running", but its clock behind the real one) and restarts or
  rebuilds the mixer (`rebuildAudio`), also when the output device changes; the reason goes to the console (`NEON FRONT audio ...`). Anything that keeps audio nodes must survive a new `audio.ctx`. `tests/sound/audiolive.py`.
- **The battle falls silent between matches** (Eliot, 2026-12-28: an orbital was heard over the next map's card): sounds already started run on by themselves, so `hushBattle` fades them and the echoes in `reset`, `toMenu` and `nextMatch`; `audio.mute` keeps new ones out while the next map is built. Bots call no strike once the match is over.
- No clipping: glue compressor -> limiter -> soft clip that can't pass 0.97 -> volume last (so volume doesn't change the mix).
- Your hit tick plays 45 ms after the shot, in the gap between shots; at the same moment your own gun buries it.
- Only your own kills make a sound (`frag` / `fraghead` from `notifyKilled`); other people's kills and deaths are silent. `kill` is the match-end sound. No ambient wind / hum bed.
- **Sound board**: `python3 tools/dev.py`, then http://localhost:8800/sounds (`tools/sounds.*`): every sound, old against new, placed anywhere on the maps, through the game's
  own audio code. Claude can't hear: numbers catch faults, Eliot's ears decide what's cool.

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

## Source map
Folders in `src/`: `game` (core, loop, menu, sound), `maps`, `graphics`, `weapons`, `player` (controls, camera, soldiers), `bots`, `modes`, `assets` (built, don't edit).

| File | What it holds |
|---|---|
| `00_sfx.js` | Embedded sound effects (built, don't edit) and their measured loudness |
| `00_models.js` | Recorded movement, scanned props and textures (built by `tools/models.py`, don't edit) |
| `00z_assets.js` | Unpacks them: `MODEL_MAPS`, `assetGeo` |
| `00m__maps.js`, `00m_<id>.js` | Maps with files of their own: layouts |
| `02u_<id>.js` | Their looks |
| `01_core.js` | Settings, weapons, maps (Skydock, Spire, Zenith; the rest in `00m_*`), collision, pathfinding (`findPath` with cost, jump links) |
| `01t_surfaces.js` | Map surfaces drawn in code: colour, normal and roughness maps, wear, baked corner shading |
| `02_gi.js` | Baked light: `giLit`, `emitLight` |
| `02_post.js` | Corner shading, bloom, filmic curve, colour grade per map |
| `02_marks.js` | Bullet holes and burns, projected onto the picture |
| `02m_models.js` | How walls, towers, crates and ceilings are built; scanned props |
| `02k_shapes.js` | Per map style: roofs, office walls, pods, desks, tanks; team signs, city tower shapes |
| `02_render.js` | Renderer, bloom chain (RenderPass, viewmodel, UnrealBloom, hurt, output), materials, skyline |
| `02p_phone.js` | Phones: draws and prepares only what can be seen; `twinMaterials` (all devices) |
| `02s_space.js` | Zenith's scenery: stars, planet, warships, fighters, shuttles, space elevator, asteroids, solar wings |
| `02v_drone.js`, `02w_sites.js`, `02x_machines.js` | Breach's drone, gates and cores; Demolition's machines and wrecks |
| `03_audio.js` | Mixer, 3D sound, reverb, `MIX` levels, menu music |
| `04_combat.js` | Shared soldier logic: firing, hitboxes (`rayHit`), damage, melee, grenades |
| `04f_grips.js` | How your hands hold each gun (built by `tools/grips.py`, don't edit) |
| `04g_guns.js` | `GunBuilder`, materials, gloves, grenade, VX-9 and ARC-12 models, muzzle flash |
| `04h_arsenal.js` | The guns' models, `gunVM` / `showGun` (first person), `worldGun` (what soldiers carry) |
| `04r_hands.js` | Gauntlets, forearms and grenade in first person, fitted to each gun |
| `05_player.js`, `05c_camera.js`, `05r_reload.js` | Player controls, stances (tap crouch, hold for prone), camera bob, reload animations |
| `05s_soldier.js` | Soldier model, team colours, steps, stance changes, leg and arm posing |
| `05t_touch.js` | Touch controls for phones and tablets |
| `05g_pad.js` | Controller support (Switch Pro), menu navigation, button glyph hints |
| `05h_pro2.js` | Switch 2 Pro Controller by cable: waking it over USB, its button order |
| `05v_charge.js`, `05w_fists.js` | In your hands: planting and defusing; the charged fists |
| `06_bots.js` | Bot body and core: team knowledge (TEAM_INTEL, pings, dangerGrid), map data, `Bot` (spawn, gun, damage, cover, paths, perches, update loop, your movement speeds) |
| `06a_persona.js` | Lobby: ranks, playstyles, abilities, mood |
| `06b_brain.js` | Decisions: plans per life, interrupts, fights, search, moves with triggers, crosshair placement, map sense |
| `06g_modes.js` | `MODES`, `addMode`, every hook a mode can use |
| `06i_domination.js`, `06j_demolition.js`, `06k_breach.js`, `06m2_singularity.js`, `06m3_gungame.js` | One mode each: rules, HUD, bot objectives |
| `06w_menu.js` | Main menu: pages, rail, rotation, lobby, your android, vote |
| `06x_gestures.js` | What your android does while it waits in the menu |
| `06h_hardpoint.js` | Hardpoint mode rules, visuals, bot objective logic |
| `06m_aim.js` | The hand: reaction, flick, tracking, recoil control, trigger |
| `06p_perceive.js` | Noticing, hearing, target choice |
| `06y_spawn.js`, `06z_intro.js` | Spawns, match intro |
| `07_game.js` | Game loop, modes (TDM 75, Hardpoint 250), HUD, scope view, loadout screen, scoreboard, menus, settings, killstreaks |
| `07s_spectate.js` | Spectate (bot testing) mode: watch any bot first or third person |
| `shell.html` | Page layout, HUD, menus, CSS |
| `tools/build.py` | Builds `index.html` from `src/` |
| `tools/dev.py` | Dev server; `--record` saves how you move (`tools/record.js`, never in the live build) |
| `tests/run.py` | Runs the tests a change can have broken |
| `tools/arena.py` | Whole bot matches, headless, several at once (for `brainduel.py` and `moveprofile.py`) |
| `tools/moveprofile.py` | Your movement next to the bots', in numbers |
| `tools/models.py`, `tools/assets/` | Packs the movement, props and scans; the scripts that prepared them |
| `tools/grips.py` | Works out the grip for each gun (`tests/_grip.js`) |
| `tools/sfx_design.py` | Builds the sound effects that go into `00_sfx.js` |
| `tools/sounds.py`, `.js`, `.html` | The sound board (served by `dev.py` at `/sounds`) |

## Phones and touch (2026-12-23): Eliot wants it quiet on screen, and strafe + aim + fire + turn at once with two thumbs
- `05t_touch.js`: one full-screen layer (`#touch`) takes every finger by its id; buttons are drawn but hit-tested by distance (`TC_DEF`, `tcButton`), so nothing steals a touch.
  Left 45% is a floating stick (past its edge, forward = sprint); every right-side button also turns the camera while dragged. AIM also fires once the sights are up (Eliot, 2026-12-23; `touchAimFire`; snipers shoot on release, single-shot guns keep firing at their own rate, the Judge charges, and it never cuts a reload short); with it off, tap stays, hold is momentary. Reload has its own button (the ammo in the middle was hard to hit; Eliot, 2026-12-23), glowing when low; score = scoreboard,
  the star only shows with a killstreak and needs a clean tap. Scoped: left thumb down but still holds your breath.
- Right-thumb buttons sit well in from the corner (Eliot, 2026-12-25), crouch / slide right above Fire, jump up and to the right of it (swapped back 2026-12-26), the killstreak star left of jump (`TC_DEF`).
- It feeds the same virtual keys as keyboard and controller. `TOUCH.on` follows the last device used (`useTouch`); aim assist is shared with the controller (`assistPull`).
- `PHONE` (`01_core.js`) picks the defaults: Medium, view 90, its own pixel limits in `QUALITY`. Settings: `touchSens`, `touchAdsSens`, `touchAutoAds`, `touchSize`, `touchSeen`.
- **Heat** (Eliot, 2026-12-23: his phone got very hot on High and Ultra): phones only offer Medium and Low, and Medium keeps its full look (he asked for a trimmed one to be undone). At most 60 fps in a match
  30 in the menu, 15 paused (`phoneFps`); since 2026-12-25 30 in a match too with Battery saver on (`battery`; Eliot: "30 is good"; at 60 his phone got hot within a minute and swung around or below 30). On to begin with, and never tied to the quality (his wish). In the menu `stageTick` frames your android; `stageLeave` must undo that before a match (`enterPlay`), or the view sits beside the crosshair.
- Loadout on a phone: `showFit` finds the largest size at which the whole turning gun (its real outline, `showPoints`) stays in the space it has; `showLight` gives it studio light and a lighter backdrop (Eliot, 2026-12-23: too dark and small).
- Spectate on phones: "Change view" is at the bottom right (Eliot, 2026-12-23), Loadout (when down) in the middle; `touchDown` has the same two places, change both together.
- Match display at the top on phones, one under the other without touching: score, Hardpoint box (moved down, Eliot 2026-12-23), recon line, announcement.
- Eliot's phone is 951x669 points: too tall for the `max-height:520px` layout, so check that size too (its gun stats wrapped on nearly every line until 2026-12-23).
- Phone layout is at the end of `shell.html`: `body.touch` = match display, `max-height:520px` = sideways, `max-width:560px` = upright; both only with `(hover:none) and (pointer:coarse)`, the same test as `PHONE`, so a small desktop window keeps the desktop layout.
- **Home Screen app** (Eliot, 2026-12-23: lightweight, covers the whole screen): `pwa/` holds the manifest and icons (deployed next to `index.html` by `pages.yml`, served by `dev.py`). No service worker on purpose: the
  game needs the internet for three.js anyway, and a cached page could go stale. The manifest is only linked on phones and tablets. No fullscreen buttons or wording there (`nofs`, `fsnote`); it tells you how to add it to the Home Screen instead.
- **Desktop must stay exactly as it was** (Eliot, 2026-12-23): anything for phones goes behind `PHONE`, `TOUCH.on` or the media test above.
- **Frame rate on a real phone**: the Mac can't measure it. The on-screen readout and its Measure button were removed (Eliot, 2026-12-23); if it's ever needed again: `git show a82ebbd:tools/phoneperf.js`.
  `frame` keeps a timetable (`dueTs`): measuring from the last picture gave 45 fps on a 90 Hz screen and 40 at 80 Hz.
  Measured on his iPhone (2026-12-23, Medium, 951x669 points): 60 fps cold, about 30 within a minute, because the hot phone halves its speed (code 7 -> 17 ms a frame); half the resolution barely helped. So do less work, not fewer pixels.
- **A phone's Low is its own thing** (Eliot, 2026-12-25: made for a smooth 60; `phoneLow`, computers' Low is untouched): 60 unless Battery saver is on (`phone60`), no 4x smoothing but FXAA in the final picture (`SMOOTH` in `02_post.js`),
  no sheen in `giLit` (`lite`), 1.1 MP (was 0.9). Graphics chip 4.7 -> 1.7 ms a picture (M1 Pro, its own timer; reading a pixel back hid the gain at such small loads), processor about the same: that is the next limit. `tests/picture/lowcost.py` splits the cost up. Thin far lines look a little dotted.
  The phone's Medium is shown as "High" there (his wish); in the code it is still `medium`.
- **Dips on Low** (Eliot, 2026-12-25: 40 at times): changing the quality rebuilds every material, which used to happen piece by piece during the match (10-17 ms pictures); `warmUp(true)` now does it at once in the settings. Phones paint the minimap's floor plan once (`hud.plan`, per map).
  An orbital's warning has the screen to itself: announcement and recon line wait, on phones and low windows the Hardpoint box too (his idea). `tests/menus/warntext.py` (in the suite).
- **Orbital warning** (Eliot, 2026-12-25: the frame rate sank as soon as one was called): the strike costs the game nothing (`tests/picture/orbitalcost.py`); the suspect was the page: a full-screen blurred red shadow pulsing over the 3D picture (`#zonevig`). On phones that glow is
  now part of the final picture (`uZone`), and the text has no wide blur or blinking. Never put large blurs or full-screen see-through layers over the game on a phone. Phones also run `warmUp` for the effects (not the map): shaders built mid-match went from 5 to 0.
- The resolution never drops below 80% on phones (`LEAST` in `02_render.js`; computers 55%): at 60 his got "horrible looking" (Eliot, 2026-12-25), though it does cost some speed when hot. At the standard 30 it only drops below 25 a second.
- **Less work for the same picture** (`02p_phone.js`, phones only, pixel-identical to drawing everything): twins for materials shared by single and instanced meshes, copies of detailed props only when in view (~27% fewer triangles on
  Skydock and Zenith), soldiers' shadows redrawn every other frame. `rayWorld` (all devices) is written out without per-block lists: same answers, 3.6x faster.
- iPhones ignore the manifest's `fullscreen` and `orientation`: the Home Screen version is the most a web page can cover there. Android does hide its bars.
- `node tests/menus/touch.mjs` (in the suite, no browser needed) checks the fingers and that buttons never overlap or cover the crosshair. Not tried on a real iPhone when written: feel, frame rate and looks need one.

- **Settings by thumb** (Eliot, 2026-12-25: Battery saver kept coming on by itself): the tap that closed the Graphics list also hit the row under it, and a whole row was a switch. On phones an open list now covers the page (`ddback`), and only the
  box and ~36 px beside it switch a setting. Computers keep the whole row. `tests/menus/taps.py` (in the suite).

## Controls (Eliot, 2026-12-23)
- **Switch 2 Pro Controller** (Eliot's, 2026-12-25; `05h_pro2.js`): macOS 27 and Chrome don't know it, so it stays silent until woken over USB (`PRO2_WAKE`, WebUSB). Settings > Controller > Connect, once per address (localhost and the live
  page each); after that it wakes by itself. Cable only, Chrome or Edge on a computer only; no rumble; GL, GR and C unused. `pro2Pad` puts its buttons and sticks in the standard order. Never send it `0x15` (Bluetooth pairing, in most copied sequences).
  Woken for real on his: 0 reports before, 250 a second after. He played with it: feels good. `tests/menus/pro2.py` (in the suite) uses a pretend one; Chrome's USB list can't be clicked by a script, so `--real` needs a person to pick it.
- The Hardpoint is a tinted floor with a glowing line round it, nothing standing up: its light walls made enemies hard to see (Eliot, 2026-12-26).
- **Mouse cursor** (Eliot, 2026-12-28: it stayed in full screen): only capturing the mouse hid it, and the browser refuses that when a controller starts or resumes the match. `tickCursor` hides it while a controller is in use, in a full-screen match, and in any match after 1.5 s without moving. In `tests/menus/endpad.py`.
- **Menu with a controller** (Eliot, 2026-12-29): + opens (and closes) the settings, never a match, and leaves you where you were with the rail shut (`MENU.from`); left from the furthest-left item of any page goes to the rail (`menuHint`). The controller only moves the highlight while it is in use (`PAD.usingPad`): plugged in and idle it
  used to put it back in every picture, and the rail ignored the mouse. A mouse click on a tab folds the rail up until the mouse leaves it or points at another tab (`MENU.picked`). The lit row's wide half lies on the part that slides out (`.rwide b`). `tests/menus/menus.py --only 9`.
  A real controller reaches headless Chrome too: while he played, his presses drove the tests. `ready` shuts it out; a pretend one needs `PAD.usingPad = true` or a first press.
- Jump while crouched or prone only stands you up; the next press jumps. Out of a slide it still jumps (slide cancels).
- Match end on a controller: the bottom bar is a normal menu (`navItems` with state `play` and `game.over`), left / right and A, X = main menu. The first 0.6 s ignores presses, because A is also crouch. `tests/menus/endpad.py`. The match result hides while the loadout or pause screen is open (it lay over the loadout; Eliot, 2026-12-28).

- **Show FPS** (Eliot, 2026-12-25; all platforms, off by default): `countFps`, just "60 FPS" in the bottom left corner during a match; counts pictures really drawn. `tests/picture/showfps.py` (in the suite).
- Field of view is the angle across, whatever the window's height (`viewAspect`, `vfov`; the first-person gun follows): a lower window only trims top and bottom. Phones keep the old 16:9 rule.
- Desktop match display, top to bottom without touching: score, Hardpoint box, recon line, announcement (same order as on phones). In settings, the last item scrolls the page to its very end (`setNavFocus`), and every menu goes round the ends, held or not (Eliot; `navMove`).
- Spire's intro camera glides along the open south hall (`crane`); it used to start in a hanging lamp and go through a pillar. Look at the frames after moving it.

- **Next match** (Eliot, 2026-12-26): Play again stays on the map; if the countdown runs out, the vote decides (`startVote`, `voteResult` in `06w_menu.js`; a card covers the building). `tests/matches/rotation.py`.
- **The view glides over ledges** (Eliot, 2026-12-27: a jerk when double-jumping up right in front of a platform): `moveBody` puts you up (or down) to 45 cm in one step on maps with height; `e.lift` / `viewLift` let the camera follow in ~0.2 s. Looks only, the body moves as before. `tests/player/ledgeview.py` (`--off` must fail).
- **Undercity's wet ground mirrors what is there** (same day): what you saw in the canal was the map's one captured picture (Foundry's fault again; water now sees it only blurred, `ucWet`), and the real mirror images (`ucMirrorMat`) had never been drawn since the map was made: a mirrored card is turned inside out,
  so it needs `DoubleSide`. The earlier note that the puddles mirrored the real signs was wrong: compare a reflection with what stands above it. Cost 0-0.6 ms on High, up to 0.8 on Ultra, phones nothing measurable.
  Only canal and puddles changed: he disliked it at once when the whole street lost its old shine, so the damp stone stays as it was. Rain rings used to show only by bending that picture: now they bend the mirror images (same waves in `ucFloor` and `ucMirrorMat`) and catch a little light themselves (`ucTilt`). He approved this look.
- **Rings behind walkers in Undercity's canal** (Eliot, 2026-12-27; you and the bots, not on phones): `ucWalk` drops one per step, a bigger one for a landing, none while standing; the nearest 8 are drawn (`UC_WAKE`). Looks only, bots don't notice them. Up to ~0.4 ms on High. The rain rings cost only ~0.2 ms in all: fewer of them saves nothing worth having.
- Dreadnought's window ledges: two tops at one height that only touch flicker along the seam (let one run on 1 cm under the other); `layer` doesn't help inside one merged mesh; the frames shared their sides with the posts; a 4 cm rail over a bright ledge shimmered (taken out).
- **Changing maps hands the old one's memory back** (2026-12-27; matters since maps change by themselves): `worldSteps` disposes every shape of the old map (shared ones are simply sent again); after 24 changes 2,166 shapes were left on the graphics chip, now it stays flat.
  A map's own pictures must be painted once and kept (`astMarks`, `SIGN_TEX`), or disposed. Things in `scene` instead of `mapRoot` (barriers, orbital ring) clean up themselves. Don't dispose materials: their shaders would be built again mid-match. `tests/maps/mapmemory.py` lists what is left behind.
  `slips.py` failed now and then on the Judge: a bot had killed the test player. A test that stands in a live match must keep its player alive.
  A test's fixed names (`window.__xxx`) can clash with a hook's: `__draw` was already `weapons.py`'s, and that test silently stopped with an error.
- **You are drawn into either team and one of its six starting places every match** (same day; `game.reset`). His rule: you really are that team (armour, hands, signs, squad, end of the map keep the team's own colour); only the HUD stays as ever: your side left and cyan, enemy names and diamonds red.
  The bot whose place you get sits out (`r.home`, `r.spare`; his idea), all others keep theirs, and no bot changes team. Never write "team 0" for the player: `player.team`, `viewTeam()`. Spectate is always Vanguard. Tests are pinned to Vanguard, first place (`window.__teamDraw`, set by `ready`). `tests/matches/teamdraw.py` (`--shots`).

## Rules for bot changes
- Difficulty (Recruit, Regular, Veteran, Master, Varied) sets the lobby's average rank; every bot runs the same brain, with a gun that fits its playstyle.
- No action on a random timer: every move needs a situation that triggers it; rank and playstyle set how likely and
  how well. Misses must come from where the crosshair is, not hidden accuracy rolls (Eliot's design rules).
- Bots get no wall-hack information. Any new knowledge source needs a legal reason and must pass `tests/bots/wallhack.sh`.
- Bot AI must play the objective per mode (Hardpoint: hill, anchors, rotations; TDM: kills, callouts).
- After gameplay changes, run the related tests, `tests/bots/botstats.py` and the wall-hack test; `tests/run.py` before shipping.

## Things to remember
- **Flicker, the cause behind most of it** (Eliot, 2026-12-27: "solve this flicker crap for good"; ~300 weak spots on all 8 maps): `layer()` only moved a surface by fixed tiny steps, but up close the graphics chip's rounding is worth 3-30 of them. Every step now also
  moves the surface 0.02 mm per metre of distance towards you (`LAYER`, added to three.js's `project_vertex`). Not with `polygonOffsetFactor`: that grows with the slant and showed dots along panel edges and floor joints.
  A layer must never work against the real order (a dark part a few mm behind a panel but layered in front flickers from far away). Best is a real gap of 1 cm or more, 1.5 cm for things seen from 70 m.
  `tests/maps/zfight.py [maps] [--n=views] [--plant]` (in the suite; `--plant` must fail): walks each map, shakes every surface's depth a little and lists the pairs whose winner changes. Run it on every new or changed map. It can't see thin lines that twinkle (`twinkle.py`).
- A line laid on the floor must be split where the floor's height changes, and circles kept to their own floor (`fdInlay`): Foundry's hung in the air off the gallery.
- **A faint dark T stuck to the screen, on every map** (Eliot, 2026-12-26; his screenshot settled it): the pixel budget gave sizes like 2225.05 x 1393.23, three.js passed the fraction on, and the corner shading was half a pixel out in one column and one row. `resize` now hands on whole pixels.
  A dark rim at the edges came from looking past the picture. `tests/picture/screenlines.py` (in the suite): 90 window sizes; `--plant` must fail. Round test windows (1440x900) hid it: his is 1728 wide, full screen. For a fault you can't find, ask for a screenshot early and boost its contrast.
- **Invisible walls** (Eliot, 2026-12-26: Asteroid's ground crystals stopped shots in the gaps between their tips; 25% of the shots that hit one). Where what you see is much thinner than its block, the theme fills `b.parts` with convex pieces: shots and looks
  test those (`rayParts`), bodies and grenades still the whole block. The look stays untouched. `tests/maps/phantom.py` (in the suite): share of shots stopped by cover where nothing is drawn, every map, at most 6%.
- **Flickering lids on Undercity's stands** (Eliot, 2026-12-26, black to stone in a ring): rim and lid at exactly one height, one `layer` step apart. That's too little: rounding beats it. Leave a real gap of 1 cm, or 3 steps and more. Rims are
  one piece all round now (`slab` in `ucPod`). `coplanar.py` trusted any step and only looked from standing height; it now wants more than one step and also looks from the top of a jump. It then found spots on Tether, Skydock, Dreadnought and Foundry too.
- **Nooks threw people across the map** (Eliot, 2026-12-25; every map, up to 5.6 m, on Asteroid once off the edge): sliding along a cut-off corner pressed the body into the next block, and `moveBody` then took that block's edge in the direction of travel, right through it. On maps with
  height the same slide could push you under a ramp and out of the world. A block may now only push back about as far as the step went; deeper means undo the slide. `tests/maps/nooks.mjs` (in the suite, 9 s, no browser) tries every cell of every map.
- **Review of 2026-12-25** (`tests/player/slips.py`, in the suite, plays each through the real loop): resuming ran 3x too fast for a moment (the pause screen's slow pictures counted as play); a trackpad flick swapped guns 40 times (one swap per scroll now);
  a charging Judge fired on resume; Enter that closed a menu also started a new match (`enterPlay` empties `input.pressed`); an orbital's ring and the soldiers stayed after leaving a match (`toMenu` clears them); smoke, sparks and the hill marker took the floor to be at 0.
- Screens that can't reach 50 fps (iPhone in Low Power Mode, 48 / 50 Hz) lost resolution for nothing. Before a drop, `beatProbe` lets 4 beats pass without drawing: if those are as slow, it's the screen (`perf.hz`). Measured again after every resume. Not tried on a real iPhone.
- A decision with an end time (`windup`) must be ended where it is used, not only where it was made: cover skipped `nadeCheck`, and bots stared at a grenade spot for up to 4.7 s.
- A change that wins can still make the bots worse to play against: count each playstyle's plans before and after, not only wins.
- One wall-hack run failed on hunts onto hidden enemies (Dreadnought HP, 5 hunts); 9 repeats each of the new and old bots gave 0-2. Repeat that match before believing it; the strict counts must be 0 every time.
- `zfight.py` picks its viewpoints partly by chance: a pair (Asteroid's railing stripes) passed twice before it was seen. After a find, repeat with `--n=700`. A page without the whole game (the sound board) can't run with `draw=False` in `run.py`.
- Judge full runs by what they're for (Eliot, 2026-12-29): while things still change, only the tests a change touches; the full run once, at the end.
- A test that crashes prints no FAIL: `holes.py` had an indentation error for several suite runs and only an odd extra line in the output showed it. Look for `Error` and for each test's own ALL PASS line.
- **Flicker and twinkling** (Eliot, 2026-12-23: ramp sides, "twinkly textures" in the showcase shots). `tests/maps/twinkle.py --overlap` finds surfaces in the same place, `tests/maps/twinkle.py --save` pixels that jump back and forth, `tests/maps/holes.py`
  (in the suite) places you can see through. Causes found: near plane too close (0.05 told depths apart to only 4 mm at 60 m; now `setNear`: 0.12 playing, 0.3 intro, 0.4-1 menu); surfaces exactly level (`layer(material, n)` gives a fixed order:
  floor -4, walls 0, trim 3-5, light 7; use it for new materials); side faces wound the wrong way (visible only from inside); light strips thinner than a pixel (`neonMat` keeps repeated ones at 1.5 pixels and dims them);
  the skyline's window edges shook because the wall's direction was worked out from the picture (use the real normal, `flat varying`); bumps too fine to see sparkle (`giLit` makes them rougher). Rough rock that stands back needs to run on into inner corners.
- A check that finds nothing at all is suspect: the overlap check first reported 0 everywhere because its shader didn't compile. Plant a fault first (`--plant`).
- **Walls you could see through, gaps nobody fits through** (Eliot, 2026-12-24). `tests/maps/seethrough.py` (`--narrow` for doorway-like gaps) and `tests/maps/slits.py` (solid openings narrower than a body) find them; look at the pictures, windows count too.
  Asteroid: two walls touching only at a corner had their worn rock drawn back on both sides, like a doorway; `astPlugs` fills those corners with solid rock (collision too, kind `R`). Tether: `eachSide` skips a side next to the same letter, also when that
  neighbour is a low parapet, so tall walls had no end. Undercity: walls beside a ramp began at the ramp's middle height, not its low end. `holes.py` can't see any of these: it leaves walls out.
- **Tracers of the gun on your screen** (same day; `ownTracer`) start at the muzzle again every frame until they fade: fixed in the world they were left up to ~230 pixels beside the gun while strafing. `muzzlePos` also corrects for the gun's own lens (`vmCamera`).
- Moving scenery must not loop by jumping: Tether's cable cars popped up at 46 m (Eliot, 2026-12-24). `tetherCar`: they wait over the clamps, ride out of sight, shrink only where they're a speck, and come back down.
- A slide that locks back must have barrel under it (the Gemini's muzzle seemed to float).
- Raised floor blocks (`02_render.js`) are a thin slab on a body 7 cm back at the edges, so a theme's ledge panels aren't buried in them.
- Controller menus: `tests/menus/padreach.py` proves every button on every menu can be reached. Done in the loadout stood left of the guns, so "down" went round to the top; it now counts as wide as its bar (`navRow`).
- The sound board builds without the looks files: `tools/sounds.py` picks each new map's `room` out of its `02u_` file. It died silently on the new maps, because the game's saved map is shared with it.
- Undercity's signs have no English (Eliot, 2026-12-24: eerier): shop signs, blades and machines are written in the city's own script (`UC_SCRIPT`, 24 letters). New signs there use `glyph` / `word`. The two team signs stay readable, his choice; `ucFree` keeps balconies, air conditioners and hanging signs away from them.
- Undercity's rain is faint on purpose (Eliot, 2026-12-23: he likes it, but not distracting): `UC_DROPS`, and no drops within ~2 m of your eyes.
- The Gemini's body is shallower than the other guns': the shared `grip` hangs its trigger and guard at -10.5, so it has its own housing there. In the loadout the two lie apart so both are seen whole (`lookGun`).
- **Trapped bots** (2026-12-23): in the cut-off corner of a wall or boulder a bot stands in a solid cell, and its route began at whichever open cell came first, sometimes behind the wall: it pushed and hopped for up to a minute, about once
  per 20 matches. `startCell` takes the nearest open cell it can walk to. `tests/maps/traps.py <maps>` searches a whole map for such places in half a minute; run it on every new or changed map.
- Undercity: soldiers get a faint light edge (`LOOKS.undercity.soldier`), else they vanished against dark walls. Measured by drawing a view with and without an enemy: darkest tenth of places 11.7 -> 15.9 (Skydock 16.2).
- A frame cost page that sets `game.state` by hand leaves the first-person hands frozen across the screen: `vmPass.enabled = false`, and look at a picture of what was timed. Widest views with 11 soldiers, no gun, High
  (2026-12-23): Undercity 14.3 ms, Skydock 13.6, Spire 13.3, Dreadnought 12.0, Asteroid 11.6, Tether 10.2, Zenith 9.3.
- Anything done per body per frame must not go through all `BLOCKS`: `blocksNear(x, z)` gives the few that can touch (same order, same answers; cut bot cost by ~40% on every map). `NEAR_BLOCKS` is emptied when blocks change.
- `same.py` compares pictures only fairly because it reseeds the random numbers before the light bake and the sky; without that, adding a gun shifted the random city and every picture "differed".
- Several agents at once: each in its own worktree with its own two map files; the conflicts were only in shared one-liners and tests. `index.html` is rebuilt, never merged.
- "Running" doesn't mean you hear it: an overloaded audio thread reports `running` at 1% speed. Compare `currentTime` with the real clock. Look for what grows over a match, not only at one moment.
- `hurtPass.enabled` does nothing (the damage screen is part of the final shader): to hide it, set `uHurt` and `uHit` to 0.
- A screenshot taken right after resizing the page can be black (the canvas is emptied and redrawn): wait ~250 ms, and read pixels before believing a black frame.
- Playwright `click` on an emulated phone is a mouse and switches the game to mouse mode: use `tap`. Lifting one finger of several needs real `TouchEvent`s, Chrome's emulator can't.
- `spec.py` said the gun was fine in Spectate while its position was NaN and nothing showed: check that a thing is on screen, not that it's switched on.
- `tests/sound/audio.py` hung for 300 s and the suite's grep showed no FAIL: Chrome's offline audio sometimes freezes on a page's first render. The test now warms each page up and replaces a frozen one. Always
  look for "audio: all checks passed", not just for the absence of FAIL.
- A test that repeats fights in one page carries things over: the score limit ends the match (later kills don't count), a 5-kill streak calls an orbital
  the other bot flees for ever, and fixed quirks favour one bot. `duel.py` gave 20-80% for rifle against rifle until all three were reset.
- "Healthy" ended cover at once, so a bot that backed off a fight at full health walked straight back out. A reason to be in cover needs its own end.
- Anything new that gives a bot away (Cyclone whir, Judge hum) must be a sound you can hear too, and the wall-hack test has to be told about it.
- Glows are sized for the normal view: the 5 m death glow turned 71% of the screen white through the Longbow's scope (yours too, not only in Spectate). `zoomK` in
  `02_render.js` shrinks and dims every glow and flash as you zoom. Check scope effects by killing someone, not by shooting a wall.
- In first-person Spectate, a bot's muzzle glow and beam sit right at the camera; through a scope they white out the screen. They're skipped / moved ahead.
- The edge guard is off only for jumps over the void, not for jumps over boxes.
- First-shot win rate needs a big sample: 150 s runs gave 58-67%, 700 s x 6 (722 fights) gave 69% (82% counting victims who
  never fired back). Don't tune on one short run.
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
- First-shot wins (2026-12-21, ~1,900 kills each): one-on-one, both firing, 67% now vs 71% before Zenith; counting third-party damage
  and old exchanges made `sanity.py` read lower and jump 58-67% between runs. It now counts clean one-on-ones only; ~130 fights a
  run still means about +-4%, so don't tune bots on one run.
- The "silent enemy behind" scenario used to be one try and failed about 1 run in 24, on any build: the bot had turned round by itself and seen them. It now does 60
  tries and fails only on noticing someone who was never on screen (a copy with eyes in its back fails it).
- The wall-hack hunt check counts hunts, not samples (one lucky hunt was sampled up to 20+ times and failed the suite), plus a check
  over all six matches. After changing it, prove it still fails a cheating bot (a copy where 25% of hunts go to a true position).
- Wall-hack hunt-to-hidden: a few hunts onto a hidden enemy happen by luck, so it fails only if the count is too high
  to be chance (Poisson, p < 0.001 at max(chance, 0.5%)). The strict checks (unexplained knowledge, targets without
  sight) must always be exactly 0.
- Test servers need a big connection queue (`request_queue_size = 128`): Python's default of 5 drops connections when
  Chrome loads three.js's modules in a burst, a module fails, and the page never starts (looks like a random timeout).
- zsh doesn't split `$var` into words; use `${=var}` or bash when a variable holds several arguments.
- The project is a git repo (since 2026-12-20); commit before big rewrites.

## Marks, sparks, sky and air (2026-12-25; Eliot: "cheap improvements towards AAA", he chose all of them)
- **Marks** (`02_marks.js`): bullet holes that glow and cool, burns from grenades and orbitals. The visible walls stand up to 5 cm off the solid blocks, so marks are thin boxes projected onto the picture's depth, never stickers
  (only Low uses those). Drawn inside the corner-shading pass with `samples = 0`: no extra merge. Fixed pool: 384 holes + 24 burns (phones 64 + 8), oldest replaced. `addMark`, `clearMarks`. A theme whose walls are drawn further back
  sets `markDeep` (Asteroid's rock: 0.36), else shots leave nothing there.
- Sparks are streaks along their speed, explosions have a shock ring, bouncing debris and smoke lit by the fire (`blast`, `clearBlasts`); smoke and glows fade where they meet the floor (`softFoot`).
- Clouds and stars in the dusk sky, drifting dust (`DUST`: Skydock, Spire, Tether, Asteroid; High and Ultra), a faint streak through the brightest lights (`POST.lens`; off through a scope, dim at the crosshair). Phones: no dust, no streak.
- **Colours: cinematic** (Eliot, 2026-12-25, picked from now / subtle / cinematic): more contrast and colour, cool shadows, warm lights (`GRADES`); gentler on the dark maps (Undercity, Asteroid, Dreadnought). Phones get half the contrast
  (`useGrade`; his choice), so dark corners stay readable on a small, dimmed screen. A new map's `GRADES` entry should follow the same values.
- All of it is looks only and uses its own seeded random numbers, so matches stay identical (`tests/matches/same.py`). Cost on High: 0-0.6 ms a frame, up to 1.3 ms while three explosions go off at once.
- Tests: `tests/picture/marks.py` (in the suite), `tests/picture/fxshots.py` and `tests/bots/fightshots.py` (pictures), `tests/picture/grades.py` (colour now / subtle / cinematic side by side, and how well enemies stand out), `tests/maps/edgeflicker.py` (flicker at walking height).

## Still pictures and guns that sped up (Eliot, 2026-12-25)
- **The game clock ran fast after every late picture** (smoothing alone: 1-2% overall, 16-30% in bursts), so the Kodiak "sped up sometimes", like every gun. It now keeps real time (`clockOff` in `frame`): a late picture counts once, in full.
  Only his real 120 Hz screen showed it; headless Chrome's steady 60 Hz looked perfect.
- **Gun sounds in a burst are timed from the shot before** (`gunSound`, `shotGap`), bots' too: gaps for the Kodiak were 122-165 ms, now 153-156. `tests/player/rhythm.py` (in the suite): every gun on an uneven screen.
- **Still pictures** came from: rebuilding every buffer to change the resolution (68 ms; on Ultra even for a gain of 3%), the four undrawn beats of `beatProbe`, and shaders built at the first tracer, smoke puff, grenade or orbital (36 ms each).
  Now the resolution waits until you're down (30 s at most, at once below 36 fps) and climbs only by a tenth; no probe if the beats already show a fast screen (`perf.quick`); `warmUp` prepares hidden things too. **A new effect made during play needs an example in `warmUp`.**
- Building something at start-up that a match used to build itself (the grenade) moves the test's fixed random numbers, because three.js draws one for every new object: `same.py` then "differs" with nothing wrong. Prove it by undoing just that, then `--save`.
- `tests/picture/hitches.py --real` measures this in a window on his own screen (`--events`, `--load`, `--quiet`); it lists new shaders, resizes and probes. Run it alone.

## Performance (audit 2026-12-25; Eliot: cooler and faster without losing any quality)
- The graphics chip is the limit, not the bots: High took ~15 ms a frame (1440x900 at 2x, M1 Pro), the processor ~2.5. Now 17-20% less on every map measured (Skydock 13.6 -> 10.9, Undercity 15.3 -> 12.3,
  Dreadnought 15.1 -> 12.6, Zenith 14.6 -> 11.9), with the same picture (Spire, Tether: at most one brightness step on ~20 pixels).
- **One merge fewer** (~2 ms): three.js merges the 4x-smoothed picture after every `render` into it. The corner shading leaves its merge to the gun pass (`aoPass.gun`), and depth is merged only once, after the world. A new pass that draws into that picture costs ~1 ms by itself.
- **Lamps that are off are skipped** (~1 ms): the `lights_fragment_begin` patch in `02_render.js`. Every point light in the scene is worked out for every pixel, also at intensity 0. After a three.js update, check the patch still applies.
- `twinMaterials` now runs on every device (it leaves out `MAT.glass`, which Dreadnought swaps later).
- **Frame limit** (`fpsCap`: 60 by default, or Unlimited; computers only): without it a fast screen turns every saving into more pictures and the Mac stays as hot. `deskStep` picks a whole number of the screen's beats (144 Hz -> 72), else it stutters.
  15 a second behind the pause screen; the controller is still read on every beat there. `tests/picture/framelimit.py`.
- Not worth it: redrawing only the soldiers' shadows (~0.2 ms).
- **Same-place surfaces** (Eliot saw Dreadnought flicker): `tests/maps/coplanar.py` finds them inside merged meshes too, which `twinkle.py --overlap` can't. Window sills at both ends (pale lip and dark sill at one height, by far the worst), lintels, the fighters' wings.
  A theme's own floor needs `layer(..., -4)` like `MAT.deck`. The ramps on Dreadnought still sparkle a little: a fine-grained texture, not a fault.
- **Undercity's edges** (Eliot, 2026-12-25): neon tubes 1 mm off the planters and ledges, glowing signs 0-2.5 mm off their boards, wall tones sharing a layer. Signs and tubes now have their own layer, tubes never get thinner than a pixel, signs
  fade to dark in their last pixel, ripples finer than a pixel blur the puddle's shine. `coplanar.py` missed all of it: it skipped shader materials, wanted an exact match, and rounding hid some 0.0 mm pairs
  (Dreadnought's ceiling ribs, Asteroid's rails). It now takes 0.5 mm everywhere and 3.5 mm in Undercity (`FINE`).
- A material that looks up its map cell by position gets the neighbour's at the very edge: Undercity's canal rim was painted as water, pixel by pixel. Check the height too.

## Planned next
- **Five new modes and the new menu: finished on branch `modes` (2026-12-29), not live.** Six review rounds, the last one clean. Waiting for Eliot to play; all five go live together, at his word. He played; his first list of fixes is done (2026-12-29). Gun Game's length stays, his word;
  Domination often runs the full 10 min. Phone buttons and the new menu untried on a real phone. 
  Gun Game cost: a frame the same with fists as with a rifle (13 ms on High); bots 15 ms per game second on Skydock (TDM 12-13), 22 on Undercity (TDM 13).
- Foundry: Eliot plays it live. Balance (2026-12-26, 200 matches each): Vanguard won 41% in TDM (likely 34-48), 53% in Hardpoint; the Cradle kills 9% within 3 s of walking in, Paint Shop 23%, Showroom 21%; frame rate on his Mac and phone, glare in the Showroom.
- New maps checked 2026-12-23: 40 full matches, no errors. Open: fights on Dreadnought are rather long range; Gemini 0.66-0.86 K/D (weak beyond 22 m on purpose). Judge both by Eliot's playtest.
- Live since 2026-12-23, at his word: graphics overhaul and reshaped maps, then phone support, the androids and reshaped guns, the loading screen and the loadout changes.
- Live since 2026-12-27, at his word: gun movement after his videos, depth of field while aiming, fitted hands and grips, smooth gun switching, no lost trigger presses, the Gemini's sprint.
- Live since 2026-12-28, at his word (third round): overhand grenade throw, the pin falling by itself, the overheating Ember's left hand, the mouse cursor hidden with a controller and in full screen.
- Live since 2026-12-28, at his word (second round): smooth slide, reload end and grenade cook, no battle sounds carried into the next match or map.
- Live since 2026-12-28, at his word: the Ember's relaxed left hand on every gun, fingers round both pistols, the arm low while reloading, the match result hidden behind the loadout.
- Eliot plays a match with the final sounds and levels: does the grenade beep warn him in time, is his own gun too dominant?
- Live since 2026-12-25, at his word: marks, sparks, sky and dust, cinematic colours, steady gun rhythm, the phone's High / Low, Battery saver, Show FPS, the orbital warning.
- Live since 2026-12-24, at his word: the four new maps, Ember, Gemini, the Cyclone without a sight, and the fixes from his playtest.
- Eliot plays the 14 guns and the bots that carry them, above all the reworked shotguns (is one-shot to ~12 m too much against a person?).
- Eliot plays the new brain at several difficulties; tune from what feels off.
- Bot-vs-bot hit rate ~44% (above online ~20-35%), but bots move more predictably than people; judge from Eliot's
  playtests how lethal they feel against him before adding error (only human sources: reaction, hand noise, flinch).
- Ideas: peeks that use real corner geometry; team pushes timed together; killstreak choice by situation.

# NEON FRONT: bots

How the bots think, see, aim and move. The rules any change must keep are in `CLAUDE.md`.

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
  To redo: `python3 tools/dev.py --record`, he plays, then `.venv/bin/python tools/bots/moveprofile.py --bots 16` (him next to the bots by rank; ~2 min). Recordings stay in git-ignored `recordings/`.

## Moving, looking, peeking, grenades (all maps; worked out while building Zenith, 2026-12-21)
- **Boxes and double jumps** (all maps; Eliot, 2026-12-21: more double jumps, and over boxes): `JUMP_LINKS` with `box` cross
  a single box (`boxMove`: 'c' jump, 'm' double jump; not toward a ledge). Double jumps also for travel on long quiet
  runs (`dbl:travel`), dodging when hit or aimed at in the air (`dbl:air-dodge`), peeking over a tall box (`dbl:peek`) and
  perches. The perch plan used to lose to `power` every time (0 climbs on any map); check `dbl:perch` stays above 0.
- **Slide cancels** (Eliot, 2026-12-21; high ranks only, from `tech` 0.45 up): a jump 0.2-0.4 s into a slide keeps the slide's
  ~11 m/s, chained along long stretches (`hop:slide-cancel`) or into a fight (`hop:slide-cancel-fight`). Same rule as your slide jump.
- **Which way you face when you come back** (`spawnFacing`, everybody; Eliot, 2027-01-01): all round, by how much of the middle of the picture is open, nearest to the enemy. Before it was the longest thin line within 60 degrees: up to 4.5% faced a wall, now none.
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
- Bot-vs-bot hit rate ~44% (online ~20-35%), but bots move more predictably than people: judge from Eliot's playtests before adding error, and only from human sources (reaction, hand noise, flinch).

# NEON FRONT

A Call of Duty–style arena shooter that runs in the browser (year-3000 setting, 6v6 vs bots): 9 maps, 7 modes, 14 guns.
Three.js 0.180 from cdn.jsdelivr through an import map. The whole game ships as one self-contained `index.html`.

Owner: Eliot. He wants Claude to do the building; explain results plainly.

**Keep these notes up to date.** This file is loaded in every session, so it stays short: what always matters. Details, numbers and lessons go into the topic's file in `docs/`.

## Read before you change something
| Before touching | Read |
|---|---|
| Bots | `docs/bots.md` |
| Modes, rotation, vote, main menu | `docs/modes.md` |
| Guns, hands, reloads | `docs/weapons.md` |
| A map, or a new one | `docs/maps.md` |
| Light, materials, models, soldiers, effects, frame rate | `docs/graphics.md` |
| Sound | `docs/sound.md` |
| Phone, controller, keyboard, menus in use, camera | `docs/controls.md` |
| Tests | `docs/tests.md`, `tests/README.md` |
| Anything that flickers, sticks, vanishes, or a test that behaves oddly | `docs/lessons.md` (search it first) |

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
- `#map=spire&mode=hp` (maps: skydock, spire, zenith, asteroid, dreadnought, tether, undercity, foundry, eden) in the URL picks the map and mode. `&roam` added: Deploy walks round it alone, like "Roam alone" on the Spectate page (`game.roam`). three.js comes from the CDN, so the game needs internet.
- No machine learning any more (removed 2026-12-21 at Eliot's request: he didn't want to train bots, and had the
  backup patch and recordings deleted). The old neural Trained tier survives only in git history (`d269a88`).
  Tried again 2026-12-24 (Eliot agreed), only for "fight on or back off": a small model trained on 175,000 random tries won 48-49% against the rules, so it was removed too
  (code in `a4b0cea`). Blunt habits (always stay, always take cover ...) moved wins just as little: that choice isn't what decides matches. Never use ML for aim (Eliot: the worst part of the first version).

## What Eliot has decided (don't change without asking him)
- **Colours**: dark purple / cyan / pink stay. Realism comes from light and materials. A sunny beige version was rejected.
- **Own androids and guns**, built in code; no downloaded models. New guns look like the old ones. Assets and sounds: CC0 only, no logins; map backgrounds also from his own Splice (never commit those originals).
- **Every sound was picked by him.** Offer new ideas on the sound board, never swap one.
- **Mode rules** were approved one by one: `docs/modes.md`. New modes follow Call of Duty.
- **Nothing that glows stands up in the way**: hills, flags and gates stay low or flat, and never hide an enemy.
- **Desktop stays as it is** when something is done for phones (`PHONE`, `TOUCH.on` or the media test). On phones, speed comes before looks.
- **High stays under 16.7 ms a picture** on his M1 Pro.
- For a movement, find footage and measure it; made-up ones were "awful".
- **Live only at his word.** While things change, run only the tests a change touches; the full run once, before going live.

## Rules the code relies on
- `clan` is friend or foe, `team` only armour and colours (equal except in Gun Game). Never "team 0" for the player: `player.team`, `viewTeam()`. Colours are always from the viewer's side.
- The game asks `rules()`, never which mode it is. TDM and Hardpoint must stay identical unless he agrees: `tests/matches/same.py`, run alone.
- Random things outside a match go through `luck` / `dice` / `aside`; `Math.random` belongs to matches.
- Heights: never as if the floor were 0 (`MAP.floorAt`, `atFloor`). Per body and picture use `blocksNear`, not all `BLOCKS`.
- New lit material: `giLit`. New effect: an example in `warmUp`. New level of a surface: `layer`, or better a gap of 1 cm. Anything that adds light: check it on the white Foundry.
- New audio nodes: `freeAfter`. A map's own shapes and pictures are disposed or kept once, or memory grows with every map change.
- A soldier gets a new body at every respawn: hook things on again. New per-life bot state is cleared in `spawn`.
- `04f_grips.js`, `00_*.js` and `index.html` are built, never edited.
- Test hooks are often one long line: no `//` comment inside, `/* */` instead. A check that finds nothing at all is suspect: plant a fault first.

## Rules for bot changes
- Difficulty (Recruit, Regular, Veteran, Master, Varied) sets the lobby's average rank; every bot runs the same brain, with a gun that fits its playstyle.
- No action on a random timer: every move needs a situation that triggers it; rank and playstyle set how likely and
  how well. Misses must come from where the crosshair is, not hidden accuracy rolls (Eliot's design rules).
- Bots get no wall-hack information. Any new knowledge source needs a legal reason and must pass `tests/bots/wallhack.sh`.
- Bot AI must play the objective per mode (Hardpoint: hill, anchors, rotations; TDM: kills, callouts).
- After gameplay changes, run the related tests, `tests/bots/botstats.py` and the wall-hack test; `tests/run.py` before shipping.

## Source map
Folders in `src/`: `game` (core, loop, menu, sound), `maps`, `graphics`, `weapons`, `player` (controls, camera, soldiers), `bots`, `modes`, `assets` (built, don't edit).

| File | What it holds |
|---|---|
| `00_sfx.js` | Embedded sound effects (built, don't edit) and their measured loudness |
| `00_models.js` | Recorded movement, scanned props and textures (built by `tools/models/models.py`, don't edit) |
| `00z_assets.js` | Unpacks them: `MODEL_MAPS`, `assetGeo` |
| `00m__maps.js`, `00m_<id>.js` | Maps with files of their own: layouts |
| `02u_<id>.js` | Their looks |
| `00m_bay.js`, `02u_staging.js` | The staging area behind the menu: built like a map, but not one; made of Foundry's parts |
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
| `03b_ambience.js`, `00_amb.js` | The maps' quiet background sounds and how they fade (built by `tools/sound/ambience.py`) |
| `04_combat.js` | Shared soldier logic: firing, hitboxes (`rayHit`), damage, melee, grenades |
| `04f_grips.js` | How your hands hold each gun (built by `tools/poses/grips.py`, don't edit) |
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
| `06h_hardpoint.js` | Hardpoint rules, visuals, bot objective logic |
| `06m_aim.js` | The hand: reaction, flick, tracking, recoil control, trigger |
| `06p_perceive.js` | Noticing, hearing, target choice |
| `06y_spawn.js`, `06z_intro.js` | Spawns, match intro |
| `07_game.js` | Game loop, modes (TDM 75, Hardpoint 250), HUD, scope view, loadout screen, scoreboard, menus, settings, killstreaks |
| `07s_spectate.js` | Spectate (bot testing) mode: watch any bot first or third person |
| `shell.html` | Page layout, HUD, menus, CSS |
| `tools/` | `build.py` and `dev.py` for every day; `sound`, `models`, `poses`, `bots` for making things (`tools/README.md`) |
| `tools/build.py` | Builds `index.html` from `src/` |
| `tools/dev.py` | Dev server; `--record` saves how you move (`tools/bots/record.js`, never in the live build) |
| `tests/run.py` | Runs the tests a change can have broken |
| `tools/bots/arena.py` | Whole bot matches, headless, several at once (for `brainduel.py` and `moveprofile.py`) |
| `tools/bots/moveprofile.py` | Your movement next to the bots', in numbers |
| `tools/maps/pictures.py` | Takes the maps' loading pictures (`img/`) |
| `tools/models/` | `models.py` packs the movement, props and scans; the rest prepared them |
| `tools/poses/grips.py`, `gestures.py` | Work out the grip for each gun (`tests/_grip.js`) and your android's moves in the menu |
| `tools/sound/sfx_design.py` | Builds the sound effects that go into `00_sfx.js` |
| `tools/sound/sounds.py`, `.js`, `.html` | The sound board (served by `dev.py` at `/sounds`) |

## State (2027-01-01)
- Everything on `main` is live; last (2027-01-01): the 16 open points of his note "NeonFront Backlog" (spawn flips, Sentient's map, wave, menu and HUD fixes), his staging area behind the menu with a Call of Duty loading screen (`img/`, published next to `index.html`), and a random first match from the ticked maps and modes at the bare address. He played it and is happy.
- Before that (2026-12-31): ninth map Eden, Roam, background sounds on all maps (`amb/`, published next to `index.html`), sliders for music, combat and map sounds, the alien planet; Eden's real leaves, grass and full tree crowns on phones' High (Eliot tried them on his phone in a preview and liked them). What went live when: `git log main`.
- Known, left for now (Eliot, 2026-12-31): on Foundry a bot in the cut-off corner under the ledge at (-28, 9) plans its way from the floor above it (`startCell` ignores heights) and walks into the ledge: usually up to 20 s, once in 91 matches ~6 min.
- Untried on a real phone: the new modes' buttons and the menu.
- Left as they are, his word (2026-12-29): Domination's limit and flag sizes, Demolition's ~60% for the attackers, Breach's lean on Zenith, camping.
- Open for his playtests: shotguns (one shot to ~12 m), Gemini beyond 22 m, long views on Dreadnought, Foundry's balance (Vanguard 41% in TDM, 53% in Hardpoint) and glare in the Showroom, whether the grenade beep warns in time under his own gun.
- Ideas: team pushes timed together; killstreak choice by situation.

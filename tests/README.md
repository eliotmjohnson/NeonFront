# Tests

`.venv/bin/python tests/run.py` runs everything a change can have broken (`--all`: everything, `--list`: what would run). One test: `tests/run.py weapons`. Setup and how to write a new one: `docs/tests.md`.
Tests marked **m** are measurements or pictures: start them yourself (`.venv/bin/python tests/<folder>/<name>.py`), they aren't part of the run. Pictures and logs go to `tests/out/`.

## Shared
| File | |
|---|---|
| `run.py`, `suite.sh`, `expect.py` | The runner; the same by another name; what the tests that only print numbers must print |
| `_harness.py`, `_maps.py`, `_paths.py`, `_grip.js` | Test page, server and Chrome; the list of maps; lets tests in different folders use each other; hands and guns as solids |

## Game modes and matches: `matches/`
| Test | Checks |
|---|---|
| `modes`, `modemaps`, `modesim` | The newer modes: their rules by the numbers, whether they fit every map, whole bot matches |
| `dronemove`, `plant` | Breach's drone moves smoothly; planting and defusing from your own eyes |
| `rotation`, `teamdraw` | Rotation, vote and lobby; you play for either team from any starting place |
| `matchrun`, `matchrun_spire`, `hardpointsim` | A match from the intro on, on Skydock and Spire; Hardpoint with bots only |
| `respawns`, `explosions`, `matchend` | Where people come back; grenade and orbital damage; what you can still do after the end |
| `same` **m** | Nothing changed that shouldn't have: identical matches and pictures (run it alone) |
| `soak` **m** | Full matches at every difficulty, map and mode |

## Bots: `bots/`
| Test | Checks |
|---|---|
| `wallhack.sh` (`wallhack_run`, `intel`) | Bots never know what they can't know |
| `difficulty`, `teamspread`, `botorbital` | Levels differ; teammates keep apart; a bot's orbital is announced |
| `botstats`, `ranks`, `duel`, `brainduel`, `sides` **m** | How they play; does rank win; gun against gun; new brain against old; is a map fair |
| `aimshape`, `shots`, `awareness`, `jitter`, `sanity`, `styleprobe`, `vsplayer` **m** | Aim, hits, minimap sense, looks, lobby behaviour, one playstyle, how lethal they are to you |
| `clips`, `fightshots`, `matchshots` **m** | Short films and stills of bots |

## You: movement, guns, hands: `player/`
| Test | Checks |
|---|---|
| `weapons`, `firerate`, `rhythm`, `shotsound` | Every gun against its card; its rate; its beat on uneven screens |
| `reloadhold`, `grenadecook`, `grips`, `transitions` | Trigger and reload; cooking a grenade; hands on every gun; poses flow into each other |
| `stance`, `movement`, `soldiers` | Crouch and prone; how soldiers move; how they stand and fall |
| `camerabob`, `ledgeview`, `proneshot`, `slips` | Camera motion; the view glides over ledges; the gun when prone; small slips from the 2026-12-25 review |
| `gunshots` **m** | Pictures of every gun |

## Maps: `maps/`
| Test | Checks |
|---|---|
| `maps` (`provemap.js`), `zenith`, `switch`, `mapmemory` | Layout, physics and bots on every map; Zenith's jumps; changing maps; memory handed back |
| `nooks.mjs`, `traps` **m**, `slits` **m** | Nobody is thrown about, gets stuck, or finds gaps too narrow to pass |
| `caps`, `phantom`, `shapes`, `mapmodels` | You stand on, hit and collide with what you see |
| `holes`, `backs`, `slivers`, `seethrough` **m** | Nothing to see through |
| `coplanar`, `zfight`, `twinkle` **m**, `edgeflicker` **m** | Nothing flickers |
| `phoneleaves` | Eden's leaves on a phone: real ones on High, none made on Low |

## Picture and speed: `picture/`
| Test | Checks |
|---|---|
| `shaders`, `marks`, `screenlines` | Every shader builds; bullet holes; no lines stuck to the screen |
| `framelimit`, `showfps` | The frame limit and the FPS display |
| `cost`, `modecost`, `lowcost`, `orbitalcost`, `gfx`, `hitches` **m** | What a frame costs, also in the new modes and on a phone's Low; still pictures |
| `grades`, `fxshots` **m** | Colours and effects, to look at |

## Menus, controls, display: `menus/`
| Test | Checks |
|---|---|
| `menus`, `dropdown`, `menushots`, `tourrate` | Every way through the menus; lists; the menu's camera |
| `padmenu`, `padreach`, `padhints`, `padsettings`, `padlist`, `endpad`, `pro2` | Controller: menus, every button reachable, hints, settings, match end, Switch 2 Pro |
| `touch.mjs`, `taps` | Fingers on a phone; taps in the settings |
| `minimap`, `nametags`, `lowhealth`, `dangerzone`, `warntext` | What the display shows |
| `introshots`, `introshots_spire`, `spec` | Intro; Spectate |
| `record` **m** | The movement recorder |

## Sound: `sound/`
| Test | Checks |
|---|---|
| `ambience` | The maps' background sounds: even fades everywhere, no tick where a loop joins, full top end and width, the right side and reverb for those that come from a place |
| `hudmenu` | Texts under the crosshair never overlap; Select is full screen; menu sounds in the settings; the real start: staging area, loading screen, match and back; a watched bot's bolt and pump; nobody comes back facing a wall |
| `sliders` | Music, combat and map sounds each on their own slider; only music in settings and pause |
| `audio`, `audioload`, `audiolive` | How it sounds in numbers; it never gets too heavy; it comes back after a fault |
| `music`, `opening` | Menu music; the opening music keeps step |
| `soundboard` | The sound board still plays every sound |

# NEON FRONT: sound

Samples, mixer, reverb, levels, music.

## Sound (2026-12-22, rebuilt: Eliot wants unique sci-fi, but realistic, punchy, "like you're really there")
- **Samples** (`tools/sound/sfx_design.py` -> `00_sfx.js`, ~1.8 MB): real recordings, all CC0 (guns: The Free Firearm Sound Library, near and mid microphones; the rest from
  opengameart.org; `--fetch` gets them again into git-ignored `tools/sound/sfx-src/` and refuses anything not CC0) + sub punch + moving metal + an energy layer per gun (`e_*`),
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
  changes another. To offer new ideas for a sound, put them in `ALTS`: the board then shows a picker (`tools/sound/sfx_alts.js`, generated). Guns he rejected were thin (peak 17-19 dB over loudness); the
  ones he likes are 12-15.
- **Levels**: the sound board's "Check the levels" scenes loop match moments at the game's own volumes with − / + per sound. "Copy my marks" gives the dB changes: add them to `MIX`, or to `TRIM` for
  yours against others' (`own`, `ownEcho`, `guns`, `ownStep`, `step`).
  His levels are in (2026-12-22): own gun +10, its echo +6, beep -12, hurt -10. So under your own fire the beep and "you are hit" are masked, by his choice. The Longbow is +10, not the +20
  he pressed: with your gun already at +10 the limiter turned the rest into 0.6 dB. Past about +10 a gun only gets squashed, not louder.
- **Menu music** ends as a map's loading screen comes up (`goMap`; Eliot, 2027-01-01) and starts again in the menu.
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
- Only your own kills make a sound (`frag` / `fraghead` from `notifyKilled`); other people's kills and deaths are silent. `kill` is the match-end sound.
- **Sound board**: `python3 tools/dev.py`, then http://localhost:8800/sounds (`tools/sound/sounds.*`): every sound, old against new, placed anywhere on the maps, through the game's
  own audio code. Claude can't hear: numbers catch faults, Eliot's ears decide what's cool.

## Map backgrounds (Eliot, 2026-12-30: very quiet, very real, nothing cheesy)
- `03b_ambience.js` plays them, `tools/sound/ambience.py` builds the loops into `amb/`. Sounds per map and where they are heard: `AMB_MAPS`. All picked by Eliot. `AMB.level` is the level at 50% on the slider: what was 40% when he walked the maps (his pick, 2026-12-30).
- **Fades**: no line starts one. `ambSpread` works out for points 1 m apart how much of each space reaches them over open floor (walls block it); all loops of a map run all the time and only the balance follows you, square roots so that the total stays level. A doorway is half and half.
- **Where a sound comes from** (Eliot): `ambSide`: outside a space it is heard from the side its doorway is on, inside it is all round, in full stereo. Only left/right and level change, **never cut frequencies or squeeze the MP3s** (`QUALITY` .2): at .95 all above 8 kHz was gone, Zenith and Asteroid were mono, and he heard it at once ("sound like crap"). Loops in `amb-src/loops/` are the ones from his listening page; reactor, Habitats and cavern were mono there and are remade in stereo from the same recordings (the reactor's recording is nearly mono: its right side above 200 Hz runs one pulse later, `made-with/corewide.py`). That made the page 23 MB, so each map's sounds are now in `amb/<map>.bin`, fetched when a match on that map starts (0.7-1.8 MB, Foundry 2.6); `00_amb.js` only lists them. They must be deployed too (`pages.yml` copies `amb`). Opened as a file, without a server, the game has no background sounds.
- **Reverb** (Eliot): sounds that come from a place (`room` in `AMB_MAPS`: reactor, Habitats, cavern, Cradle) also go to the map's reverb: far off about as loud as the sound itself, near its doorway 6 dB under it, inside none. What is all round you stays dry.
- Foundry: rooms, Cradle, Test Yard. Zenith: only the Reactor Core and the two Habitats; Asteroid: only the Crystal Cavern (they are in space). The rest: one sound everywhere.
- MP3 loops ticked at the join: `ambJoin` blends the last 4096 samples into the ones before the start. `tests/sound/ambience.py` checks the fades at every spot, the joins, and a recorded sprint through Foundry.
- Sources (git-ignored, `tools/sound/amb-src/`): Splice (his account; allowed inside a game, never as files: don't commit the originals) and public domain recordings from radio aporee on archive.org: `aporee_26500_30591` (Skydock, under Asteroid's drips), `aporee_15528_18080` (Spire), `aporee_13826_16134` (under Tether), `aporee_15294_17829` (under Dreadnought).
- **Sliders** (Eliot, 2026-12-30; none for everything together, an old setting of it is carried over): Music (menu, opening score: `audio.songs`), Combat sounds (`audio.combat`, `combatFb`), Map sounds (`settings.ambience`). **Settings and pause menu**: only the menu's music goes on, all else is silent (`audio.quiet`, his wish), except the menus' own little sounds (`audio.ui`; Eliot, 2027-01-01).
- Spire is 3 dB down (`trim`), Eden a little muffled in the maple and under the wood (`under`, `AMB.under`): both his wish. At 100% the mix is as it was.

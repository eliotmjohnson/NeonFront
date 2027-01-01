# NEON FRONT: lessons

Faults that were hard to find, and what caused them. Search here first when something flickers, sticks, vanishes or a test behaves oddly.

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
- **A log whose glow is cut exactly in half** (Eliot, 2026-12-30, Eden): colour or timing taken from `floor(position / 6)` changes along a hidden grid line, and whatever lies across it is split. Take it from where the object stands (`instanceMatrix`), or from soft noise on one large shape.
- **Pale rings round walls that light up when you jump** (Eliot, 2026-12-30, seen on Eden, also on Tether's containers): only on Ultra. The floor mirror (`CornerShadePass.light`) knew a floor by its height alone, and on maps with levels that is every 1.25 m, so a wall got a 6 cm ring at each step below your eyes. Now the surface must also run level. Look at Ultra too: High never showed it.
- **Path reflections between the grass** (Eliot, 2026-12-30, Eden, only on Ultra): the same mirror took the soil for floor, as it lies as high as the paths. Eden now has no floor mirror (`LOOKS.eden.mirror: false`) and rougher slabs: worn stone doesn't mirror (his word). To see where the mirror works on a map: `POST.reflect = 12`.
- **Eden's meadow and trees twinkled** (2026-12-30, `edgeflicker.py`: 6,734 dots per view, Undercity 1,884). Four causes, all in `02u_eden.js`: grass blades thinner than a pixel (never thinner than two now, and fewer of them further off, so it looks just as full);
  leaf cut-outs with hard edges (`alphaToCoverage`, not on phones) and hard `step()`s on a picture's value, which jump as soon as the picture is shrunk (`smoothstep`, and calmer with distance); thin glowing tubes (`edGlowMat` with a radius);
  and dotted lines across the paths: through the cracks between floor slabs of different lengths you see the dark *side* of the next slab, so its top 1.5 cm is painted as ground. A strip beneath the crack changed nothing.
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
- The sound board builds without the looks files: `tools/sound/sounds.py` picks each new map's `room` out of its `02u_` file. It died silently on the new maps, because the game's saved map is shared with it.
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
- Whatever hangs over open floor (`over: true` on a block) must stop your head (`OVERHEAD` in `headRoom`): roofs did, the beams over the doorways of Eden's maple didn't. A boost jump put your head into the beam and the push out of it went sideways, into the trunk (683 of 3,000 test bodies, 2026-12-30). `maps.py` had shown it all along as one spot in "nobody ends up inside anything".
- Pages made with `page_html` have no picture loop: what is set once a picture (`updateAudio`, hover, the controller) stands still until the test calls it. Looked like a fault in the game (2027-01-01).
- **The Mac's cursor jumped while tests ran** (Eliot, 2027-01-01): an invisible Chrome that captures the mouse still moves the real cursor when it lets go. Test pages only pretend to capture it (`NO_GRAB` in `tests/_harness.py`); a page of your own that plays the game needs the same.

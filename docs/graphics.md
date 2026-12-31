# NEON FRONT: graphics

Light, surfaces, models, soldiers, effects, frame rate.

## Graphics overhaul (2026-12-22/23): real light, scanned surfaces, reshaped maps, our own soldiers and guns
Eliot: "3D models, movements, animations are making the game look bad"; he wants photorealism, but **the dark purple / cyan / pink colours stay** (a sunny beige
version was rejected). Free assets only, no logins. All assets are CC0, packed into `src/assets/00_models.js` by `tools/models/models.py`; how they were prepared: `tools/models/README.md`.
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

## Graphics: surfaces (2026-12-21, the "cheap step" towards a PS5 look; all in code, no downloads)
- `makeSurface` paints colour, height (-> normal map) and roughness together with a fixed seed, for deck/wall/tower/plat/cover.
  Roughness maps multiply `material.roughness` (map average ~0.57), so material values look high on purpose.
- `worn()` adds world-position stains (no visible repeats) and corner shading to a material. The corner shading is baked from
  the map grid in `bakeCorners` on each map build; walls darken near the floor. No per-frame AO pass.
- Reflections: `ENVS` (city / office / space), one small baked scene per map kind. They're also the main fill light on
  metal: too dark an environment turns everything black, a saturated one tints every wall.
- Cost: +0.5-0.9 ms per frame on High, ~+0.15 s start, +13 KB.

## Graphics: soldiers
- `androidShape` builds with `GunBuilder` (`b.frame` places pieces on a bone); one armour material, colours painted per vertex (`b.tint`), shoulders and forearms in team paint.
- Hit areas (`rayHit`) don't follow the model: after changing size, head or stances, check the head mesh still sits in the head sphere.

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
- **A surface whose shader has `discard` is drawn last** (`renderOrder`): the chip can't skip its hidden parts otherwise. Eden's ground, 0.75 ms, same picture (2026-12-30).
- **Time with his game tab closed, or old and new in turns**: his open game takes 60-80% of the graphics chip and everything reads up to twice as slow.
- Not worth it: redrawing only the soldiers' shadows (~0.2 ms).
- **Same-place surfaces** (Eliot saw Dreadnought flicker): `tests/maps/coplanar.py` finds them inside merged meshes too, which `twinkle.py --overlap` can't. Window sills at both ends (pale lip and dark sill at one height, by far the worst), lintels, the fighters' wings.
  A theme's own floor needs `layer(..., -4)` like `MAT.deck`. The ramps on Dreadnought still sparkle a little: a fine-grained texture, not a fault.
- **Undercity's edges** (Eliot, 2026-12-25): neon tubes 1 mm off the planters and ledges, glowing signs 0-2.5 mm off their boards, wall tones sharing a layer. Signs and tubes now have their own layer, tubes never get thinner than a pixel, signs
  fade to dark in their last pixel, ripples finer than a pixel blur the puddle's shine. `coplanar.py` missed all of it: it skipped shader materials, wanted an exact match, and rounding hid some 0.0 mm pairs
  (Dreadnought's ceiling ribs, Asteroid's rails). It now takes 0.5 mm everywhere and 3.5 mm in Undercity (`FINE`).
- A material that looks up its map cell by position gets the neighbour's at the very edge: Undercity's canal rim was painted as water, pixel by pixel. Check the height too.

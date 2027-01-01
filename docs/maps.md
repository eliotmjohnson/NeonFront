# NEON FRONT: maps

The nine maps, and how to add one.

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

- Its loading picture: an angle in `CAMS` (`tools/maps/pictures.py`), best part and best light; show Eliot first.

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
- Zenith's layout is symmetric by rotation: when editing rows 18/19 set both sides, or one half overwrites the other (the
  side bridges once ended up one lane wide with a crate on it, and no bot could use them).
- **Edge guard** (`floorStep` in `locomotion`, all maps): without a planned jump a bot never steps where there's no floor.
- Missing a ledge you hit the side of the hull (`sunk` in `moveBody`), and falling players don't count on a hill.
- No windows on Zenith (Eliot disliked them, 2026-12-21; now solid walls). Glass (`W`) inside a map is a full solid block, as thick as its collision; on the border it's a thin pane.
- The planet is tilted (`PLANET_TILT`) so its edge rises above eye level in the east; painted once into textures.
- **Eden is mirrored north to south, not turned** (`lopsided`): a fair spot is on row 18, or as far for one team as its partner is for the other. Its Domination, Demolition and Breach places were found by trying every spot against `modemaps.py` (2026-12-30; the first ones, set by eye, had site B on the attackers' side). Breach runs from core to core through the maple.
- Eden's balance (2026-12-30, share won by Vanguard): TDM 46% of 80, Hardpoint 51% of 240, Domination 20-19, Demolition 22-18 (attackers 49% of rounds), Breach 62-90 (41%): left so, the halves are mirrored and it is milder than Zenith's Breach. Frame rate (High, M1 Pro): a match holds 60, nine heavy views 15.4 ms on average, the worst 17.3.
- A gap between two trees under a ledge was a trap (Eden's terrace ends, 2026-12-31): you fall in and only a jump gets you out. A tall rock fills it (`wedge`); a low one got them wedged between the trunks. `soak.py` showed it as hundreds of "stuck" in one match; run it for every new map.
- **Eden's leaves are real shapes** (Eliot, 2026-12-30: no more "blocky junk"; before, a crown was 200 flat pictures of one colour each). `edLeaves` hangs ~7,000 leaves in a tree, `edLeafShow` draws them: all of them within 8 m, further off a share (`ED_KEEP`), each a little larger, so the crown stays as full.
  Three shapes (14, 10, 6 triangles). What is near is drawn in parts (`cell`), or one leaf beside you makes a whole hedge use the finest shape. No cut-outs. Low keeps the flat pictures (`edCards`). Loose leaves on the ground go to 25 m. They share the crowns' material but lie still (`sway`): moving with the wind they slid about 5 cm over the soil (Eliot, 2026-12-30).
  Paid for by the grass: `edBlades` no longer sends the blades that the shader shrinks to nothing far off (up to 90,000 triangles less, same picture). Heaviest view found: 1.5 million triangles (flat pictures: ~1 million).
  Far leaves twinkled at first: they turn a little towards you (no slivers), their light follows the crown and the dark between them is lighter (`vFar`).
- **Phones' High has real leaves too, slimmer** (Eliot's idea, 2026-12-31; `ED_REAL`): 30% of the leaves, each larger, plainer shapes from 2 / 6 / 18 m (computers 4 / 11 / 30), none loose on the ground. The rest is never made: 1.8 MB. Phones' Low is as before and makes none until High is picked (`edLeafMake`).
  Triangles in four views: 314-579k with flat pictures, 563-783k at 30%, 647-862k at 40% (hardly fuller); at 22% you see through the crowns. Far crowns and the maple were see-through at 30% too (seen only when looking up): the shader's step for growing leaves in was fixed (0.12), wider than the whole share drawn far off, so those leaves were at most half size. On phones it now goes with the share: full crowns, no leaf more. Left as they are (Eliot, 2026-12-31): Low's growing grass, the path glow's hard border between pink and blue (`edHueS` would blend it). ~25 more draw calls. Live since 2026-12-31: Eliot tried it on his phone in a preview and liked it; heat and frame rate there were not measured. `tests/maps/phoneleaves.py` (`--flat`, `--few`).
- **Eden's opening** (Eliot, 2026-12-30: the team sign was in the way): the flight ended inside the sign at (0, 3.5, ±40.75). Now it comes along the glass, past the sign, on a side of its own per team (`crane`), below the branches. Syndicate's start places keep clear of the boulder, or the last shot begins in it (`teamdraw.py eden`).
- The sun doesn't reach the maple's inside (`case 'wood'`): it came through the bark and lay as a bright band round the wall.
- Far crowns were see-through (Eliot, 2026-12-30): `ED_KEEP` now keeps at least 15% of the leaves and makes up the whole missing area in size; from 30 m on a leaf is a kite of 2 triangles. Large leaves keep their fine shape further off (`big`).
- Grass never grows as you come closer (it did, he saw it): a blade fades in where it stands, at full height (`vGrow`, alpha to coverage). Phones kept the growing by mistake until 2026-12-31 (Eliot saw it on High): now only their Low grows (`ED_GROW`, no samples to fade with). Phones' High also draws every tuft of a patch at any distance (+1-9k triangles).
- Glow in the bark: one time and two colours per tree, log and stump (`ED_OB`, worked out per corner). `ED_DIM`: the least light on bark, rock and ground, or shadow is pure black.
- The dome's glass casts no shadow (`b.glass`), and the maple's bark receives none from the solid blocks inside it.
- The planet's size is set by where you stand (`edPlanetSize`): 17 degrees at the glass, half that on the far side. True to life it hardly changes, and then it looked huge from afar and small beside the glass (Eliot, twice, 2026-12-30).
- The maple's shaft closes in a round, glowing top at 21 m (`inner`), below the limbs' cut end; above 9 m it has its own light, the baked light ends there.
- `round` in a map's entry gives the minimap a round edge with nothing outside it.
- **The neon lights the place, not the moon** (Eliot, 2026-12-30: "I like the pop and the sense that the neon parts of the map are providing the light"): moonlight 0.4 (was 1.5), `fill` about a quarter of what it was, everything that glows throws 1.6 times the light (`GI.emit` in `edScenery`), exposure 1.32. For darker or lighter, keep that balance.
- Light edge on soldiers (`soldier`) 0.45: just enough to see them (Eliot, 2026-12-30). 0.85 made pale ghosts, at 0.25 those beyond ~15 m sank into the dark.
- Your own gun gets light of its own (`LOOKS.eden.gun` 0.4, `uGunUp` in `giLit`; Eliot, 2026-12-30: too dark): it takes its light from where you stand, so turning down fill and moon made it nearly black. Metal needs it in the reflections, soft light alone hardly shows. Not on guns others carry; 0 on every other map.
- **The path's stone** (Eliot, 2026-12-30: rough, no mirror, good-looking but cheap): split slate in one picture, `T.stone` (slope, tone, height), read once per pixel, +0.16 ms. Every slab takes another piece of it, so cracks end at the joints; the height chips the edges.
- **Vibrance of the neon alone** (Eliot, 2026-12-30): `edNeon` in `ED_GLSL`, where all of Eden's own glow passes: purer colour, weak glows up to twice as strong, the brightest held back or they wash out to white. The light thrown around doesn't change. **Bright: leaves, path lines, mushrooms (up to 4.7 times). Quiet: grass, ferns, the walls behind the roots (about 0.6) and the veins in bark and roots (1.0); only the middle tree's veins stand out (`trunk`, 1.7), and the light across its upper trunk is a sixth weaker (a third was too much)**: with everything raised the whole map looked brighter, which he didn't want, and the veins were "a lot going on". The numbers (near, far) are per material in `edPatch`. Far leaves only 2.0, they flicker: `edgeflicker.py` 2240.
- Moss has no glowing specks: `edN` finer than a few cm shows its square grid up close (Eliot, 2026-12-30: "weird spots"). Fine detail comes from a painted picture.
- Frame time on his M1 Pro, High at 1440x900 x2, 9 heavy views without soldiers: 12.4 to 17.4 ms, average 15.5; three over 16.7 (16.8, 16.9 and 17.4, the last from [-36, 22] towards the maple). The leaves are ~2.5 ms of it.
- Tried for speed and dropped (2026-12-30, old and new timed in turns): the leaves' light per corner instead of per pixel (same picture, no gain), a table for `edN` (0.2 ms slower), smaller groups of leaves (slower: more draws, and plainer leaves), leaving out roots inside the walls (gaps at wall ends by the glass).
- **The planet is alien, not Earth** (Eliot, 2026-12-30; "no city" was his pick): plum land, indigo seas with glowing cyan coasts, pink veins, lilac and coral clouds. One recipe, `PLANET_GLSL` in `02s_space.js`, for Zenith, Asteroid, Dreadnought (`buildPlanet`, a piece from close by) and Eden (`edOutside`, the whole ball). Natural curves only: grids or dots of light read as a city.
  Near by it's drawn at 62% brightness, or it outshines whoever stands in front of it. The pink ringed planet over Skydock, Spire, Tether and Foundry (`buildSky`) is another world.
- A planet's rim must be worked out per dot from the ray (`edBall`, or `uC` / `uR` in the air of `buildPlanet`), never from the mesh's normals: they made blue dots crawl round it (2026-12-30).

## Which map you see from which
| From | You see |
|---|---|
| Spire | Skydock (west windows; its name sign was taken away at Eliot's wish, 2026-12-30) |
| Zenith | Asteroid far off, Dreadnought as the warship passing over |
| Asteroid | Zenith, a warship of Dreadnought's type beside it |
| Dreadnought | Zenith (west side of the hangar) |
| Undercity | Skydock from below |
| Skydock, Tether, Foundry, Eden | no other map (Tether: the cable going up; Eden: the planet) |

## The four new maps (2026-12-23; Eliot's choices), all the same under a half turn, five hills each
- **Asteroid** (just "Asteroid", his wish): a mine cut into a rock near Zenith. Stepped pit with a drill rig, winding tunnels, crystal cavern, refinery, rail depot, two open landing pads. Zenith and its warship in the sky;
  from Zenith you see one far asteroid with mine lights (`farAsteroid`). Irregular rock outlines: `b.poly`.
- **Dreadnought**: inside Zenith's warship. Hangar across the middle, open to space on both sides (a fall kills), bridge north (red), engineering south (cyan), control decks at +2.5 m.
- **Tether**: round, on top of a megatower: outer ring, anchor ring (+1.25 m), core on an island in an open shaft. The longest views (up to ~70 m).
- **Undercity**: rainy night market under Skydock; canals, metro platforms, shops you fight through. Short views, the darkest map.
- Bots, physics and light cost more on maps with height: ~14-17 ms per game second against 12 on Skydock (was 30 before `blocksNear`).

## Foundry (eighth map; live since 2026-12-26, at his word)
- Balance (2026-12-26, 200 matches each): Vanguard won 41% in TDM (likely 34-48), 53% in Hardpoint; the Cradle kills 9% within 3 s of walking in, Paint Shop 23%, Showroom 21%.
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

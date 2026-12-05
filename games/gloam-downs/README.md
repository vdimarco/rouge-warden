# Gloam Downs: the bake

The five places of `/lab/gloam-downs/` are sculpted and baked here with [Ink Studio](https://github.com/siliconjungle/shapeshift-labs-ink-studio), which is pinned in `package.json`. The page loads only the baked files and Ink Studio's WebGL renderer.

```sh
npm ci --prefix games/gloam-downs
node games/gloam-downs/bake.mjs                         # bake all five into public/lab/gloam-downs/worlds/
node games/gloam-downs/bake.mjs lattice                 # bake the three places of the Gilt Lattice (all: the eight)
node games/gloam-downs/bake.mjs fen --check             # bake one place and check it against the spec
node games/gloam-downs/bake.mjs fen --check --preview --out /tmp/fen   # also draw CPU pictures: start, wide, beacon, top
GLOAM_COUNT=1 node games/gloam-downs/bake.mjs fen       # list the heaviest solids (to stay in budget)
node games/gloam-downs/bake.mjs foes boss --check       # bake the combat run's foe files and boss files, and check them
node games/gloam-downs/bake.mjs gaol --worlds /tmp/w --no-zones   # write into another folder, and leave the zones out of gaol.json
node games/gloam-downs/vendor.mjs                       # copy Ink Studio's renderer into public/lab/gloam-downs/ink/
```

`--check` prints `ok` or `FAIL` for each rule and exits with 1 on a failure. A `--preview` picture is what the page shows to within about half a percent of its pixels: Ink Studio's CPU `colored` render matches its WebGL renderer.

### The renderer on phone GPUs

`vendor.mjs` makes one change to Ink Studio's renderer after it copies it. Many phone GPUs (for example Qualcomm Adreno, in Samsung phones) give only 256 uniform vectors to each shader stage. Ink Studio's resolve program keeps about 560 vectors of arrays in the default uniform block, so it does not link there and the page cannot start. The fix is a patch step in `vendor.mjs`, not an edit of the copy:

- `uniform-blocks.mjs` (in this folder) is copied to `public/lab/gloam-downs/ink/webgl/uniform-blocks.mjs`.
- `patch-resources.mjs` has the patch: four small changes to `resources.mjs`. Before compilation, each uniform array moves into a std140 uniform block with no instance name, so the GLSL that reads it does not change. Declarations in comments are not read. An array between `#if` and `#endif` stays where it is. Each moved array keeps its precision. After the link, the named setters write those arrays into a buffer at the offsets and strides that the driver gives. A setter marks only the words that change. `set()` sends those words and binds each block. The renderer calls `set()` before each draw.
- If Ink Studio changes `resources.mjs` so that the patch does not fit, `vendor.mjs` stops with an error. Do not change the package in `node_modules`.
- Then `vendor.mjs` runs the rewrite on every program that the copy can make (`ink-programs.mjs`), and prints the arrays that it moves and the default-block vectors that are left. It stops when an array stays between `#if` and `#endif`, or when a stage keeps more than 200 vectors. If this list changes after a new commit, run the two checks below.

Now each program uses at most 63 default-block vectors in a stage (the splat program 44, the resolve program 55). The checks:

- `node qa/lab/gloam-downs-uniform-blocks.test.mjs` (Node only): the source rewrite, the std140 writes with a stand-in `gl`, the patch, and the counts of all 15 programs.
- `node qa/lab/gloam-downs-uniforms.e2e.mjs` (the site served; `SITE_URL` for another port). It counts the default-block vectors of every linked program as a GLES driver packs them, and fails over 200 in a stage. It also checks the pictures: for each case it draws one frame, then loads the same case with Ink Studio's own `resources.mjs` (the patch taken out, served in place of the file), draws the same frame and compares. It fails when more than 0.1% of the pixels differ or one channel differs by more than 1 level. It takes about 12 minutes on software WebGL. `REF=<dir>` compares with the pictures of an earlier `PICS=<dir>` run instead, and `NOREF=1` skips the pictures.

A desktop browser does not refuse a program over 256 vectors, so the count is the guard. No check has run on a real Adreno phone.

Limits to know if this copy is used for more than these places:

- The places use three programs: the resolve with the PixelLook toolkit only, the small clean program, and the splat program. The checks draw only those. The water, sprite, key (patterned look) and damping programs are compiled, counted and given values, but not drawn. The 'simple' resolve in `renderer.mjs` is not exported, so no check builds it. The lamp arrays of the splat program are moved but the game does not set them. If the game starts to use water, sprites or `look.pixel`, add a drawn case for it to the uniforms check.
- The wet resolve program uses 13 of the 16 fragment samplers that WebGL 2 promises. That leaves little room.
- The resolve and key fragment shaders say `precision highp float` but not `highp int`, so int is mediump there. The patterned look does 32-bit hashes and texel addresses in int. A GPU that runs mediump int as 16 bits gives wrong patterns. The game does not use that path now. If it turns on `look.pixel`, add `precision highp int;` to those shaders in the same patch step.

## The look

The user asked for environments "inspired by dead cells but give it a 3d supermarket 64 vibe with rolling hills", and then "make it look gritty and dark".

- **Dead Cells: the mood, not the content.**
  - Ruined stone, torch light, and a palette that is saturated but never welcoming.
  - Outdoor places use analogous hues. Cool shadow falls on the place, and warm fire picks things out.
  - Each place has its own signature, but they read as one world.
- **N64 platformer: the form, not the content.**
  - Chunky, round, readable forms: fat posts, thick walls, big rocks, doors wider than they need to be.
  - Rolling hills everywhere. A low resolution. Few colour steps.
  - A summit landmark you can see from the start, with a path that climbs to it in terraces.
- **Gritty and dark.**
  - Dusk or night only.
  - Most of the picture is dark ground, stone and sky. Fire, lanterns, wisps and the moon are the only bright things.
  - Dither and noise on the surfaces, so they read as rough.
- **Original.**
  - No name, place, layout or character from Dead Cells or Super Mario 64.

## A place: `biomes/<id>.mjs`

`biomes/gaol.mjs` is the reference. A place exports:

```js
export default {
  id, name, sub, hint, seed,
  palette: [['sky', [0x05060c]], ['skyband', [...]], ['fog', [...]], ['ink', [...]], ['shade', [...]], ...], // slots 0..31, dark to light per ramp
  light: { sun: [x, y, z], amb, sky, sunK, shK },   // baked: the sun (or moon) direction, ambient, sky fill, key strength
  fog: { color: 'fog', far: 44, start: 0.5, max: 0.9 },  // far: the depth where the fog is at its max (units)
  dither: 0.5, outline: 0.45,
  walk: { half: 34 },                                // the play area is -34..34 on x and z
  hills: { bumps, fbm, warp, far, flats, paths, pits, box },  // see lib/common.mjs hills()
  build(ctx) { ... }
};
```

- **Palette.** You name up to 32 colours. Index 0 is the background (the darkest sky). Slots 32–47 are shared and appended for you:
  - `fire` (6 steps), `wisp` (3), `cloak` (3), `iron` (2), `lamp` (2).
  - The names `ink` (the outline colour), `shade` (the lamplighter's round shadow) and your fog colour's name must exist.
  - `ctx.ramp(name)` gives the indices of a named ramp.
  - The resolve snaps every pixel to the nearest of these 48 colours, so dark places need several dark steps.
- **`ctx` in `build`:**
  - `S` (the sculptor), `B` (the builder), `K` (the kit) and `h(x, z)` (the height).
  - `terrain(mat, { near, res, rings })`.
  - `lamp(p, r, s)`: a baked light. A material with `g: [index]` turns warm near it: the bake widens a one-step `g` into a six-step ramp, from that colour's own darker step through the shared fire ramp, so lamp light falls off as a warm pool. You can give `g` a full ramp of your own instead.
  - `fire(p, s, { embers, lamp, r, k, hot })`: a flame, embers and its lamp.
  - `wisp(p)` (exactly five), `beacon(p, r)` (one), `spawn(p, yaw)` (one; yaw 0 faces +z).
  - `stair(line, width)`: records a flight of steps (the walked line from foot to head, `[x, z]` points, and its width) in `<id>.json` as `stairs`, for `qa/lab/gloam-downs-stairs.test.mjs`. Every stair helper in the biomes calls it.
  - `zone(id)`: places a zone of the combat run from `lib/zones.mjs`. It adds nothing to the scenery, only to `<id>.json`. A place must place every zone that the module gives it, or the bake stops.
  - `later(fn)`: solids that must not block the feet, such as water, hanging cloth or chains. They are left out of the walk map and baked with the scenery, so its shadows fall on them.
  - `glow(fn)`: emissive extras after every bake (sky dome `B.sky`, moon `B.iso`, motes, clouds).
  - **Where `S.sdf` is valid:**
    - Inside a `later` callback, `S.sdf` reads the scenery alone.
    - Inside a `glow` callback, `S.sdf` reads the scenery and the `later` solids. The lamplighter has a sculptor of its own, so it is never in this field.
    - In `build` itself, outside these callbacks, do not use `S.sdf`. The field does not know where the solids are until the bake calls `S.ready()` before the walk map.
- **Props:** `lib/props.mjs` has `torch`, `brazier`, `steps`, `wall`, `tower`, `deadTree`, `roundTree`, `gibbet`, `cage`, `stakes`, `rocks` and `shrubs`. Write place-only props in your own biome file.
- **Order of the bake:**
  1. your scenery;
  2. the walk map, read from the scenery's distance field (`S.ready()` builds it before the bake), with its cracks closed (`lib/cracks.mjs`) and its traps filled (`lib/traps.mjs`);
  3. `later` solids, then one bake of them with the scenery, then the lamplighter, in its own sculptor and its own bake;
  4. glows, then finish.
- **Materials:** `{ r: ramp, g: [lit base], mod: (x,y,z) => tone shift, rf: (x,y,z) => ramp, top: { min, r }, em, fat }`.

## The rules `--check` holds a place to

- **Budget:** 250,000 splats or fewer in total, including about 7,000 for the lamplighter and its blade, and 1.5 MB or less for the three files: the gzipped splat file, the gzipped walk file and the JSON.
  - Terrain is the biggest cost. The default is a near square of ±26 at spacing 0.24, then rings to ±52 at 0.5 and to ±104 at 1.0.
  - Keep prop spacing (`res`) at 0.08–0.14. Big flat walls can go to 0.12–0.16.
  - Far silhouettes beyond the play area can go to 0.3.
- **Reach:** the start stands on the ground, and the beacon and every wisp can be reached on foot. The rules are:
  - a step up of 0.5 (plus slope), and a jump that lifts the feet 1.40, so ledges up to 1.3;
  - the lamplighter is a disc of radius 0.3, so a way through must be wider than 0.6 on the walk map, where a bar or post takes up at least one 0.25 cell. Keep 3 clear cells or more. A bar that hangs in a doorway is a wall on the walk map, unless it touches the stone above it or lies on the floor;
  - a slope steeper than about 2.8 rise per unit is a face, and a face more than 0.83 high needs a jump;
  - the reach check jumps up to 1.3 and up to 1.0 across, along a row or a column of the grid. It lands only where the lamplighter can stand on a slope, so it does not land on the tip of a post or on the edge of a ledge. A gap of two cells can be jumped. A hop over anything higher than both ends, such as a thin wall, does not count. Where the lamplighter already touches something too high, such as after a drop beside a wall, it walks only along that or away from it;
  - from the top of a roof, an arch or a crown, a higher part of it is a wall, so a roof built in steps needs steps of 0.5 or less, or a jump;
  - feet below a gap's underside are in the gap. So a walk from a ledge drops into an arch whose underside is above the feet, and a jump under a high arch does not meet it. The corners of one roof decide together. A gap corner whose underside is more than 1.0 off each corner of that roof whose top is out of reach, or whose top the feet can stand on and is more than 1.0 off, is another solid, such as a hut's body over its crawl space or a lean-to against a hall, and has no say;
  - the feet do not rise up through a roof's underside. A jump from under the edge of a roof stops there and falls, so a roof edge 1.5 over a lower roof is not climbed;
  - a running jump up a slope steeper than about 0.6 is held back while it rises, so the feet still rise 0.4 over the slope. The run then picks up again in the air. From a walk the feet rise more on a slope up to about 1.2, and from a stop they rise 1.40. So to jump onto a ledge on a steep slope, stop next to it first;
  - any drop is allowed;
  - a wisp is touched from a floor 0.7 below it up to 2.1 under it, within 0.8 across.
- **Summit:** the beacon stands at least 2 above the start, on a summit that the start's camera can see.
- **Dark but not black:** in the CPU picture from the start, the mean luminance is between 0.05 and 0.32, and between 0.05% and 12% of pixels are over 0.55 (the fire).
- **Walk map:** a wall is anything that rises more than a step. Arches and tree crowns with 1.8 of clearance under them can be walked under. Keep the paths wide (2 or more). The camera rises over a wall before it comes closer, so a narrow lane costs a steep view, not a close one. Under a roof it dips under the lintel and uses the room's height, and where the walls still bring it in, its field of view widens and the lamplighter thins out (keeping its blade), but a nook under 2 m deep still brings the eye within about 1 m.
  - The bake closes cracks, such as the seams between planks or between a porch and a wall. The lamplighter is 0.6 across and cannot go into them, but it stands on the floor under its centre, so it would drop through them. A crack is a cell more than 0.6 under the floor beside it, along a row or a column, where the reach check stands on that floor, by its own walks and jumps or by its wide jumps (see No trap). So the tops of beams and rails that nobody reaches are not floors. When the next cell on that line is a floor within 0.1 or a wall, the crack comes up to the floor. When it is a floor up to 0.83 higher or lower, with the crack more than 0.6 under it too, the crack comes up half way between the two. Two such cells in a line, 0.5 wide, come up together, in steps between the two sides, when the cell after them is a wall or a floor within 0.83 with both more than 0.6 under it. A floor on the far side must be one that the reach check stands on too, so a hole between a porch and the top of a post stays a hole. A cell that the pass closed to a floor counts as stood on, so a chain of seams closes. Under a roof, the floor under the gap comes up; where that leaves less than 1.8 under the roof, the cell becomes solid. In the open the top comes up. Where a side of the crack is open air over the crack's floor (a gap whose floor is within 0.83 of it, such as a porch over the water or a beam over a floor), the cell becomes a slab like it, so the way under it stays open. Else the cell is solid from its old floor up. A seam at the edge of a floor, with a drop on its other side, stays open. The bake prints the number closed as `cracks`.
  - **No trap:** every place that the lamplighter gets to must lead back to the start or to the beacon. To find those places, the reach check also makes wide jumps from each place near a step: on 16 headings, as far as the run carries the jump, over anything lower than the jump's top and under any roof that the feet can pass under. A step across a corner goes through one of the two cells beside it. Wide jumps are more open than the controller, so they find a pocket that only a running jump over a thin wall gets into. They do not count for the beacon and the wisps. A place leads back by the reach check's own walks and jumps. A place that only the controller leaves, on at least 4 of 16 headings at 30 Hz and at 60 Hz, also leads back. Knockback is not tried. The bake fills a trap the size of a crack: a drop of more than 0.6 from the cell beside it, in a hole at most 2 cells across. It comes up to the floor of that cell, or to the lowest floor beside it that is not a drop. The bake prints each cell that it fills, and the number as `traps`. A wider trap, or one that only a jump gets into, fails the bake with its place, because the scenery must give it a way out, such as steps or a ramp. After each search the crack pass runs again for the places that the search now reaches, and the bake prints each crack that it closes then. The bake fails after 4 rounds. `--check` prints `no trap: every reached cell can get back` with the number of trap cells left.
  - The walk file is three `Int16` layers in centimetres, gzipped: the top, the floor under a gap (the top where there is none), and the gap's underside (0 where there is no gap). The JSON names them in `walk.layers`. Each walk file is 102 to 132 KB, and it counts in the 1.5 MB.

## The Gilt Lattice: three explorer places

`piazza`, `cupola` and `orrery` are a second set of places, the Gilt Lattice (`LATTICE` in `bake.mjs` and in `public/lab/gloam-downs/save.js`). The explorer's Map shows them as a second group. The combat run does not have them: they are not in `ORDER`, `lib/zones.mjs`, `music.js` or `run.js`.

- A Lattice biome says `run: false` and `set: 'lattice'`. The bake asks `lib/zones.mjs` for no zones, and `ctx.zone()` stops the bake with "explorer places have no zones".
- Its JSON has `set: 'lattice'` and `digital`, the palette slots of its `grid` ramp (or `neon` when it has no `grid`), and no `zones`. The five places of the downs write no `set`, so their JSON does not change.
- `--check` holds a Lattice place to every rule above, and to two more (`latticeChecks()` in `lib/check.mjs`):
  - no own colour (slots 1..31) is within an RGB distance of 60 of the wisp colours 0x8cf0cc and 0xeefff6 (slots 39 and 40);
  - every colour of the `digital` ramp has a luminance under 0.55, so the grid lines are not counted as fire by the bright rule.
- The pools and the figure colour checks are for the five places only (`PLACES` in `lib/check.mjs`).
- In the page, `places.js` gives the names, the Map's rows and the choice of `?place=`. The first Lattice place is always open. A lit Lattice beacon opens the next Lattice place. The walk's time, best time and end card count the downs only.

## The Lamp-room: the hall between runs

`lamproom` is the hall you walk through between runs (`HUB` in `bake.mjs` and in `public/lab/gloam-downs/save.js`; the change is `openspec/changes/archive/2026-11-29-gloam-downs-hub/`). It is not in the run's route, the Map or the explorer.

```sh
node games/gloam-downs/bake.mjs lamproom --check                            # bake the hall and check it
node games/gloam-downs/bake.mjs lamproom --check --preview --out /tmp/hall  # with CPU pictures (every growth object shown)
node games/gloam-downs/bake.mjs hub                                         # the same; `all` bakes the eight places and the hall
```

- **The look.** A stone hall 14 m wide, lit by torches and the stations' own lamps (warm keys), with a cool fill from the moon over the open front. It has no front wall, so the follow camera sees in (the cut-away room). A flagstone terrace with two braziers lies before the open front. The same stone, fire and painted look as the Sunken Gaol.
- **Its light** (`openspec/changes/archive/2026-11-30-gloam-downs-lamproom-alive/`, `...-gloam-downs-lamproom-fix/` and `openspec/changes/archive/2026-12-01-gloam-downs-lamproom-middle/`). A calm, dark floor of 1.5 m slabs with a worn strip from the mat to the run door. Warm pools under every lantern, sconce and fire (`poolAt` in the biome: a lamp baked into the floor's colours and a small emissive core), with dark floor between them. Walls are lit only by baked lamps, never by emissive discs, so the stone keeps its blocks. The run door is the landmark: a crown lamp over its arch, two cressets beside it, the widest pool before it, and a dark plank door whose planks and bands keep their own colour, with light in the gaps at its sides and under it. The Keeper's Lamp is a small cage lamp on the map table. No beam crosses over the hall: from the hall camera one drew as a flat band over the back stations. A lit way of four short dark wood posts, each with an amber lantern on its top and no arm over the path, lines the worn strip from the well to the map table, standing clear of the map table from the start view and on points of the walk map's grid (so each is a wall the lamplighter stops at), so the middle of the start view, the floor the camera frames past the lamplighter, has warm pools from lamps you can see and is no longer the darkest part of the view. A lamp road of four more posts leads out on the moor before the terrace. The lights' places are in `hub.js` (`LANTERNS`, `KEEPER`, `PATH_POSTS`, `ROAD`, `CRESSETS`), so the bake and `life.js` agree.
- **Growth at room scale.** Six hall cressets (`hall:1` to `hall:6`) light as `hub.js` `kindledCount` reaches 1, 2, 3, 5, 7 and 10 (ware levels, kindled items past the start ones, patterns found, unlocks, keys and the Ember level; no new save field). The door's right jamb holds a tally, a group of five scratches for every five runs (`tally:1` to `tally:8`).
- **The plan.** `public/lab/gloam-downs/hub.js` `STATIONS` holds each station's point, face and object. The biome reads it, so the bake and the page agree. Every station is within 6 m of the walk from the spawn to the run door, and any two are 3.2 m apart or more.
- **Its marks.** `ctx.door(p)` marks the run door, and `ctx.mark('station', { id, at, face, obj })` marks each station. The hall has a spawn and a door, and no beacon or wisps. Its JSON keeps `beacon` as the door's point with no radius and no fire, so the page's beacon code passes it by.
- **Growth objects.** `ctx.grow(id, fn)` draws one object into a range of splats of its own, after everything else glows. The JSON lists them in `grow: [{ id, first, n }]`. `hub.js` `growIds()` names every one (a ware's rings, a pattern's lamp, a pane's glass, an unlock's wick, a blade, an off-hand, a key, an elite's plaque, an Ember ring), and `shown(rs, id)` says when the save owns it. The page sets a range's density to 0 or back, as it does for a wisp.
- **The blade rack** draws each blade from `public/lab/gloam-downs/blade-looks.js`, the shapes the lamplighter holds in a run and the ground shows, so the rack, the figure and a found blade agree. A change to a look there means baking the hall again.
- **Its life and bed.** `life.js` `LIFE.lamproom`: dust at the lamps, embers, the well's water, a low warm haze, dust by the pane window, the lanterns, the Keeper's Lamp, the road's lamps as lamps of their own (halos and moths that brighten near; the hanging ones' cores sway on their chains), and glints at each station that wake while you stand at it; the lit way's lamps are `bare` (two small halo dabs close round the glass that stay amber and never grow, and no moths: their moths and pale halos drew as mint flecks in the middle of the view, and loose halo dabs as round amber discs near the camera); no crows or gusts. `beds.js` `BEDS.lamproom`: a room tone, the drip placed at the well and the crackle at the kiln, and the near voices of `NEAR.lamproom` (the bell's hum, the well's water, the kiln's roar, the fires at the front and over the door, the blade rack's chink), each heard only near it, placed by where you stand, and faded to silence over the last metre before its edge. `qa/arcade/quiet.mjs` has a `lab/gloam-downs-hall` entry for the hall.

`--check` holds the hall to its own rules (`checkHub()` in `lib/check.mjs`), not to a place's:

| Rule | Limit | Now |
|---|---|---|
| splats | 210,000 or fewer | 147,590 (147,179 before the lit way) |
| the hall's scenery | 160,000 or fewer | 133,334 (132,927) |
| growth objects | 46,000 or fewer | 7,017 (219 ranges) |
| download (splats, walk map, JSON) | 0.42 MB or less | 0.416 MB (0.410; the lit way is paid for in part by coarser far moor the camera does not see; 4.3 KB left) |
| walk file | 4 KB or less | 2.2 KB |
| bake | 20 s or less | about 8 s |
| start view | mean luminance 0.22 to 0.34 | 0.236 (0.223 before the lit way) |
| bright pixels (over 0.55) | 0.3% to 8% | 1.43% (1.42%) |
| near white (over 0.92) | 1% or fewer | 0.08% |
| the flagstones in the start view | mean luminance 0.18 or more | 0.252 (0.202) |
| the flagstones' warmth (red over blue) | 0.10 or more | 0.151 (0.128) |
| the middle of the start view (`MID_BOX`: 0.25 to 0.75 wide, 0.4 to 0.6 high, less the lamplighter) | the frame's mean or more | 1.25 times (0.88 before the lit way) |

Why 0.42 MB: the light the player asked for costs splats (the cressets, the pools, the lamp road and the corner props), and the far moor was made coarser to pay part of it. The gzipped size jumps with small changes because of how the splat codec packs blocks of 2048 rows (`openspec/changes/archive/2026-11-30-gloam-downs-lamproom-fix/design.md` "The download"): measure with `--check` after every change, and prefer coarser thin props (fine iron bars cost about 5 bytes a splat). The hall is one fetch, cached after the first.

`qa/lab/gloam-downs-hall-look.e2e.mjs` measures the start view from page shots: the door in frame at the six layouts with a bright crown over dark planks, the middle of the frame (the centre cell of a 5 by 5 grid) at least as bright as the frame and under 1.6 times it, the lit way's lanterns clear of the map table and with no mint flecks round them, the light toward the door, the warmth, a grown save's change, and reduced motion holding still.

It also checks that the start stands on the ground, that no reached cell is a trap, that the door and every station can be reached, that each station is within 6 m of the path, and that every growth id of `hub.js` is baked once and has splats. The five places of the downs and the Lattice still bake byte for byte as before. The walk map changed a little on the floor in the light change (the coal, the wick bucket and the stools by the well), and again for the lit way's four posts, each a wall on its grid point (the walk file went from 2,217 to 2,262 bytes; the lamplighter stops 0.39 m from a post), with no path or station blocked.

## The combat run: zones, foes and the boss

The page plays the combat run by default (and with `?run` or `#run`). With `?explore` (or `?wander`) it is the explorer, with no foes. The run's first card has an Explore button, and the explorer has Fight. Stage 1 of the run baked these files and data, and stage 2 made the foes fight back, fixed the camera and built the run's HUD and cards. `openspec/changes/add-gloam-downs/design.md` ("The combat run") has the numbers.

- **`lib/zones.mjs`** is the one home of the zone table. `ZONES` gives each place's zones: the centre `c` [x, y, z] (y is the floor there), the leash, the foes by type (`S` Snuffer, `P` Pitchrook, `M` Mirelight, `I` Ironback, `B` the Barrow Reeve), the guard flag, and for a guard the keeper, the landmark that a toast names. `POOLS` gives each place's pool of slots. `ROUTES` gives each place's route: waypoints a few metres apart on the floor, from the start past the guard zone to the beacon. The biomes place the zones with `ctx.zone(id)`, and the bake writes them into `<id>.json` as `zones`. The zones change no splat file and no walk file.
- **The foe files.** `node bake.mjs foes` writes `worlds/foes.bin.gz` and `worlds/foes.json.gz`: the four foe types and the light carried after the boss's fall (`L`), from `lib/foes.mjs`. `node bake.mjs boss` writes `worlds/boss.bin.gz` and `worlds/boss.json.gz`: the Barrow Reeve (`B`) on 46 bones and its 12 grave candles (`C`), from `lib/boss.mjs`. `lib/figures.mjs` bakes both.
  - A figure is `{ code, name, title, height, radius, bones, sculpt, lay, shadow, res, apart, weights, clips }`. Each bone is `{ name, parent, pivot, hidden }`. A bone whose parent is `'ground'` (the shadow and the markers) is placed by the page, not by a clip.
  - Each figure bakes its body and what glows over it (tells, cores, lights) in two sculptors. In one sculptor the glow swallows the part it glows over.
  - A clip is `{ dur, loop, at, keys }`, with a key `[rx, ry, rz, sx, sy, sz, tx, ty, tz]` for each bone: a turn Y, then X, then Z about the pivot, in the parent's rest frame, with Catmull-Rom between keys. The body's lean and squash come from `K.acts.frames('windup' | 'attack' | 'hurt')`; the limb moves are our own.
  - Rings are six slices of 60° and lanes are pieces of 1.5 m or less, each on its own bone. They are flat emissive dabs in fire slots 34 and 35.
  - `--preview` draws sheets of the figures and a lineup in a place into `--out`.
- **The rules `--check` holds the figures to** (`lib/check.mjs`): the foe files at most 200 KB together, and the boss files at most 140 KB. In all five palettes, each figure colour snaps under 0.42 luminance, or to the fire, wisp, iron and lamp slots (32 to 39 and 44 to 47). None snaps to slot 40, the brightest wisp, or to the cloak slots 41 to 43, which are the lamplighter's. Each place with its pool has 275,000 splats or fewer, and each place's three files plus the foe files are 1.7 MB or less. A place's `--check` adds its own pool rules when the foe files are baked.

## The pool in the page

`public/lab/gloam-downs/pool.js` has no DOM, so the bake's previews, the Node tests and the page pose the figures with the same code. `makePool(world, meta, slots, { extra })` adds a place's slots after its splats, with bone ids after the lamplighter's, and `extra` splats after the slots for the spark pool. Every slot starts parked: at density 0 and out of `world.anim.boned`, so the sorter does not pay for it. `wake` puts a slot on the bones first and then brings its density back, and `park` does the reverse. `pose`, `marker`, `place`, `flash` and `placeGroups` pose a slot, lay a marker piece, place one bone, flash a hit and place the candles. `figures.js` loads the figure files once and lists a place's slots, and `world.js` has `loadFigures()`. With `?run&test&lineup`, `__gloam.lineup()` stands one of each figure in front of the lamplighter. With `?run&lineup` and no `?test`, they stand there and play each of their clips in turn. `poseFigure`'s `grow` option scales named bones about their pivots, so the tells can grow on a small screen.

## The run in the page

These modules have no DOM unless the list says so, so the Node tests use them as they are.

- **`foes.js`**: the foes' minds. Bodies on the walk map with a ledge probe, noticing, the leash and the way home, attack tokens (two melee, one coal), the wind-up rule, the flinch, the knock-down, the rise and the sink, foes off their ground, the off-edge rule, glim motes, and zones that wake and sleep under the cap of six with free slots. Guard zones keep each beacon dark, always wake, and take slots from other zones. `fits()` and `makeRoom()` are the rules that the zone check shares.
- **`fight.js`** (the page's glue; DOM only for the notches): it builds the foes with each place, wakes, parks and flashes the pool's slots, poses each foe with its tell, lays the markers, flies the coal, breaks foes put out into their bone parts, and shows the ember notches. On a small screen it grows the tells (`tellGrow`).
- **`markers.js`**: fits each ring slice and lane piece to the ground, or to the Fen's water (`fitRing`, `fitLane`), leaving out the tops of things standing (a yew's crown that the walk map keeps as solid).
- **`veil.js`**: in a run, the see-through sheets in front of an awake figure fade out (`makeVeils`); at Barrow Crown the scenery in front of the boss's marker fades too (`findOccluders`, `makeOccluders`: a yew's crown or a grave stone's head, none wider than 4 m).
- **`sparks.js`**: a port of Ink Studio's `K.play.fx`: sparks, flashes, rings, ember cracks and glim motes.
- **`feel.js`**: the camera kick, the zoom, the hurt tint, the low-health grade with its heartbeat, the fade to ink, the boss's fall (`fall()`) and its shocks (`shock()`), and reduced motion.
- **`cameras.js`**: the combat camera, the move lock, and the boss camera (wired to the Barrow Reeve in `main.js`; on in the arena, and out to 16 m while an attack is under way), on top of `play.js`'s follow camera. `camLayout(w, h)` in `play.js` gives each window's framing.
- **`screens.js`**: what each screen shows, as pure functions: the HUD's health line, the wick buttons, the Lamp-room's rows and buttons, the summary, the pause panel's places and questions, the game-time waits, and the card that a load opens.
- **`menu-scene.js`**: the title's slow drift over a place (`titleView(base, t, still)`); `play.js`'s camera does not change.
- **`life.js`**: the places that live (`makeLife(world, meta, o)`): tufts, motes, fireflies, moths, crows and what falls, in a block of rows after the place's splats, at most 1,200 a place. Gusts, crows that lift, lamps that brighten, the hush near awake foes, and answers to the screens (`screen-hover`, `screen-pick`, `spark-take`, `pattern-kindled`, `beacon-lit`). No life dab uses the fire slots 34 to 37. With reduced motion it stands still. It emits `life-stir` on the bus. `?nolife` turns it off.
- **`beds.js`** (Web Audio): a quiet bed per place under the music (`makeBeds(ctx, mix, o)`), with a swell on each gust and wings and caws at a flock. `run-sound.js` makes it with the run's sound; it ducks in a fight and stops in the boss fight and the Lamp-room.
- **`blade-looks.js`**: each blade's own look (the Lamp blade's cleaver, the Hook blade, the Twin knives, the Bell maul) and each off-hand's on the ground, as shapes made into splats at load: on a `blade` bone that follows the right arm (the baked Lamp blade is moved onto it; the second knife rides the lantern arm), and in two slots a look stuck in the ground. The tier shows on the edge: amber on the tip, gold down the cutting edge, then the palest flame down both edges and the flats. On a cut's contact step `play.js` puts the tip on the cut's reach (`REACH`): the hand goes out, then the figure lunges, and only then does the `blade` bone stretch (at most 1.15 times on a plain string). Out of a swing a run's lamplighter carries the blade up over the right shoulder (`GUARD`). The explorer has no `blade` bone.
- **`main.js`** wires them: `newRunner()` builds the fight with each place, `fightView()` hands the awake foes to the combat camera, and the `?test` hooks (`foes`, `wake`, `spawn`, `hold`, `out`, `notches`, `combat`, `draw({ time, pool })`, `layout`, `kill`, `toast`, `lamp`) let the checks set up each picture.

## Checks

- `node qa/lab/gloam-downs.test.mjs`: the explorer's controller, walk map, saves and loader (`GLOAM_WORLDS=0` skips the baked places).
- `node qa/lab/gloam-downs-run.test.mjs`: the run's step and clocks, the lamplighter's moves, the rules, the saves, the pads and the screens.
- `node qa/lab/gloam-downs-foes-ai.test.mjs`: the foes' moves, tokens, leash, zones and guards on the baked walk maps, glim, the marker fit and the feel (`GLOAM_WORLDS=0` leaves out the baked places).
- `node qa/lab/gloam-downs-boss.test.mjs`: the Barrow Reeve's mind (`boss.js`): phases, the choice by position, timings at four frame rates, damage, the turn limit, ring, slice and lane hits, the fall and the stored states, and the boss camera over the whole arena (its distance, the boss and the shard rings in view), and the yew that fades in front of a shard ring.
- `node qa/lab/gloam-downs-boss.sim.mjs [bots] [tries] [seed]`: a boss bot that fights the Barrow Reeve on Barrow Crown's walk map with the game's own moves, runner and boss mind, at skills 0.3, 0.5, 0.7 and 0.9; it prints wins, tries to the first win, fight length and the hits each attack lands (200 bots in about 20 s). `REACT=0.5 SKILLS=1` is a bot with no mistake and a fixed reaction time; `BHP`, `GAP` and `DSWEEP` try the boss's health, gaps and the double sweep's second wind-up. design.md "Measured in stage 3a" has the results.
- `node qa/lab/gloam-downs-camera.test.mjs`: the follow camera's framing at 14 windows and on the five routes, the Gaol's torn cell and a mouse sweep at every wisp (tight spaces, the framed shot, what the figure covers of the view), the near fade, the combat camera and the boss camera.
- `node qa/lab/gloam-downs-lattice.test.mjs`: the Gilt Lattice's save rules, the Map's rows, the `?place=` choice and the two colour rules; with the three places baked, their budgets and palettes (`GLOAM_WORLDS=0` skips the baked places).
- `node qa/lab/gloam-downs-stairs.test.mjs [place ...]`: every flight of steps listed in the places' JSON, walked by the controller in the explorer and the run; no stop may be stuck (`GLOAM_WALKS=<dir>` walks other walk maps; about a minute).
- `node qa/lab/gloam-downs-foes.test.mjs`: the figures, their clips and poses, the pool, the colours, the budgets, the zones on the baked walk maps, and the bake of the Gaol with and without its zones (`GLOAM_BAKE=0` skips that bake).
- `node qa/lab/gloam-downs-zones.mjs`: the zones on the walk maps: the wake rule, the guard rule, the cap of 6, the pool slots, the routes, the Ironback walls and the beacon distances.
- `node qa/lab/gloam-downs-bake-zones.mjs [place ...]`: each place baked with and without its zones into the system's temp folder, one bake at a time (about 1.5 minutes for all five).
- `node qa/lab/gloam-downs-screens.test.mjs`: the title, the Lamp-room's shelves, the run recap and the grid move of the cards.
- `node qa/lab/gloam-downs-blades.test.mjs`: each blade's tip against its reach on every cut, the two knives in two hands, the tier on the edge, the looks on the baked Gaol and on the ground, the pause card's Gear list and the hall's rack (`GLOAM_WORLDS=0` skips the baked place). With the site served, `node qa/lab/gloam-downs-blades.e2e.mjs` keeps the contact sheets under `SHOTS` and checks the Gear list at six layouts with keys and a pad.
- `node qa/lab/gloam-downs-life.test.mjs`: each place's life, its count, its answers, the fire rule and reduced motion; it prints each place's count (`GLOAM_WORLDS=0` skips the baked places).
- With the site served: `node qa/lab/gloam-downs-screens.e2e.mjs` (the title, the beacon card, the Lamp-room and the recap at six layouts with every input and reduced motion; `SHOTS=<dir>`, `ONLY=title,beacon,lamp,recap,layout,away,still`, `SIZES=844x390,...` for the layout part; it also checks the pause card, How to play, the map, the place's name and the lamplighter clear of the title, and the bed stopping under the game switcher; about 30 minutes), `node qa/lab/gloam-downs-screen-sound.e2e.mjs` (the screen cues rendered offline), `node qa/lab/gloam-downs-life.e2e.mjs` (life seen, crows, the hush, reduced motion, and life's own time with a gust in each timed block, with the frame time on and off as a gross check; `WARM`, `DRAWS` and `BLOCK` lower the counts, `SHOTS=<dir>` keeps a picture of each place), `node qa/lab/gloam-downs.e2e.mjs` (the explorer), `node qa/lab/gloam-downs-run.input.e2e.mjs` (the run's inputs and first cards), `node qa/lab/gloam-downs-run.lineup.e2e.mjs` (the pool and the figures), `node qa/lab/gloam-downs-run.fight.e2e.mjs` (a fight in four places and on a phone), `node qa/lab/gloam-downs-run.cards.e2e.mjs` (the HUD and every card at five layouts; `ONLY=keys|pad|layout`) `node qa/lab/gloam-downs-camera.e2e.mjs` (the cameras at five layouts) and `node qa/lab/gloam-downs-run.boss.e2e.mjs` (port 8831: the boss fight from the intro to the win card, reloads after the fall and on the win card, the boss bar at the five layouts, and boss files that fail; `ONLY=fight|layout|fail`). Each takes 1 to 7 minutes in software WebGL.

## Design tools

`tools/` keeps the scripts that measured the combat run's design. They are not checks. `sort-bench.mjs`, `sort-bench-page.mjs` and `sort-mix.mjs` time the sort with foes on bones, `layout.mjs` measures the page's controls, `marker-fit.mjs` and `lane-fit.mjs` fit markers to the ground, and `boss-frame.mjs` and `boss-arena.mjs` solve the boss camera's frame. The later stages port what their tests need.

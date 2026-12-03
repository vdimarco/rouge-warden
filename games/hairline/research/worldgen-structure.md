# Hairline: world structure research (roguelite + metroidvania)

Scope: how to build a level from hand-made rooms, prove it is solvable, and pace a 30 to 45 minute first session.
Rule: every fact has a source or is marked **unverified**. Design proposals are marked **PROPOSAL** (our choice, not a fact).

Network note: WebSearch worked. WebFetch to gamedeveloper.com and boristhebrave.com was blocked by the proxy (host not in the allowed list). So the primary articles were not read in full. Facts below come from search summaries of them. Read the primary sources when the hosts are allowed.

## 1. What other games do (verified from search results)

### Dead Cells (Motion Twin)
- Source: Sebastien Benard, "Building the level design of a procedurally generated metroidvania: a hybrid approach", Gamasutra / Game Developer, 2017. https://www.gamedeveloper.com/design/building-the-level-design-of-a-procedurally-generated-metroidvania-a-hybrid-approach- (mirror: https://deepnight.net/tutorial/the-level-design-of-dead-cells-a-hybrid-approach/). Read only via search summary.
- The world is a fixed, hand-designed layout of biomes. Inside a biome, hand-designed "tiles" (chunks of carefully made rooms) are placed by a **concept graph**. Each biome has its own graph. Ramparts are more linear than the sewers. (verified, search summary)
- The article cites Valve's Left 4 Dead "AI Director" as an inspiration for changing a level on the fly. (verified, search summary)
- A community reproduction (Edgar for Unity) describes it the same way: hand-made room templates plus a graph; the generator picks a random template per graph node. This is a third-party analysis, not Motion Twin. https://ondrejnepozitek.github.io/Edgar-Unity/docs/examples/dead-cells
- Unverified (from memory, not confirmed this session): room templates are drawn in Motion Twin's own editor; the graph carries constraints such as "this node needs a vertical room" or "this node holds a shop"; rooms are stitched so exits line up on the tile grid; teleporters and runes give permanent shortcuts and ability gates (the Spider Rune, Vine Rune, and so on). Check the article before relying on any of these.
- GDC 2019 talk by Benard exists (game.watch.impress.co.jp coverage), but whether it covers level generation in detail is unconfirmed.

### Spelunky (Derek Yu)
- Level = 4 x 4 grid of rooms. Each room is 10 x 8 tiles (80 tiles). Sources: Darius Kazemi, "Spelunky's Procedural Space", https://tinysubversions.com/2009/09/spelunkys-procedural-space/index.html and https://tinysubversions.com/spelunkyGen ; GMTK video transcript (amara.org). Secondhand: Yu's book is cited by others, text not read.
- Algorithm (secondhand, consistent across sources): pick an entrance cell in the top row. Walk a **solution path**. At each cell roll 1 to 5: 1 or 2 move left, 3 or 4 move right, 5 move down. At an edge, go down. Rooms on the path get types whose exits match (left-right, or drop-through). Fill every other cell with a random room that need not connect (so some are walled off). The path alone guarantees a way to the exit without bombs or ropes.
- Lesson for us: guarantee solvability by construction (the path), then add noise around it.

### Hades (Supergiant)
- Rooms (chambers) are hand-authored arenas. The run picks which chambers appear and which reward each door offers. Order and rewards vary; room content is fixed. (blog summary: https://jbsiraudin.github.io/blog/arrangements-hell-hades ; low-quality secondary source)
- Most chambers are wave encounters. The reward appears after the last wave and unlocks the doors. First chamber of most biomes is a free passage room with no reward. A skull mark on a door means a harder room with a better reward. (Hades Wiki, https://hades.fandom.com/wiki/Chambers_and_Encounters ; community wiki)
- Unverified: exact generator rules (a Steam thread guesses at branching rules).
- Lesson: reward shown on the door lets the player choose a route. Hairline can show the **process cost** on a door (yield risk vs gain).

### Cyclic / mission graph generation
- Joris Dormans, "Adventures in Level Design: Generating Missions and Spaces for Action Adventure Games", PCG Workshop 2010. https://www.pcgworkshop.com/archive/dormans2010adventures.pdf . Graph grammar makes the **mission** (tasks, locks, keys). A shape grammar then lays out the **space**. (verified, search summary)
- Unexplored uses Dormans' cyclic generation: rewrite rules insert cycles, such as a lock-and-key loop on an existing path. Article: https://gamedeveloper.com/design/unexplored-s-secret-cyclic-dungeon-generation- ; analysis: https://www.boristhebrave.com/2021/04/10/dungeon-generation-in-unexplored/ . (summary only)
- Lock-and-key graphs can be completable by construction (cited papers; e.g. arXiv 2001.05065 on Zelda dungeons).

### Metroidvania gating as a graph
- Rooms are nodes. Doors are edges. Each edge carries the ability it needs (Game Bootcamp module 14, https://seanking11.github.io/gamebootcamp/modules/14-metroidvania ; blog level).
- Advice found: test the map as a graph for softlocks before building every room; every ability should open at least two previously seen rooms (a blog rule of thumb, not a standard); re-run the check when gates change. (sorceress.games, seeles.ai blogs; low authority)
- No published validator algorithm was found. The validator below is our design (fixed-point reachability, a standard graph technique).

### Seeded random
- bryc's PRNG notes rank sfc32 and mulberry32 as the best small JS generators for speed and quality. https://github.com/bryc/code/blob/master/jshash/PRNGs.md
- Warning from a user write-up: sfc32 snippets differ between versions; pin the exact code and test against a reference sequence.
- We pin mulberry32 (code in section 5). Test vector computed locally with Node: seed 1 gives 0.6270739406, 0.0027357212, 0.5274470400. A unit test must assert this.

## 2. Hairline design (PROPOSAL)

### Structure
- **Hub**: the fab floor (persistent, hand-made, not random).
- **Biomes (tiers)**: Hair-width, package/die, interconnect, transistor. Names and scale numbers come from `docs/SCALE.md` when it exists. Vertical slice: 3 areas, 1 boss.
- **Run = wafer lot.** A run builds each area from the room pool with a seed.
- **Persistent**: unlocked carrier tiers (the "get smaller" abilities), codex entries, shortcuts, blueprints, currency ("yield credits").
- **Per-run**: weapons, health, minor boosts, room layout, process variation.
- **Hybrid layout like Dead Cells**: fixed area order, concept graph per area, hand-made room chunks, seeded choice of chunk.

### Ability gates (slice)
| Gate id | Meaning | Real basis (verify in codex) |
|---|---|---|
| `tier1` | Base carrier | start |
| `tier2` | Smaller carrier: passes slits and vias that block tier 1 | package/die features are um scale; unverified exact sizes, see SCALE.md |
| `tier3` | Smallest slice carrier: enters transistor layer | FinFET fin widths are single-digit to tens of nm; unverified, cite a vendor/IRDS source |
| `dash`, `walljump` | Movement gates | game license |
Slice gates should form a DAG: each tier opens at least two previously seen rooms (blog heuristic, use as a target).

### Pacing for a 30 to 45 minute first session
No published numeric standard was found. Targets below are a PROPOSAL to tune by playtest and bot run.
- 0 to 5 min: tutorial area, no death risk, learn move, roll, attack. First light and first enemy.
- 5 to 15 min: area 1 run. First death should be possible by minute 10 to 12 and must give a persistent reward (blueprint, codex entry).
- 15 to 25 min: second area, first ability gate seen and first shrink unlock earned. Player returns through a shortcut that opens permanently.
- 25 to 40 min: third area, boss. Boss attempt 1 to 2 deaths expected.
- 40 to 45 min: shrink reveals a previously blocked door in area 1. Hook for the next session.
- Run length target: one area run takes 6 to 10 minutes; rooms per area 8 to 12 (about 40 to 60 s each). Unverified against Dead Cells (not found).

## 3. Room JSON schema (PROPOSAL)

One file per room, written by the in-browser editor. Version field is required. Tile grid is a compact string array.

```json
{
  "schema": "hairline.room/1",
  "id": "pkg_vent_03",
  "name": "Vent shaft",
  "area": "package",
  "size": { "w": 40, "h": 24 },
  "tileSize": 16,
  "palette": "package",
  "legend": { ".": 0, "#": 1, "=": 2, "/": 3, "\\": 4, "~": 5 },
  "tiles": [ "########################################", "..." ],
  "layers": { "back": ["..."], "fore": ["..."] },
  "entities": [
    { "id": "e1", "type": "spawn.enemy", "kind": "dust_mite", "x": 12, "y": 20, "tags": ["wave1"], "props": {} },
    { "id": "e2", "type": "pickup.blueprint", "x": 30, "y": 6, "props": { "rarity": 1 } },
    { "id": "e3", "type": "hazard.spikes", "x": 8, "y": 23, "w": 3, "h": 1 },
    { "id": "e4", "type": "switch", "x": 5, "y": 10, "props": { "opens": "d2" } }
  ],
  "doors": [
    { "id": "d1", "edge": "W", "x": 0,  "y": 20, "w": 1, "h": 3, "tags": ["in"],  "requires": [] },
    { "id": "d2", "edge": "E", "x": 39, "y": 4,  "w": 1, "h": 3, "tags": ["out"], "requires": ["tier2"] },
    { "id": "d3", "edge": "N", "x": 18, "y": 0,  "w": 3, "h": 1, "tags": ["out", "shortcut"], "requires": [], "oneWay": true }
  ],
  "lights": [
    { "id": "l1", "type": "point", "x": 20.5, "y": 8.5, "radius": 9, "color": "#ffd79a", "intensity": 1.2, "shadow": true, "flicker": 0.1 },
    { "id": "l2", "type": "emissive", "x": 31, "y": 6, "color": "#8ff", "intensity": 2 }
  ],
  "variation": [
    { "id": "v1", "kind": "defect", "x": 14, "y": 12, "w": 4, "h": 1, "options": ["none", "crack", "particle", "void"], "weights": [60, 20, 15, 5] },
    { "id": "v2", "kind": "swap", "x": 22, "y": 18, "w": 6, "h": 3, "pool": ["pkg_vent_03.v2a", "pkg_vent_03.v2b"] }
  ],
  "traversal": {
    "entryPoints": { "d1": [2, 22] },
    "links": [ { "from": "d1", "to": "d2", "requires": ["tier2"] }, { "from": "d1", "to": "d3", "requires": [] } ]
  },
  "meta": { "role": ["combat"], "difficulty": 2, "minAbilities": [], "maxPerArea": 1, "author": "editor", "notes": "" }
}
```

Rules:
- Units: tile coordinates (floats allowed for lights). `tiles` rows are `h` strings of length `w`. The `legend` maps a char to a tile type id. 0 air, 1 solid, 2 one-way platform, 3 and 4 slopes, 5 fluid zone.
- `doors[].edge` is N, S, E or W. Two doors mate when edges are opposite, `w` or `h` match, and tile offsets can align.
- `doors[].requires` is a list of ability ids (all must be held). `tags` are free strings the graph can match: `in`, `out`, `shortcut`, `secret`, `boss`, `save`.
- `traversal.links` is the **author-declared** movement graph inside the room. It is the input to the validator. A second check simulates the player controller on the tile grid to confirm every declared link (section 4, step 3). This removes trust in the author.
- `variation` slots are process variation (yield). A `defect` slot rolls from `weights` using the area seed. A `swap` slot picks a sub-chunk. Every option must keep the room valid, so the validator checks all options, or a worst-case option set.
- `lights` use the same fields the renderer needs (position, radius, color, intensity, shadow flag).
- Caps: max 64 x 64 tiles per room, max 32 doors, max 64 lights (renderer budget, tune later).

### Concept graph per area (PROPOSAL)
```json
{
  "schema": "hairline.area/1",
  "area": "package",
  "nodes": [
    { "id": "start", "role": "start", "tags": ["in"] },
    { "id": "a", "role": "combat", "difficulty": 1 },
    { "id": "gate1", "role": "gate", "requires": "tier2" },
    { "id": "key1", "role": "ability", "grants": "tier2" },
    { "id": "sc", "role": "shortcut" },
    { "id": "boss", "role": "boss" }
  ],
  "edges": [ ["start","a"], ["a","key1"], ["a","gate1"], ["gate1","boss"], ["key1","sc"], ["sc","start"] ],
  "roomCount": [8, 12]
}
```

## 4. Level assembly algorithm (PROPOSAL, adapts Dead Cells + Spelunky + Dormans)

Inputs: area concept graph, room pool, run seed, persistent save, difficulty.

1. **Seed.** `areaSeed = hash(runSeed, areaId)`. One RNG per stage (`layout`, `variation`, `loot`, `spawn`) so changing loot rolls does not change the layout.
2. **Graph.** Take the concept graph. Optionally apply grammar rewrites with the layout RNG (add a side loop, split an edge, insert a lock and its key on a cycle, Dormans style). Keep the main path first: it is the Spelunky "solution path" idea, solvable by construction.
3. **Place.** Walk nodes in order. For each node, collect rooms whose `meta.role` matches, whose required doors match the edge types, and that are not over `maxPerArea`. Pick by seeded weight. Attach by mating doors; check the new room's bounding box against the map (integer grid, no overlap). Backtrack up to N times on failure; on repeated failure, re-seed with `areaSeed+1` (log it).
4. **Variation.** Roll each variation slot with the variation RNG.
5. **Doors.** Unused doors become walls, or hidden doors if tagged `secret`. Doors tagged `shortcut` start locked from the near side and open for good when passed once (persistent).
6. **Validate (hard gate).** If the check fails, discard and go back to step 3 with the next seed. Cap at 50 tries; the build step (offline) must prove that the pool can pass.
7. **Decorate.** Spawn enemies, pickups and lights from entities. Apply Left-4-Dead-style director only at runtime, not in layout.

### Validator (proves solvability)
Run in the editor (per room), at build time (per pool and graph), and at runtime (per generated level).

1. **Schema check**: required fields, sizes, legend chars, door positions on the edge, `traversal` ids exist.
2. **Room check**: for each `traversal.link`, run a deterministic search on the tile grid using the player controller constants (jump height, dash distance, from `research/physics-animation.md`) with the given abilities. A link passes if a path exists. Use abilities set = link.requires. Also check that no link needs an ability the author did not list.
3. **Level reachability** (fixed point): `held = persistent abilities at run start`; `reached = {start}`. Loop: for every edge from `reached` whose `requires` is a subset of `held`, add its room; when an `ability` room is reached, add `grants` to `held`. Repeat until no change.
4. **Pass conditions**:
   - exit and boss are in `reached` (completable);
   - every room is reachable, or marked `secret` (no orphans);
   - **no softlock**: from every reached state, `start` or a save room is still reachable. Check with reverse reachability on the graph with all abilities held, and flag one-way doors that cut the player off from the rest of the graph before an ability is held;
   - no required ability is found only behind its own gate (key not behind its lock);
   - every ability opens at least 2 previously seen blocked edges (pacing warning, not a failure).
5. **Variation worst case**: repeat steps 2 to 4 with each variation option set that is the hardest for traversal (blocking option), or sample all options for small pools.
6. **Report**: JSON listing failures with room ids and door ids, shown in the editor.
Bot: the existing plan (`qa/hairline`) also runs a bot over generated levels as an end-to-end check. The validator proves the graph. The bot checks the physics.

## 5. Seeded randomness (PROPOSAL, source above)

```js
// mulberry32, pinned. Test: seed 1 -> 0.6270739406, 0.0027357212, 0.5274470400
export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// string/int hash for seeds: use FNV-1a 32-bit on "runSeed:areaId:stage"
```
- Never call `Math.random` in generation or sim. Visual-only particles may use their own RNG.
- Store `runSeed` in the save. A daily seed can be the date. Same seed gives the same level (testable).

## 6. Save data (PROPOSAL)

`localStorage` key `hairline.save.v1`, JSON, with `version` and a migration function. Browser storage limits are about 5 MB per origin for localStorage (commonly cited; unverified for each browser). The save is small (under 20 KB).
```json
{ "version": 1, "profile": { "abilities": ["tier1"], "shortcuts": ["pkg.d3"], "codex": ["transistor_1947"], "blueprints": [], "currency": 0, "stats": { "runs": 0, "deaths": 0, "bestTime": null } },
  "settings": { "quality": "auto", "reducedMotion": false, "keys": {} },
  "run": null }
```
- Write on room change and on death. Write the whole object each time. Keep one backup key.
- Persistent unlocks go in `profile`. A run in progress goes in `run` (seed, room index, hp, per-run items) so a reload resumes it.
- Codex entries store ids only. Text and sources live in data files.

## 7. Editor requirements (PROPOSAL)

- Tile paint, rectangle fill, entity and light placement, door editing with tags and `requires`, variation slot boxes, grid snap, live preview with the real renderer, undo.
- Save and load the schema above as JSON; export to `public/hairline/data/rooms/*.json`.
- Run the room validator on every change. Show failures on the canvas.
- Tests: schema fixtures (valid and invalid rooms); a golden seed that builds the same level twice; a pool where one gate is impossible must fail validation.

## 8. Open items
- Read the Benard article and Dormans 2010 paper in full once those hosts are allowed.
- Check the real numbers for tier gates in `docs/SCALE.md` before writing the codex.
- Tune pacing numbers from bot runs.

# Dead Cells gameplay and feel: research notes

Status of evidence. Web fetch to deepnight.net, wiki.gg and fandom was blocked by the network proxy.
Only WebSearch summaries were readable. So many exact numbers could not be verified.
Tags: [V] = seen in a search result (source named). [U] = unverified: from memory or community lore, treat as a guess.
Hard-sci-fi rule: these are game numbers, not physics. Hairline proposals at the end are our own design values.

## Sources
- S1. Sebastien Benard, "Building the level design of a procedurally generated metroidvania: a hybrid approach" (Gamasutra/Game Developer; mirror at deepnight.net/tutorial/the-level-design-of-dead-cells-a-hybrid-approach/).
- S2. Benard, "breaks down the fine details of Dead Cells design" (Game Developer).
- S3. "Designing each of the 50 weapons in Dead Cells to feel distinctive" (Game Developer).
- S4. "Art design deep dive: using a 3D pipeline for 2D animation in Dead Cells" (Game Developer / JikGuard; Thomas Vasseur's write-up). Also 80.lv "Case study: Dead Cells character art pipeline".
- S5. GDC 2019 talk by Benard on Dead Cells design (not read; only a Japanese news summary seen).
- S6. Fan wikis: deadcells.wiki.gg (Mechanics, Mutation, Rune, BSC, Weapon), deadcells.fandom.com (Stats, Boss Stem Cells). Seen only as search snippets.
- S7. Guides: GamesRadar "8 essential Dead Cells tips", TheGamer "best dodge rolls", PlayStation Blog "6 tips".

## 1. Movement
- Roll: invulnerable for its duration; i-frames are "generous", recovery is "relatively long" [V: S7 PlayStation Blog, TheGamer]. Rolling into an enemy body pushes you through to the other side [V: GamesRadar].
- Roll has a short recharge before the next roll [V: guide text, no number].
- Exact roll length, i-frame count, run speed, jump height: no number found. [U]
- Remembered values, all [U]: run about 5.5 tiles/s if a tile is 24 px; roll about 22 frames with about 14 invulnerable; double jump; ladders climbed at roughly run speed; coyote time and jump buffer exist but length unknown.
- Wall run does not exist in the base game. Wall climbing is the Spider Rune (cling to walls) [V: S6 rune pages]. Vines are the Vine Rune [V].
- Ground pound breaks weak floors (Ram Rune) [V].
- Design intent: the team built the controls first, as a "last chance" project [V: Game.watch summary of S5].

## 2. Combat
- Weapon colours map to stats: red = Brutality (swords, knives), purple = Tactics (bows, projectiles, traps), green = Survival (shields) [V: S6 stats page].
- 50 weapons, each designed to feel distinct [V title of S3]. Combos are multi-hit strings; the last hit is heavier [U].
- Shields: block and parry. Parry window about 0.2 s, shorter than block [U]. Some boss attacks cannot be rolled or parried (the Queen) [V].
- Bows: charge, then fire; Tactics scaling [U for numbers].
- Skills (grenades, turrets, traps) have cooldowns; amount unknown [U].
- Hit stop: present. Length not found. Typical for this genre is 2 to 5 frames at 60 fps [U].
- Cancel windows: the roll can cancel attack recovery. This is core to the feel [U, widely stated, no source read].
- Combat came from tower defence and Team Fortress 2 ideas [V: PC Gamer headline].
- Enemies telegraph with a flash and a wind-up. Wind-up is longer than the player's roll start. [U]

## 3. Mutations, scrolls, stats
- Stats: Brutality (red), Tactics (purple), Survival (green) [V: S6]. Each stat point adds 15% damage to matching items [V: wiki snippet, version may be old]. Stats also change health pool and some mutation values [V].
- Scrolls of Power add a stat point; you pick the colour. Off-colour picks give stats but no HP per one guide [V, may be outdated].
- Mutations: 12 Brutality, 12 Tactics, 12 Survival, 17 colourless [V: snippet; counts change by version].
- Lesson: three colours give build identity with only three numbers.

## 4. Economy
- Cells: the permanent currency. Spent at the Collector between runs to unlock items and upgrades. Lost if not spent before death in the run [U for the exact rule; common knowledge].
- Gold: run-only currency. Spent in shops, lost at death. [U]
- Boss Stem Cell level 1: double cell drops [V]. Level 5: triple cell drops [V, sources conflict].
- Gold-to-cells conversion exists in the game; ratios unknown. [U]

## 5. Difficulty: Boss Stem Cells (BSC)
- Cells are earned by beating the Hand of the King; each next cell needs a win with the previous active [V]. The 5th needs the Giant at 4 BSC [V].
- Level 1: fewer health fountains, 2x cell drops [V].
- Level 2: opens the Insufferable Crypt [V].
- Level 4: no health fountains; flask refills are bought [V, one source]. Item level +4 [V, one source].
- Level 5: 3x cells. Malaise, an environment mechanic, appears [V].
- Higher levels give more access and more reward, so difficulty is a choice with payoff.
- Enemy HP and damage multipliers: not found. [U]

## 6. Camera
- No source found. [U]
- Known from play: the camera is a smooth follow with look-ahead in the facing direction, a vertical bias, clamps at room edges, short screen shake on heavy hits, and small zoom in boss moments. Values below are our own proposals, not Dead Cells data.

## 7. Biome graph, shortcuts, rune gates
- Biomes form a graph, not a line. From the start you choose one of two or three exits to the next biome [U on counts; common knowledge].
- Rune gates [V: S6 rune pages and guides, with source conflicts]:
  - Vine Rune: climbable vines. First rune.
  - Teleportation Rune: use monoliths. Dropped by an elite in the Toxic Sewers.
  - Ram Rune (Challenger/Ram): break weak floors. Dropped by the elite Slasher in the Ossuary.
  - Spider Rune: wall cling. Slumbering Sanctuary, reached from the Insufferable Crypt.
  - Homunculus Rune: sources conflict on how it is found.
- Gates show a room or door you cannot use yet. Players remember it and return. Pattern to copy: see the gate early, get the key later, in a different biome.
- Shortcuts: teleport monoliths link far points in a run [V: Teleportation Rune]. Secret rooms hide behind breakable walls and floors [U].

## 8. Bosses
- Each boss has a dedicated arena, a readable pattern, and a few moves that need a specific answer (some cannot be rolled or parried) [V: Queen guide].
- Bosses do not carry cells (the BSC chain is the reward) [V].
- Design lesson: fixed arena, 3 to 5 telegraphed moves, one trick that breaks the habit.

## 9. Level assembly (concept graph)
All from S1 unless marked.
- The team first built a prototype the traditional hand-made way [V]. Then they added generation, with the algorithm "involved in the most restrained way possible" [V].
- Each biome has a concept graph: nodes are tiles (rooms) in a logical order [V]. The graph holds level length, number of special tiles, and how labyrinthine the biome is [V].
- Rule: designers fix the constraints and the overall layout first. Only then the algorithm runs [V].
- A third-party analysis reads nodes as rooms, edges as corridors, with room types Entry, Exit, Teleporter, Treasure, Shop [V, reverse-engineered, not Motion Twin].
- Benard admits generation hurt level design while it helped enemy placement and freshness [V].
- Rooms are hand-built with fixed doors; the generator places and links them and fills enemies and loot per room [U on detail].
- Art pipeline: 3D models and animation, rendered to 2D sprites with an in-house tool [V: 80.lv]. Keyframes first, interpolation frames added only after timing reads well [V: S4].

## Gaps to close later
Roll frames, run speed, hit stop, camera, enemy BSC multipliers, exact cell and gold rules. Needs: GDC Vault talk, datamined CDB files, wiki pages. Allow deadcells.wiki.gg, deepnight.net and gamedeveloper.com in the proxy to finish this.

## Feel numbers for Hairline
Frames at 60 fps. These are proposals for Hairline, tuned by playtest. Basis column says where the idea comes from.
Tile = 16 px at the 480x270 target. Player is about 2 tiles tall (about 28 px).

| Item | Proposed value | Basis |
|---|---|---|
| Run speed | 5.5 tiles/s (88 px/s at 480 wide) | Dead Cells approx [U] |
| Run accel / decel | 6 frames to full / 4 frames to stop | proposal |
| Jump height | 3.2 tiles tap-hold, 1.6 tiles tap | proposal |
| Gravity / fall cap | 52 tiles/s^2, cap 18 tiles/s | proposal |
| Coyote time | 6 frames | genre standard |
| Jump buffer | 6 frames | genre standard |
| Air jumps | 1 (tier carriers may add) | Dead Cells double jump [U] |
| Roll length | 22 frames, 3.5 tiles | approx [U] |
| Roll i-frames | frames 3 to 15 (13 total) | "generous" [V], number ours |
| Roll recovery | 6 frames, roll cooldown 12 frames | "long recovery" [V] |
| Ladder / vine speed | 4 tiles/s up, 6 down | proposal |
| Wall cling (ability gate) | slide 1 tile/s, wall jump kick 8 frames | Spider Rune idea [V] |
| Light attack | 4 wind-up, 3 active, 8 recovery | proposal |
| Heavy attack | 10 wind-up, 4 active, 16 recovery | proposal |
| Combo input window | 10 frames after active ends | proposal |
| Roll cancels attack recovery | from recovery frame 2 on | genre [U] |
| Hit stop (light / heavy / kill) | 3 / 5 / 8 frames, target and attacker | genre range [U] |
| Parry window | 12 frames (0.2 s) | [U] |
| Block damage taken | 30% | proposal |
| Enemy attack wind-up | 18 to 30 frames with a flash tell | proposal |
| Damage i-frames after hit | 30 frames | proposal |
| Stat bonus per scroll | +15% damage for matching class | [V] wiki snippet |
| Stat classes | 3 (Fabrication, Signal, Tolerance) mapping to Brutality, Tactics, Survival | design |
| Currency | Wafer yield credits kept (like cells), scrap lost on death (like gold) | Dead Cells [U] |
| Difficulty steps | 0 to 5 "process node tighter" levels, each adds reward and risk | BSC [V] |
| Camera follow lerp | 0.12 per frame horizontally, 0.08 vertically | proposal |
| Camera look-ahead | 2.5 tiles in facing direction, eased over 20 frames | proposal |
| Camera vertical bias | player at 60% of screen height | proposal |
| Shake (light / heavy / boss) | 1 / 2 / 4 px, decay over 8 / 12 / 20 frames | proposal |
| Zoom pulse on heavy kill | 1.03x for 10 frames | proposal |
| Rooms per tier | 12 hand-built plus 4 specials (entry, exit, shop, gate) | concept graph [V] |
| Level graph | per-tier concept graph with length, special count, labyrinth factor | S1 [V] |
| Boss | fixed arena, 4 telegraphed moves, 1 non-parryable | [V] |

# Hollow Crown: gameplay research

Role: gameplay researcher. Date: 2026-12-06.

This file studies the three-lane hero battle genre (MOBA) and turns it into numbers for Hollow Crown: a 10 to 15 minute single-player match against bots, in a browser.

Rules for using it:
- The genre facts below come from public wikis and guides of existing games. They are reference only.
- Hollow Crown uses none of their names, heroes, items, map layouts or terms. Our own names in this file are working names. The bible author can change them.
- Numbers from other games use their own distance units (about 16,000 units across a map). Ours use **tiles**. 1 tile is about the width of a hero's body (1 metre in the world). Conversions are rough and on purpose: we tune for a short match, not to copy.

Sources are listed at the end. Square brackets like [S3] point to them.

---

## 1. Genre facts

### 1.1 Map structure
- Two teams start in opposite corners of a square map. Each base sits on **high ground** and holds the team's core building. Destroying the enemy core wins [S1][S17].
- **Three lanes** join the bases: two along the map edges and one on the diagonal. Each lane has defensive towers in tiers (outer, inner, base) and a lane building that spawns the creeps [S1][S16].
- A **river** runs across the map at right angles to the middle lane. It splits the map into two halves and holds neutral objectives [S1].
- The **jungle** fills the four areas between the lanes. It holds **neutral camps**: monsters that belong to no team and give gold and XP [S13].
- One or two **boss objectives** sit in the river. They are hard to kill alone and give a team-wide reward [S13][S14].
- **Ramps** lead up to the high ground. Units on low ground cannot see up onto high ground [S11].

### 1.2 Creep waves
- Waves spawn on a fixed clock, every **30 seconds** in the major games, from each team's lane building into all three lanes [S1][S6].
- A standard early wave is **3 melee + 1 ranged** [S1]. Another game uses 3 melee + 3 casters and adds a **siege** unit every third wave [S6][S7].
- Waves grow over time: more melee creeps at set times, and small stat boosts every few minutes (one game: +12 HP and +1 damage every 7.5 minutes; another: a boost every 7 minutes) [S2][S5].
- Reference stats for a melee creep: 550 HP, 19-23 damage, 2 armor, 1.0 s attack, 100 range; bounty about 36-40 gold and 40 XP after many patches [S2][S4].
- When a lane building dies, that lane's enemy creeps become stronger ("super" creeps) [S3].
- **Last hit**: only the unit that deals the killing blow gets the gold [S1][S8].
- **Deny**: a player may kill an allied creep (below a health limit) so the enemy gets no gold and less XP [S1].
- **Lane equilibrium**: players balance last hits and denies so the wave meets near their own tower, which is safer [S1].
- **Creep aggro**: if a hero attacks an enemy hero near enemy creeps, those creeps switch to the hero. The check has about a 2 s cooldown, which skilled players exploit [S12]. Attacking an allied creep can drop that aggro again [S9].

### 1.3 Towers and buildings
- Tier 1 tower reference: about 1800 HP, 10-12 armor, 100-110 damage, 700 range (a hero's ranged attack is usually 500-650) [S15][S16].
- **Target rules** (one game, close to the others) [S9][S10][S18]:
  1. An enemy that attacks an allied hero in tower range.
  2. Enemies attacking the tower.
  3. Other enemy units, nearest first.
  4. Siege units, then heroes, last.
  The tower keeps its target until that target dies or leaves range, unless rule 1 triggers.
- **Backdoor protection**: towers behind the first tier take much less damage and regenerate when no enemy creeps are near. First-tier towers have none [S15].
- A team-wide **fortify** button makes all buildings invulnerable for a few seconds, with a long cooldown [S15].
- Towers that guard a lane must fall in order before the next one can be damaged.

### 1.4 Hero stats and formulas
- Typical hero at level 1: 500-650 HP, 250-350 mana, 1-4 armor, 45-60 damage, move speed 280-330 (map units), attack range 150 (melee) or 500-650 (ranged) [S19].
- **Attack time**: a base attack interval (1.7 s in one game) divided by (1 + attack speed bonus) [S20].
- **Armor**: reduction = 0.06 a / (1 + 0.06 a). 10 armor gives 37.5%, 20 armor gives 54.5% [S21]. Other games use 100 / (100 + armor) as the damage taken. Both have diminishing returns.
- **Level curve**: one game caps at 18 with a fixed XP table, another at 30. XP needed per level rises each level [S22][S23].
- **Respawn**: based on hero level (one game: 10 s at low levels up to 52.5 s at the top, plus a late-game multiplier) [S24].
- **XP sharing**: XP from a dying unit is split between allied heroes in a radius.
- **Gold**: a small passive income per second, plus last hits, hero kills (bounty grows with kill streak), tower kills (shared by the team).

### 1.5 Abilities
- Each hero has **3 basic abilities and 1 ultimate**, on four keys [S25][S26].
- Targeting types: no target (self or aura), unit target, point target, direction (skillshot), area circle, cone, line, toggle, passive, channeled (cancels on move or stun).
- Basic cooldowns are about 6-15 s. Ultimates about 60-120 s. Mana cost scales with level.
- One skill point per level. The ultimate unlocks at a later level and has fewer ranks.
- Crowd control types: stun, slow, root, silence, knockback, displacement.

### 1.6 Items and shop
- Shop in the base. Players buy cheap **components** and combine them into **upgraded items**. Six inventory slots is the genre standard.
- Consumables: health potion, mana potion, vision ward, teleport.
- Boots are an early purchase that adds move speed.

### 1.7 Neutral camps and boss
- Camps respawn on a timer after they are cleared. In one game, small camps respawn after about 50 s; a camp will not respawn while any monster of it still stands [S13].
- Boss objective: in one game it first spawns at 20:00 and respawns 6:00 after death. Its reward empowers the team's minions and stats for a time [S14]. Bosses are announced to both teams when killed [S13].

### 1.8 Fog of war and vision
- Each unit reveals a radius around it. Everything else shows only terrain and buildings [S11].
- Hero vision is about **1800 units by day and 800 by night** [S11][S27]. Creeps about 750 [S11].
- **High ground** blocks vision from below. Units above see down [S11].
- Placed **wards** give vision of about 1400-1600 units for a few minutes [S11][S28].
- Tall grass (brush) hides units inside from units outside it.

### 1.9 Win condition and match length
- Win by destroying the enemy core building.
- Typical length: about 25-35 minutes for the largest PC game [S29], about 20 minutes for a game built for shorter matches [S30]. A mobile spin-off uses a hard **10 minute** limit [S31].
- Short matches work when: waves come faster, XP and gold come faster, the level cap is lower, respawn is short, and a late push mechanic forces an end.

### 1.10 Bot AI
- Common shape: a **team layer** decides strategy (push, defend, group, take boss) and an **individual layer** picks the hero's action [S32][S33][S34].
- One studio uses **behavior trees** with subtrees for fighting, escaping, moving, jungling and buying [S35]. Another uses a modular behavior tree per unit and map [S36].
- One engine exposes **modes with desire scores 0-1**: laning, push tower, defend, retreat, roam (gank), farm. Team-level push and defend desires feed into each bot's scores. The highest score wins [S37].
- A research design uses a **utility list**: long-term goals (push the front) and short reactions (retreat under damage), sorted by utility [S32].
- A **squad confidence** number (power of nearby allies vs enemies) drives push, hold or retreat [S33].
- Fun bots are not perfect. They need reaction delays, imperfect last hits and readable intent.

### 1.11 Camera
- Fixed-angle perspective camera, high above the hero, tilted down, with no rotation. One game's default camera distance is 1134 units, later 1200, with a mouse-wheel zoom and a hard maximum [S38].
- Zooming out does not reveal more fog [S38].
- Edge pan: moving the mouse to a screen edge scrolls the view. Also: key to center on the hero, a toggle to lock the camera on the hero, clicking the minimap to jump, and a middle-drag pan [S39][S40].
- Common pitch for a top-down game is about 30-60 degrees down [S41].

### 1.12 Controls
- **Right click**: move to a point, or attack a unit [S25].
- **A then left click**: attack-move (walk, attack anything met on the way) [S25].
- **S**: stop. **H**: hold position (stop and do not chase) [S25].
- **Q W E R**: abilities. Number keys or a second row: items.
- **Tab**: scoreboard. **B** or a button: shop. **Space** or **F1**: center on hero. Ctrl plus ability key: level up the ability (in some games).
- Quick cast (cast on key press at the cursor) versus normal cast (key, then click). Modern games let the player choose per key [S26].

---

## 2. What changes for Hollow Crown

Our match is single player, 10-15 minutes, in a browser, drawn as low-res lit pixel art. So:

1. **Smaller map, faster clock.** Waves every 25 s, first at 0:15. A hero crosses the middle lane in about 25 s.
2. **Low level cap: 12.** Ultimate at levels 5, 9 and 12.
3. **Two towers per lane plus a lane gate**, then two guard towers at the Crown. Fewer buildings means sieges happen by minute 8-10.
4. **Short respawn**: 6 s at level 1, 28 s at level 12.
5. **5 vs 5** by default (the player plus 4 bot allies against 5 bots), lanes 2-1-2 plus no dedicated jungler; bots rotate to camps when their lane is pushed. A 3 vs 3 option for slow machines.
6. **Day and night every 2.5 minutes.** This changes vision and shows off the lighting engine (moonlight, torches, glowing towers).
7. **A finishing rule.** From 13:00 both Crowns weaken and creeps hit buildings harder, so matches end before about 16 minutes.
8. **Readable over realistic.** Few ability types, clear telegraphs (ground markers drawn as pixel decals), and big hit flashes.

---

## 3. Map plan (working names)

- Square map **128 x 128 tiles**. Our base in the south-west corner, enemy base in the north-east.
- **Crown**: the core building on a raised plaza (high ground) at about (14, 114) and (114, 14) in screen-down coordinates. One shrine pool (spawn and heal) behind each Crown.
- **Three lanes**: west-north edge lane ("High Road"), diagonal middle lane ("Spine"), south-east edge lane ("Low Road"). Lane width 6-8 tiles.
- **River** ("the Drain"): a shallow channel from north-west to south-east, at right angles to the middle lane. Wading slows by 10%.
- **Jungle**: four zones between lanes, with walls, trees and brush. 4 camps per team side: 2 small, 1 medium, 1 large.
- **Boss pit** ("Hollow Pit") in the river near the north-west bend, entered from both sides. A smaller **river shrine** in the south-east bend.
- **Ramps**: one ramp per lane into each base. The base plateau is 2 tiles higher.
- **Brush** patches at lane sides and river entrances, for ambush.

Distances: base to base along the middle lane about 140 tiles. Side lanes about 190 tiles.

---

## 4. Rules in detail

### 4.1 Creeps
- Spawn at each lane gate: first wave 0:15, then every 25 s.
- Wave: 3 melee + 1 ranged. Siege creep added every 3rd wave from 3:00. A 4th melee from 6:00. A 2nd ranged from 10:00.
- Every 2 minutes creeps gain +5% HP and damage (stacks, cap 7).
- Walk along lane waypoints at 4.5 tiles/s. Acquire range 6 tiles. Chase leash 8 tiles from the lane, then return.
- **Target priority** (checked every 0.5 s, or when the target dies):
  1. An enemy hero who hit an allied hero within 6 tiles in the last 2 s (aggro pull). The pull lasts 2.5 s. Each creep has a 2 s aggro cooldown.
  2. The nearest enemy creep.
  3. The nearest enemy building.
  4. The nearest enemy hero.
- **Last hit** gives gold to the killer only. XP goes to all enemy heroes within 10 tiles, split.
- **Deny**: a hero may attack an allied creep below 50% HP. If the deny lands, the enemy gets 50% of the XP and no gold. A small marker shows on the deny.

### 4.2 Towers and buildings
- Order per lane: outer tower, inner tower, lane gate. Then two Crown guard towers, then the Crown.
- A building cannot be hurt until the one before it in its lane falls (guard towers need any one lane gate down; Crown needs both guards down).
- **Backdoor**: inner towers, gates, guards and the Crown take 70% less damage and regain 30 HP/s when no enemy creep is within 10 tiles. Outer towers have no backdoor.
- **Tower targets**:
  1. An enemy hero who attacked an allied hero inside tower range (checked on each hit).
  2. Keep the current target while alive and in range.
  3. Nearest enemy siege creep, then melee, then ranged.
  4. Nearest enemy hero.
- Tower shots at heroes ramp: each hit in a row on the same hero deals +20% (max +60%). This makes tower dives costly and easy to read.
- Tower range 7.5 tiles, shown as a faint pixel ring when an enemy hero is close.
- When a lane gate falls, that lane's creeps for the winning side become **empowered** (+40% HP, +30% damage, new look).
- **Bastion**: a team button that makes all own buildings invulnerable for 5 s. Cooldown 180 s. Bots use it too.

### 4.3 Heroes
- Attribute-free design (simpler than the genre's three attributes). Each hero has flat stats and per-level growth by role.
- **Attack interval** = base interval / (1 + bonus attack speed). Bonus capped at +200%.
- **Armor**: damage taken = damage x 15 / (15 + armor). Negative armor: damage x (2 - 15 / (15 - armor)).
- **Magic resist**: flat 15% for all heroes, items add more (additive, capped at 60%).
- **Attack windup**: 30-40% of the interval before the hit lands (or the projectile leaves). Canceling the windup cancels the hit. This makes last hitting a skill.
- Ranged projectiles travel 18 tiles/s. They track their target.
- Collision: heroes and creeps are circles (hero radius 0.5 tile, creep 0.4). Soft push between allies, hard block between enemies.

### 4.4 Levels and XP
XP to reach the next level: 80 + 60 x (level - 1). Cumulative:

| Level | XP to next | Total to reach |
| --- | --- | --- |
| 1 | 80 | 0 |
| 2 | 140 | 80 |
| 3 | 200 | 220 |
| 4 | 260 | 420 |
| 5 | 320 | 680 |
| 6 | 380 | 1000 |
| 7 | 440 | 1380 |
| 8 | 500 | 1820 |
| 9 | 560 | 2320 |
| 10 | 620 | 2880 |
| 11 | 680 | 3500 |
| 12 | cap | 4180 |

Check: a solo lane gives about 85 XP per wave (3 x 20 + 25) and 2.4 waves a minute, so about 200 XP/min, which reaches level 6 at about 5:00. Duo lanes level slower, and kills, camps and the boss make up the rest. Level 11-12 by 12:00.

XP from killing a hero: 40 + 30 x victim level, split between heroes within 10 tiles.

### 4.5 Gold
- Start: 450 gold. Passive: 1.5 gold/s from 0:15.
- Last hits: melee 30, ranged 36, siege 60, empowered +10.
- Hero kill: 120 + 12 x victim level, plus a streak bonus of 40 per kill above 2 in the victim's streak (max +240). Assisting heroes within 12 tiles share 50% of the base value.
- Death: the dead hero loses nothing (no gold loss; friendlier for a short match).
- Tower: 100 to every player on the team, plus 50 to the last hitter. Lane gate: 150 each. Denied towers (below 10%) give half.
- Camps: small 40, medium 65, large 95 gold.

### 4.6 Respawn
Respawn time = 4 + 2 x level seconds (6 s at level 1, 28 s at level 12). From 13:00 add +5 s. No buyback.

### 4.7 Abilities
- Four per hero: three basics (Q, W, E) and an ultimate (R).
- Ranks: basics 3 ranks each, ultimate 3 ranks at levels 5, 9 and 12. 12 points total, one per level.
- Targeting kinds the engine must support: no target, unit target, point (ground) target, direction skillshot, circle area, cone, line, toggle, passive, channel.
- Cooldown ranges: basics 5-14 s, ultimate 55-90 s. Mana 50-120 basics, 100-200 ultimate.
- Telegraphs: area abilities show a ground marker for 0.4-0.8 s before they land (enemy bots and the player both get fair warning).
- Crowd control: stun, slow, root, silence, knockback. Durations 0.8-2.0 s. Diminishing: the same hard control within 6 s lasts half as long.
- Start roster target: 6-8 heroes, in roles: tank, bruiser, assassin, ranged carry, mage, support. Kits are original and live in the bible.

### 4.8 Items and shop
- Shop at the base plaza. The player can buy while within 14 tiles of the shrine pool. No courier.
- 6 item slots. 1-6 keys for active items.
- About 24 items: 8 components (300-500 gold), 12 upgrades (1400-3000 gold, built from 2-3 components plus a recipe fee), 2 boot tiers, 2 consumables.
- Consumables: a healing draught (+300 HP over 10 s, broken by damage) and a vision ward (3 per stack, lasts 180 s, max 2 placed).
- Recommended-build list per hero, so the player can buy with one click. Bots buy from the same lists.
- Selling returns 50% (100% within 10 s of buying).

### 4.9 Neutral camps and boss
- Camps first spawn at 0:45, then respawn 60 s after the whole camp is cleared and nobody stands in the camp area.
- Camps return home and heal fully if pulled more than 8 tiles away.
- Boss ("the Hollow Warden", working name): spawns at 6:00 in the Hollow Pit, respawns 4:00 after death. About 4500 HP and grows 10% each respawn. Hits hard in an area with a telegraph.
- Boss reward: the killing team gets **the Crown Ember** for 120 s: own creeps nearby get +30% damage and +30% HP, and each hero gets +20% HP and mana regen. The killing hero also gets a one-use revive charm.
- River shrine (south-east bend): a smaller guard monster every 3:00 that grants a 60 s speed and vision bonus.
- Both teams hear and see a notice when the boss dies.

### 4.10 Vision and fog
- Fog grid of 1 tile cells, updated 5 times a second. Our team's vision is the union of our units' circles.
- Ray test against high ground and tall walls, so cliffs and trees block sight lines (cheap shadow cast on the grid).
- Vision radius (tiles): hero 13 by day, 7 by night. Creep 8. Tower 10. Ward 11. Boss 6.
- **Day and night**: 2:30 day, 2:30 night, starting with day. Night lowers vision and turns on torches, glowing crystals and tower lights. Good for the lighting system.
- **Brush**: a unit inside brush is hidden from enemies outside it. It is revealed for 1 s after it attacks.
- High ground: units below cannot see up. Units above see down.
- Fog drawing: unseen cells are dimmed and desaturated, and units in them are hidden. Terrain and buildings stay drawn (last known state).

### 4.11 Win and pacing
- Win: destroy the enemy Crown (5000 HP, 15 armor, no regen once both guards are down).
- Pace targets for a normal-difficulty match:
  - First kill: 1:30-3:00.
  - First tower: 4:00-6:00.
  - First boss: 6:00-8:00.
  - First lane gate: 8:00-10:00.
  - End: 11:00-15:00.
- **Finishing rule** from 13:00: creeps deal +50% damage to buildings, and both Crowns lose 5 armor each minute (floor 0). Hard stop: if no one wins by 20:00, the team with more buildings standing wins.
- Surrender: the player can surrender after 8:00.
- Comeback help: kill-streak bounty (above), and towers give gold to the whole team.

### 4.12 Bot AI
Two layers, cheap enough to run 9 bots in a browser frame budget of about 1 ms.

**Team layer (every 1 s).**
- Reads: lane fronts (where each wave meets), tower health, hero positions seen in fog, boss timer, time of day, gold and level lead.
- Decides: a lane for each bot, and a team goal: `farm`, `push lane X`, `defend lane X`, `group`, `take boss`, `retreat all`.
- Push when the team leads in levels or has the Crown Ember, or a wave is strong. Defend when an enemy wave and a hero reach an own tower. Group for the boss when 3 or more allies are alive and the enemy carry is dead or far.

**Hero layer (every 0.25 s, staggered).** Utility scores from 0 to 1. Highest wins, with a 0.1 bonus for the current action to avoid flicker.
- `retreat`: rises fast below 35% HP, under tower aggro, or when the local power ratio is under 0.7.
- `heal`: walk to base when low and out of mana, or after retreat with no fight near.
- `last hit`: an enemy creep in range will die to one hit, after the projectile travel time.
- `deny`: an allied creep below 50% HP will die to one hit.
- `harass`: an enemy hero is in range and the enemy creeps will not draw aggro (check the 2 s aggro rule).
- `fight`: local power ratio over 1.2 (power = HP x damage per second, plus ready crowd control).
- `gank`: an enemy hero in a nearby lane is over-extended (far from towers, low HP) and the bot's lane is safe. Walk via the jungle and brush.
- `push`: no enemy heroes seen near, hit the tower behind our wave.
- `defend`, `farm camp`, `take boss`, `shop` (at base with enough gold).
- Abilities: each ability has a small rule (for example "stun if the target can be killed in 3 s", "area if it hits 2+ heroes or 4+ creeps").
- Movement: A* on the tile grid for long paths, steering and local avoidance for crowds. Creeps use lane waypoints only.

**Difficulty** (Easy / Normal / Hard):

| Setting | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Reaction delay | 450 ms | 280 ms | 150 ms |
| Last hit success | 55% | 75% | 92% |
| Skillshot lead and accuracy | low | medium | high |
| Gank and group behavior | off | on | on, faster |
| Passive gold bonus | -20% | 0% | +15% |

Bots must not dive towers unless the target dies within 2 tower hits. They must not chase into fog for more than 3 s.

### 4.13 Camera
For our look (low-res lit 3D drawn as pixels):
- **Orthographic** camera, pitch **50 degrees** down, fixed yaw (no rotation). Map north is screen up. Lanes run diagonally across the screen.
- Render the scene into a low-res buffer (for example 480 x 270) and upscale by a whole number (x2 to x4). Snap the camera to the pixel grid in world space and shift the final image by the sub-pixel remainder, so the camera moves smoothly while pixels stay stable (the known "pixel perfect camera" approach in 3D pixel-art work).
- Default view shows about **30 x 17 tiles**. Zoom: 3 steps (24, 30, 38 tiles wide), mouse wheel, kept to whole buffer scales where possible.
- **Edge pan**: 8 screen pixels from the edge, 28 tiles/s, eased in. Can be turned off. Off when the window is not focused.
- **Space**: center on hero (hold to follow). **Y**: lock or unlock the camera to the hero. Middle drag: pan. Arrow keys: pan.
- **Minimap** (bottom right): left click jumps the camera, right click moves the hero.
- Clamp the camera so the view stays inside the map.
- Small screen shake on big hits only (1-2 low-res pixels, under 0.2 s).

### 4.14 Controls

| Input | Action |
| --- | --- |
| Right click ground | Move |
| Right click enemy | Attack |
| Right click ally creep (below 50%) | Deny |
| A, then left click | Attack-move |
| S | Stop |
| H | Hold position |
| Q W E R | Abilities (quick cast by default; option for click to confirm) |
| Ctrl + Q/W/E/R | Spend a skill point |
| 1-6 | Item actives |
| B | Open the shop (works only near base) |
| Tab | Scoreboard (hold) |
| Space | Center on hero |
| Y | Camera lock toggle |
| G | Bastion (team fortify) |
| Alt (hold) | Show attack and ability ranges |
| Esc | Cancel targeting, then the pause menu |

Touch layout (later): tap to move or attack, a virtual stick option, four ability buttons with drag to aim, and a minimap tap. Out of scope for the first build, but keep input as commands so touch can be added.

---

## 5. Our design numbers

Distances are in tiles (about 1 m). Times in seconds unless marked m:ss.

| Group | Item | Value |
| --- | --- | --- |
| Match | Teams | 5 vs 5 (player + 4 bots vs 5 bots); 3 vs 3 option |
| Match | Target length | 11:00-15:00, finishing rule from 13:00, hard stop 20:00 |
| Match | Day / night | 2:30 / 2:30, starts with day |
| Map | Size | 128 x 128 tiles |
| Map | Lanes | 3; middle about 140 tiles base to base, sides about 190 |
| Map | Base | on high ground, +2 tiles; one ramp per lane |
| Creeps | First wave / interval | 0:15 / 25 s |
| Creeps | Wave | 3 melee + 1 ranged; siege every 3rd wave from 3:00; 4th melee from 6:00; 2nd ranged from 10:00 |
| Creeps | Growth | +5% HP and damage every 2:00, cap 7 stacks |
| Creeps | Melee | 420 HP, 20 dmg, 1.0 s, armor 2, range 1.2, speed 4.5 |
| Creeps | Ranged | 300 HP, 24 dmg, 1.2 s, armor 0, range 5.5, speed 4.5 |
| Creeps | Siege | 750 HP, 38 dmg (x2.5 vs buildings), 2.5 s, armor 0, range 8, speed 4.0 |
| Creeps | Acquire / leash | 6 / 8 tiles |
| Creeps | Aggro pull | 2.5 s, 2 s cooldown per creep |
| Creeps | Deny limit | below 50% HP; denier gives enemy 50% XP |
| Creeps | Bounty gold | melee 30, ranged 36, siege 60 |
| Creeps | Bounty XP | melee 20, ranged 25, siege 40; shared within 10 tiles |
| Towers | Outer | 1600 HP, armor 10, 110 dmg, 1.0 s, range 7.5, no backdoor |
| Towers | Inner | 2000 HP, armor 12, 130 dmg, 1.0 s, range 7.5, backdoor |
| Towers | Lane gate | 1800 HP, armor 10, no attack, backdoor; death empowers enemy lane creeps |
| Towers | Crown guards | 2 x 2200 HP, armor 14, 150 dmg, range 8 |
| Towers | Crown | 5000 HP, armor 15, no attack |
| Towers | Backdoor | -70% damage taken, +30 HP/s when no enemy creep within 10 |
| Towers | Ramp vs hero | +20% per hit in a row, max +60% |
| Towers | Bastion | 5 s invulnerable, 180 s cooldown |
| Towers | Gold | 100 team + 50 last hit (outer, inner); gate 150 team |
| Heroes | L1 HP / mana | 480-650 / 200-320, by role |
| Heroes | HP / mana per level | +70-95 / +25-35 |
| Heroes | Armor | 1-5, +0.3-0.6 per level |
| Heroes | Damage | 42-58, +2.5-4.5 per level |
| Heroes | Attack interval | 1.3-1.6 s base; windup 30-40% |
| Heroes | Range | melee 1.6, ranged 5.5-6.5 |
| Heroes | Move speed | 5.2-6.0 tiles/s (creeps 4.5) |
| Heroes | Regen | HP 1.5-3 /s, mana 1.0-2.0 /s; shrine pool heals 8%/s |
| Heroes | Projectile speed | 18 tiles/s |
| Formulas | Armor | damage x 15 / (15 + armor) |
| Formulas | Attack speed | base interval / (1 + bonus), bonus cap +200% |
| Formulas | XP to next level | 80 + 60 x (level - 1); cap 12 (4180 total) |
| Formulas | Hero kill XP | 40 + 30 x victim level, shared within 10 |
| Formulas | Hero kill gold | 120 + 12 x victim level + streak (40 per kill above 2, max 240) |
| Formulas | Respawn | 4 + 2 x level (6-28 s); +5 s from 13:00 |
| Economy | Start / passive | 450 gold / 1.5 per s |
| Economy | Items | 6 slots; ~24 items: components 300-500, upgrades 1400-3000 |
| Abilities | Layout | Q W E basics (3 ranks), R ultimate (ranks at 5, 9, 12) |
| Abilities | Cooldowns | basics 5-14 s, ultimate 55-90 s |
| Abilities | CC | 0.8-2.0 s; same control within 6 s at half duration |
| Abilities | Telegraph | 0.4-0.8 s ground marker for areas |
| Neutrals | Camps | 4 per side (2 small, 1 medium, 1 large); first 0:45; respawn 60 s |
| Neutrals | Camp gold | 40 / 65 / 95 |
| Boss | Spawn / respawn | 6:00 / 4:00; 4500 HP, +10% per respawn |
| Boss | Reward | 120 s team buff (creeps +30% dmg and HP, hero regen +20%) + one revive charm |
| Vision | Radii | hero 13 day / 7 night, creep 8, tower 10, ward 11 (180 s, 2 placed) |
| Vision | Fog grid | 1 tile cells, 5 updates/s, line of sight vs cliffs and trees |
| Camera | Projection | orthographic, pitch 50 deg, fixed yaw |
| Camera | View | ~30 x 17 tiles default; zoom 24 / 30 / 38 wide |
| Camera | Render | low-res buffer ~480 x 270, whole-number upscale, pixel-snapped camera |
| Camera | Edge pan | 8 px zone, 28 tiles/s |
| AI | Team layer | every 1 s |
| AI | Hero layer | every 0.25 s, utility scores, 0.1 stickiness |
| AI | Retreat | HP < 35%, tower aggro, or power ratio < 0.7 |
| AI | Fight | power ratio > 1.2 |
| AI | Difficulty | reaction 450 / 280 / 150 ms; last hit 55 / 75 / 92% |
| Perf | Unit budget | ~10 heroes, ~80 creeps, ~24 neutrals, 12 buildings, 200 projectiles |

These are first numbers. A simulation bot (all-bot matches, many seeds) should check match length, first-tower time and comeback rate before tuning by hand.

---

## Sources

- [S1] Liquipedia, Last hit and creep control: https://liquipedia.net/dota2/Last_hit
- [S2] Dota 2 Wiki (Fandom), Lane creeps: https://dota2.fandom.com/wiki/Super_Melee_Creep?cb=1720
- [S3] Dota 2 Wiki (Fandom), Mega Ranged Creep: https://dota2.fandom.com/wiki/Mega_Ranged_Creep
- [S4] Liquipedia, Lane creeps changelogs: https://liquipedia.net/dota2/Lane_Creeps/Changelogs
- [S5] HoN wiki, Creeps: https://hon.gamepedia.com/Hell_Cannon
- [S6] League of Legends Wiki, Minion: https://wiki.leagueoflegends.com/en-us/Minion?oldid=3566113
- [S7] League of Legends Wiki, Farming: https://wiki.leagueoflegends.com/en-us/Farming
- [S8] Engadget, Why last-hitting is important: https://www.engadget.com/2012-06-14-the-summoners-guidebook-why-last-hitting-is-important.html
- [S9] Steam discussion quoting tower priority: https://steamcommunity.com/app/570/discussions/0/3109143313939161073
- [S10] Heroes of the Storm Wiki, Tower: https://heroesofthestorm.fandom.com/wiki/Tower
- [S11] Liquipedia, Fog of war: https://liquipedia.net/dota2/Fog_of_war
- [S12] Dota 2 Notes, Creep aggro: https://medium.com/dota-2-notes/creep-aggro-12f7eb8ce982
- [S13] League of Legends Wiki, Monsters: https://wiki.leagueoflegends.com/en-us/Monsters
- [S14] League of Legends Wiki, Baron Nashor: https://wiki.leagueoflegends.com/en-us/Baron_Nashor_(League_of_Legends)
- [S15] Liquipedia, Tower (Tier 3) and backdoor: https://liquipedia.net/dota2/Tower_(Tier_3)
- [S16] Teamsmurf, Towers and barracks explained: https://teamsmurf.com/dota-2-towers-barracks-explained/
- [S17] StrategyWiki, Dota 2 gameplay: https://strategywiki.org/wiki/Dota_2/Gameplay
- [S18] Dignitas, Turret aggro and target priority: https://dignitas.gg/articles/understanding-turret-aggro-and-target-priority-in-league-of-legends
- [S19] Dota 2 Wiki, Base armor: https://dota2.fandom.com/wiki/Base_armor
- [S20] Liquipedia, Attack speed: https://liquipedia.net/dota2/Attack_speed
- [S21] StrategyWiki, armor formula: https://strategywiki.org/wiki/Dota_2/Gameplay
- [S22] Dota 2 Wiki, Experience points: https://dota2.fandom.com/wiki/Experience_points
- [S23] League of Legends Wiki, Champion level: https://wiki.leagueoflegends.com/en-us/Champion_level
- [S24] League of Legends Wiki, Respawn: https://wiki.leagueoflegends.com/en-us/Respawn
- [S25] Icy Veins, Hotkeys advanced guide: https://www.icy-veins.com/heroes/hotkeys-advanced-guide
- [S26] Blizzard, Hotkey and quick cast improvements: https://news.blizzard.com/en-gb/article/20058189/play-your-way-with-hotkey-and-quick-cast-improvements
- [S27] Ten Ton Hammer, Vision and the day/night cycle: https://www.tentonhammer.com/guides/vision-and-the-day-night-cycle-dota-2
- [S28] Red Bull, Warding tips: https://www.redbull.com/in-en/dota-2-warding-tips-guide
- [S29] Dot Esports, Average League match length: https://dotesports.com/league-of-legends/news/how-long-is-an-average-league-of-legends-match
- [S30] Blizzard Watch, Heroes games shorter: https://blizzardwatch.com/2018/01/05/heroes-games-shorter-latest-update-tuning-changes-coming-soon
- [S31] Pokemon.com, Minute-by-minute guide to Unite battles: https://www.pokemon.com/us/strategy/a-minute-by-minute-guide-to-pokemon-unite-battles
- [S32] Studia Informatica (UPH), MOBA bot with utility list: https://czasopisma.uph.edu.pl/studiainformatica/article/download/190/156/303
- [S33] Paragon bots talk (slides): https://docs.google.com/presentation/d/1949suT5SdXazeJkfOHS5fKT2d4VAhq-t/htmlpresent
- [S34] Game AI Pro chapter on MOBA AI layers: https://www.taylorfrancis.com/books/9780429054969/chapters/10.1201/9780429054969-12
- [S35] Riot Games, Dev: Leveling up bots: https://www.leagueoflegends.com/en-us/news/dev/dev-leveling-up-bots/
- [S36] Blizzard, Under the hood: AI: https://news.blizzard.com/en-us/heroes-of-the-storm/21033994/under-the-hood-ai
- [S37] Valve Developer Wiki, Dota bot scripting: https://developer.valvesoftware.com/wiki/Dota_Bot_Scripting
- [S38] Valve Developer Wiki, camera distance override: https://developer.valvesoftware.com/wiki/Dota_2_Workshop_Tools/Scripting/API/CDOTABaseGameMode.SetCameraDistanceOverride
- [S39] Unreal MOBA kit camera: https://docs.unrealengine.com/udk/Three/MOBAKitPCCamera.html
- [S40] Unity asset, TD/MOBA camera features: https://assetstore.unity.com/packages/tools/camera/tdmoba-camera-pro-36267
- [S41] Unity, Camera 101: choosing a perspective: https://unity.com/blog/video-game-camera-perspectives

Note: several sources are fan wikis and guides. Their numbers change with patches. We use them for scale and shape only.

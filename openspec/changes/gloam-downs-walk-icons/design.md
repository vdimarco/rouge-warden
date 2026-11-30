# Design: walk with the blade, and item icons

## Walking with the blade

### Sources
None of the outside sources fit closely enough to adapt. This part is written from memory of how action games let the feet move during light attacks (a slowed walk while a light swing plays, a planted swing when the stick is let go), and from the game's own code. No code or numbers were copied from another game.

### The cause
`moves.js` `step()` treats a held Attack as a new press every step, and the next hit starts `wind + act + MOVES.chain` after the one before, so with Attack held the lamplighter is never out of a cut. During a cut the body was driven at the lunge's speed over the wind-up and at speed 0 with an acceleration of 400 m/s² after it, with no stick. So it stood for the active time and most of the recovery.

### Decision 1: the stick walks after the lunge
After the wind-up (and through the active time and the recovery) `stride()` steps the body with the stick or keys, as the free walk does, but with `run` and `walk` scaled by the cut's `stride` and with no turn. Because the free walk's own acceleration (36 m/s²) is used, a cut never brakes hard: going from the lunge (4.5 m/s) into the stride is smooth, and the walk after the cut picks up from where the cut left it.

- The wind-up keeps its lunge as it was (distance, speed, the stop 0.25 m short of a target), so reach, damage and timings do not move.
- The facing holds (`turnRate 0`) so the cut points where soft aim put it, and the stick can walk the cut sideways or back.
- With nothing held (`heldDir` null) the old dead stop stays, so a planted cut feels as before and every test with no stick is unchanged.
- In the air the same share steers at the air's pull. Before, a cut in the air braked to nothing, which made a held string at the top of a stair stop at the bottom of it (the browser check found this at the Gaol's spawn).
- A wind-up with no lunge and no target (only a cut begun in the air) walks too; a wind-up whose lunge a near target cut to 0 stays planted.

### Decision 2: the shares
`HITS[].stride`: 0.9 for each cut, 0.8 for the finisher (it is heavier and its recovery is longest). `BLADES[].stride`: 1 for the Lamp blade, the Hook blade and the Twin knives, 0.85 for the Bell maul, multiplied in `bladeHit`. A first try of 0.8 and 0.7 gave the Lamp blade 72% and the Hook blade 66% of the free walk with Attack held, because the wind-up's lunge (4.5 m/s for a cut, 3.9 for the Hook blade's slower wind-up) pulls the average down. 0.9 and 0.8 give:

| Blade, stick full (free 6.40 m/s) | Attack held, before | after | share after | slowest step of a cut, after | as a cut ends, after |
|---|---|---|---|---|---|
| Lamp blade | 1.81 | 4.96 | 78% | 4.50 | 5.76 |
| Hook blade | 1.60 | 4.65 | 73% | 3.86 | 5.76 |
| Twin knives | 2.04 | 5.42 | 85% | 5.40 | 5.76 |
| Bell maul (a press every 20 steps) | 1.24 | 4.02 | 63% | 3.00 | 4.90 |

With the stick tilted 0.55 (free 3.62 m/s) the held string keeps 91 to 114% of the walk (the lunge is faster than a light walk); before it was 1.6 to 2.0 m/s and every cut stopped dead. The Bell maul's held Attack is its slam, so with Attack held it does one cut and then walks free, as before.

The Hook blade stays a little under 75% because its wind-up lunge is slower; raising its share past 1 would make its walk faster than the free walk after the lunge, so it stays at 1.

### Decision 3: the legs
`play.js` `walkParts` gives `strideK` (the walk's `moveK`) only while `moves.js` sets `s.stride`, and `actPoseOf` mixes 80% of it into the swing's legs. So the feet step in a walked cut and do not slide, and a standing or lunging cut shows its own legs as before. No camera code changes.

### Fairness
The foes' bodies still push the lamplighter apart (`foes.js` "bodies push apart"), so walking into a foe during a cut does not push through it. The fair-fight test "no endless flinch" mashes Attack and walks at the nearest Snuffer. With the walk it met a braced Snuffer whose hook landed 6 steps after its brace ran out, which the old check counted as "hit in the last second and not braced". The hook was fair: the cut found the Snuffer braced, so it never flinched. The check now counts a hook as braced when the last cut on that Snuffer found it braced.

### Pacing
The pacing bot presses Attack while it walks at foes (`gloam-downs-bot.mjs`, `gloam-downs-bossbot.mjs`), so it walks during its cuts now. `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 <skill> 1`:

| Skill 0.3 | before | after |
|---|---|---|
| first runs that reach place 2 | 50 of 60 (83%) | 58 of 60 (97%) |
| first runs that reach place 3 | 37 of 60 (62%) | 56 of 60 (93%) |
| median first-win run | 2 | 2 |
| runs won | 254 of 488 (52%) | 295 of 428 (69%) |
| damage taken a run (mean) | 560 | 501 |
| death rate at places 1 to 5 | 10.2, 10.0, 13.7, 9.9, 15.6% | 1.9, 1.7, 7.8, 9.7, 11.7% |
| winning run (median) | 5.57 min | 5.19 min |

| Skill 0.5 | before | after |
|---|---|---|
| first runs that reach place 2 | 60 of 60 | 60 of 60 |
| first runs that reach place 3 | 60 of 60 | 59 of 60 |
| median first-win run | 1 | 1 |
| runs won | 341 of 368 (93%) | 347 of 366 (95%) |
| damage taken a run (mean) | 381 | 291 |
| winning run (median) | 5.90 min | 5.51 min |

The game is not harder at skill 0.3; it is clearly easier, mostly in the first two places, where the bot now keeps up with the Snuffers it chases instead of stopping after each cut. At skill 0.5 one first run of 60 died before place 3 (deaths at place 3 fell from 6 to 1 over all runs), which is within the bot's spread. Whether the early places should get some of that challenge back is left to a later pacing pass; this change does not retune the foes.

## Icons

### Sources
No outside source was read for this change; it is written from memory. The rules it follows are common icon-design guidance: draw on a small fixed grid, keep one stroke weight, prefer a filled silhouette to fine detail at small sizes, give each family a shared frame so it reads before its detail does, and check every icon at the smallest size it is shown. The look is the game's own: the touch buttons' icons (archived change `2026-11-29-gloam-downs-touch`, "The look") and the HUD's colour corners and tier pips (`2026-11-29-gloam-downs-hub`). Nothing is copied from another game.

### Decision 1: one sprite, built by a module
`icons.js` holds a drawing for each item id and builds every symbol once at load into `SYMBOLS` and `SPRITE`; `main.js` calls `mountIcons()` to put the sprite in the page. A module, not markup in `index.html`, so the Node test reads the same symbols the page draws, and the helpers keep the line widths honest. Symbol ids are `ic-<kind>-<id>` because ids repeat across kinds (the Moth wisp and the Moth lamp relic, the Ember tongue wick and its unlock). The controls (attack, roll, jump, heal, off) keep their line icons in `index.html`; the old off-hand and ability line icons are gone and the touch buttons use the sprite.

### Decision 2: the look
- A 24 unit grid. Every symbol is one group with a dark ink outline (`#17110c`, 1.6 units); no line is under 1.2 units after scaling (`ICON_STATS.minLine` is 1.3), so at 20 px nothing turns to a hairline.
- The main fill is `currentColor`, set on each icon to the item's colour family: Flame `#ff9a4a`, Ward `#8fd6a0`, Gloam `#a99cff`, or the kind's own amber when it has none. Materials stay fixed: steel, iron, wood, wax, brass, fire and a pale light.
- Shapes, by kind:

| Kind | Shape language | Count |
|---|---|---|
| Blades | their silhouette as in `blade-looks.js`: the broad cleaver, the long blade with the hook turned back, two crossed knives, the bell head on a haft | 4 |
| Off-hands | what they are: a round shield with a boss, an iron cuff, a sling with its stone, a fire pot, a chain, a hooded lamp with its cone | 6 |
| Abilities | their effect: a lantern bomb, a smoke cloud and a step, a snare, a moth, a crook, a rime star, a flash, a pour, a bell on a shield, a whip of fire, a fan of shards, an oil pool, tacks, a ringing bell, a dome, a post lamp, shutters, three moths, a blink | 19 |
| Panes | a lead frame round a glass in the pane's colour, its gift in light | 14 |
| Wicks | the gift, with a small lit candle in the bottom right | 13 |
| Wares | the thing (a mantle, a flask, a cup, a pouch, a belt, an eye, a window, a whetstone, a horn lamp), with a small up mark | 11 |
| Unlocks | the thing, with a small open lock | 9 |
| Keys | a brass key with the move in its bow | 3 |
| Relics | a brass medallion with the gift in light | 12 |
| Sparks (colours) | a flame, a shield, a diamond with a moon | 3 |
| Tiers | one, two and three flames | 3 |
| Traits | a dark rune diamond with the gift in light | 10 |
| Ember levels 0 to 5 | a coal with a flame that grows | 6 |
| The run's things | glim, a wisp, a flask, a cache, a pattern lamp, a spark, an ability lamp | 7 |

### Decision 3: where it shows
The item's icon replaces the category glyph inside the existing mark (`hud-gear.js gearMark`), so every row that already had a mark gets its icon with no new layout: the station rows and quick list, the shrine's wares, patterns and panes, the unlocks, the keys, the compare toast and the Gear list. The mark keeps the colour edge, the colour's corner shape and the tier pips, so it still reads on a grey screen. The mark grows from 16 or 22 px to 26 px with a 22 px icon. Elsewhere: the HUD tiles (about 26 px at 32 px tiles), the lamp cards (a 32 px icon in a wider glass, over a dimmed flame), a 24 px icon at the front of a pick-up toast (`toastIcon` finds the item the toast names), the relic marks, the colour row, the Ember buttons and the recap's patterns. The recap's and win card's sparks keep their hues with no icon: at 320x640, 844x390 and 800x600 the extra width wraps the row and the card no longer fits (`gloam-downs-screens.e2e.mjs`).

### Decision 4: how to use it
`useOf(kind, id, slot, input)` gives the key or button and a short line: keys `V` for the off-hand and `F` or `G` for the abilities; a pad `RB`, `LB` or `LT`; touch the button's own word (PARRY, BOMB). The line is a short order of at most 48 characters ("raise just before a blow to parry"); the item's longer rule still follows it. It shows in the Gear list, the off-hand stand, the ability post and the quick list, and the HUD's off-hand tile shows its key as the ability tiles do. The help lines name the off-hand on keys and touch, and the pad line is fixed: in a run RB is the off-hand and R3 faces the foe (`input.js`).

### Checks
- `gloam-downs-icons.test.mjs`: every id in `BLADES`, `OFFHANDS`, `ABILITIES`, `PANES`, `WICKS`, `UPGRADES`, `UNLOCKS`, `LAMP_KEYS`, `RELICS`, `COLOURS`, `TIERS`, `TRAITS`, `EMBER` and the run's things (with `PRIZES`) has its symbol, and no symbol is left over; each has the ink outline, a fill or a coloured cased line and its own drawing; the thinnest line is 1.2 units or more; the marks and the Gear list draw the icons; the use lines for every input; the toasts' icons. On the code before the change it fails at once (no `icons.js`).
- `gloam-downs-icons.e2e.mjs`: at the six layouts (360x640 with reduced motion), every item row of the quick list, the Gear list and the wick cards shows its icon at 20 px or more, inside its row and over none of its words; rows with buttons and their buttons are 44 px or more; the HUD and the touch buttons draw the held items. On the code before the change it fails (no item row has an icon).

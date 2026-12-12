# Hollow Crown: design bible

Role: world designer and game director. Date: 2026-12-06.
Inputs: `research/gameplay.md`, `research/rendering.md`, `research/engine.md`.

This file is the single source of truth for what Hollow Crown is. Builders and critics check their work against it. When a number here changes, change it here first and log the change in `log/HISTORY.md`.

Units: distances in **tiles** (1 tile = about 1 m, a hero's body width). Times in seconds unless written m:ss. Ability ranks are written `a / b / c` (rank 1 / 2 / 3).

Originality rule: every name, hero, kit, item, place and creature below is our own. Genre structure (three lanes, towers, waves, camps, a boss) is shared by the genre; nothing else is borrowed.

---

## 1. Pitch

Hollow Crown is a short, readable lane battle for the browser. Five heroes against five heroes fight over a valley where a giant ring of sky-glass once fell and split. The warm lamp-folk of the **Emberhold** want to relight the broken Crown and end the long nights. The moth-kin and root-spirits of the **Veilwood** live by night and moonglow, and want the Crown to stay dark. You pick one of six heroes, take a lane beside four bot allies, last-hit creeps, take camps and a lava-lit boss, push through three lanes of towers, and break the enemy's Crownstone in 11 to 15 minutes. Everything is a small, lit 3D world drawn as crisp pixel art: toon-banded light, 1px outlines, colored light pools from torches, crystals, lava and spells, and a day-night cycle that changes how far you can see.

---

## 2. World and story

### 2.1 The Crown
Long ago a ring of glass and stone, sixty paces across, fell from the sky into the valley of **Ardenmere**. It struck at the valley's centre, rolled, and left a straight black scar across the land (the **Crownscar**, today's middle lane). The ring cracked and stands half-buried at the centre, an arch over the river. Its hollow core once held a living light, the **Heartlight**.

When the ring broke, the Heartlight split into two shards and rolled to the valley's two far corners:
- the warm, amber **Hearthstone**, found by the lamp-folk in the south-west;
- the cold, teal-violet **Bloomstone**, found by the forest-kin in the north-east.

Each people built its home around its shard. Together the two shards are called the **Crownstones**. The legend says: bring both shards together inside the ring and the Crown is whole again, and its keeper decides whether Ardenmere has endless day or endless night.

### 2.2 Why they fight
- The **Emberhold** suffer the valley's long nights. Their crops fail and their kilns go cold. They believe a relit Crown means day without end and safety forever.
- The **Veilwood** are night-born. Their moth-folk navigate by moonlight, their fungus and crystals glow only in the dark, and full daylight would burn them. They believe a relit Crown would kill their forest.
- Neither side is evil. Both are desperate. Each battle is a march to break the other's Crownstone and carry its pieces to the ring.
- In game terms: breaking the enemy Crownstone wins the match. The victory screen shows the winning shard carried into the ring and the sky changing to endless day (Emberhold) or endless night (Veilwood).

### 2.3 The third power
Under the ring, where the Heartlight first spilled, the ground still burns. A great beast of black glass and magma, **Cindermaw**, grew there, feeding on light that leaked from the Crown. A shard of the ring is fused to its back like a crown of its own. Whoever kills it takes a spark of the Heartlight for a short time (the boss reward).

### 2.4 Tone
Storybook and warm, not grim. Small brave figures in a big lit diorama. Humor in idle animations and item names. No gore: units break into pixel shards, embers or spores when they die.

---

## 3. Factions

Rule for readability: **warm vs cool**. Every Emberhold thing has warm light inside it (amber, orange, gold). Every Veilwood thing has cool light inside it (teal, cyan, violet). Team health bars use their own colors (section 13) so allies and enemies read at a glance whatever faction you play.

### 3.1 The Emberhold (south-west, plays first by default)
- People: lamp-folk, kiln-builders, glassblowers, wick-makers. Mostly human, short and sturdy.
- Shape language: **round and squat**. Circles, domes, barrels, chimneys, arches. Heavy bases, small heads. Clay, brick, brass, iron, leather, quilted cloth.
- Light language: every building and unit carries **fire inside**: kiln mouths, lanterns, braziers, candle hats. Light is warm, flickering, low to the ground.
- Banners: crimson cloth with a brass ring sigil (an open circle with a flame in it).
- Sound: plucked strings, hand drums, low brass, crackling fire, hammer on anvil.

Faction color key (hex):

| Name | Hex | Use |
| --- | --- | --- |
| Soot | `#2b1d1a` | outlines on warm objects, deepest shadow |
| Dark clay | `#5a2e22` | shadow band of clay and brick |
| Terracotta | `#9c4a2f` | main body of buildings and units |
| Fired clay | `#c8703f` | lit band of clay |
| Amber | `#e8a15a` | highlights, light pools |
| Lamp gold | `#ffd27a` | flames, glow cores, UI accents |
| Flame white | `#fff1c9` | hottest glow, rim highlights |
| Banner crimson | `#7a1f24` | cloth, banners, team cloth |
| Brass | `#b8862f` | metal trims, helmets, shop |
| Iron | `#4a4f57` | weapons, tools, rivets |

### 3.2 The Veilwood (north-east)
- People: moth-kin, root-spirits, crystal singers. Tall, thin, part animal or part plant.
- Shape language: **tall and thin**. Spires, curves, antlers, wings, hanging pods, long limbs. Small feet, tall heads. Bark, moss, crystal, silk, chitin.
- Light language: light glows **from within** as lines and spots: veins in bark, eye-spots on wings, crystal cores, fungus caps. Light is cool, steady, pulsing slowly.
- Banners: violet silk with a teal crescent sigil (a crescent holding a seed).
- Sound: glass harmonica, choir pads, wooden flutes, chimes, rustling leaves, crickets.

Faction color key (hex):

| Name | Hex | Use |
| --- | --- | --- |
| Night bark | `#10131f` | outlines on cool objects, deepest shadow |
| Deep blue | `#23304a` | shadow band of bark and robes |
| Violet shadow | `#3c2a5a` | silk shadow, wing undersides |
| Violet | `#6a4a9a` | main cloth, wings |
| Spore violet | `#b07aff` | spore glow, magic |
| Dark moss | `#2f5a3a` | moss shadow |
| Moss | `#4f8a48` | moss lit band |
| Teal glow | `#5ff2e0` | crystals, veins, glow cores |
| Glow white | `#c8fff4` | hottest glow, rim highlights |
| Stone | `#8a8f96` | rock, Gorrum's fists, tower bases |

---

## 4. Heroes

Ten heroes, five per faction. The first six (4.1 to 4.6) are one per role; the R5 wave (4.8 to 4.11) adds two a faction and fills the roles that were missing: a support saver, a mobile assassin, a ranged siege and a zone controller. Bots draw from all ten (a hero may appear on both teams; the mirror copy wears the other team's ring color under its feet).

Shared rules (from research): level cap 12; Q W E have 3 ranks; R has 3 ranks at levels 5, 9 and 12; one skill point per level. Armor: damage x 15 / (15 + armor). Magic resist 15% base. Projectiles 18 tiles/s. Melee range 1.6. Attack windup 35% of the interval. Each hero also has one **trait** (always on, no slot, no rank).

Every hero carries a **personal light** (a point light that moves with them). This sells the lighting engine and helps the player find their hero at night.

Clips every hero needs (made from video references, then keyed into rigs): idle, run, attack A, attack B, cast Q, cast W, cast E, cast R (or channel loop), hurt flinch, stunned loop, death, victory, recall (going home).

### 4.1 Brannoc, the Kilnwarden (Emberhold, tank and initiator, melee)
- Silhouette: very wide and short, barrel chest, stubby legs. A round clay **kiln on his back** with a glowing mouth and a short chimney puffing pixel smoke. Carries a huge iron **coal shovel**. Readable from far away as a dome with a glowing dot.
- Colors: terracotta `#9c4a2f`, soot `#2b1d1a`, brass `#b8862f`, kiln glow `#ff8a2a`.
- Personal light: kiln mouth, orange `#ff8a2a`, radius 3.5, flickers.
- Stats: HP 650 (+95), mana 220 (+25), armor 4 (+0.6), damage 48 (+3.0), attack interval 1.6, range 1.6, move 5.2.
- Trait **Heavy Frame**: cannot be knocked back; takes 10% less damage from towers.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Shovelful of Coals | point, circle radius 2.5, telegraph 0.4 s | Flings coals; enemies hit burn for 3 s (15 / 20 / 25 per s) and are slowed 20% for 2 s | 70 / 120 / 170 | 7 | 9 | 80 |
| W | Bellows Blast | direction, cone 90 deg, length 4 | Pumps the kiln; pushes enemies back 2.5 tiles | 50 / 90 / 130 | 4 | 12 | 90 |
| E | Banked Heat | passive | Each hit he takes from a hero or tower gives 1 Heat (max 10). At 10 Heat his next attack bursts in radius 2 and stuns 0.8 s, then Heat resets | 60 / 100 / 140 (burst) | 2 | none | none |
| R | Furnace Drop | point, circle radius 3.5, leap | Leaps through the air and lands; stuns enemies in the circle, leaves burning ground for 3 s (30 per s) | 150 / 250 / 350 | 8 | 80 / 70 / 60 | 150 / 175 / 200 |

### 4.2 Sela Quickwick, the Lamplighter (Emberhold, ranged carry)
- Silhouette: slim and upright. A tall stovepipe hat with a **lit candle** on top. Long crimson coat that flares at the hem. A brass **lantern crossbow** held at the hip.
- Colors: coat crimson `#a3242e`, cream `#f3dfb0`, brass `#b8862f`, flame `#ffd36b`.
- Personal light: the candle, gold `#ffd36b`, radius 3, small and steady.
- Stats: HP 500 (+75), mana 240 (+28), armor 2 (+0.4), damage 52 (+4.2), attack interval 1.4, range 6.5, move 5.6.
- Trait **Candlehat**: her night vision is 9 tiles instead of 7.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Fuse Bolt | direction skillshot, width 0.8 | Bolt sticks in the first enemy hit, then pops after 0.8 s for 50% more damage in radius 1.5 | 80 / 130 / 180 | 10 | 8 | 70 |
| W | Flare | point, circle radius 6 | Throws a flare that burns 6 s: lights and reveals the area (also brush). Enemies inside take extra damage from Sela | +10% / 15% / 20% | 12 | 20 | 60 |
| E | Quick Step | direction dash | Dashes 3.5 tiles; her next attack within 3 s deals bonus damage | +40 / 70 / 100 | 3.5 | 11 / 9 / 7 | 50 |
| R | Wickstorm | direction channel, cone 60 deg, length 8, up to 2.5 s | Fires 10 bolts spread across the cone; each hits the first enemy it meets. Moving or a stun ends it | 45 / 65 / 85 per bolt | 8 | 75 / 65 / 55 | 120 / 150 / 180 |

### 4.3 Oriel, the Glasswright (Emberhold, support, ranged)
- Silhouette: an old, hunched glassblower. Leather apron, round brass goggles pushed up, a **long blowpipe** with a glowing glass bead on its end, used like a staff. Bulky shoulders, thin legs.
- Colors: leather `#6b4a32`, apron `#4a3a30`, glass amber `#f2b45a`, glass highlight `#fff4d6`, brass `#b8862f`.
- Personal light: the glass bead, warm white `#fff4d6`, radius 3.
- Stats: HP 480 (+70), mana 320 (+35), armor 1 (+0.3), damage 40 (+2.5), attack interval 1.5, range 5.5, move 5.3.
- Trait **Warm Breath**: allies he heals or shields gain 10% move speed for 1.5 s.

| Key | Name | Targeting | Effect | Damage / heal | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Lens Beam | line, width 1, 0.5 s focus then fires | A focused beam of light. Damages enemies on the line and heals allies on the line | 90 / 150 / 210 dmg; 60 / 100 / 140 heal | 9 | 10 | 90 |
| W | Glass Bulwark | unit, ally (or self) | Wraps an ally in glass for 4 s that absorbs damage. When it breaks, shards hit enemies in radius 2 | shield 100 / 160 / 220; shards 40 / 70 / 100 | 7 | 14 | 80 |
| E | Molten Bead | point, circle radius 1.5 | A glob of hot glass that roots enemies | 40 / 70 / 100; root 1.0 / 1.3 / 1.6 s | 8 | 13 | 85 |
| R | Prism Dome | point, circle radius 4 | Raises a glass dome for 4 / 5 / 6 s. Allies inside heal each second. Enemy projectiles (attacks and skillshots) cannot cross the dome wall | heal 50 / 75 / 100 per s | 6 | 90 / 80 / 70 | 150 / 175 / 200 |

### 4.4 Mirrow, the Duskmoth (Veilwood, assassin, melee)
- Silhouette: thin and hunched, a hooded body wrapped in **folded moth wings** like a cloak; the wings snap open on casts and show two big eye-spots. Two **hooked sickle claws**. Feathery antennae plume above the hood.
- Colors: violet shadow `#3c2a5a`, dusty lilac `#8d74b8`, eye-spot teal `#4fe0d0`, pale fur `#e8e0d0`.
- Personal light: the eye-spots, teal `#4fe0d0`, radius 2 (dim on purpose: she is a night hunter).
- Stats: HP 520 (+80), mana 230 (+26), armor 3 (+0.4), damage 54 (+4.0), attack interval 1.35, range 1.6, move 5.8.
- Trait **Night-born**: at night, +10% move speed and +8% damage.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Dust Veil | no target, circle radius 3 around her | Shakes wing dust: enemies inside miss 50% of attacks for 2 s. Mirrow turns hidden for 1.5 / 2 / 2.5 s (attacking or casting reveals her) | none | 3 | 14 | 75 |
| W | Hook Rend | unit, enemy | Two quick slashes; the second applies a bleed for 4 s (10 / 15 / 20 per s) | 50 / 85 / 120 per slash | 1.8 | 6 | 50 |
| E | Moth Flit | point blink | Blinks to a point. At night: +2 range and half cooldown | none | 6 / 7 / 8 | 12 / 10 / 8 | 60 |
| R | Lampsnuffer | unit, enemy hero | Dives onto the target and snuffs its light: target's vision drops to 2 tiles and it is silenced for 1.5 / 2 / 2.5 s. Bonus damage: 10% of the target's missing HP | 120 / 200 / 280 | 5 | 70 / 60 / 50 | 120 / 140 / 160 |

### 4.5 Gorrum, the Rootfist (Veilwood, bruiser, melee)
- Silhouette: a tall, hunched tree-ape that **knuckle-walks** on two huge arms ending in **stone fists**. Small head with a crown of moss and two short antler branches. Teal cracks glow along his bark.
- Colors: bark `#5a4433`, moss `#4f8a48`, stone `#8a8f96`, crack glow `#5ff2e0`.
- Personal light: crack glow, teal `#5ff2e0`, radius 3, slow pulse.
- Stats: HP 620 (+92), mana 200 (+24), armor 3 (+0.5), damage 56 (+3.8), attack interval 1.5, range 1.6, move 5.4.
- Trait **Deep Roots**: +2 HP regen per s after standing still for 1 s.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Root Snare | direction skillshot, width 1.2 | Roots race along the ground; the first hero hit is rooted and dragged 2 tiles toward Gorrum | 60 / 100 / 140; root 1.0 / 1.3 / 1.6 s | 8 | 11 | 80 |
| W | Stonefall Slam | no target, circle radius 2.8 around him | Slams both fists; enemies are slowed 35% for 1.5 s | 70 / 120 / 170 | 2.8 | 7 | 60 |
| E | Overgrowth | toggle | While on: regen 2% / 4% / 6% of max HP per s, move speed -15%, drains 8 mana per s | none | self | 2 (toggle) | 8 per s |
| R | Elder Rising | no target, self | Grows to 1.5x size for 8 / 10 / 12 s: +30% damage, +300 / 450 / 600 max HP, attacks cleave 50% in a 1.8 tile cone, immune to slows | none | self | 85 / 75 / 65 | 100 / 125 / 150 |

### 4.6 Wren, Choir of Shards (Veilwood, mage, ranged)
- Silhouette: tall and narrow, a **bell-shaped layered robe** that hides the feet (glides when running). A crystal **tuning-fork staff**. Three small crystal shards **orbit the head** like a halo.
- Colors: midnight blue `#1f2a4a`, ice white `#e6f4ff`, crystal cyan `#6fe6ff`, violet `#b07aff`.
- Personal light: the orbiting shards, three tiny cyan lights `#6fe6ff`, radius 1.5 each.
- Stats: HP 470 (+68), mana 320 (+34), armor 1 (+0.3), damage 42 (+2.8), attack interval 1.5, range 6, move 5.3.
- Trait **Resonance**: every 4th ability cast refunds 30 mana.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Resonant Shard | direction skillshot, width 0.8, pierces | A shard flies through all enemies on the line and marks them Resonating for 3 s | 80 / 130 / 180 | 11 | 7 | 70 |
| W | Echo Note | point, circle radius 2.2, telegraph 0.6 s | A ring of sound lands after 0.6 s. Resonating enemies are stunned 1.0 s and lose the mark | 90 / 150 / 210 | 9 | 11 | 95 |
| E | Shatterward | no target, self | A crystal shell absorbs damage for 2.5 s. When it breaks or ends, it bursts in radius 2 and slows enemies 40% for 1.5 s | shield 80 / 130 / 180 | self | 16 | 60 |
| R | Grand Chord | point, circle radius 5, channel 2 s | Three pulses of sound, one every 0.66 s. The last pulse stuns 1.0 s. A stun or a move order ends the channel | 110 / 170 / 230 per pulse | 10 | 90 / 80 / 70 | 160 / 190 / 220 |

### 4.8 Pell Sootstep, the Flue Runner (Emberhold, mobile assassin, melee)
- Silhouette: small and quick, a chimney sweep. A flat cap with smoked goggles, a red kerchief over the mouth, a soot sack on the back, and a **flue brush** with a live coal in the bristles. Reads as a low shape with a red dot at the brush end.
- Colors: soot `#2a2630`, ash `#433d4a`, kerchief red `#c8402a`, coal `#ff6a3a`.
- Personal light: the coal in the brush, `#ff6a3a`, radius 2, flickers.
- Stats: HP 540 (+80), mana 230 (+26), armor 3 (+0.4), damage 53 (+4.0), attack interval 1.35, range 1.6, move 5.7.
- Trait **Clean Sweep**: every kill (creep or hero) halves what is left of Rooftop Hop's cooldown and gives 15 mana.
- Combos: Sela's Flare and Pell's soot both raise the damage a target takes; Brannoc's Furnace Drop stun gives Chimney Fall a still target; Oriel's Molten Bead root sets up Flue Dash.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Flue Dash | direction, line width 1.2, length 5 | Hits every enemy on the line and soots it (it takes 10 / 15 / 20% more damage from Pell for 4 s), then Pell dashes down the line (a body stops him) | 60 / 100 / 140 | 5 | 10 / 9 / 8 | 65 |
| W | Soot Cloud | no target, circle radius 2.5 around him | A burst of soot: enemies are sooted and slowed 30% for 1.5 s | 50 / 80 / 110 | 2.5 | 12 / 11 / 10 | 70 |
| E | Rooftop Hop | point blink | A short blink | none | 5 / 6 / 7 | 15 / 13 / 11 | 50 |
| R | Chimney Fall | point, circle radius 2, leap 0.5 s | Leaps and lands; enemies in the circle are hit and rooted 0.6 s. Enemies under 35% HP take a second hit | 150 / 230 / 310 (+90 / 140 / 190 under 35%) | 8 | 70 / 60 / 50 | 120 / 140 / 160 |

### 4.9 Hesper Slagwright, the Foundry Keeper (Emberhold, zone controller, ranged)
- Silhouette: tall and square, an iron hood with a slit visor, a heavy leather apron, and a **ladle staff** with a crucible of molten slag at the top. Reads as a dark block with a bright cup.
- Colors: iron `#48464c`, apron `#6a4a30`, slag `#e8702a`, molten `#ffb02e`.
- Personal light: the crucible, `#ffb02e`, radius 3, flickers.
- Stats: HP 510 (+72), mana 310 (+34), armor 1 (+0.3), damage 45 (+2.6), attack interval 1.5, range 5.5, move 5.3.
- Trait **Slag Skin**: +2 armor; her attacks slow 15% for 0.8 s.
- Combos: Gorrum's Root Snare and Oriel's Molten Bead hold enemies in her pools; Brannoc's Bellows Blast pushes them into Foundry Floor; Firebreak's silence stops a channel (Wren's Grand Chord, Sela's Wickstorm) and a blink out.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Slag Pour | point, circle radius 2 | A pool of slag for 4 s; enemies inside take damage every 0.5 s and are slowed 30% | 12 / 18 / 24 per 0.5 s | 8 | 11 / 10 / 9 | 80 |
| W | Kiln Ring | point, circle radius 2.5, telegraph 0.8 s | The ground glows, then a ring of fire roots everything inside | 70 / 110 / 150; root 1.0 / 1.25 / 1.5 s | 8 | 14 / 13 / 12 | 95 |
| E | Firebreak | direction, line width 1.6, length 8 | A line of sparks; enemies on it are silenced | 50 / 80 / 110; silence 1.0 / 1.25 / 1.5 s | 8 | 16 / 14 / 12 | 85 |
| R | Foundry Floor | point, circle radius 4.5 | A wide floor of slag for 5 / 6 / 7 s; enemies inside take damage every 0.5 s and are slowed 35% | 22 / 30 / 38 per 0.5 s | 9 | 85 / 75 / 65 | 150 / 175 / 200 |

### 4.10 Fenna, the Silk Mender (Veilwood, support saver, ranged)
- Silhouette: a moss bell skirt and a leaf hood, a **spindle staff** with a glowing ball of silk, and three small silk cocoons floating like a halo. Glides like Wren, but rounder and lower.
- Colors: moss `#4f8a48`, bark `#5a4433`, silk `#e8e6d8`, silk glow `#c8fff4`.
- Personal light: the silk ball, `#c8fff4`, radius 2.5, slow pulse.
- Stats: HP 480 (+70), mana 320 (+35), armor 1 (+0.3), damage 38 (+2.4), attack interval 1.5, range 5.5, move 5.4.
- Trait **Silk Sense**: +2 vision and +0.5 mana regen.
- Combos: Cocoon saves Mirrow or Pell after a dive; Snare Silk holds a target for Wren's Echo Note or Hesper's Kiln Ring; Shroud Weave covers Gorrum's Elder Rising fight.

| Key | Name | Targeting | Effect | Heal / damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Mending Thread | unit, ally hero (or self) | Heals now, then heals each second for 4 s | 90 / 140 / 190 now; 15 / 22 / 30 per s | 8 | 9 / 8 / 7 | 80 |
| W | Snare Silk | direction skillshot, width 1 | A ball of silk that hits the first enemy and roots it | 70 / 105 / 140; root 1.0 / 1.25 / 1.5 s | 9 | 13 / 12 / 11 | 85 |
| E | Cocoon | unit, ally hero (or self) | Removes basic debuffs, then wraps the ally for 1.25 s: it cannot be hurt and cannot act. It opens with a heal | heal 60 / 100 / 140 | 7 | 24 / 20 / 16 | 90 |
| R | Shroud Weave | no target, circle radius 6 around her, channel 2 s | Four pulses, one every 0.5 s: allied heroes inside heal and take 25 / 32 / 40% less damage until the next pulse. A stun or a move order ends it | 45 / 65 / 85 per pulse | 6 | 90 / 80 / 70 | 150 / 175 / 200 |

### 4.11 Ossery, the Seed Mortar (Veilwood, ranged siege)
- Silhouette: a squat beetle with thin legs, a dome shell, and a **seed mortar** grown from the moss on its back. Reads as a low dome with a tube pointing up.
- Colors: shell `#2f5a55`, bark `#3a2a20`, seed `#d8a040`, muzzle glow `#7af2c0`.
- Personal light: the mortar muzzle, `#7af2c0`, radius 2, slow pulse.
- Stats: HP 540 (+78), mana 260 (+28), armor 2 (+0.4), damage 45 (+3.6), attack interval 1.6, range 7, move 5.1.
- Trait **Long Stalk**: +1 attack range.
- Combos: Gorrum's root and Oriel's Molten Bead hold targets under Thornfall; Hesper's pools and the Burr Field slow the same lane; Dig In out-ranges towers when allies hold the wave.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Seed Lob | point, circle radius 1.8 | A seed arcs to the point and bursts | 70 / 110 / 150 | 11 | 8 / 7 / 6 | 75 |
| W | Burr Field | point, circle radius 2.5 | Burrs for 5 s: enemies inside take damage every 0.5 s and are slowed 30% | 10 / 15 / 20 per 0.5 s | 9 | 15 / 14 / 13 | 80 |
| E | Dig In | no target, self | Braces for 5 s: 75% slower, +2 / 2.5 / 3 attack range and +15% damage (R6: was a root; bots stood still in it) | none | self | 16 / 14 / 12 | 50 |
| R | Thornfall | point, circle radius 4, telegraph 1.0 s | The ground is marked for 1 s, then five volleys land 0.3 s apart | 45 / 70 / 95 per volley | 16 | 80 / 70 / 60 | 130 / 155 / 180 |

### 4.12 Corran Bellhammer, the Anvil Bell (Emberhold, bruiser, melee)
- Silhouette: a broad bell-founder in a leather apron, a bronze bell for a helm, an anvil slung on his back and a long bell hammer. Reads as a round bell on wide shoulders with a long hammer.
- Colors: coat `#4a3a34`, bronze `#b8862f`, iron `#8a8f96`, ember `#ffb84a`.
- Personal light: the ember in the hammer head, `#ffb84a`, radius 2.5, flicker.
- Stats: HP 660 (+90), mana 210 (+24), armor 3 (+0.5), damage 59 (+3.7), attack interval 1.6, range 1.6, move 5.4.
- Trait **Ringing Iron**: each attack dents the target's armor by 2 for 3 s.
- Combos: Bell Rush into Great Peal stuns twice in a row; Hesper's Kiln Ring and Hollin's Grove Hold keep a crowd inside the Peal.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Toll Strike | direction, cone 70 deg | A wide swing that hurts and slows 30% for 1.5 s | 75 / 120 / 165 | 3.5 | 9 / 8 / 7 | 70 |
| W | Anvil Ward | no target, self | A shield for 3 s. When it breaks it rings out: enemies within 2.2 are hurt and slowed 30% | shield 110 / 170 / 230; ring 60 / 95 / 130 | self | 16 / 14 / 12 | 80 |
| E | Bell Rush | direction, dash 5 | Dashes, then a ring round him (radius 1.8) hurts and stuns 0.6 s | 50 / 80 / 110 | 5 | 14 / 13 / 12 | 75 |
| R | Great Peal | no target, circle radius 4 | One blow on the ground: every enemy within 4 is hurt, stunned 1 s, then slowed 30% for 2 s | 150 / 230 / 310 | self | 85 / 75 / 65 | 120 / 140 / 160 |

### 4.13 Ysolde Ashreader, the Ember Scribe (Emberhold, mage, ranged)
- Silhouette: a tall, thin scribe in a long wine-red robe, a pointed charcoal hood, a burnt book on a chain at her hip and a tall quill staff with an ember at the nib. Reads as a pointed hood on a straight robe with a tall feather.
- Colors: robe `#5a2030`, scarf `#e8d8b0`, ember `#ff7a3a`, hood `#2a2030`.
- Personal light: the ember nib, `#ff7a3a`, radius 2.5, flicker.
- Stats: HP 510 (+68), mana 320 (+34), armor 1 (+0.3), damage 49 (+2.9), attack interval 1.5, range 6, move 5.3.
- Trait **Kindled Ink**: +10% spell damage.
- Combos: Ember Mark before Burning Page; Hush Seal on a caster who channels (Fenna's Shroud Weave of the other side, Wren's Grand Chord).

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Cinder Script | direction skillshot, width 0.8 | A line of burning script: the first enemy hit burns for 3 s | 85 / 135 / 185; burn 16 / 24 / 32 a second | 10 | 8 / 7 / 6 | 75 |
| W | Hush Seal | point, circle radius 2, telegraph 0.5 s | The ground glows, then hurts and silences | 75 / 120 / 165; silence 1.2 / 1.5 / 1.8 s | 8 | 14 / 13 / 12 | 95 |
| E | Ember Mark | unit, enemy hero | The hero takes 15 / 20 / 25% more damage for 4 s | 55 / 80 / 105 | 8 | 15 / 13 / 11 | 60 |
| R | Burning Page | point, circle radius 3.5, telegraph 0.8 s | The page is marked, then burns three times 0.6 s apart | 85 / 130 / 175 per burn | 10 | 85 / 75 / 65 | 160 / 190 / 220 |

### 4.14 Dace Kettleback, the Boiler Gunner (Emberhold, ranged siege)
- Silhouette: a lean gunner bent under a riveted copper boiler with a chimney, a round leather cap with goggles, and a stubby iron cannon at the hip. Reads as a tall round tank with a pipe behind the head and a thick barrel forward.
- Colors: oilskin `#6a6870`, rust scarf `#9c4a2f`, copper `#b8762f`, steam glow `#ffd080`.
- Personal light: the cannon muzzle, `#ffd080`, radius 2, flicker.
- Stats: HP 540 (+78), mana 250 (+28), armor 2 (+0.4), damage 48 (+3.6), attack interval 1.6, range 7, move 5.1.
- Trait **Scald Shot**: every attack splashes 15 damage round its target (radius 1.2).
- Combos: Steam Vent over a tower fight blinds the defenders' attacks; Long Kettle on a root (Hollin, Fenna, Oriel).

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Boiler Shell | point, circle radius 1.8 | A shell arcs to the point, bursts and pushes enemies 1.5 tiles out | 75 / 115 / 155 | 10 | 9 / 8 / 7 | 75 |
| W | Steam Vent | point, circle radius 2.5 | A cloud for 4 s: a scald every 0.5 s, and 40% of attacks from inside miss | 9 / 13 / 17 per 0.5 s | 8 | 15 / 14 / 13 | 80 |
| E | Pressure Jump | direction, dash 5 | A blast of steam carries him; where he lands, enemies within 2 are slowed 35% for 1.5 s | none | 5 | 16 / 14 / 12 | 60 |
| R | Long Kettle | point, circle radius 2.5, telegraph 1.2 s | A far spot is marked; 1.2 s later one heavy shell lands and slows 40% for 2 s | 230 / 340 / 450 | 18 | 80 / 70 / 60 | 130 / 155 / 180 |

### 4.15 Hollin Barkward, the Moss Shell (Veilwood, tank, melee)
- Silhouette: a broad, low beast on all fours that carries a hollow birch log on its back like a shell, with a holly hedge growing from the top. Reads as a long flat log with a bushy crown (Gorrum is a tall moss mound with antlers).
- Colors: fur `#4a3a2a`, holly `#4f7a3a`, birch `#8a9080`, berry glow `#ff5a40`.
- Personal light: the berries in the hedge, `#ff5a40`, radius 2.5, slow pulse.
- Stats: HP 690 (+96), mana 220 (+25), armor 4 (+0.6), damage 48 (+2.9), attack interval 1.6, range 1.6, move 5.1.
- Trait **Thick Bark**: each hit on him hurts the attacker for 16.
- Combos: Root Line holds a target for Quill's Heartwood Arrow or Dace's Long Kettle; Bark Skin on the carry Pell or Mirrow dives on.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Root Line | direction, line width 1.4 | Roots race along the aim; enemies on the line are hurt and rooted | 60 / 100 / 140; root 1.0 / 1.25 / 1.5 s | 7 | 12 / 11 / 10 | 85 |
| W | Bark Skin | unit, ally hero (or self) | A shield and +3 armor for 4 s | shield 90 / 145 / 200 | 6 | 14 / 12 / 10 | 80 |
| E | Shell Spin | no target, circle radius 2.4 | A spin round him that hurts and slows 30% for 2 s | 60 / 100 / 140 | self | 8 / 7 / 6 | 55 |
| R | Grove Hold | point, circle radius 3.5, telegraph 0.6 s | The ground is marked, then every enemy inside is hurt and rooted | 110 / 170 / 230; root 1.6 / 1.9 / 2.2 s | 7 | 85 / 75 / 65 | 130 / 155 / 180 |

### 4.16 Quill Thornshot, the Bramble Archer (Veilwood, ranged carry)
- Silhouette: a wiry archer in a moss-brown coat, a short crow-feather capelet and hood with a red plume, a quiver of long shafts over the shoulder, and a long yew rod with a green bead at the tip. Reads as a sharp feathered capelet with shafts sticking up and a long thin rod forward (Sela wears a tall hat and holds a short crossbow).
- Colors: coat `#3a4a2a`, leather `#8a5a3a`, tip glow `#8af06a`, plume `#b8302a`.
- Personal light: the green bead at the rod tip, `#8af06a`, radius 2, light pulse.
- Stats: HP 500 (+74), mana 230 (+27), armor 2 (+0.4), damage 51 (+4.1), attack interval 1.4, range 6.5, move 5.6.
- Trait **Barbed Tips**: each attack makes the target bleed 8 a second for 3 s.
- Combos: Heartwood Arrow on a target held by Root Line or Grove Hold; Vault out of a dive, then Hunter's Focus.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Thorn Volley | direction, cone 40 deg | A fan of thorns | 70 / 115 / 160 | 7 | 9 / 8 / 7 | 70 |
| W | Hunter's Focus | no target, self | +30 / 45 / 60 attack speed for 4 s | none | self | 16 / 14 / 12 | 50 |
| E | Vault | direction, dash 4 | A quick leap-step along the aim | none | 4 | 13 / 11 / 9 | 45 |
| R | Heartwood Arrow | direction skillshot, width 1.2 | One arrow down a long line: the first enemy hero it meets is hurt and stunned | 200 / 300 / 400; stun 1.0 / 1.25 / 1.5 s | 20 | 80 / 70 / 60 | 120 / 140 / 160 |

### 4.17 Lisle Mistcaller, the Fog Warden (Veilwood, zone controller, ranged)
- Silhouette: a tall, still marsh keeper in a long slate-blue cloak with a reed collar, a very wide flat reed hat with a veil of cords, and a hooked pole with a jar of glowing water. Reads as a wide flat hat on a narrow column with a hook (Wren has a tall bell and a fork, Fenna a wide low skirt).
- Colors: cloak `#2a3a5a`, mist `#c8d8e0`, slate `#6a8aa0`, water glow `#9ad8ff`.
- Personal light: the water jar, `#9ad8ff`, radius 2.5, slow pulse.
- Stats: HP 530 (+72), mana 310 (+34), armor 2 (+0.3), damage 44 (+2.5), attack interval 1.5, range 5.5, move 5.3.
- Trait **Damp Cloak**: +6% move speed.
- Combos: Undertow drags a crowd into Mist Bank or Drowned Hollow; Drift frees an ally from a root or a slow.

| Key | Name | Targeting | Effect | Damage | Range | Cooldown | Mana |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q | Mist Bank | point, circle radius 2.5 | A bank of mist for 4 s: enemies inside are slowed 30%, 30% of their attacks miss, and they are chilled every 0.5 s | 14 / 20 / 26 per 0.5 s | 8 | 12 / 11 / 10 | 80 |
| W | Undertow | point, circle radius 2, telegraph 0.6 s | The ground swirls, then hurts and drags enemies 2 tiles toward Lisle | 90 / 135 / 180 | 8 | 13 / 12 / 11 | 90 |
| E | Drift | unit, ally hero (or self) | Removes basic debuffs, then +25% move speed for 3 s | none | 7 | 16 / 14 / 12 | 60 |
| R | Drowned Hollow | point, circle radius 4 | A hollow of deep fog for 4 / 5 / 6 s: enemies inside are silenced, slowed 25% and chilled every 0.5 s | 14 / 20 / 26 per 0.5 s | 9 | 85 / 75 / 65 | 150 / 175 / 200 |

### 4.7 Roster check
| Hero | Faction | Role | Range | Hard control | Mobility |
| --- | --- | --- | --- | --- | --- |
| Brannoc | Emberhold | tank / initiator | melee | stun (R, E), knockback (W) | leap (R) |
| Sela | Emberhold | ranged carry | 6.5 | none | dash (E) |
| Oriel | Emberhold | support | 5.5 | root (E) | none |
| Mirrow | Veilwood | assassin | melee | silence (R) | blink (E), hidden (Q) |
| Gorrum | Veilwood | bruiser | melee | root and drag (Q) | none |
| Wren | Veilwood | mage | 6 | stun (W, R) | none |
| Pell | Emberhold | mobile assassin | melee | root (R) | dash (Q), blink (E), leap (R) |
| Hesper | Emberhold | zone controller | 5.5 | root (W), silence (E) | none |
| Fenna | Veilwood | support saver | 5.5 | root (W) | none |
| Ossery | Veilwood | ranged siege | 7 (8 with Long Stalk) | none | none (braces itself, R6) |
| Corran | Emberhold | bruiser | melee | stun (E, R) | dash (E) |
| Ysolde | Emberhold | mage | 6 | silence (W) | none |
| Dace | Emberhold | ranged siege | 7 | knockback (Q) | dash (E) |
| Hollin | Veilwood | tank | melee | root (Q, R) | none |
| Quill | Veilwood | ranged carry | 6.5 | stun (R) | dash (E) |
| Lisle | Veilwood | zone controller | 5.5 | pull (W), silence (R) | none |

Bot team picks for 5v5 (default): each side fields its three own heroes plus two from the other faction's three, never the same hero twice on one team. The player's hero is removed from the player's team pool first.

---

## 5. Creeps (lane units)

Stats from research (`research/gameplay.md` 4.1). Both factions share numbers; only looks differ. Waves: first at 0:15, then every 25 s. A wave is 3 melee + 1 ranged; a siege unit every 3rd wave from 3:00; a 4th melee from 6:00; a 2nd ranged from 10:00. +5% HP and damage every 2:00 (cap 7 stacks). Walk 4.5 tiles/s (siege 4.0).

| Type | HP | Damage | Interval | Armor | Range | Gold / XP |
| --- | --- | --- | --- | --- | --- | --- |
| Melee | 420 | 20 | 1.0 | 2 | 1.2 | 30 / 20 |
| Ranged | 300 | 24 | 1.2 | 0 | 5.5 | 36 / 25 |
| Siege | 750 | 38 (x2.5 vs buildings) | 2.5 | 0 | 8 | 60 / 40 |

Empowered creeps (after that lane's enemy gate falls): +40% HP, +30% damage, +10 gold, a glowing look (brighter inner light, a small crest).

### 5.1 Emberhold creeps
- **Kilnguard** (melee): a short clay soldier with a round shield and a helmet shaped like a little lantern (the helmet glows). Clips: walk with a stomp, shield bash. Empowered: brass shield, flame crest.
- **Sparkslinger** (ranged): thin youth with a sling and a pouch of embers. Throws glowing coal bits (projectile with a tiny light). Empowered: two slings.
- **Bellows Ram** (siege): a squat clay kiln on four short legs, pushed from behind by a stoker. Lobs a fat coal in an arc (projectile light, ground scorch decal). Empowered: twin chimneys.

### 5.2 Veilwood creeps
- **Barkling** (melee): a walking stump with a bark shield on one arm and a mossy head. Teal sap glows in its cracks. Empowered: crystal-tipped arm.
- **Sporecaster** (ranged): a small figure under a mushroom-cap hood; flicks glowing violet spore puffs. Empowered: double cap, brighter spores.
- **Geode Beetle** (siege): a big beetle carrying a cracked crystal geode on its back; it lobs crystal chunks that burst into teal shards. Empowered: two geodes.

---

## 6. Neutral monsters

Camps first spawn at 0:45 and respawn 60 s after the whole camp is cleared and the camp area is empty. Pulled more than 8 tiles from home, they walk back and heal fully. Each side has 4 camps: 2 small, 1 medium, 1 large.

| Camp | Monsters | Stats each | Behavior | Gold / XP (whole camp) |
| --- | --- | --- | --- | --- |
| Small: **Thornback pack** | 3 Thornbacks: spiny boar-hedgehogs, quills tipped amber | 300 HP, 18 dmg, interval 1.1, armor 1, melee | When first hit, each charges 3 tiles at its attacker | 40 / 60 |
| Medium: **Lampmoth pair** | 2 Lampmoths: big fuzzy moths with glowing bellies | 380 HP, 26 dmg, interval 1.4, armor 0, range 4.5 | Dust shots slow 15% for 1 s. They drift toward the nearest strong light (a flare, a burning ground, Brannoc's kiln) within 6 tiles | 65 / 90 |
| Large: **Cairnback** | 1 Cairnback (mossy rock-troll with a cairn of stones on its back) + 2 Pebblings | Cairnback 1100 HP, 55 dmg, interval 1.8, armor 5; Pebbling 250 HP, 16 dmg | Every 6 s the Cairnback raises its arms (0.6 s telegraph) and slams radius 2 for 120 | 95 / 140 |

### 6.1 River guardian
- **Mirefin**: a long silver eel with a lantern lure, at **Wellstone Ford**. 1400 HP, 45 dmg, ranged 4 (water spit). First spawn 3:00, respawn 3:00 after death.
- Reward to the killing team: **Swiftwater** for 60 s: +15% move speed and +2 vision.

### 6.2 Boss: Cindermaw, the Crown-eater
- Look: a huge tortoise-lion of **black glass** with magma cracks glowing orange through the shell. A broken shard of the Crown is fused to its back and sticks up like a jagged crown. Mane of slow pixel flames. Breath shimmers. About 5 x 4 tiles in footprint.
- Lair: **the Cinder Hollow**, a lava-lit crater on the river's north-west bend. Two entrances: one from each team's side, plus one secret stair each (section 8.5).
- Spawn 6:00, respawn 4:00 after death. 4500 HP (+10% each respawn), armor 12, magic resist 25%.
- Attacks:
  - **Maul**: melee cleave, cone 120 deg, length 2.5, 120 damage, interval 2.0.
  - **Magma Spit** (every 8 s): three circles of radius 1.8 under random heroes in the lair, telegraph 0.8 s, 150 damage, leave lava pools for 3 s (40 per s).
  - **Shell Quake** (once at 50% HP, then every 20 s): ring around itself radius 6, telegraph 1.0 s, 100 damage and knockback 3 tiles.
  - Enrage: after 60 s of fighting, +50% attack speed.
  - Leash: never leaves the crater; heals 2% per s when no hero is inside.
- Reward to the killing team: **Regent's Ember** for 120 s (own creeps near any hero of the team get +30% damage and +30% HP; heroes get +20% HP and mana regen). The killing hero also gets **Second Wick**, a one-use revive charm (revive in place with 40% HP after 2 s, kept for 4:00).
- Both teams see a banner and hear a horn when it dies.

---

## 7. Structures

Order per lane: **Watch** (outer tower) -> **Keep** (inner tower) -> **Gate** (the lane's creep-spawning building). Then two **Spires** (base guard towers), then the **Crownstone**. A building cannot be hurt until the one before it falls (Spires need any one Gate down; the Crownstone needs both Spires down, or one Spire down from 13:00).

| Structure | HP | Armor | Attack | Notes |
| --- | --- | --- | --- | --- |
| Watch (tier 1) | 1600 | 10 | 110, interval 1.0, range 7.5 | no backdoor guard |
| Keep (tier 2) | 2000 | 12 | 130, interval 1.0, range 7.5 | backdoor guard |
| Gate (tier 3, creep house) | 1800 | 10 | none | backdoor guard; spawns the lane's creeps; its death empowers the enemy's creeps in that lane |
| Spire (2 per base) | 2200 | 14 | 150, interval 1.0, range 8 | backdoor guard |
| Crownstone | 5000 | 15 | none | destroy to win; no regen once both Spires fall |

- Backdoor guard: -70% damage taken and +30 HP/s while no enemy creep is within 10 tiles.
- Tower shots on the same hero ramp +20% per hit in a row (max +60%).
- **Hold Fast** (key G): all own buildings invulnerable 5 s, team cooldown 180 s. A glass/bark shell flashes over every building.
- Building gold: Watch and Keep 100 to each player + 50 to the last hitter; Gate 150 to each.
- Vision: towers see 10 tiles.

### 7.1 Looks
| Structure | Emberhold | Veilwood |
| --- | --- | --- |
| Watch / Keep | Brick lighthouse towers, round, with a **brazier lens** at the top that throws a slow rotating beam of warm light at night. Keep is taller with two rings of brick. Shots: a glowing coal that arcs. | Living **tree spires**, tall and thin, with a hanging crystal pod at the top that pulses teal. Keep has two pods. Shots: a teal crystal dart. |
| Gate | A kiln-house over the lane with a brick arch, bellows on its sides and a big smoking chimney. Creeps march out of the arch. | A **root arch** of two bent trees whose branches knot overhead, with violet lantern pods. Creeps step out of the roots. |
| Spire | Tall brass-capped lighthouses flanking the plaza stairs. | Tall crystal spires wrapped in roots. |
| Crownstone | The **Hearthstone**: an amber shard the size of a house held in a brass cage on a round clay plinth; the strongest warm light on the map (radius 14). Cracks show as it takes damage. | The **Bloomstone**: a teal-violet crystal shard wrapped and lifted by giant roots, ringed by glowing mushrooms; strongest cool light (radius 14). |
| Fountain (spawn, heal 8%/s, base attack 200/s to enemy heroes) | **Hearth Pool**: a warm spring in a round stone basin with four fire bowls. Steam rises. | **Dew Basin**: a wide leaf-shaped pool fed by dripping roots, with floating glow-lilies. |
| Shop | **Tinker's Wagon**: a covered wagon with pots and lamps hanging off it, a little tinker with goggles. | **Seedtrader's Stump**: a hollow stump with shelves of jars and seed pods, a beetle shopkeeper. |

Destruction: buildings break in stages (100%, 66%, 33%, dead) with new meshes (cracks, fallen bricks, snapped branches) and a final collapse into pixel debris, dust and a light that dies.

---

## 8. The map: Ardenmere

### 8.1 Size and layout
- **128 x 128 tiles**, square. x runs east, y runs south (screen down). Map north is screen up.
- Emberhold base in the **south-west** (Crownstone at 14, 114). Veilwood base in the **north-east** (Crownstone at 114, 14). The map is **point-symmetric** around the centre (64, 64): a feature at (x, y) for one side sits at (128 - x, 128 - y) for the other.
- Three lanes: **Old Causeway** (west edge then north edge), **Crownscar** (diagonal middle), **Reedmarch** (south edge then east edge). Lane width 6 to 8 tiles. Middle about 140 tiles base to base; sides about 190.
- The **Silverrun** river runs from the north-west corner to the south-east corner, across the middle lane at the centre.
- Base plateaus are 2 tiles high with one ramp per lane.

### 8.2 Sketch
One character = 2 tiles wide x 4 tiles tall (characters are about twice as tall as wide, so the sketch looks square). 64 x 32 characters = 128 x 128 tiles.

```
~~~~~............................................^^^^^^^^^^^^^^^
~~~~~~~..........................................^^^^^^^^^^$^^f^
.~~~==========================V===========v=======^^^^^^^^^^^^^^
...~=~~~~~~""""""""""""""""""""""""""""""""""""""g^^^^^^^^h^^^^^
....=~~~~~~~~""""""""""""""""""""""""""""""""""""".^^w^^^^^^^^^^
....=..~~~~~~~~"""""""""""""""""""""""""""""""""""..=^w^^^^^^^^^
....=..""~~~~~~~~"""""""1"""""""""""""""""""""""""g=...^^^^^^^^^
....=..""""~~~~~~~@"""::::::"""""""2""""""""""""==""""""".g^^^^^
....=..""""""~~~@@@@:::"""""""""""""""""""""""=="""""""""..=....
....=..""""""""@@@B@@~~"""""""""""""""""""""=v"""""""""""..=....
....=..""""""""::@@@~~~~~"""""""""""""""""=="""""""""""""..=....
....=.."""""""::"""~~~~~~~~"""""""""""""=="""""""""""""""..v....
....=..""""""1::""""""~~~~~~~~"""""""""==V""""""""""""""""..=....
....=..""""""":"""""""""~~~~~~~oooo""=="""""""""""""""""""..=....
....=..""""""""""""""""""~~~oo~~~"oo"""""""""""3"""""""""..=....
....T..""""""""""""""""""""o~~~~==~"o""""""""""""""""""""..=....
....=..""""""""""""""""""""o"~==~~~~o""""""""""""""""""""..=....
....=.."""""""""""""""""""""oo"~~~oo~~~""""""""""""""""""..V....
....=..""""""""""3""""""""==""oooo~~~~~~~""""""""""""""""..=....
....=.."""""""""""""""""=="""""""""~~~~~~~~""""""""""""""..=....
....=.."""""""""""""""==T""""""""""""~~~~~~~~""""::"1""""..=....
....t.."""""""""""""=="""""""""""""""""~~~~~~~~":""""""""..=....
....=.."""""""""""t="""""""""""""""""""""~~~~~~:~""""""""..=....
....=.."""""""""=="""""""""""""""""""""""""~::S~~~~""""""..=....
^^^^=.G"""""""=="""""""""""""2""""""""""::::"~~~~~~~~""""..=....
^^^^^^^^^...=G.""""""""""""""""""""""""":""""""~~~~~~~~""..=....
^^^^^^^^^W^=..."""""""""""""""""""""""""1""""""""~~~~~~~~..=....
^^^^^^^^^^^^^..""""""""""""""""""""""""""""""""""""~~~~~~~~=....
^^^^^^^^^^^W^^.""""""""""""""""""""""""""""""""""""""~~~~~~=~...
^^^^^^H^^^^^^^^G======t===========T=========================~~~.
^^^^^^^^^^^^^^^..........................................~~~~~~~
^^F^^$^^^^^^^^^............................................~~~~~
```

Legend:
- `=` lane, `~` Silverrun river (fords where lanes cross), `"` jungle (trees, walls, brush), `.` open ground and cliff edges outside the playfield, `^` base high ground.
- Emberhold (south-west): `H` Hearthstone (Crownstone), `W` Spire, `G` Gate, `T` Watch, `t` Keep, `F` Hearth Pool (fountain), `$` Tinker's Wagon (shop).
- Veilwood (north-east): `h` Bloomstone, `w` Spire, `g` Gate, `V` Watch, `v` Keep, `f` Dew Basin, `$` Seedtrader's Stump.
- `o` the broken Crown ring at the centre (the Crownfall). `@` Cinder Hollow, `B` Cindermaw. `S` Wellstone Ford (Mirefin).
- `1` small camp, `2` medium camp, `3` large camp. `:` secret paths.

Exact positions (tiles). Emberhold listed; Veilwood is (128 - x, 128 - y).

| Thing | Emberhold position |
| --- | --- |
| Crownstone | (14, 114) |
| Spires | (19, 107), (22, 112) |
| Fountain / shop | (4, 124) / (10, 124) |
| Old Causeway: Watch, Keep, Gate | (9, 60), (9, 84), (12, 98) |
| Crownscar: Watch, Keep, Gate | (48, 80), (37, 91), (27, 101) |
| Reedmarch: Watch, Keep, Gate | (68, 119), (44, 119), (30, 116) |
| Small camps | (24, 48) Ashfern Wood; (80, 104) Kilnmoor Ruins |
| Medium camp | (58, 98) Kilnmoor Ruins |
| Large camp | (34, 72) Ashfern Wood |
| Cinder Hollow (shared) | centre (36, 36), radius 5 |
| Wellstone Ford (shared) | (92, 92) |
| Crownfall ring (shared) | centre (64, 64), radius 9 |

Note: point symmetry means each side lane has one team's towers on one leg and the other team's on the other leg. On the Old Causeway, Emberhold towers stand on the west leg and Veilwood towers on the north leg. On the Reedmarch, Emberhold towers stand on the south leg and Veilwood towers on the east leg. The boss lair sits on the river line, the same walking distance from both Crownstones.

### 8.3 Places
Each place has its own character, its own light and a short palette (section 10). Places connect by lanes, river fords, jungle paths and secret paths. No loading between them: it is one continuous map.

1. **Kilnreach** (Emberhold base). A round terracotta plaza on high ground with brick stairs down to three ramps. Chimneys, drying racks of pots, crimson banners, braziers on every corner. Torchlit at night. The Hearthstone glows in the middle.
2. **Mossvault** (Veilwood base). A ring of giant tree trunks around a sunken mossy floor. Root bridges, hanging lantern pods, a carpet of glowing mushrooms. The Bloomstone floats in its root cradle.
3. **The Old Causeway** (west and north lane). A ruined paved road along the valley's cliff edge: broken flagstones, toppled milestones, wind-bent pines, old banner poles. Windy (grass and banners always moving). Long sightlines; few bushes, so it suits ranged heroes. The north-west corner crosses the river on a **stone bridge** with a collapsed span (a 4-tile ford beside it).
4. **The Crownscar** (middle lane). The straight scar the Crown cut: black glassy rock, half-buried crystal shards that catch light, cracks that glow faintly at night. Short and dangerous. Brush pockets on both sides near the river.
5. **The Reedmarch** (south and east lane). Marshy ground with a plank road, tall reeds (big brush patches), frogs, fireflies at night, low mist. Slow fog banks drift through. The south-east corner crosses the river at Wellstone Ford.
6. **The Silverrun** (river). Shallow and wide (wading slows 10%). Smooth stones, silver fish, lily pads. Moonlit at night: the water picks up bright specular glints. It flows from the Cinder Hollow (steam where lava meets water) to the Wellstone Ford.
7. **The Crownfall** (map centre). The half-buried Crown ring arches over the river and the middle lane. Its glass catches the sun by day and glows faintly from inside at night. Rubble under it forms brush pockets. The visual heart of the map: the title screen camera starts here.
8. **Ashfern Wood** (Emberhold west jungle). Old forest with grey ash trees and orange ferns, a burned clearing, a charcoal burner's hut. Holds a small camp and the large camp.
9. **Kilnmoor Ruins** (Emberhold south-east jungle). Abandoned brick kilns and walls overgrown with ivy, a dry well. Holds a small and the medium camp.
10. **Glowcap Hollow** (Veilwood north jungle, mirror of Kilnmoor). A damp dell of giant mushrooms that glow violet at night, roots like walls. Holds a small and the medium camp.
11. **Shardfen** (Veilwood east jungle, mirror of Ashfern). Pools and bog with crystal clusters growing out of the water; strong crystal light at night. Holds a small camp and the large camp.
12. **The Cinder Hollow** (boss lair). A crater where the Crown first struck. Black glass floor, lava rivulets, rising embers, heat shimmer. The lava is the light: orange from below. Steam where it touches the river.
13. **Wellstone Ford** (river shrine). An old stone well-house standing in the river, with a lantern on a post. Home of Mirefin.

### 8.4 Jungles
- Jungle walls are cliffs, tree clusters and ruins that block movement and sight. Paths are 3 to 5 tiles wide with brush at junctions.
- Each jungle has 2 entrances from each neighboring lane and 1 to the river.
- Camps sit in small clearings off the paths, so a hero can farm without standing on the main path.

### 8.5 Secret paths
Narrow (2 tiles), covered in brush the whole way, not drawn on the minimap until a hero of your team walks them once.
1. **Hollow Stair** (Emberhold side): a cut stair from Ashfern Wood up the rim and down into the Cinder Hollow's south side. Lets Emberhold reach the boss without the river.
2. **Moth Run** (Veilwood side): a vine tunnel from Glowcap Hollow to the Cinder Hollow's east side. Mirror of the Hollow Stair in purpose.
3. **Reed Tunnels** (two, one per side): hidden paths through tall reeds from Kilnmoor Ruins and from Shardfen to Wellstone Ford.

### 8.6 High ground and vision
- Base plateaus are +2 tiles. Units below cannot see up; units above see down.
- Trees, ruins and cliffs block line of sight (fog grid ray test).
- Brush hides units inside from units outside; attacking reveals for 1 s.

---

## 9. Lighting

### 9.1 Day and night
One full cycle is 5:00: day 2:30 then night 2:30, starting at dawn. Four moods blend smoothly into each other over 20 s at each boundary. Vision: day 13 tiles, night 7 (dusk and dawn blend).

| Mood | Time in cycle | Sun or moon direction (from) | Key light | Sky ambient | Ground bounce | Shadow tint | Distance haze |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Dawn** | 0:00 to 0:30 | low east-south-east, 18 deg up | `#ffc9a1` peach, 0.8 | `#8fa7d6` | `#5a4a52` | `#3b3a6b` | `#e8b8a8` |
| **Day** | 0:30 to 2:30 | south-east, 50 deg up | `#fff2d8` warm white, 1.0 | `#9cc8ff` | `#6a7a4a` | `#34406e` | `#cfe2f0` |
| **Dusk** | 2:30 to 3:00 | low west-south-west, 15 deg up | `#ff9a5a` orange, 0.75 | `#7b5fa8` | `#4a3040` | `#2b1f4a` | `#c07a8a` |
| **Night** | 3:00 to 5:00 | moon, south-west, 40 deg up | `#9fb8ff` moon blue, 0.35 | `#1c2546` | `#151a24` | `#0b0d1c` | `#1a2238` |

At night all point lights (torches, crystals, fungus, Crownstones, hero lights, spells, projectiles) do most of the work. Torches and braziers switch on at dusk with a small flare. Fungus and crystals brighten at dusk and dim at dawn. Towers' brazier beams sweep only at night.

Cloud shadows (scrolling, banded) drift across the map in Day and Dawn.

### 9.2 Per-place light

| Place | Light sources | Color | Behavior |
| --- | --- | --- | --- |
| Kilnreach | braziers, kiln mouths, window glow, Hearthstone | `#ffb347`, `#ff8a2a`, Hearthstone `#ffd27a` | flicker 6 to 10%, on at dusk |
| Mossvault | glow mushrooms, lantern pods, Bloomstone | `#7dffb0`, `#c08bff`, Bloomstone `#5ff2e0` | slow pulse 4 s, always on, brighter at night |
| Old Causeway | broken lamp posts (few), moonlight | `#ffcf8a`, moon | some lamps flicker out and relight |
| Crownscar | glassy rock and buried shards catch the key light; faint crack glow at night | crack glow `#7a5cff` | crack glow at night only |
| Reedmarch | fireflies (tiny lights), mist lit from inside | `#d8ff7a` | fireflies wander at night; mist glows near lights |
| Silverrun | moonlight specular; Ford lantern | moon `#9fb8ff`, lantern `#ffd27a` | glints shimmer in steps |
| Crownfall | the ring glows faintly from inside | `#fff0c0` core, `#b07aff` edge | breathes slowly; brighter when the boss is alive |
| Ashfern Wood | charcoal pits | `#ff6a1f` | low ember glow |
| Kilnmoor Ruins | one old kiln still smoulders | `#ff8a2a` | |
| Glowcap Hollow | giant mushroom caps | `#b07aff`, `#ff7ad8` | brighter at night |
| Shardfen | crystal clusters in water | `#5ff2e0`, `#8aa8ff` | steady, reflected in pools |
| Cinder Hollow | lava rivulets, rising embers, Cindermaw's cracks | `#ff6a1f`, `#ffb02e`, core `#fff1c9` | lava pulses slowly; lights placed along rivulets; strongest local light on the map; heat shimmer |
| Wellstone Ford | lantern on a post | `#ffd27a` | swings slightly |

Spell and projectile lights: every glowing ability, projectile and burning ground spawns a short point light in its own color (sections 4 to 6). Hard cap: 256 lights per frame, 32 per screen tile (research/rendering.md 2.6).

---

## 10. Palettes

Each place has a working palette. The renderer's palette LUT for a scene is the union of the two faction keys (section 3), the place palette, and the UI colors. Each union stays under 48 colors.

| Place | Colors (dark to light) |
| --- | --- |
| Kilnreach | `#2b1d1a` `#5a2e22` `#9c4a2f` `#c8703f` `#e8a15a` `#ffd27a` `#7a1f24` `#6a6458` `#a59a86` |
| Mossvault | `#10131f` `#23304a` `#2f5a3a` `#4f8a48` `#7dffb0` `#3c2a5a` `#b07aff` `#5ff2e0` `#c8fff4` |
| Old Causeway | `#3a3a40` `#5f5e66` `#8e8a86` `#bdb6a8` `#4a5a3a` `#7a8f52` `#a8b86a` `#d8d0b0` |
| Crownscar | `#14121c` `#2a2636` `#4a4458` `#7a7090` `#b8b0d0` `#7a5cff` `#e6e0ff` |
| Reedmarch | `#1e2a24` `#3a4a32` `#5f6e3a` `#8f9a4e` `#c2b870` `#6a5a3a` `#a8c8b8` `#d8ff7a` |
| Silverrun | `#0f1e30` `#1f3a5a` `#2f6a8a` `#5fa8c0` `#a8e0e8` `#e8fbff` `#6a7a6a` |
| Crownfall | `#2a2636` `#6a6480` `#b8c8d8` `#fff0c0` `#b07aff` `#e8e0ff` |
| Ashfern Wood | `#2a2420` `#4a4038` `#7a7068` `#b0a898` `#a8501f` `#e0782a` `#3f4a2a` `#6a7a3a` |
| Kilnmoor Ruins | `#2b1d1a` `#5a3a2a` `#8a5a3a` `#b8805a` `#3a5a2a` `#5f8a3a` `#ff8a2a` |
| Glowcap Hollow | `#121020` `#2a2040` `#4a3a6a` `#2f4a3a` `#4f6a48` `#b07aff` `#ff7ad8` `#f0d8ff` |
| Shardfen | `#0f1a20` `#1f3a40` `#2f5a5a` `#3f6a4a` `#5ff2e0` `#8aa8ff` `#d8fff8` |
| Cinder Hollow | `#0e0a0c` `#241a1e` `#3a2a2e` `#5a3a34` `#a8301a` `#ff6a1f` `#ffb02e` `#fff1c9` |
| Wellstone Ford | `#2a3038` `#5a6470` `#9aa4ae` `#ffd27a` `#1f3a5a` `#5fa8c0` |

UI colors: panel dark `#141018`, panel mid `#2a2230`, panel edge `#4a3e52`, text `#f2ead8`, text dim `#9a90a0`, gold `#ffd27a`, mana `#4a8aff`, ally bar `#5fd85f`, enemy bar `#ff4b4b`, self bar `#ffe066`, XP `#b07aff`, cooldown shade `#000000` at 60%.

### 10.1 Shared ramps (from the locked style, 2026-12-06)
Measured from `refs/locked/style/` (see `refs/LOCKED.md`). Every scene palette adds these shared ramps. Outlines use each material's darkest color pushed toward ink, never pure black.
- Ink and night ground: `#0b0e24` `#0d182c` `#111930` `#192737` `#232e43` `#284157`
- Stone and ruins: `#352f41` `#48464c` `#5d605c` `#979779` `#bdb6a8`
- Lane paving at night: `#151c33` `#241c34` `#352f41`
- Moss and pine: `#21372c` `#2d5837` `#406d48` `#4f8a48` (G6: the dark step was `#20342a`; it is lifted 2 luma so its step to `#2d5837` stays under the ground check's 25)
- Day grass: `#2d5837` `#406d48` `#86b641` `#9cca43` `#d4e17d`
- River: `#1f3a5a` `#2f6a8a` `#3d818c` `#5fa8c0` `#a8e0e8`, foam `#e8fbff`
- Veilwood bark: `#3a2a20` `#6a4a30`
- Crown ring light: core `#fff0c0`, edge `#b07aff`

---

## 11. Weather and ambient life

Weather is light and readable. It never hides units. One state at a time, chosen per cycle.

| Weather | When | Look |
| --- | --- | --- |
| Clear | default (60%) | cloud shadows by day |
| Light rain | 25%, more likely at night | 1px rain streaks in screen space, ripple rings on the river and puddles, darker wet ground band, quieter fire lights |
| Mist | 15%, dawn and night only | slow fog banks in the Reedmarch and over the Silverrun, lit by nearby lights |
| Ash fall | always, near the Cinder Hollow | drifting ember and ash pixels in a 14 tile radius |
| Spore drift | always, in Veilwood jungles at night | slow violet and teal motes |
| Wind | always on the Old Causeway | grass, banners, pine tops sway harder |

Ambient life (no gameplay effect, flees when a unit comes within 3 tiles):
- Crows on ruins and tower tops (lift off in a flock when a tower is hit).
- Fireflies in the Reedmarch at night.
- Frogs on lily pads in the Silverrun; silver fish jumping.
- Small moths circling every warm light at night.
- Rabbits in Ashfern Wood by day.
- Glow beetles crawling on Mossvault roots.
- Pixel smoke from chimneys, kilns and Brannoc's back.

---

## 12. Camera

From research: orthographic, pitch 50 deg down, fixed yaw, low-res buffer (about 427 x 240 at 1280 x 720, scale 3), pixel-snapped with sub-pixel shift. Default view about 30 x 17 tiles; three zoom steps (24, 30, 38 tiles wide). Edge pan, Space to center, Y to lock, minimap jumps. Small shakes on big hits only.

Cinematic moments (title, victory) may use a slow orbit; gameplay never rotates.

---

## 13. HUD and UI style

All UI is drawn by the engine in the same low-res buffer style: 1px dark outlines, flat fills, 1px light top edge (bevel), no gradients, no smooth fonts. Two pixel fonts: a 5 x 7 font for words and a 3 x 5 font for small numbers. UI frames take the player's faction trim: Emberhold frames use brass rivets and a crimson strip; Veilwood frames use bark grain and a teal strip.

Layout (1280 x 720 reference, scales by whole steps):
- **Bottom centre**: hero panel. Portrait (a live low-res render of the hero's head, lit), level badge, HP bar and mana bar with numbers, XP ring around the portrait. Four ability buttons Q W E R with rank pips, mana cost, cooldown shade sweeping clockwise and seconds left. Skill-point "+" over abilities when a point is free. Trait icon small at the left.
- **Bottom centre right**: 6 item slots (keys 1 to 6) with cooldowns; gold count with a coin icon.
- **Bottom right**: minimap (square, 128 x 128 tiles shown at about 160 px). Shows lanes, fog, towers, heroes as faction-colored dots with a ring for the player, pings, the boss icon and timer.
- **Top centre**: score (kills per team), match clock, and a **sun-moon dial** that shows the time of day and how long until it changes.
- **Top left**: allied hero portraits with HP bars and respawn timers. **Top right**: enemy portraits (dimmed when not seen).
- **Over units**: small HP bars (ally green, enemy red, self yellow; heroes have a mana strip and level number). Damage numbers in the 3 x 5 font, popping up 6 px, white for physical, violet for magic, gold for gold earned.
- **Ground markers**: ability range rings and telegraphs as pixel decals: dotted 1px rings for range, filled stepped circles for area telegraphs (enemy telegraphs red-orange, own telegraphs faction-colored).
- **Feed**: kill notices at the right edge under the enemy portraits (portrait -> portrait).
- **Event banners**: centre-top banners for "First blood", tower falls, boss slain, "Night falls", "Dawn breaks".
- **Shop**: a panel styled as the faction's shop (wagon boards or carved stump). Items in a grid with icons drawn as pixel art by the engine (small 3D item models rendered at 24 x 24 and lit). A "Recommended" row from the hero's build list. One click to buy.
- **Scoreboard** (hold Tab): both teams, heroes, levels, kills/deaths/assists, last hits, items.
- **Touch layout** (later): ability buttons on the right edge, move stick or tap on the left, minimap top-right.

---

## 14. Items

Twelve original items. Six slots. Sell back at 50% (100% within 10 s). Buy only near your fountain (within 14 tiles).

| Item | Kind | Cost | Built from | Stats and effect |
| --- | --- | --- | --- | --- |
| Mending Draught | consumable | 60 | none | Restores 300 HP over 10 s. Taking hero or tower damage stops it. Stacks to 3. |
| Watcher Seed | consumable | 75 | none | Plant on the ground (range 5): a little glowing sprout that gives vision 11 tiles for 180 s. Max 2 planted. Stacks to 3. |
| Copper Knife | component | 350 | none | +12 damage |
| Quilted Vest | component | 350 | none | +4 armor |
| Wick Charm | component | 400 | none | +150 mana, +1 mana regen |
| Bramble Band | component | 400 | none | +200 HP |
| Roadwalker Boots | component | 400 | none | +0.6 move speed |
| Cinderedge | finished | 1200 | 2 Copper Knife + 500 | +30 damage; attacks burn for 20 damage over 2 s |
| Briarcoat | finished | 1350 | Quilted Vest + Bramble Band + 600 | +6 armor, +300 HP; returns 20% of melee attack damage taken |
| Moonlit Lens | finished | 1500 | 2 Wick Charm + 700 | +300 mana, +15% ability damage. Active: reveals radius 8 at a point (range 12) for 4 s, cooldown 40 |
| Gale Striders | finished | 1200 | Roadwalker Boots + Copper Knife + 450 | +1.2 move speed, +25% attack speed |
| Heartwood Totem | finished | 1450 | Bramble Band + Wick Charm + 650 | +250 HP, +150 mana. Active: heals allies within 7 tiles for 150, cooldown 45 |

Recommended builds (bots buy in this order):
- Brannoc: Roadwalker Boots, Briarcoat, Heartwood Totem, Gale Striders, Cinderedge.
- Sela: Roadwalker Boots, Cinderedge, Gale Striders, Briarcoat, Cinderedge.
- Oriel: Roadwalker Boots, Watcher Seed, Heartwood Totem, Moonlit Lens, Briarcoat.
- Mirrow: Roadwalker Boots, Cinderedge, Gale Striders, Briarcoat, Moonlit Lens.
- Gorrum: Roadwalker Boots, Briarcoat, Cinderedge, Heartwood Totem, Gale Striders.
- Wren: Roadwalker Boots, Moonlit Lens, Heartwood Totem, Moonlit Lens, Briarcoat.
Everyone starts with 1 Mending Draught.

Economy (from research): start 450 gold, +1.5 per s from 0:15. Hero kill gold 120 + 12 x level + streak. No gold lost on death.

---

## 15. Audio mood

All sound is synthesized live with WebAudio (no audio files), from parameters stored as JSON (research/engine.md, Audio).

- Music: short looping layers that change with the day-night mood and with the fight.
  - Day, Emberhold side of the map: plucked strings, hand drum, warm low brass drone, major-mode folk tune.
  - Day, Veilwood side: wooden flute and chimes over a soft pad, modal (Dorian) tune.
  - Night: both themes slow down and thin out; a glass-harmonica pad and crickets take over.
  - Fight layer: a drum pulse and a bass ostinato fade in when allied heroes are in combat with enemy heroes.
  - Boss: low horn and a slow heavy drum while heroes are inside the Cinder Hollow.
  - Victory: full Emberhold or Veilwood theme with a bright final chord. Defeat: the theme in minor, slow, one instrument.
- Ambience beds per place: fire crackle (Kilnreach), leaf rustle and chimes (Mossvault), wind (Causeway), frogs and water (Reedmarch, Silverrun), low rumble and bubbling (Cinder Hollow).
- Effects: each ability has its own sound (coal hiss, bellows whoosh, crossbow twang, glass ring, wing flutter, stone slam, crystal chime). Hits: short, punchy, pitch-varied. Last-hit: a small coin clink. Tower shot: warm thump (Emberhold) or crystal zing (Veilwood). Building falls: crumble plus a low boom.
- Voice: no speech. Heroes have short vocal-like synth barks (a hum, a grunt, a chirp) on casts and death.
- Mix rule: the player's own sounds are loudest; far sounds are quieter and low-passed. The page goes quiet when hidden.

---

## 16. Player loop

1. **Title screen.** The camera floats slowly around the Crownfall at dusk; the ring glows; the title "HOLLOW CROWN" in pixel letters. Menu: Play, How to play, Settings. Press any key / tap to start the music.
2. **Choose a side.** Two big panels: Emberhold (warm, left) and Veilwood (cool, right), each with its sigil and one line of story. Default: Emberhold.
3. **Choose a hero.** Six heroes shown as live lit models on plinths (own faction first). Each shows role, a one-line pitch, the four abilities with short text, and a difficulty tag. Choose difficulty: Easy, Normal, Hard. Team size: 5v5 (default) or 3v3 (for slow machines).
4. **Loading / intro.** A 3 to 4 second flyover from the Crownfall to the player's fountain while the map builds. Tip text at the bottom.
5. **Match start (0:00).** Player at the fountain with 450 gold. Shop opens automatically for the first purchase (recommended items highlighted). A first-time hint panel explains right-click move, Q W E R, last-hits. Creeps march at 0:15.
6. **Laning (0:15 to about 5:00).** Last-hit creeps, trade with abilities, level up, first camps at 0:45, Mirefin at 3:00, first night at 2:30.
7. **Mid game (5:00 to 10:00).** Cindermaw at 6:00. First towers fall. Bots group, gank, push. Night fights in the torchlight.
8. **Late game (10:00 to 15:00).** Gates fall, creeps empowered, Spires, Crownstone. From 13:00 the finishing rule: creeps +50% damage to buildings, Crownstones lose 5 armor per minute. The Spire stage ends at 13:00 too: Spires lose 5 armor per minute and their backdoor guard, and one fallen Spire opens the Crownstone. Hard stop at 20:00 (more buildings standing wins).
9. **Victory or defeat.** The Crownstone cracks in stages and bursts into a column of light. Slow-motion for 1 s, then the camera pans to the broken shard. Victory screen: the winning shard carried into the ring; the sky turns to endless day (Emberhold win) or endless night (Veilwood win). Stats: K/D/A, last hits, gold, damage to heroes, damage to buildings, healing, per player; match time; MVP. Buttons: Play again (same hero), Change hero, Title.
10. **Pause** (Esc): resume, settings, surrender (after 8:00), quit to title.

Settings: volume (master, music, effects), edge pan on/off, quick cast on/off, show damage numbers, graphics level (pixel scale, lights cap, shadows on/off), reduced motion (no screen shake, slower flashes).

---

## 17. Scope of a "complete" build

In:
- One map (Ardenmere, all 13 places, secret paths, weather, ambient life, day-night).
- 5v5: player + 4 bot allies vs 5 bots, with 3v3 option. Easy / Normal / Hard bots.
- 6 heroes, all 24 abilities and 6 traits, all clips listed in section 4.
- 6 creep types (3 per faction) plus empowered looks.
- 3 neutral camp types, Mirefin, Cindermaw.
- All structures: 6 Watches, 6 Keeps, 6 Gates, 4 Spires, 2 Crownstones, 2 fountains, 2 shops.
- 12 items and the shop.
- Fog of war, brush, high ground.
- Full HUD, minimap, scoreboard, banners.
- Title, side select, hero select, loading, match, pause, victory / defeat screens.
- Synth audio: music layers, ambience, effects.
- Desktop mouse and keyboard. Keyboard-only menus.

Later (out of this build): touch controls, gamepad, online play, more maps, more heroes, replays UI, ranked anything.

Done means: a full match from title to victory screen can be played at 60 fps on a mid-range laptop and stays above 30 fps on a mid-range phone; bot-only test matches end between 11:00 and 16:00 on Normal in at least 8 of 10 seeds.

---

## 18. Reference shot list (for the art lead)

Locked references to generate and keep in `refs/` (see `refs/LOCKED.md`). Each must match the look: low-res lit 3D as pixel art, 50 deg orthographic view, crisp pixel clusters, 1px outlines, toon bands, colored light pools.

1. Key art: the Crownfall at dusk with both factions' heroes facing each other.
2. Each place in section 8.3 at its signature mood (Kilnreach night, Mossvault night, Causeway day, Crownscar dusk, Reedmarch night mist, Silverrun night, Ashfern day, Kilnmoor day, Glowcap night, Shardfen night, Cinder Hollow any time, Wellstone Ford dawn).
3. Each hero: front 3/4 turnaround sheet, then 5 s video clips per action (idle, run, attack, each cast, death) made from the locked sheet.
4. Each creep type (6), each camp monster (3), Mirefin, Cindermaw: one sheet each and walk / attack clips.
5. Each structure type in both factions, plus damage stages for the Crownstone.
6. HUD mock-up at 1280 x 720 over a gameplay scene.
7. Item icon sheet (12).
8. Title screen and victory screen mock-ups.

When a later reference is made, use the locked ones as image inputs so faces, colors and shapes stay the same.

---

## 19. Summary

**Heroes**
- Emberhold: Brannoc the Kilnwarden (tank, melee), Sela Quickwick the Lamplighter (ranged carry), Oriel the Glasswright (support).
- Veilwood: Mirrow the Duskmoth (assassin, melee), Gorrum the Rootfist (bruiser, melee), Wren, Choir of Shards (mage).

**Creeps**
- Emberhold: Kilnguard (melee), Sparkslinger (ranged), Bellows Ram (siege).
- Veilwood: Barkling (melee), Sporecaster (ranged), Geode Beetle (siege).

**Monsters**
- Thornback pack (small camp), Lampmoth pair (medium), Cairnback + Pebblings (large), Mirefin (river guardian), Cindermaw the Crown-eater (boss, Cinder Hollow).

**Places**
Kilnreach, Mossvault, Old Causeway, Crownscar, Reedmarch, Silverrun, Crownfall, Ashfern Wood, Kilnmoor Ruins, Glowcap Hollow, Shardfen, Cinder Hollow, Wellstone Ford. Secret paths: Hollow Stair, Moth Run, Reed Tunnels.

**Palette keys**
- Emberhold: `#2b1d1a` `#5a2e22` `#9c4a2f` `#c8703f` `#e8a15a` `#ffd27a` `#fff1c9` `#7a1f24` `#b8862f` `#4a4f57`.
- Veilwood: `#10131f` `#23304a` `#3c2a5a` `#6a4a9a` `#b07aff` `#2f5a3a` `#4f8a48` `#5ff2e0` `#c8fff4` `#8a8f96`.
- Signature lights: Hearthstone `#ffd27a`, Bloomstone `#5ff2e0`, lava `#ff6a1f`, moon `#9fb8ff`, fungus `#b07aff`.

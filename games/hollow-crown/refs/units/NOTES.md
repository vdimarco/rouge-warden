# Units: creeps, camp monsters, river guardian, boss

Role: reference artist (units). Date: 2026-12-06.
Model: `fal-ai/nano-banana/edit` only, `aspect_ratio` 16:9, 2 images per call. 50 images made, 17 kept.
Scripts with the full prompts: `refs/_raw/units/gen1.py` (sheets), `gen2.py` and `gen3.py` (Cindermaw fixes), `gen4.py` (game scale round a), `gen5.py` (round b), `gen6.py` (fix passes). Raw PNGs are in `refs/_raw/units/` (git-ignored).

## Kept files

| File | Raw | What it is for |
| --- | --- | --- |
| `kilnguard-sheet.webp` | `kilnguard-sheet-a-1` | Emberhold melee. Turnaround: front, three-quarter, side, back. |
| `sparkslinger-sheet.webp` | `sparkslinger-sheet-a-1` | Emberhold ranged. |
| `bellows-ram-sheet.webp` | `bellows-ram-sheet-a-1` | Emberhold siege, with stoker and bellows. View 2 shows the coal shot. |
| `barkling-sheet.webp` | `barkling-sheet-a-1` | Veilwood melee. |
| `sporecaster-sheet.webp` | `sporecaster-sheet-a-0` | Veilwood ranged. |
| `geode-beetle-sheet.webp` | `geode-beetle-sheet-a-0` | Veilwood siege. |
| `thornback-sheet.webp` | `thornback-sheet-a-1` | Small camp. |
| `lampmoth-sheet.webp` | `lampmoth-sheet-a-1` | Medium camp. |
| `cairnback-sheet.webp` | `cairnback-sheet-a-1` | Large camp, with one Pebbling beside each view. |
| `cindermaw-sheet.webp` | `cindermaw-sheet-d-1` | Boss. Front, three-quarter, three-quarter, back. |
| `mirefin-sheet.webp` | `mirefin-sheet-a-1` | Extra: river guardian. All four views are near-side poses, use for design only. |
| `emberhold-wave-ingame.webp` | `ember-wave-c-0` | Emberhold wave at game scale on the locked lane: 2 Kilnguard, 1 Sparkslinger, 1 Bellows Ram. |
| `veilwood-wave-ingame.webp` | `veil-wave-c-1` | Veilwood wave at game scale by the Crown ring: 2 Barklings, 1 Sporecaster, 1 Geode Beetle, next to the locked terracotta squad. |
| `thornback-ingame.webp` | `thornback-camp-a-1` | Thornback pack (3) in a clearing, game scale. |
| `lampmoth-ingame.webp` | `lampmoth-camp-b-0` | Lampmoth pair, game scale. |
| `cairnback-ingame.webp` | `cairnback-camp-a-1` | Cairnback and Pebblings, game scale. |
| `cindermaw-ingame.webp` | `cindermaw-lair-b-1` | Cindermaw in the Cinder Hollow with three small heroes for scale. |

## Inputs
- Sheets: `refs/heroes-1/brannoc-sheet.webp` (sheet layout only), `refs/locked/style/A-01-battlefield.webp` (style anchor), plus one per item: `B-05-creep-clash.webp` for creeps, `concept/B/03-jungle-camp.webp` for Cairnback, `concept/B/06-boss-lair.webp` for Cindermaw.
- Cindermaw fixes: the previous pick plus `A-01-battlefield.webp`.
- Game scale (camps): `lock-A01-lane-units.webp` plus the picked sheet.
- Game scale (waves): `lock-A01-lane-units.webp` plus one lineup strip (`refs/_raw/units/ember-lineup.png`, `veil-lineup.png`: the front and three-quarter views of the three picked sheets side by side). Two input images keep the locked camera; four did not.
- Lair: `concept/B/06-boss-lair.webp`, the Cindermaw sheet and `A-01-battlefield.webp`, then a second pass on the pick.

## Prompt core
Sheet: "Character turnaround sheet of ONE original fantasy game unit, shown four times side by side in one row ... 1 front, 2 three-quarter front, 3 side profile facing right, 4 back. Plain flat solid muted slate-grey background (#3a3f4e) ... Lay out the sheet exactly like the first image, but draw a different creature." Then the BIBLE description with hex colors, then the style block: "low-resolution lit 3D model rendered as chunky square pixel clusters, three toon bands (cool blue-violet shadow, mid, warm lit), 1-pixel rim light, 1-pixel DARK navy outline (#0b0e24), never white or orange. No blur, no glow haze, no bloom, no text, no crown symbols."
Game scale: "Edit the first image only slightly. Keep everything else exactly: camera angle, framing, pixel size ... Do not enlarge or zoom." Then the units, their size relative to the terracotta soldiers (about 1/20 of the image height), stepped light pools and dark oval shadows.

## Choices
- Kilnguard: a-0 rejected, it copied Brannoc from the layout input. a-1 kept: lantern helmet with lit windows, round shield.
- Sparkslinger: a-1 over a-0 (a-0 holds a Y-fork slingshot, not a sling).
- Bellows Ram: a-1 over a-0 (a-0's fire mouth faces sideways and the stoker is big).
- Barkling: a-1 over a-0 (a-0's top is a bush, not a mossy stump cap).
- Sporecaster: a-0 over a-1 (a-1 repeats the three-quarter view).
- Geode Beetle: a-0 over a-1 (a-1 has a light outline, banned).
- Thornback: a-1 over a-0 (rounder body, clearer amber quill tips).
- Lampmoth: a-1 over a-0 (a-0 has soft glow cones under it).
- Cairnback: a-1 over a-0 (a-0's back view has a face).
- Cindermaw: a and c carried a full loop on the back, which LOCKED.md bans. b-1 broke the loop but its back view showed the face. d-1 kept: true back view, broken shard.
- Waves round a (four input images): the model drew a new zoomed-in scene. Rejected. Round b with a lineup strip kept the frame. Ember b-0 had white sticker outlines; fix pass c-0 made them dark (it dropped one Kilnguard). Veil b-0's beetle was too small; fix pass c-1 made it larger.
- Lampmoth game scale: round a moths were far too big; b-0 kept.
- Lair: a-0 kept a full ring; a-1 had a good shard but cloud borders; b-1 removed the clouds. b-0 added a second small boss (rejected).

## Known gaps (builders follow BIBLE and LOCKED.md where these differ)
- Waves have 4 units, not 3 melee + 1 ranged (+ siege). The engine spawns the BIBLE wave.
- Light under units often reads as a ring outline (Lampmoth, Sporecaster) or a soft teal glow (Geode Beetle). Draw filled 3 to 4 stepped rings, and the team ring separately.
- Kilnguard's shield sigil looks like a face; draw the broken-ring sigil (a circle with a gap). It holds fists, no club.
- Cindermaw: the shard reads as two pieces of an arch; build one curved shard. The mane is missing in views 2 and 3 of the sheet; use view 1 and the in-game picture. In the lair the boss is about 7 hero-widths long, larger than the BIBLE's 5 x 4 tiles; use the BIBLE size. The lair keeps direction B's lava palette, which fits Cinder Hollow (BIBLE 9).
- Thornback in-game added a small campfire to the camp; it is optional decor.
- Mirefin: the sheet repeats one pose. Mirefin has no in-game picture yet.
- In-game pictures are slightly softer than A-01 (the edit model re-encodes the frame).

## Critic pass (2026-12-06)
Consistency critic (units) checked every file. Passing files are copied to `refs/locked/units/`; see `refs/LOCKED.md` (units). Regenerated passes are saved here as `*-v2.webp` (lampmoth-sheet, mirefin-sheet, veilwood-wave-ingame, lampmoth-ingame, cairnback-ingame). Still failing: kilnguard-sheet, sporecaster-sheet, cindermaw-sheet, cindermaw-ingame.

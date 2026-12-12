# UI and spell effect references

Role: reference artist (ui-fx). Date: 2026-12-06.
Model: `fal-ai/nano-banana/edit` for every image, 2 images per call, through `tools/fal.mjs`.
Every call had 1 to 3 locked style images (`refs/locked/style/`) as inputs, sometimes plus a kept candidate from an earlier round.
48 images made in 3 rounds (a: 24, b: 16, c: 8), 14 files kept (13 picks and 1 contact sheet).
Raw PNGs, job files (`a.json`, `fx.json`, `b.json`, `c.json`), the script `gen.py` and previews are in `refs/_raw/ui-fx/` (git-ignored).

Every prompt ended with the same style tail: "modern 3D scene rendered as crisp low-resolution pixel art exactly like the input images: visible square pixel clusters, toon shading with 3 hard bands, clean 1-pixel dark navy outlines (#0b0e24), never white outlines, 1-pixel rim light, hard stepped light pools of 3 to 4 rings. No blur, no bloom haze, no smooth gradients, no painterly strokes. No crown icons, no royal crowns."
FX prompts also asked for 6 frames in one row on pure black, no boxes, no text, stepped light only.

## Kept files

| File | Source (raw) | Inputs | Why kept | Known gaps |
| --- | --- | --- | --- | --- |
| `hud.webp` | `c/hud-comp.png`: world from `c/hud-1`, bottom panel pasted from `b/hud-1` (same base image, seam not visible) | a: `lock-A01-lane-units`, `B-05`; b: `a/hud-0` + `lock-A01-lane-units`; c: `b/hud-1` + `B-05` | Layout matches BIBLE 13: hero panel with round portrait and level badge, HP and mana bars with numbers, Q W E R row, 3x2 items, gold, minimap bottom right with lanes, river and dots, score + sun-moon dial + clock top centre, ally portraits top left, enemy top right, enemy HP bars over teal creeps with teal pools, stepped amber pool under the hero. | Hero pool too wide (spills onto river); no rank pips or mana cost under abilities; no cooldown sweep; ally/enemy portrait rows missing in this edit (see `a/hud-0` for them); clock text is garbled. Use for layout and frame style, not numbers. |
| `title.webp` | `a/title-0.png` | `A-01-battlefield`, `lock-A01-lane-units` | The world is the hero of the image; title "HOLLOW CROWN" in blocky cream pixel letters with a broken brass ring sigil between the words; small menu panel with brass rivets, amber arrow on PLAY, "PRESS ANY KEY". | Violet pool under the ring is a bit soft. `a/title-1` had a closed ring sigil and a softer purple beam. |
| `hero-select.webp` | `c/heroselect-0.png` (edit of `b/heroselect-0`, edit of `a/heroselect-0`) | a: `B-05`, `A-01`, `concept/B/04-hero-lineup`; b: `a/heroselect-0`, `B-05`, `A-01`; c: `b/heroselect-0`, `B-05`, `lock-A01-lane-units` | Six heroes on a stone hall floor, warm three on amber pools, cool three on teal pools, Sela selected (brightest pool), info panel with name, ability icons, EASY / NORMAL / HARD, big READY button. | Light sticker outlines remain on some heroes (kiln man, Wren) after two fix passes: the model will not remove them. The engine must draw dark outlines (LOCKED.md). Wren's staff is still a trident (BIBLE: two-prong tuning fork). Brass bracket sits under Oriel, not Sela. Role tag missing; ability icons generic. |
| `victory-dusk.webp` | `b/victory-0.png` (edit of `a/victory-0`) | a: `A-01`, `lock-A01-lane-units`; b: `a/victory-0`, `C-01`, `A-01` | Correct pixel treatment: column of light from the shard in the ring, cheering warm soldiers, big "VICTORY" word, stats panel, PLAY AGAIN / CHANGE HERO / TITLE. | Still dusk, not "endless day" (the b relight did not take). Stats table values are filler. |
| `victory-day.webp` | `c/victory-0.png` | `C-01` (base), `a/victory-0`, `A-01` | Shows the Emberhold "endless day" ending: bright C colors, hard tree shadows, light column, cheering creeps, same VICTORY text and panel. Use for color and composition. | Rendering is C's smooth style (not locked) and the banners carry flame sigils, not the broken ring. Match `victory-dusk` for pixel treatment. |
| `fx-brannoc-furnace-drop.webp` | `a/fx-brannoc-r-0.png` | `B-05`, `A-01` | Falling ember, hit spark, ring of burning ground, pixel smoke puffs, fading embers. No boxes. | No big shockwave frame; add a 1-frame ring flash in the engine. |
| `fx-sela-wickstorm.webp` | `b/fx-sela-r-1.png` | `B-05`, `a/fx-brannoc-r-0` | 7 frames: bolts multiply into a widening cone, short flame trails, hit spark at the end. | Bolts read orange more than candle gold `#ffd36b`. |
| `fx-oriel-prism-dome.webp` | `a/fx-oriel-r-0.png` | `B-05`, `A-01` | Bead, ring, glass panes rise, faceted amber dome with dark leading, sparkles, dome shatters to shards. Clear panel structure for a mesh. | Panes fully opaque amber; the engine dome should be see-through. |
| `fx-mirrow-lampsnuffer.webp` | `c/fx-mirrow-r-1.png` | `B-05`, `b/fx-ember-bolt-0`, `a/fx-mirrow-r-1` | No boxes: violet dive streak, moth wings with teal eye spots, dark violet ring closing on a small light. | The tiny light is orange (should be the target's own light); last frame is grey smoke, should be violet and teal motes as in `a/fx-mirrow-r-1`. |
| `fx-gorrum-elder-rising.webp` | `b/fx-gorrum-r-1.png` | `B-05`, `a/fx-brannoc-r-0` | Ring of roots around an empty centre (the hero stands there), teal cracks, rising leaf column, scattered motes. No neon glow. | Frames 1, 2, 5 are nearly the same; animate the roots growing from frame 1. |
| `fx-wren-grand-chord.webp` | `b/fx-wren-r-0.png` | `B-05`, `a/fx-brannoc-r-0` | Flat ground ellipses in correct perspective, orbiting cyan shards, violet band, shards fly out. | Only one ring grows; the bible wants three separate pulses. The white final flash is missing. |
| `fx-ember-bolt.webp` | `b/fx-ember-bolt-0.png` | `B-05`, `a/fx-veil-bolt-1` | Emberhold basic projectile: spark, round coal with 3 stepped color bands, ember trail, impact ring, smoke. Clean match to the Veilwood sheet. | none |
| `fx-veil-bolt.webp` | `a/fx-veil-bolt-1.png` | `B-05` | Veilwood basic projectile: teal puff, teal orb with stepped core and dark rim, mote trail, teal and violet impact ring, motes. | none |
| `fx-all.webp` | contact sheet of the 8 FX strips above, in that order | - | One-glance flipbook board. | - |

## Rejected (raw only)
- `a/hud-1`: units too large, a flat yellow ring decal, panel split. `b/hud-0`: hero gone, minimap river a wide band. `c/hud-0`: lost the minimap and items, outline-ring pools.
- `a/heroselect-1`, `b/heroselect-1`, `c/heroselect-1`: same outline problem, plus all pools turned amber in `c-1`.
- `a/victory-1`: night, flat panel. `b/victory-1`: near copy of `b-0`. `c/victory-1`: same as `c-0` with more garbled text.
- FX: `a/fx-brannoc-r-1`, `a/fx-sela-r-*`, `a/fx-mirrow-r-*`, `b/fx-mirrow-r-*`, `c/fx-mirrow-r-0`, `a/fx-ember-bolt-1` (frame boxes drawn even when asked not to); `a/fx-oriel-r-1` (opaque bell shape); `a/fx-gorrum-r-*` (drew a tree, neon ring); `b/fx-gorrum-r-0` (neon ring); `a/fx-wren-r-*` (grid of repeats, soft white blob); `b/fx-wren-r-1` (oval blobs); `a/fx-ember-bolt-0` (coal with a lid); `b/fx-ember-bolt-1` (dotted ring around the coal); `b/fx-sela-r-0` (bolts in rows, no cone); `a/fx-veil-bolt-0` (soft impact blob).

## Lessons for later edits
- nano-banana/edit will not reliably remove light outlines from an input image. Start hero shots from inputs with dark outlines (`refs/heroes-1`, `refs/heroes-2`) instead of `concept/B/04`.
- Relighting a dusk image to full day did not work by prompt. Starting from the day image (`C-01`) works but brings C's smooth style.
- For FX sheets, giving a kept border-free sheet as the layout input removes the frame boxes; text alone does not.
- Use these as flipbook guides for timing, shape and color. The engine draws the effects as particles, decals and lights, not as these bitmaps.

## Critic pass (2026-12-06)
Strict consistency critic. Passed and locked in `refs/locked/ui-fx/`: title, all FX strips (Wren's with a one-pulse caveat), the contact sheet. `fx-mirrow-lampsnuffer-v2.webp` is a PIL fix of the original (dive streak instead of an arrow sign, teal-white target light, violet and teal end motes). `fx-all-v2.webp` is the contact sheet rebuilt with it. Failed and not locked: `hud`, `hero-select`, `victory-dusk`, `victory-day` (reasons in `refs/LOCKED.md`, section "ui-fx"). Regeneration was blocked: the fal account balance is exhausted (403). The prepared regeneration jobs are in `refs/_raw/ui-fx-critic/r1.json` for a later run (`python3 gen.py r1 r1.json` in that folder).

# Heroes 2: Veilwood references

Role: reference artist (heroes-2). Date: 2026-12-06.
Heroes: Mirrow the Duskmoth, Gorrum the Rootfist, Wren Choir of Shards (BIBLE 4.4 to 4.6).
Model: `fal-ai/nano-banana/edit`, `aspect_ratio` 16:9, 2 images per call. 40 images made (2 calls refused), 13 kept, one of them a composite.
Job files with the full prompts and inputs: `refs/_raw/heroes-2/*.json` (turn, turn2 to turn5, g7, poses1, ingame, view), run by `refs/_raw/heroes-2/gen.mjs`. Raw PNGs are in `refs/_raw/heroes-2/` (git-ignored).

## Kept files

| File | Raw | What it is for |
| --- | --- | --- |
| `mirrow-turnaround.webp` | `mirrow-turn2-1` | Turnaround: front, three-quarter, side, back. Wings folded as a cloak, eye-spots on the back. |
| `mirrow-poses.webp` | `mirrow-poses-1` | Key poses: idle crouch, run, claw slash, Dust Veil (dust ring), wings open with eye-spots, Lampsnuffer dive. |
| `mirrow-ingame.webp` | `mirrow-view-0` | Game scale on the locked lane (about 1.5 creeps tall), dim teal pool. |
| `mirrow-closeup.webp` | `mirrow-ingame-1` | Lane close-up at the `B-05` zoom: the hero next to Barklings and Kilnguards, teal pool against amber pool. |
| `gorrum-turnaround.webp` | `gorrum-knuckle-composite` | Knuckle-walk stance: front, three-quarter, side. A composite I cut from `gorrum-turn4-1` (front) and `gorrum-turn3-1` (three-quarter, side). There is no back view in this stance. |
| `gorrum-turnaround-upright.webp` | `gorrum-turn2-0` | Front, three-quarter, side and back, standing upright. Use it for back details and for the Elder Rising (R) stance. |
| `gorrum-poses.webp` | `gorrum-poses-0` | Key poses: idle, run, fist swing, Stonefall Slam (crack ring), Root Snare (teal roots racing), Elder Rising roar. |
| `gorrum-ingame.webp` | `gorrum-view-1` | Game scale on the locked lane, filled stepped teal pool. |
| `gorrum-closeup.webp` | `gorrum-ingame-1` | Lane close-up at the `B-05` zoom, on all fours, stepped teal rings. |
| `wren-turnaround.webp` | `wren-turn5-0` | Turnaround: front, three-quarter, side, back. Tuning-fork staff, shards over the head. |
| `wren-poses.webp` | `wren-poses-1` | Key poses (8): idle, glide, two staff attacks, idle, Echo Note ring, Shatterward shell, Grand Chord channel. |
| `wren-ingame.webp` | `wren-view-0` | Game scale on the locked lane, cyan pool. |
| `wren-closeup.webp` | `wren-ingame-0` | Lane close-up at the `B-05` zoom, stepped cyan rings. |

`*-ingame` matches the heroes-1 in-game view (edit of `lock-A01-lane-units`). `*-closeup` is extra: same hero at the closer `B-05` zoom, for unit-scale detail and light pools.

## Inputs
- Turnaround round 1: `refs/locked/style/B-05-creep-clash.webp`, `refs/locked/style/A-01-battlefield.webp`, and a crop of the hero from `refs/concept/B/04-hero-lineup.webp` (`refs/_raw/heroes-2/in/B04-*.png`).
- Turnaround fix rounds 2 to 5: the best previous sheet plus `B-05-creep-clash.webp`.
- Poses: the kept turnaround plus `B-05-creep-clash.webp`.
- Close-up: `B-05-creep-clash.webp` (camera and zoom), the kept turnaround, `lock-A01-lane-units.webp`.
- In-game: `lock-A01-lane-units.webp` plus the kept turnaround (same method as heroes-1).

## Prompt core
Turnaround: "Character turnaround sheet for a game hero: the same character shown four times in a row at the same size, full body ... front view, three-quarter front view, side view, back view." Then the BIBLE description with hex colors, then: "a small lit 3D model rendered as crisp HD pixel art ... clean 1px dark navy outline (never white, never light), toon-banded cel shading with 3 light bands, a thin 1px rim light, no blur ... Plain flat dark navy background #111930 with a soft stepped teal light pool on the floor under each view. No text."
Fix rounds: "Edit the first image. Keep the same sheet layout ... Changes: ..." (outline to dark `#0b0e24`, stepped floor pools, knuckle-walk pose, two-prong staff, three shards, robe to the floor).
Poses: "Action pose sheet for the [hero] in the first image, three-quarter front view, six poses in two rows of three: ..." plus a style block.
In-game: "Edit the first image only slightly. Keep everything exactly ... Add ONE hero ... only about one and a half times as tall as one clay soldier, about one tenth of the image height ... own small [color] light in two or three hard stepped filled rings, small dark oval shadow ... Do not enlarge or zoom."

## Choices
- Mirrow: turn-1 over turn-0 (turn-0 has the wings open as butterfly wings; the BIBLE wants them folded as a cloak). turn-1 had a light teal outline; round 2 made it dark and the pools stepped. turn2-1 over turn2-0 (cleaner pools). Poses-1 over poses-0 (poses-0 has motion-blur smears, which LOCKED.md bans).
- Gorrum: turn-1 over turn-0 (turn-0 has a white sticker outline). Rounds 2 and 3 tried to make him knuckle-walk in all four views; the model kept the front and back views upright. turn3-1 got the three-quarter and side views right, turn4-1 got the front. I joined those three views into one sheet. Rounds 6 and 7 (add a back view in that stance) failed: one call was refused, and the other drew the back upright and left boxes in the background. Poses-0 over poses-1 (poses-0's slam and roots read better). View-1 over view-0 (view-0 is about two creeps tall and has a thin ring, not a filled pool).
- Wren: turn-0 over turn-1 (turn-1 has a trident and five shards). Rounds 2 to 5 fought the staff: the model keeps a small gem between the prongs. In turn5-0 the prongs are long and the gem is a short bead at the base, so it reads as a tuning fork with a gem. Poses-1 over poses-0 (poses-0 has a full ring of shards and a three-prong channel staff). View-0 over view-1 (view-1 stands on the grass, off the lane).

## Known gaps (builders follow the BIBLE where these differ)
- Mirrow: the eye-spots sit low on the folded wing in side view. When the wings open (Q, R), both eye-spots must face the camera. The antennae are large; keep them to 3 to 4 low-res pixels in game.
- Gorrum: there is no back view in the knuckle-walk stance; use the upright sheet for back detail and pose it on all fours. His moss reads as three bushes on the shoulders; at game scale keep the moss as one cap on the head and back, and keep the two antler twigs visible (2 to 3 px).
- Wren: the toes of her shoes still show under the hem in some views. Build the robe to the floor (she glides). Build the staff head as two straight prongs with an empty gap and a small gem at the base, no middle prong. Some views show four or five shard dots; the BIBLE says three.
- In-game views: the light pools still look partly like ring outlines. The engine draws a real stepped, filled pool and a separate thin team ring (same note as heroes-1).
- In-game and close-up frames are slightly softer than `A-01` because the edit model re-encodes the frame.
- Gorrum's poses sheet shows faint boxes around each pose (background tiles of a slightly different navy).

## Critic pass (2026-12-06)
Strict critic re-checked all 13 files. Regenerated with nano-banana/edit (locked style images plus the best passing image as inputs); jobs in `refs/_raw/critic-heroes-2/r1.json` to `r3.json`.
- `gorrum-turnaround.webp` replaced by `r3-gorrum-turn-0` (one head, one moss cap and back mantle, bare shoulders), background flattened with a PIL pass to remove the panel boxes.
- `gorrum-ingame.webp` replaced by `r1-gorrum-view-1` (side view on all fours, one head, stepped pool).
- `wren-ingame.webp` replaced by `r1-wren-view-0` (smaller, correct lane scale).
- Failed after 3 tries, not locked: `gorrum-poses`, `wren-turnaround`, `wren-poses`. See `refs/LOCKED.md` heroes-2.

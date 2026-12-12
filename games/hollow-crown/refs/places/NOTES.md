# Place references (2026-12-06)

Role: reference artist (places). Model: `fal-ai/nano-banana/edit`, 2 images per call, `aspect_ratio` 16:9 (1344 x 768 raw). Every call had 1 to 2 locked or derived images as inputs. 64 images made in 3 rounds (r1: 20 items x 2, r2: 10 retries x 2, r3: 2 mood retries x 2). Kept 20 plus a mood sheet. Raw PNGs, the job scripts (`jobs.mjs`, `jobs2.mjs`), full prompts (`r1/prompts.json`, `r2/prompts.json`, `r3/*.prompt.txt`) and side-by-side pairs are in `refs/_raw/places/` (git-ignored).

Input short names: `A` = `locked/style/A-01-battlefield`, `U` = `locked/style/lock-A01-lane-units`, `B` = `locked/style/B-05-creep-clash`, `C` = `locked/style/C-01-battlefield`. The first input sets the camera and pixel size.

## Shared prompt suffix
Round 1: "Match the input images exactly in style: modern 3D scene rendered as crisp low-resolution pixel art, same orthographic camera looking down at 50 degrees, same pixel size and tree size as the first input image, clean 1-pixel dark outlines (never white), 3 toon shading bands, 1-pixel rim light, light pools drawn as 3 to 4 stepped rings of pixels, hard-edged, no blur, no bloom haze, no painterly strokes. Continuous terrain filling the whole frame, no floating island, no cut edges, no text, no crown icons, no UI. Wide 16:9 game screenshot, empty of characters."

Round 2 changed it after the round 1 faults: "seen from as far away as the first image", "no soft cartoon clouds", "no sky, no sun or moon disc", and "Light pools are FILLED areas of flat color that step darker outward in 3 to 4 bands; never draw circle lines or ring outlines on the ground." (The words "stepped rings" made the model draw circle lines, as in the earlier unit refs.)

## Kept files

| File | Place / light | Round, inputs | Prompt core | Why kept, known faults |
| --- | --- | --- | --- | --- |
| `lane-causeway-day.webp` | Old Causeway, side lane, Day | r2, A + C | ruined paved road on a low cliff step, lower forest below, toppled milestones, banner poles with torn crimson cloth, SE sun | Lane scale and hard shadows good. Pines do not lean in the wind. r1 rejected: cloud void off the cliff (floating island). |
| `lane-crownscar-dusk.webp` | Crownscar, middle lane, Dusk | r1, A + U | black glass scar, half-buried crystal shards, thin violet cracks, low orange sun | Matches anchor scale, river crossing in frame. Shards are a bit large and too evenly spread. Other candidate: shards floated in a void. |
| `lane-reedmarch-night.webp` | Reedmarch, side lane, Night mist | r2, A + B | plank road on posts over bog, reed patches, dead trees, flat banded mist, fireflies, lanterns | Mist is flat hard-edged bands (engine-friendly). r1 rejected: soft cartoon cloud mist. |
| `river-silverrun-moonlit.webp` | Silverrun river; special light: **moonlit river** | r2, A + B | river through dark pines, banded depth, foam line, moon glints as short horizontal dashes, one lantern | Glints as pixel dashes is the target. Lantern pool is a soft gradient; should be 3 to 4 flat steps. r1 rejected: moon disc and star sparkles. |
| `river-bridge-causeway.webp` | Causeway bridge over the river | r2, A + C | old stone bridge with collapsed middle span, stepping-stone ford beside it | Broken span plus ford reads well. Light is dusky, not the asked afternoon. |
| `river-wellstone-ford-dawn.webp` | Wellstone Ford, Dawn | r2, r1 candidate + A (relight) | well-house shrine in the ford, brass lantern, peach dawn | Shape and layout good. Lantern pool is soft bloom (fix in engine to flat steps). Other r2 candidate drew light rim outlines on all trees (banned). r1 dawn candidate drew a sun disc and ring lines. |
| `jungle-ashfern-day.webp` | Ashfern Wood (Emberhold west jungle), Day | r1, C + A | grey ash trees, orange ferns, burned clearing with charcoal pit, burner's hut | Clear paths and clearing. A lane runs through it (jungle has paths, not paved road: treat as a path). |
| `jungle-kilnmoor-day.webp` | Kilnmoor Ruins (Emberhold SE jungle), Day | r1, C + A | ivy-covered bottle kilns, broken brick walls, dry well, one smouldering kiln | Good material read (brick, ivy). Dense; the engine version needs wider paths. |
| `jungle-glowcap-night.webp` | Glowcap Hollow (Veilwood N jungle), Night | r2, A + B | giant glowing violet mushrooms among pines and roots, mossy paths | Good scale and paths. Pools under caps came out warm orange; must be violet and pink. r1 rejected: ring-line pools and a floating diorama. |
| `jungle-shardfen-night.webp` | Shardfen (Veilwood E jungle); special light: **crystal light** | r1, B + A | bog pools and moss islands, teal crystal clusters with pools and reflections | Stepped teal pools and reflections read well. Islands are a bit regular. |
| `lair-cinder-hollow.webp` | Cinder Hollow (boss lair); special light: **lava glow** | r1, A + concept B/06 | sunken black glass crater, lava rivulets, two stairs, steam where lava meets river | Lava lights the walls from below. Steam is puffy and soft; engine should draw it as banded pixel puffs. |
| `base-kilnreach-night.webp` | Kilnreach (Emberhold base); special light: **torchlit base** | r1, A + concept A/02 | round brick plaza on high ground, kilns, banners with ring sigil, braziers, Hearthstone in brass cage | Very close to concept A/02 (on purpose). The Hearthstone reads as a lantern dome, not a shard in a cage. |
| `base-mossvault-night.webp` | Mossvault (Veilwood base), Night | r1, A + concept B/02 | ring of giant trunks, sunken mossy floor, violet lantern pods, glow mushrooms, Bloomstone in roots | Continuous ground (no cut edge, unlike the other candidate). |
| `secret-hollow-stair.webp` | Secret path: Hollow Stair | r2, r1 candidate + A (edit) | narrow brushy path to a cut stair down into the crater, black glass floor with lava cracks | Path and stair read as hidden. r1 had a full lava lake. |
| `secret-reed-tunnel.webp` | Secret path: Reed Tunnel | r2, r1 candidate + A (edit) | narrow path in tall reeds toward the Ford well-house | Pool fixed to filled flat steps. Well-house is a small wishing well, not the round shrine in `river-wellstone-ford-dawn`; follow that one. |
| `secret-moth-run.webp` | Secret path: Moth Run | r1, B + A | vine and root tunnel from violet mushrooms to the lava crater | Shows the two light colors meeting. Lava is drawn as a small cauldron; the real lair is the crater above. |
| `mood-1-dawn.webp` | Mood: Dawn (same shot) | r2, r1 day candidate + A | relight of the day shot: low peach light, lavender shadow ambient | Muted and pink, but light comes from overhead more than from the east. |
| `mood-2-day.webp` | Mood: Day (same shot) | r1, A + C | relight of A-01 for day with C's colors and hard shadows | Exact same composition as A-01. |
| `mood-3-dusk.webp` | Mood: Dusk (same shot) | r1, A | relight of A-01 for dusk, orange key, violet ambient, lamps switching on | Best of the four. |
| `mood-4-night.webp` | Mood: Night (same shot) | r3, A, then a colour grade | relight of A-01 for deep night | The model would not darken A-01 (6 tries; A-01 is already dusk-night). Kept r3 candidate 0 and graded it in PIL: power 1.4 and tint (0.72, 0.8, 1.0) on dark areas, while bright and amber pixels keep their colour. Fault: the ring's inner face stays bright; at night it should be dark with thin cracks only. |
| `mood-sheet.webp` | The 4 moods, 2 x 2 | made from the 4 files above | | For quick comparison. |

## For builders
- The four mood files share one camera and one layout, so they can be compared pixel to pixel against an engine screenshot of the same scene.
- Light pools: the engine must draw them as filled flat steps. Some kept images still have soft pools (Ford lantern, Silverrun lantern). Follow LOCKED.md, not those soft edges.
- Glowcap pools must be violet and pink (BIBLE 9.2), not orange.
- Jungle walls in the engine need 3 to 5 tile paths; Kilnmoor here is too tight.

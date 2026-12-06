# Concept set C: bright storybook

Role: concept artist, direction C (saturated greens, sunlit stone, red and blue banners, crisp shadows). Date: 2026-12-06.
Look target: 3D rendered as pixel art, high top-down three-quarter camera, 1px outlines, toon bands, colored light pools.

## Kept files

| File | Source (in `refs/_raw/conceptC/`) | Model | Seed | Pass |
| --- | --- | --- | --- | --- |
| `01-battlefield.webp` | `01-battlefield-nb-0.png` | fal-ai/nano-banana, 16:9 | not returned | text to image. Style anchor for the set |
| `02-base.webp` | `edit/02f-0.png` | nano-banana/edit x2 (from `02-base-nb-1.png`) | not returned | edit 1: red banners only, meadow to the edges. Edit 2: cube trees made round |
| `03-jungle-camp.webp` | `edit/03e-0.png` | nano-banana/edit (from `03-jungle-camp-nb-1.png`) | not returned | edit: taller cairn, mossier troll |
| `04-hero-lineup.webp` | `edit/04f-0.png` | nano-banana/edit x2 (from `04-hero-lineup-nb-1.png`) | not returned | edit 1: Wren gets a bell robe and floating shards, grass background. Edit 2: Gorrum gets stone fists |
| `05-creep-clash.webp` | `edit/05e-1.png` | nano-banana/edit (from `05-creep-clash-nb-0.png`) | not returned | edit: round trees, coal and spore shots |
| `06-boss-lair.webp` | `edit/06e-0.png` | nano-banana/edit (from `06-boss-lair-nb-0.png`) | not returned | edit: diorama set into a green meadow |

Every edit passed two images: the candidate first, `01-battlefield-nb-0.png` second, plus the line "Match the second image exactly in style: same high top-down three-quarter game camera, same pixel size ...".

## Prompts
Full prompts are in `refs/_raw/conceptC/prompts.json`. Each shot prompt ends with this style block:

> Style: modern 3D rendered as crisp pixel art, a low-resolution lit 3D diorama upscaled with nearest neighbour, high top-down three-quarter orthographic camera looking about 50 degrees down like a three-lane battle strategy game, crisp pixel clusters, clean 1px dark outlines, toon-banded cel shading with 3 to 4 tone steps, small rim lights, soft colored light pools, no blur, no depth of field, no text, no UI. Bright storybook palette: saturated grass greens, sunlit warm cream and ochre stone, red banners for the warm lamp-folk faction, deep blue and violet banners for the forest faction, crisp hard sun shadows, clear sky light.

Shot bodies, short form:
1. Battlefield: paved lane across meadows, crosses a river at a stone ford, a cracked glass-and-stone ring arched over the river, red brick lighthouse tower (SW), living tree spire with teal pod (NE), tiny soldiers.
2. Base: raised round terracotta plaza, house-sized amber shard in a brass cage, chimneys, pot racks, braziers, hot pool, tinker wagon, stairs to three ramps.
3. Jungle camp at night: mossy rock troll with a stone cairn on its back and two pebble creatures in a ring of glowing mushrooms, moonlight, hero with lantern.
4. Hero lineup: the six heroes of the bible, section 4, described one by one.
5. Creep clash: both factions' melee, ranged and siege creeps from bible section 5.
6. Boss lair: lava crater with a green rim, black-glass tortoise-lion with a flame mane and a crown shard on its back.

## Runs
- Round 1: each shot with fal-ai/nano-banana (2 images, 16:9) and fal-ai/bytedance/seedream/v4/text-to-image (2 images, landscape_16_9). 24 images.
  Seedream seeds: battlefield 525337158, base 1776584394, jungle 1971556822, heroes 126250436, creeps 322226659, boss 2079194144.
- Round 2: nano-banana/edit on base, jungle, heroes, creeps and boss with the battlefield anchor. 10 images.
- Round 3: base trees, Gorrum's fists, and a boss try from the Seedream crater (`06f`). 6 images.

## What works
- nano-banana wins five of six shots: a true high game camera, small readable units, crisp clusters, dark outlines, saturated greens, hard shadows. The battlefield image is the clearest statement of the C look and became the anchor.
- Faction read is instant: red banners and warm brick on one side, blue banners and teal crystal on the other.
- Edits that change one thing ("keep the first image exactly, change only X") work well: the base trees and Gorrum's fists were fixed without drift.
- The night camp keeps the storybook look at night: saturated blue, teal and violet mushrooms, one warm lantern pool. It shows the bible's "point lights do the work at night".

## What fails
- Seedream gives a low cinematic camera, voxel blocks, bloom and sun haze. It never looks like a game view. Its boss crater (sunk into the ground, glass crown) was the best idea for shot 6, but the edit `06f` kept Seedream's voxel style and ignored the anchor. Not kept.
- nano-banana likes floating diorama slabs (base, boss). Edits fixed the base. The boss lair is still a raised slab on a meadow, not a crater sunk into the ground. Its crown shard is violet crystal, not pale glass.
- The first base image had blue banners in the red base and cube trees. Fixed in two edits.
- Hero lineup: Wren's three shards float beside the head, not in a ring. Wren turned ice white with a dark face hole: reads a bit like a ghost. Brannoc is good (kiln back, shovel). Banner sigils are random (a flask, a leaf), not the bible's ring-and-flame and crescent-and-seed.
- Creep clash: the blue banner reads as a dark shadow shape, not cloth. Ranged projectiles are small.
- The Crown ring in the battlefield is mostly grey stone with teal cracks, not glass. The bible calls it glass and stone, so this is fine, but a later pass may want more glass.

## For the engine
- Pixel scale: about 4 to 5 screen pixels per art pixel at 1344 wide. That fits the bible's 427 x 240 buffer at scale 3.
- Toon bands: 3 steps on grass and stone, 4 on brick. Outlines: dark, 1 art pixel, on every object silhouette, none on the ground.
- Shadows: hard, cast down-right from a high sun (matches the bible's Day sun from the south-east, mirrored by the camera).
- Water: deep blue with white sparkle pixels, no reflections.

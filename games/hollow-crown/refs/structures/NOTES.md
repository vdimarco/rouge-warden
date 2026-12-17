# Structures and props references

Role: reference artist (structures). Date: 2026-12-06.
Model: `fal-ai/nano-banana/edit`, `aspect_ratio` 16:9, 2 images per call, output 1344 x 768. 21 calls, 42 images, 17 kept.
Scripts with the full prompts: `refs/_raw/structures/gen.py` (round a), `gen_b.py` (round b), `gen_c.py` (round c). Raw PNGs and preview pairs are in `refs/_raw/structures/` (git-ignored).

## Inputs (every call had 2 or 3 images)
- Always: `refs/locked/style/A-01-battlefield.webp` (style anchor, first image).
- Emberhold items: plus `lock-A01-lane-units.webp` and/or `refs/concept/A/02-base.webp` (Kilnreach shapes).
- Veilwood items: plus `B-05-creep-clash.webp` and/or `refs/concept/B/02-base.webp` (Mossvault shapes).
- Props: plus `lock-A01-lane-units.webp` and/or `B-05-creep-clash.webp`.
- Round b and c chained the kept round-a or round-b PNG as an extra input (named in each row below).

## Prompt core
Sheet: "A clean model reference sheet: the objects stand on a plain flat dark slate ground (#232e43) with nothing else around them, evenly spaced in one row, each with its own small dark contact shadow, all at the same scale and the same camera angle." Then the faction block (BIBLE 3 shape language and hex colors), the item description (BIBLE 7.1), and the style block: "Same rendering style as the first input image exactly: low-resolution lit 3D model rendered as crisp pixel art, chunky pixel clusters, three toon bands, 1-pixel rim light, 1-pixel DARK navy outline (#0b0e24), never white. Orthographic, 50 degrees down. Dusk-to-night light, every glowing part casts a hard stepped light pool. No blur, no bloom, no text, no crown symbols."
Round b added: "Show ONLY this one object ... no text" for single buildings (round a padded single-object sheets with extra props and once printed hex numbers), and "Light pools are FILLED: solid flat rings ... never a thin outline circle and never a dashed ring" (round a often drew pools as thin rings).

## Kept files

| File | Raw | Round, inputs | What it locks |
| --- | --- | --- | --- |
| `emb-towers.webp` | `emb-towers-a-0` | a; A-01, lane-units, A/02-base | Emberhold tiers left to right: Watch (brick lighthouse, slate cone roof, brazier lens, banner arm; matches A-01), Keep (taller, two brass bands, brass dome), Spire (pale brick, brass dome, glowing window strips). Stepped checker light pools. |
| `vei-towers.webp` | `vei-towers-b-1` | b; A-01, vei-towers-a-0, B/02-base | Veilwood tiers: Watch (leafy dark tree spire, one teal crystal pod), Keep (bigger, two pods, teal veins), Spire (teal crystal obelisk wrapped in roots). Filled two-step pools. |
| `emb-gate.webp` | `emb-gate-a-1` | a; A-01, A/02-base | Kiln-house Gate: brick arch with kiln glow, round chimney with block smoke, bellows wheel on the side, brazier stools, soldiers in the arch. The left items (fire bowl, small kiln, crate, banner) are spare base props. |
| `vei-gate.webp` | `vei-gate-b-1` | b; A-01, vei-gate-a-1, vei-gate-a-0 | Root arch Gate over a paved road, knotted overhead, three organic violet seed pods, violet banner with teal crescent, filled violet pool. |
| `emb-heart.webp` | `emb-heart-a-1` | a; A-01, A/02-base | Hearthstone: amber shard in an open brass cage on a brick plinth, three fire bowls, two banners, 4-step amber pool. |
| `vei-heart.webp` | `vei-heart-b-0` | b; A-01, B/02-base, vei-heart-a-0 | Bloomstone: leaning teal-violet shard cradled by dark roots, teal mushrooms, 4-step teal pool. |
| `emb-heart-stages.webp` | `emb-heart-stages-b-0` | b; A-01, emb-heart-a-1 | Hearthstone at 100%, 66%, 33%, dead: cracks, bent grey bars, fallen bricks, broken shard chunks, then a rubble ring with snapped bars. |
| `vei-heart-stages.webp` | `vei-heart-stages-c-1` | c; A-01, vei-heart-b-0, emb-heart-stages-b-0 | Bloomstone at 100%, 66%, 33%, dead: cracks grow, a shard piece falls, then only the torn root cradle. |
| `emb-fountain.webp` | `emb-fountain-b-1` | b; A-01, A/02-base, emb-fountain-a-0 | Hearth Pool: round stone basin of teal water, four brass fire bowls on pillars, square steam puffs, terracotta tile ring. Small in frame. |
| `vei-fountain.webp` | `vei-fountain-a-1` | a; A-01, B/02-base | Dew Basin: leaf-shaped stone-rimmed pool, three curved roots dripping water, glowing lilies, moss. |
| `emb-shop.webp` | `emb-shop-a-0` | a; A-01, A/02-base | Tinker's Wagon: crimson canvas with brass ring-and-flame sigil, hanging lanterns and pots, counter, goggled tinker. |
| `vei-shop.webp` | `vei-shop-a-0` (cropped to the right two items) | a; A-01, B/02-base, B-05 | Seedtrader's Stump with jar shelves and teal fungus, and the beetle shopkeeper in a violet scarf. |
| `props-trees.webp` | `props-trees-a-1` | a; A-01, lane-units | Pine, wind-bent pine, grey ash with orange ferns, burned dead tree, violet mushroom tree, twisted Veilwood tree with teal pod. |
| `props-rocks.webp` | `props-rocks-a-0` | a; A-01, B-05 | Boulder, mossy boulder cluster, black glass rock with violet crack, teal crystals, violet crystals, pale sky-glass shard. |
| `props-ruins.webp` | `props-ruins-a-0` | a; A-01, lane-units | Broken arch with lamps, ivy wall, milestone and flagstones, ruined kiln with ember, stone bridge with collapsed span, plank bridge. |
| `props-lights.webp` | `props-lights-a-0` | a; A-01, lane-units, B-05 | Stone lamp post, tripod brazier, Emberhold banner (ring sigil), Veilwood banner (crescent), violet pod lantern on a root post, torch. Filled pools. |
| `props-bridges.webp` | `props-bridges-b-1` | b; A-01, lane-units, props-ruins-a-0 | Broken arch, collapsed stone bridge (Old Causeway), plank road with rope rail (Reedmarch), living root bridge with teal veins (Mossvault). |

## Rejected and why
- `emb-towers-a-1`: soft blob light pools; Spire in grey stone, not brass-capped brick.
- `vei-towers-a-0/a-1`: bare dead-looking trees, soft glow halos. Round b made them alive.
- `emb-gate-a-0`: square building, no bellows; a-1 has the round chimney and bellows.
- `vei-gate-a-0`: good organic pods but the road does not pass through; `a-1` and `b-0`: metal lanterns.
- `emb-heart-a-0`: huge flat octagon plinth, no stepped pool.
- `vei-heart-a-0`: a row of extra pillars; `a-1`: printed hex numbers under each object. `b-1`: same as b-0 but smaller.
- `emb-fountain-a-0/a-1`: water drawn as lava, extra buildings. `b-0`: a stray rug banner.
- `vei-fountain-a-0`: three extra objects around a small basin.
- `emb-shop-a-1`, `vei-shop-a-1`: shop lost among extra props.
- `props-trees-a-0`: thin ring pools. `props-rocks-a-1`, `props-ruins-a-1`: white-ish outlines and dashed rings. `props-lights-a-1`: dithered ring outlines. `props-bridges-b-0`: stray dark ring shapes.
- `emb-heart-stages-b-1`: stage 3 differs less from stage 2. `vei-heart-stages-c-0`: stages out of order.

## Known gaps (builders follow BIBLE and LOCKED.md where these differ)
- The model often adds a 1 to 2 pixel soft glow halo around crystals and pods (vei-towers, vei-heart). The engine draws hard stepped halos only.
- Pools under the Hearthstone and Bloomstone stay full in the damage stages. The engine dims the light per stage (100%, 66%, 33%, out).
- The Emberhold Gate faces the camera; it does not straddle the lane as BIBLE 7.1 says. Build the arch through the building along the lane.
- The Bloomstone is not lifted clear of the ground; BIBLE says the roots lift it. Raise it about one tile.
- Relative scale between sheets is not fixed. Use LOCKED.md sizes: Watch 55 to 70 low-res px tall, Crownstone about 90, hero 20 to 24.
- The fountain sheet shows the Hearth Pool small; use BIBLE size, not the frame size.

## Critic pass (2026-12-06)
A strict critic checked all 17 files. 12 are locked in `refs/locked/structures/` (3 of them regenerated: `emb-shop`, `props-rocks`, `vei-fountain`). Not locked: `vei-towers`, `vei-gate`, `vei-heart`, `vei-heart-stages`, `props-lights`. Reasons and notes: `refs/LOCKED.md`, section "structures".

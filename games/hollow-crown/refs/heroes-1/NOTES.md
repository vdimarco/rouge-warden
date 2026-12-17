# Heroes 1: Emberhold references

Role: reference artist (heroes-1). Date: 2026-12-06.
Heroes: Brannoc the Kilnwarden, Sela Quickwick the Lamplighter, Oriel the Glasswright (BIBLE 4.1 to 4.3).
Model: `fal-ai/nano-banana/edit`, `aspect_ratio` 16:9, 2 images per call. 24 images made, 6 kept.
Scripts with the full prompts: `refs/_raw/heroes-1/gen.py` (round a) and `gen2.py` (round b). Raw PNGs are in `refs/_raw/heroes-1/` (git-ignored).

## Kept files

| File | Raw | What it is for |
| --- | --- | --- |
| `brannoc-sheet.webp` | `brannoc-sheet-a-0` | Turnaround: front, three-quarter, side, back. The back view shows the kiln mouth glowing in the middle of the dome. |
| `sela-sheet.webp` | `sela-sheet-a-0` | Turnaround: front, three-quarter, side, back. |
| `oriel-sheet.webp` | `oriel-sheet-a-1` | Turnaround: three-quarter left, three-quarter, side, back. |
| `brannoc-ingame.webp` | `brannoc-view-b-1` | The hero at game scale on the locked lane (about 1/10 of the frame height, about 1.5 creeps tall). |
| `sela-ingame.webp` | `sela-view-b-1` | Same. |
| `oriel-ingame.webp` | `oriel-view-b-0` | Same. |

## Inputs
- Sheets (round a): `refs/locked/style/A-01-battlefield.webp` (style anchor), `refs/concept/B/04-hero-lineup.webp` (hero designs; its white outlines were asked to be dark), `refs/locked/style/B-05-creep-clash.webp` (unit pixel style).
- Sheets (round b): the round-a pick plus `A-01-battlefield.webp`.
- In-game (round a): `lock-A01-lane-units.webp` plus `B/04-hero-lineup.webp`, asked for a close crop. All 6 rejected: the hero filled a third of the frame, not game scale.
- In-game (round b): `lock-A01-lane-units.webp` plus the hero's round-a sheet, asked to edit the locked frame only slightly and add one small hero in front of the creep squad. This kept the locked camera and scale.

## Prompt core
Sheet: "Character turnaround sheet of ONE original fantasy hero, shown four times side by side in one row ... 1 front, 2 three-quarter, 3 side profile, 4 back. Plain flat solid muted slate-grey background (#3a3f4e) ..." then the BIBLE description with hex colors, then the style block: "low-resolution lit 3D model rendered as crisp pixel art, three toon bands (cool blue-violet shadow, mid, warm lit), 1-pixel rim light, 1-pixel DARK navy outline (#0b0e24), never white. No blur, no bloom, no text, no crown symbols."
In-game: "Edit the first image only slightly. Keep everything ... Add ONE hero, the character from the second image ... only about one and a half times as tall as one soldier, about one tenth of the image height ... its own small warm light in two or three hard stepped rings, small dark oval shadow ... Do not enlarge or zoom."

## Choices
- Brannoc: a-0 over a-1 because a-1's back view hides the kiln mouth. Round b added a stray hand lantern and orange outlines; rejected.
- Sela: a-0 over a-1. a-1 is crisper, but its views 2 and 3 are both three-quarter and the hat is oversized. Round b ignored the crossbow fix and came back nearly the same as a-0.
- Oriel: a-1 over a-0. a-0's glass bead is as large as his head. Round b raised the goggles but added an orange outline; rejected.
- In-game: brannoc b-0 lost the kiln (rejected). Sela b-0 has no light pool (b-1 kept). Oriel b-1 has no light pool (b-0 kept).

## Known gaps (builders follow the BIBLE where these differ)
- All sheets: the outline is dark brown or navy, not always ink `#0b0e24`; Brannoc's sheet has an orange rim that reads like a light outline in places. Use LOCKED.md outline rules.
- Sela: the weapon reads as a bow with a lantern, not a crossbow with a stock. Build it as a crossbow (short brass bow across a wooden stock, lantern under the stock). In the in-game view she holds two lanterns; build one.
- Oriel: goggles sit on his eyes, not pushed up; he is only slightly hunched. Build him more hunched with goggles on the forehead (BIBLE 4.3).
- Brannoc: the kiln mouth faces backward in the sheet; the BIBLE says it is visible from afar as a glowing dot. Keep it on the back, facing the camera when he walks south; add a small glow on the chimney top so it reads from the front too.
- In-game views: the light under each hero reads as a ring outline (like a selection ring), not a filled stepped light pool. The engine should draw a real stepped pool (3 to 4 filled rings) and a separate thin team ring.
- In-game views are slightly softer than A-01 (the edit model re-encodes the frame).

## Critic pass (2026-12-06)
Strict consistency check against `refs/locked/style/` and LOCKED.md. All six originals failed: orange or light outlines (Brannoc, Oriel), soft glow halos (Sela, Oriel), a bow instead of a crossbow and two lanterns (Sela), goggles on the eyes (Oriel), ring-outline pools in every in-game view.
Regenerated with nano-banana/edit, 3 tries each (raw in `refs/_raw/heroes-1-critic/`, script `gen.py`, round prompts `r2.py`, `r3.py`).
- Passed and locked: `brannoc-sheet-v2.webp` and `brannoc-ingame-v2.webp` (copies in `refs/locked/heroes-1/`).
- Still failing: Sela sheet, Oriel sheet, Sela in-game, Oriel in-game. See LOCKED.md "heroes-1" for what each still gets wrong.

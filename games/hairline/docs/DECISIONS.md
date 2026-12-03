# Decisions


## Top-down view (user, round 0)
The user wants a top-down game, not a side scroller. Reason: user preference. Effects: no gravity, 8-way movement, plan-view rooms, top-down rig and references, shadows from walls. The first Phase 1 workflow (side view) was stopped before it spent image credits on side-view references.

## View plan (user, round 0)
User: start side scroll, then top down, then 3D. Chosen mapping: side = package and metal cross-section, top down = die plan view, 3D = transistor. Reason: each is a real view of a chip, and each tier change is a shrink. Supersedes the plain top-down entry above.

## F3: the probe world is mood only (review fix, 2026-12-03)
Source: `docs/REVIEWS.md` F3. No regeneration. Credits are out, and the fix is a rule, not a picture.
- `refs/generated/probe_copper_wire.jpg` is mood only: the teal vs copper palette, the rim light, the silhouette contrast. Do not copy its shapes, scale or props.
- Wires are rectangular lines in a trench. Each has a Ta/TaN barrier on the sides and floor, and a dielectric or metal cap on top. They are not round pipes on clamps. This is damascene copper (IBM, 1997).
- Cyan electron light is a game licence (L4). It is a thin 1 px line along the wire, not a glass tube. Real electron drift is about 0.07 mm/s per A/mm2 (unverified here; check in `SCALE.md`). The codex entry says this is a licence.
- A package with pins is mm scale and the hero is about 1.2 um. They never share a frame at one scale. The package appears only as a far parallax layer.
- Name the foreground fins: they are a bump field (solder bumps and under-bump pads) in B1. In the first slice use bump field, not unnamed fins. Capacitor plates are the second choice. Real FinFET fins belong to B3 only.
- Replace film grain with a stable ordered dither (Bayer 4x4, fixed to screen pixels, no per-frame noise).
- Replace depth-of-field blur with palette fog (distance steps toward the fog colour) and chunky bloom at 480x270.
- Glass and gloss use 3 palette steps (dark, mid, highlight). No smooth gradients.
- Frame names in `ART_DIRECTION.md` are fixed: maze is frame_23, helix is frame_21, frame_18 is the Bell Labs photo.

## Round 1 close (recorder, 2026-12-03)
- Credits are out (0.75 spent on one probe). Decision: lock F1 as script stand-ins and move on. Reason: engine builders need size, palette and layout targets now. AI references replace them when credits return.
- Phase 1 and 2 are marked partial, not done. Reason: no AI references and no animation clips exist.
- Animation timing comes from `docs/RIG.md` and `research/physics-animation.md` until clips exist. Reason: no source image job ids.
- No file above 1 MB is kept in `games/hairline`. Largest is `refs/locked/F1.jpg` (about 238 KB).

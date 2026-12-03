# Hairline: global status

Read `docs/BRIEF.md` first. Update this file at the end of every round and after every compaction.

## Round
Round 4 (2026-12-03): look and descent, second pass. Five agents worked on the light, the plan view, the side view, the solid view and the descent. The integrator ran every test, acted on the cross-scope requests, compared each view with `refs/round3/` and the locked references, and saved `refs/round4/`. No view is worse than round 3, so nothing was reverted. Still to run: the critic for round 4.
Read `docs/AUDIT.md` right after `docs/BRIEF.md`. The API notes of this round are in `public/hairline/engine/API.md`, sections "Round 4: ..." (the last one, "Round 4: integration", wins).

## Phases
- [x] Phase 1: research. Eight notes in `research/`. Some facts rest on search snippets and are tagged.
- [x] Phase 2: bible and locked references. 10 fal images locked in `refs/locked/` (anchor, topdown, topdown_mood, transistor3d, hero_sheet, 4 enemies, boss). `F1.jpg` is superseded. No animation clip videos exist (Higgsfield has no credits); clip timing comes from `docs/RIG.md`.
- [~] Phase 3: engine and tools. Built and tested: core, render, light, phys, anim, descent, views, tools. AUDIT E1 to E8 are fixed. Round 4 added the key light, the cone light, flat halos, the lead-in shot and the hero re-print.
- [ ] Phase 4: vertical slice content. Nothing built. The page is a tech demo: three demo rooms, two print ports, two pattern caches, the descent between tiers, a save.
- [~] Phase 5: review loops. One critic round ran (style 5.5, perf 6, spec 5.5). Round 3 look pass, self-scored: side 6.5, plan 6.5, solid 6. No critic has scored round 3 or round 4.
- [ ] Phase 6: arcade machine in all views, OpenSpec archive, PR screenshots.

## Tests (round 4, after integration, all pass)
- Node, 14 suites, 250 checks: anim 42, core 21, descent 32, light.edt 7, light.math 24, phys 36, render 12, side 10, tools.bot 9, tools.clips 7, tools.level 12, tools.mask 8, tools.room 9, views 21. Run: `for f in qa/hairline/*.test.mjs; do node $f || echo FAIL $f; done`.
- Browser in SwiftShader: `render.e2e` 26, `light.e2e` 96, `views.e2e` 21, `side.e2e` 12, `anim.e2e` 10, `tools.e2e` 6, `descent.game.e2e` 10, `descent.e2e` 5 frames, `descent.strip` 6 strips.
- Play check under `?test`: 1800 ticks (30 s) with keys in each view, a frame every 6 ticks. No console error and no page error. 8 draw calls in every one of the 300 frames of each view (Low is 7). The normal page ran 18 s with keys: no error, no `__hl`.
- One frame in SwiftShader on High, with the test readback: side about 97 ms, plan about 67 ms, solid about 258 ms. These are software numbers from one run. No GPU was measured.

## Round 4 findings, checked by the integrator (pictures in `refs/round4/`)
| Area | Status | Evidence and gaps |
|---|---|---|
| Light: halo | fixed | Two flat rings, no dither (`light.e2e`). A halo reaches 7 px at most. A dim ring does not show on a surface brighter than it. |
| Light: clipping | fixed | Soft shoulder above 1 and a cap at the top ramp step (`light.e2e`, `side.e2e`: the hero keeps three tones under the lamp). |
| Light: key shadows | fixed, limits | `frame.key` in the plan and solid views. Shadows are about 10 px; `topdown.jpg` has 20 to 30 px. The march has 16 samples. A `noshadow` shape (the hero) is not darkened by a wall shadow. |
| Light: beam | fixed | One cone light in the side room: three flat teal steps and a warm pool on the stage. The top platform and the cache moved left, so nothing crosses the beam. |
| Plan: hero | fixed | A standing figure, 20 x 29 px, one pose per facing (`anim.test`, `views.e2e`, `hero_6x.png`). Attack, parry, hurt and die poses were not looked at closely. |
| Plan: floor and frame | fixed | Grey-violet floor `#433c50` with violet shadows (two colours added to B1, now 26). Mid copper frame with a lit lip. No light blobs. The frame top is one flat level; the reference has a stepped ledge. |
| Side: hero, stage, layers, outlines | fixed, small gaps | Visor in a bezel, bent antenna, cuffs, split legs, stage top face, two copper back layers, one outline colour. The drum front shows stepped circles from the `stage` point light. The glow clusters at the deck line and the pipes under the deck of `anchor.jpg` are not built. |
| Solid: slab, framing, limbs, channels | fixed, gaps | Taupe brass slab, fixed stack, limbs clear of the torso, lamp strips with flat rings. The slab is not the gold of `transistor3d.jpg`: B1 has no free colour for a brass. Plates have square corners. No mesh pass. |
| Descent: lead-in (A5) | fixed | The hair at 400 nm per px, 84 ticks before the 180 tick hop in the game (`descent.game.e2e`). |
| Descent: labels | fixed | No text touches another in 2,527 frames (`descent.test`). |
| Descent: rig swap | fixed | No flash. The hero is printed again from the feet up. |
| Descent: zoom field | fixed, gaps | Flat tones, a window to the next tier, detail by size. Hop 2 (solid to lattice) is a stub. The descent still builds new arrays and records each frame. |

## Open issues
1. Abilities come from two demo "pattern caches" (`views/common.js` `CACHES`). The design says elites give them. The lead has not confirmed the caches.
2. Per-frame garbage: the descent (about 2.5 ms a frame in node, up to 9,195 shapes) and the port and cache shapes of the shell build new records each frame. The rule "no per-frame garbage" is not met there.
3. Frame cost went up in round 4 (the halo passes run at 480 x 270). In SwiftShader the light agent measured plus 4 ms (side), 20 ms (plan) and 14 ms (solid). No GPU was measured.
4. The plan view uploads the occluder map on each frame in which the hero moves (235 uploads in 300 frames of play), because the hero's feet are a moving caster.
5. Light: the built-in pass of `render/` (used only with no lighting module) has none of the round 4 rules. `setView` has no `'lattice'`.
6. Palette: B1 is full (26). The solid slab and the hero share the shell greys. The plan and solid demo rooms use B1, not B2 and B3.
7. Anim: `CORE_GLOW` k 1.5 in the rig data, with a 0.3 override in `views/side.js`. `hero_top` and `hero_3d` were not checked for outline holes. `print_in` no longer grows the plan figure.
8. Enemy and boss rigs: `latchup` and `via_void` differ from their sheets. `seu_strike` colour is an open palette question.
9. On a window with fewer than 480 x 270 device pixels the scale is not a whole number (390 or 320 CSS px at dpr 1).
10. `docs/AUDIT.md` section 1 still says 11 locked images. The set is 10.
11. The `openspec` CLI is not installed, so `openspec validate` has not run.
12. `refs/round4/` also holds the agents' work pictures (`side_final_*`, `plan_round4_*`, `solid_round4_*`, `*_demo_*`, `*_plain_*`, `selftest_*`, `descent_lead_in_*`, `descent_swap_*`). They were made before the integration pass: the old floor colour, the top platform under the lamp. The integrator's files are `side_3x.png`, `plan_3x.png`, `solid_3x.png`, `hero_6x.png`, `descent_strip_*.png` and `descent_game_k*.png`.

## Not verified
A real GPU, a phone, frame time on an iGPU, sound (none exists), touch (none exists), gamepad, motion sensors. All browser checks ran in SwiftShader. Layouts at 390, 320 and 1280 were checked only by `views.e2e` (canvas size and scale), not by eye.

## Next actions
1. Round 4 critic: score `refs/round4/` against the locked references.
2. The lead decides: B2 and B3 palettes for the plan and solid rooms (that would give the solid slab a real brass), and whether the pattern caches stay.
3. Light owner: let a `noshadow` shape receive the key shadow; a longer key march; frame cost on a real GPU.
4. Descent owner: pooled buffers for the descent frames; hop 2 art.
5. Phase 4: rooms, doors, 4 enemies, boss, combat, HUD, codex, touch controls, sound.
6. Phase 6: arcade machine, layout checks at 390, 320 and 1280.

## Log
- Setup: folders, brief, video frames and transcript copied into `games/hairline/refs/video/`.
- Round 1: research, bible, rig spec, review fixes, F1 stand-in mockups. Recorder closed the round.
- Round 2: fal references locked. Engine workflow built core, render, light, phys, anim, tools, views. Descent zoom built and shown to the user.
- Round 3: lead audit (`docs/AUDIT.md`). Old workflow stopped at its review stage.
- Round 3: fix workflow done (docs, render and light, hero, phys, shell and descent, look). Integrator fixed the descent hero, carrier sizes and the font, checked E1 to E8 and L1 to L7, saved `refs/round3/`.
- Round 4: light, plan, side, solid and descent agents done. Integrator: the lighting module gets the new ramp rows after every `setPalette`, the lead-in has its own 84 ticks, B1 has two grey-violets (26), the beam of the side lamp is clear, a fall off the solid slab ends at the spawn point, `refs/round4/` saved. Details in `CHANGELOG.md`.

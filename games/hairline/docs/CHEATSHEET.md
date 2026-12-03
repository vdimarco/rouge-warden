# Hairline against the game dev cheat sheet

The user gave https://gamedev-cheatsheet.com/ as a reference on 2026-12-03. It has 34 concepts with one rule each. This file compares Hairline with the rules that apply to it. Agents read it with `AUDIT.md`. Where a rule here and an older doc disagree, the user's direction in `AUDIT.md` section 4 still wins.

1 tick = 1/60 s = 16.7 ms.

## Game feel

| Concept | Cheat sheet rule | Hairline now | Result |
|---|---|---|---|
| Delta time, fixed timestep | Fixed 60 Hz steps, accumulator capped at 0.25 s, draw interpolated with the leftover fraction | `core/loop.js`: fixed 60 Hz, render gets `alpha` | Meets the rule. Check the accumulator cap |
| Coyote time | 0.1 to 0.15 s after leaving a ledge, used up when the jump fires | 6 ticks (0.1 s) in all three views | Meets the rule |
| Input buffering | About 0.1 s, one press gives one action | Jump buffer 6 ticks (0.1 s) | Meets the rule for jump. Attack, parry and roll buffers are not checked |
| Easing | easeOutCubic for about 0.3 s UI moves, easeOutBack for overshoot | Used in UI and descent | Meets the rule |
| Screen shake | Trauma 0 to 1, each hit adds 0.3 to 0.6, decays about 1 per second, offset = max x trauma squared x smooth noise | `anim/fx.js`: trauma squared, max 6 px, adds light 0.3, heavy 0.5, kill 0.6, decays 1.5 per second, smooth seeded value noise at 12 cells a second | Meets the rule (done 2026-12-03). The decay stays 1.5 per second: shorter shakes suit the 480 px frame |
| Squash and stretch | 1.3 stretch, 0.7 squash on landing, back to 1 in 0.15 s, constant area, pivot at the feet | Present, about the feet, volume near 1 | Meets the rule. Check the numbers |
| Camera deadzone | Camera still while the player is in a centred box about 1/4 of the screen wide | Side view: a 120 px box (`views/side.js` DEADZONE 60), look-ahead of 64 px that grows only while the hero pushes past the box edge, lerp 0.12. The plan room fits the screen (no scrolling). The solid room frames the hero in a box already (`solidCamera`) | Meets the rule (done 2026-12-03) |
| Acceleration and friction | Full speed in 0.1 to 0.2 s, stop in about 0.1 s, double braking on reversal, half rates in the air | Accel present in `phys/*` | Not measured. Add a test |
| Hit stop | 50 to 100 ms by damage. Input stays buffered. UI and particles keep running | Ticks: tiny 1, light 3 (50 ms), heavy 6 (100 ms), kill 8 (133 ms) | Meets the rule. The kill stop is a little longer on purpose. Check that input is buffered during the stop |
| Invincibility frames | 0.5 to 1 s, blink at about 10 Hz, knockback away from the source | Hurt 30 ticks (0.5 s), knockback in `game/damage.js`, roll i-frames ticks 3 to 15 | Meets the rule. Check the blink rate |

## Systems

| Concept | Cheat sheet rule | Hairline now | Result |
|---|---|---|---|
| Object pooling | Preallocate, reuse, warn when empty | Pooled tells, shapes and lights (round 6) | Meets the rule. No warning when a pool is empty |
| Finite state machine | One state, a transition table, unknown events ignored | Hero `act` states | Not checked as a table |
| Hitbox and hurtbox | Hitbox only on active frames, at most one hit per target per swing | Active frames present | **Check:** no test shows one hit per target per swing |
| Particle system | One emitter, a fixed pool, curves over life | Sparks, chips and motes | Meets the rule |
| Tunneling | Sweep fast objects or sub-step | Not checked for the Latch-up ring or fast enemies | **Check** |
| Seeded noise | Seeded PRNG, never `Math.random` in the world | Seeded rng everywhere; no `Math.random` in the engine | Meets the rule |

## Performance

| Concept | Cheat sheet rule | Hairline now | Result |
|---|---|---|---|
| Frame budget | Time each system against 16.67 ms and fix the largest first | `__hl.perf()`, `buildMs`, `endMs` | Meets the rule. Not measured on a real GPU or a phone |
| Draw calls, atlas | Batch and instance | 8 draw calls a frame | Meets the rule |
| Overdraw | Cap overlapping transparent particles | Low resolution target, 480 x 270 | Low risk |

## The descent (draft B, "Plunge")

- Easing: the dive uses `exp(3.4 u)` and a 3 frame slam. The arrival should ease out (easeOutCubic) after the slam.
- Shake: done in B2. The buildup and slam shake run on smooth noise, so they do not jitter.
- Hit stop: the 0.35 s freeze before the dive is a long hit stop. The sound and the particles keep running during it.
- Frame budget: the dive draws many layers. Time it against 16.67 ms with `__hl.perf()`.

## Work from this list

1. Done: smooth noise in the screen shake, one hit capped at 0.6 (max raised to 6 px so a kill still reads).
2. Done: the side view deadzone. The plan room does not scroll; the solid room already frames the hero in a box.
3. Tests: one hit per target per swing; acceleration times; input buffered during hit stop; the i-frame blink rate.
4. A sweep test for the Latch-up ring and fast enemies.
5. A warning when a pool is empty, in test mode only.

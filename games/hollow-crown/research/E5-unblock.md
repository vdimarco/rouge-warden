# E5 unblock: foot slide without re-keyed clips

Researcher note, 2026-12-06. Scope: E5 "foot slide at most 1 low-res px per step" for 9 of 12 locomotion clips.
No code was changed. All the work below happens inside `engine/anim/*`, which E5 owns. The pose tables stay as they are.

## 1. What is wrong, in numbers

A planted foot can only sweep a chord under the hip while the leg reaches the ground:

    s_max = 2 * sqrt(R^2 - h^2) * scale        (tiles)

`R` = 0.98 x thigh + shin, `h` = stance hip height after the hip drop, `scale` = display scale (`measure.js displayScaleFor`).
While a foot is planted the body moves `v * t_stance`. With a cycle rate of `f = rate / clip.length` cycles/s and a duty factor `beta` (the part of the cycle a foot is down):

    stance sweep  d = v * beta / f             must be <= s_max
    so            beta <= beta_max = s_max * f / v
    slide (px)    ~ max(0, d - s_max) * 14

The builder measured keyed stances of 0.4 to 0.96. The budget, computed from the rig and the tables with a hip drop of 0.15 H (the current `maxDrop`), is far lower. The scratch script that made it was not kept; rebuild it from `autoLegs`, `createRig(def).rest` and `displayScaleFor`.

| Clip | v (tiles/s) | leg (tiles) | f now | Froude v^2/(g L) | beta_max at f now | beta_max at f = 3 |
| --- | --- | --- | --- | --- | --- | --- |
| Brannoc run (passes) | 5.20 | 0.63 | 2.00 | 4.4 | 0.43 | 0.65 |
| Mirrow run (passes) | 5.80 | 0.93 | 2.00 | 3.7 | 0.50 | 0.74 |
| Gorrum run | 5.40 | 0.98 | 1.50 | 3.0 | 0.43 | 0.86 |
| Sela run | 5.59 | 0.94 | 1.50 | 3.4 | 0.39 | 0.78 |
| Oriel run | 5.29 | 0.72 | 1.50 | 4.0 | 0.35 | 0.70 |
| Barkling walk | 4.50 | 0.35 | 2.00 | 5.9 | 0.29 | 0.43 |
| Sparkslinger walk | 4.50 | 0.56 | 1.67 | 3.7 | 0.33 | 0.59 |
| Bellows Ram walk | 4.00 | 0.41 | 1.25 | 4.0 | 0.25 | 0.60 |
| Thornback walk | 4.22 | 0.59 | 2.22 | 3.1 | 0.56 | 0.75 |
| Thornback charge | 7.78 | 0.59 | 2.78 | 10.5 | 0.38 | 0.41 |
| Cindermaw run | 3.50 | 0.74 | 0.83 | 1.7 | 0.31 | 1.11 |

1 tile = 1 m (BIBLE), so g = 9.81 tiles/s^2.

What the table shows:
- Every unit moves at Froude 1.7 to 10. People and animals change from a walk to a run near Froude 0.5 (Alexander 1984). A "walk" with double support (beta > 0.5) cannot be slide-free at these speeds with display-scale legs. The fix is the duty factor, not the stride length.
- Mirrow passes because its stance is about 0.2. That is the pattern to copy.
- The stride warping the builder tried scaled foot targets from the hip but kept the long stance, so `d` stayed above `s_max`. Stride warping only works once beta is under `beta_max`.

## 2. The fix: retime the stance per leg at runtime (no new clips)

This follows Johansen's semi-procedural locomotion. Each leg has its own cycle with a stance time and a swing time. The stance foot is locked in the world, the swing foot is aimed at a predicted footfall, and two-bone IK places the leg. The keyed clip gives only the style: knee side, foot lift and body motion.

Steps for `animator.js` / `procedural.js`:

1. **Study once per clip (extend `footStudy`).** For each leg, record:
   - touchdown phase `p_td` and lift-off phase `p_lo` (where the keyed height crosses `contact`)
   - `beta_key = frac(p_lo - p_td)`
   - the highest swing lift `y_lift`
   - the mean stance hip height
   Cache this with the clip as the code does now.
2. **Cadence.** `rate = clamp(v / (stride / length), rMin, rMax)` and `f = rate / length`.
   - The pose step must still show each step, so use at least 2 held poses per step (4 per cycle): `f <= poseHz / 4`, so `rMax = poseHz * length / 4`.
     - poseHz 10: f <= 2.5. poseHz 12: f <= 3. poseHz 8 (Cindermaw): f <= 2, so rMax = 2.4.
   - Keep `rMin` = 0.7. The fixed cap of 1.6 can become this per-clip `rMax`, because the animator and its cap are E5's.
3. **Target duty factor.** `beta_t = min(beta_key, 0.85 * beta_max)`, with `beta_max` as in section 1 (the 0.85 leaves margin for the hip-drop spring). Floor it at 0.15 so a foot still reads as landing for at least about one pose step: `t_stance = beta_t / f >= 1 / poseHz` when you can.
4. **Per-leg phase remap.** Let `q = frac(phi - p_td)` be the leg's own phase, where `phi` is the clip phase.
   - Stance when `q < beta_t`.
   - Sample the leg joints (thigh, shin, foot, or upperArm, foreArm, hand for front legs) at the remapped clip phase:
     - stance: `p_td + (q / beta_t) * beta_key`
     - swing: `p_td + beta_key + ((q - beta_t) / (1 - beta_t)) * (1 - beta_key)`
   - Body, arms, tail and events stay on `phi`, so the hit and footstep event times do not move. Footstep events can be moved to `q = 0` of each leg if they are keyed on contact.
5. **Planting.** Drive `planted` from `q < beta_t`, not from the keyed height. The keyed height still gives the swing arc. Lock the world point at touchdown, as `createFootPlanter` does now.
6. **Footfall prediction (Raibert).** During swing, aim the foot at

       target = hip_world + dir * (v * t_stance / 2) + side * keyed lateral offset

   With this target, mid-stance falls under the hip and the foot lifts at `-v * t_stance / 2`, the centre of the reachable chord. Recompute the target every frame in swing, so turns and speed changes work, then freeze it at touchdown.
   - Swing path from the lift-off point to the target: horizontal `smoothstep(u)`, height `y_lift * sin(pi * u)`, where `u = (q - beta_t) / (1 - beta_t)`.
7. **IK and hips.** Keep the two-bone IK with the keyed knee as the pole, and keep the hip drop. You can raise `maxDrop` from 0.15 to 0.2 for short-legged units (Brannoc, Barkling); in the budget table, 0.25 adds about 10% to `s_max`.
8. **Measure.** In `measure.js footSlide`, use the planter's `planted` flag (it already does) and log `beta_t`, `f` and `d / s_max` per clip in the viewer's slide table. Expected result: `d <= 0.85 s_max`, so the IK always reaches and the slide is only the drop spring's lag, well under 1 px.
   - Also log swing foot speed in px per held pose. If it goes over about 1.5 leg lengths per pose, the step reads as a teleport. Then raise `f` toward `rMax` instead of lowering `beta_t` further.

Gait per unit after the change, at f = rMax:

| Unit | Gait |
| --- | --- |
| Creeps (Barkling, Sparkslinger) | beta 0.35 to 0.4: a scurrying jog with a short flight phase |
| Bellows Ram, Thornback walk | beta about 0.5: a trot |
| Thornback charge | beta about 0.35: a bound |
| Cindermaw | beta about 0.5 at f = 2: a heavy trot |

These match what real animals do at these Froude numbers (Alexander and Jayes 1983).

## 3. If the look is wrong

- **Too frantic.** Lower `f` and accept a smaller `beta_t`, a longer flight that reads as a hop. The pixel style hides airtime better than slide.
- **Stride sanity check (Alexander):** `lambda / h = 2.3 * Fr^0.3`, where `lambda` is the stride (one full cycle) and `h` is the hip height. For Barkling, Fr = 5.9 gives `lambda` = 1.37 tiles and `f_nat` = 3.3, above the poseHz cap of 2.5. So the cap, not the tables, limits cadence, and a long flight phase is the only slide-free answer at 4.5 tiles/s.
- **Last resort (lead decision, not E5).** Raise creep display legs or lower creep speed. Both change locked numbers.

## 4. Requests to others

| To | Request |
| --- | --- |
| Lead | Approve a per-clip `rMax = poseHz * length / 4`, which replaces the flat 1.6 cap, and accept beta of 0.35 to 0.5 for the "walk" clips. Running gaits are physically right at Froude above 1. |
| Animators and G2b (later, optional) | When clips are re-keyed, key stance at about the `beta_t` the engine picks (it is logged in the viewer) and a cycle of about `v / f`. Then the remap is nearly the identity. Nothing is blocked on this. |

## Sources

- K. Johansen, "Automated Semi-Procedural Animation for Character Locomotion", MSc thesis, Aarhus University, 2009 (the Unity Locomotion System): per-leg stance and swing timing, world-locked stance, predicted footfall, leg IK.
- M. Raibert, *Legged Robots That Balance*, MIT Press, 1986: footfall at half the stance travel ahead of the hip, `x = v * T_st / 2`.
- R. McN. Alexander, "Estimates of speeds of dinosaurs", Nature 261:129-130, 1976 (https://www.nature.com/articles/261129a0.pdf): `lambda / h = 2.3 (v^2 / g h)^0.3`.
- R. McN. Alexander and A. S. Jayes, "A dynamic similarity hypothesis for the gaits of quadrupedal mammals", J. Zool. 201:135-152, 1983: equal Froude gives equal relative stride and duty factor; the duty factor falls with speed.
- R. McN. Alexander, "The gaits of bipedal and quadrupedal animals", Int. J. Robotics Research 3(2), 1984: the walk-to-run change near Froude 0.5.
- Epic Games, "Pose Warping in Unreal Engine" (Stride Warping, Pelvis Adjustment Max Distance), https://dev.epicgames.com/documentation/unreal-engine/pose-warping-in-unreal-engine: a shipped engine scales stride and clamps the pelvis rather than re-keying clips.
- D. Rosen, "Animation Bootcamp: An Indie Approach to Procedural Animation", GDC 2014: procedural stepping from few keys, with stride and cadence driven by speed.

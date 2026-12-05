# Hairline: game bible (vertical slice)

Read `BRIEF.md` first, then `AUDIT.md`. This file follows audit decisions A1 to A6. Numbers live in `SCALE.md`. Look lives in `ART_DIRECTION.md`. Feel lives in `DEADCELLS.md`.
Each element has a "Physics:" line. Tags: [S] sourced, [B] textbook, [D] derived, [L] game license, [U] unverified. Details and sources are in `SCALE.md`.

## 1. Title and pitch

**Hairline.** A hard sci-fi metroidvania with roguelite runs. You are a maintenance process in a failure analysis lab. You descend from the width of a human hair to a single transistor in a failed chip. The view changes as you shrink: side scroller, then top down, then 3D.

Why "Hairline": a hair (70 um) is the first thing you see, and a "hairline" defect is the thing you hunt. A hairline crack is a defect too.

## 2. Premise

The player is not a shrunken human. Physics forbids that. A 10 nm cube of silicon holds about 50,000 atoms (10^3 x 50 atoms per nm3) [D]. There is no room for a body.

**The setting is a failure analysis (FA) lab.** Lot HL-0925 was built, sawn and packaged. Then it failed final test. Sample dies from the lot go to the FA lab. The lab opens each package (decapsulation) and strips the die layer by layer (delayering). Both are real FA practice [S: SCALE.md section 7]. This one setting explains three things that a wafer in a fab cannot:
- **Bond wires are present.** The die was packaged. Acid decapsulation removes the mould compound and leaves the wires standing [S].
- **A strip of scribe lane is still there.** The saw cut down the middle of the lane. Each die edge keeps a strip of it, with pieces of test structures, and the seal ring beside it [B]. This strip is the hub.
- **There is open space.** A finished chip is solid: dielectric fills every gap. In the sample, the etch has removed the dielectric, so wires, vias and fins stand free. Real delayering is rougher than the game shows (license L9).

The player is **FIDUCIAL** (process id FID-01, "Fid"). It is a maintenance process dispatched by the lab's yield management system. A fiducial is a reference mark that tools align to [S: MIT lab SOPs and patents on wafer alignment marks]. The name means "the thing everything else is measured from".

A process runs inside a **carrier**: a small machine that the lab's focused ion beam (FIB) tool prints for it. FIB deposition is real and builds features tens of nm wide [S]. Real FIB parts are passive. A powered carrier is a license (L10). Each carrier is smaller than the last. Shrinking means **unlocking the next carrier tier**.

The carriers move in a thin fluid film left on the sample (license L11). That film is why Brownian motion and low Reynolds numbers apply.

Real basis: a lot fails test. Engineers hunt the root cause with probes, inspection and failure analysis. FID-01 does this from the inside.

## 3. The process and its carriers

| Tier | Carrier | Name | Size | View | Real basis |
|---|---|---|---|---|---|
| A | PG-1 | Pad-Grip carrier | 2.0 um wide (20 px) | side | Small things stick to surfaces. At this size adhesion beats weight [B]. The pad grip is the story for sticking to walls and floors (L3). |
| B | PL-2 | Planar sled | 100 nm wide (20 px) | top down | A plan view (layout view) is how chips are designed: wires, vias, cells, pads, seen from above [S: TD, Southampton IC design notes, Smith ASIC ch. 17]. The sled rides on top of the wires, on what the etch left. |
| C | FN-3 | Fin-crawler | 10 nm wide (24 px) | 3D | A FinFET is a true 3D object: fins, a gate wrapped on 3 sides, epitaxial source and drain [S: V3, Intel 14 nm data]. The carrier walks on fin walls (L3). |
| D (stub) | LT-4 | Lattice mote | 1.6 nm, 3 cells | later | Silicon lattice constant 0.543 nm [B]. |

All carriers share one design (section 6) so the hero reads in all views. Shrink ratios: 20x (2.0 um / 100 nm), 10x (100 nm / 10 nm), 6.25x (10 nm / 1.6 nm) [D]. Tiers A and B are in the size range of real FIB deposition. Tier C is not; it is in the size range of molecular motors (L10).

## 4. Story in short beats

1. **Excursion.** Lot HL-0925 (25 wafers) is built, sawn and packaged. At final test, parts fail with no clear pattern. The yield system opens a ticket. Sample dies go to the FA lab, and FID-01 is dispatched. (Real: failed parts go to failure analysis.)
2. **Decap and first print.** The lab opens the package of a sample die with acid. The bond wires still stand. The FIB tool prints carrier PG-1 at the die edge, on the strip of scribe lane that the saw left, beside the seal ring [B]. A human hair has fallen across the sample. It is a boulder at this size, and it is contamination.
3. **Package and metal.** FID-01 crosses a bond pad and walks the copper stack. The dielectric is etched away, so the wires stand free (L9). It finds voids under vias: electromigration damage. The voids are real, but not the root cause. The wires were not overloaded.
4. **Shrink I.** At a print port, FID-01 gets carrier PL-2. The view drops to the die floor plan. Bits in the cell rows are flipping at random: soft errors. Too many, in one place.
5. **Shrink II.** At a contact pillar, FID-01 gets carrier FN-3. The view turns 3D. It enters a FinFET cell. Hot carriers scar the gate oxide near a gap in the layout.
6. **The Latch.** In the well between the n and p devices, a parasitic four-layer structure (PNPN) is switching on and holding. It is latch-up. The root cause is a missing well tap (a contact that ties the well to a supply). A particle made the gap worse. FID-01 breaks the loop and re-ties the well with a deposited strap. (Real: FIB circuit edit cuts and adds connections on a finished die [B].)
7. **Hook.** The FA report names the missing tap. The fix goes to the mask. But some samples fail in another way. The scanner that printed the lot shows tin debris on its collector. The next ticket points outside the chip, and below the transistor, to the lattice.

The story never claims that the transistor is alien. A codex entry names the myth and corrects it (section 18).

## 5. Tone

Quiet, precise, a little dry. Wonder at scale. The voice of a careful engineer's logbook. Short lines. No jokes at the player's cost. No grimdark. Danger is physical: heat, current, dust. Names sound like real engineering (process ids, layer names, lot numbers). The world is bright enough to read, never welcoming (Dead Cells rule, see `DEADCELLS.md`).

## 6. The hero: FIDUCIAL

The locked sheet `refs/locked/hero_sheet.jpg` is the design. It shows side, front and back. Older text (a visor slit, a backpack, four pad feet, 12 x 24 px) is void (audit A2, A3).

One colour set and one shape language in all views.

- **Colours (locked):** cream shell (#f2e6d0, #c9b79a, #6e5f52). Visor: a dark bezel (#1a1220), a cyan panel (#5ff3ff), a bright core (#e8ffff). Antenna: copper stalk (#d9772c) on a dark collar (#6e5f52), amber tip (#ffb23d, core #fff3c8). Outline #1a1220. All are in the shared 16.
- **Shape language: boxes plus one bent antenna.**
  - **Head:** a big rounded box, wider than the body. It is the largest part.
  - **Visor:** a wide panel on the front face. It covers most of the face. The cyan panel has a brighter core. It is not a slit.
  - **Antenna:** a short copper pipe on top of the head. It rises, then bends 90 degrees to the front. The tip is amber and glows.
  - **Torso:** a box, narrower than the head, with one dark slot on the chest. The back has a small port.
  - **Arms:** two. Upper arm, forearm with a cuff band, and a small gripper hand. They are always visible.
  - **Legs:** two short block legs with darker soles.
  - **Ears:** one small dark slot on each side of the head.
  - Every enemy uses circles, spikes, rings or trails. No enemy is built from right angles. So the hero is the only boxy thing with an antenna.
- **Size (A2):**
  - Side (tier A): 20 px wide, about 34 px tall. Head 20 x 14. Torso 14 x 10. Legs 6. Antenna 4. (14 + 10 + 6 + 4 = 34.) Collider about 14 x 28.
  - Top down (tier B): 20 px wide. You see the head top (20 across, 14 deep), the antenna as a short copper line with an amber dot, the visor as a cyan strip on the front edge, and hands and feet that peek out.
  - 3D (tier C): 24 px wide, about 41 px tall (the side sizes times 1.2). Same parts as low-poly boxes.
- **Silhouette test:** at a quarter of its size the hero is a cream block with a cyan bar and one amber pixel on top. No enemy silhouette has that.
- **Physics:** the shell is a fabricated carrier, not a body. The visor panel is the sensor window. The antenna is the control link to the lab tool (a process needs a link to be dispatched). The soles grip by surface forces [B] (L3). The carrier is powered, which real FIB parts are not (L10).
- **Stats:** Integrity (health), Junction temperature Tj (heat gauge, 105 C throttle, 125 C damage) [B], Charge (energy for skills).
- **Moves (data in `DEADCELLS.md`):** run, jump, air hop, slip-roll (dodge with i-frames), attack combo, parry, skill. Side view adds wall cling (ability). Top down: 8-way move, free aim, slip-roll in 8 directions. 3D: move relative to camera, hop, slip-roll, lock-on. Jump, run and roll distances are about 1.4 times the old 24 px hero's, so the feel per body height stays (A2).

## 7. World map

```
   Lead-in shot: a hair on the opened sample (the descent starts here, A5)
              Hub: SCRIBE LANE STRIP at the die edge (side, tier A)
                    |  seal ring gap, then a bond pad
        B1: OPENED PACKAGE AND UPPER METAL (side, tier A)
          |  via port P1 (needs shrink_1)         \  secret via P1-S -> top down pocket
        B2: DIE FLOOR PLAN (top down, tier B)
          |  contact pillar print port (needs shrink_2)
        B3: FINFET CELL (3D, tier C)  --> boss: LATCH-UP
          |  stubs (later)
   B4 Nanosheet stack and M0  | B5 SRAM memory hall (top down)
   B6 Scanner vessel (EUV source, outside the chip) | B7 Lattice (tier D)
```

All of the slice is one sample die in the FA lab: decapsulated, then delayered. Each biome is a deeper layer that the lab has exposed.

Biomes are connected both ways. After a print port is used once, it stays open as a free de-print and re-print (shortcut). The tier you are in sets the view. In normal play the tier changes only at a print port, and only with the ability owned (A6). The shrink is shown by the descent zoom (section 8).

### B1. Package and upper metal (side, tier A)
- **Look:** a cross-section, as in `refs/locked/anchor.jpg`. The package is open: the mould compound is gone and the bond wires stand. Copper wires with dark barrier layers stand free where the dielectric was etched (L9). Remains of low-k dielectric, gold stud bumps, a bond pad, vias.
- **Physics:** a package connects a die to a board through bond wires (25 um Au [S]) or solder bumps (about 80 to 100 um [S]). A die uses one or the other. This die is wire bonded. Its bump field is gold stud bumps, 40 to 50 um, made from the same 25 um wire [S]. Decapsulation by acid removes the mould compound and keeps the wires [S]. Inside, upper metal layers are thick and wide, then thinner toward the bottom [B]. Dual damascene copper (IBM 1997) [B]. Copper is lined with a barrier (TaN/Ta) so it cannot diffuse into the dielectric [S: barrier thickness about 45 A in a 5 nm node patent].
- **Rooms (10):** bond pad entry, wire loop, stud bump field, RDL (redistribution layer) hall, via shaft (needs cling), power mesh, void field, decap vault, port room P1, elite arena.
- **Gate:** the exit port P1 needs shrink_1. Cling opens the via shaft shortcut.
- **Hazards:** hot power wires (Tj), electromigration voids (collapsing wire tiles), stiction patches (sticky walls).

### B2. Die floor plan (top down, tier B)
- **Look:** the plan view of a layout. Rows of standard cells with power rails, routing channels, an SRAM macro, a pad ring at the edge.
- **Physics:** standard cells sit in rows. Every second row is flipped so neighbours share a power rail [S: Southampton IC notes, US 8513978]. Metal layers have a preferred direction that alternates (M1 horizontal, M2 vertical) [S: US 6900540, Smith ch. 17]. Vias connect layers. Pads sit at the die edge in a wire-bonded die [B, not re-checked]. The tier B carrier (100 nm) is wider than three wire pitches, so it rides on top of the wires and moves between buses (L2). Min pitch 30 nm [S]. Row height about 240 nm [D/U].
- **Mapping:** rail = wide bright strip (VDD gold, VSS teal; VSS drawn wider in one design [S: patent claim, not universal]). Via = door or lift. Dud cell = blocked room (yield). Hot row = high current (electromigration).
- **Rooms (10):** pad ring entry, VDD rail hall, routing channel, cell row A, flipped row B (shares a rail), SRAM macro (soft-error field), clock tree hub, via lift to M2, hot row, contact pillar print port.
- **Gate:** the print port to B3 needs shrink_2. A via lift needs shrink_1 and a key from the SRAM macro.
- **Hazards:** wrong-rail touch (VDD vs VSS short = damage), hot rows, bit-flip strikes.

### B3. FinFET cell (3D, tier C)
- **Look:** a fin array in oxide, a gate wrapped over the fins, spacers, epitaxial source and drain, contacts. A nanosheet stack as the boss arena. Small on purpose.
- **Physics:** Intel 14 nm fin: pitch 42, height 42, width 8 nm; gate pitch 70 nm [S]. Gate wraps 3 sides: W_eff = 2H + W = 92 nm per fin [D]. Nanosheet: 3 sheets, 5 x 40 nm, gate length 12 nm [S: IBM]. HfO2 high-k gate dielectric [S]. STI oxide between fins [B].
- **Rooms (6 plus arena):** contact pillar landing, fin canyon, gate tunnel, epi source field, spacer shelf (secret), tunnel-gate vestibule (needs `tunnel`, a hook), boss arena (well junction).
- **Gate:** boss arena is the end of the slice.

### Later biomes (stubs, not in the slice)
- **B4 Nanosheet stack and M0 (3D):** IBM stack, inner spacers [S]. Needs shrink_2.
- **B5 SRAM memory hall (top down):** six-transistor cells, bit lines, ECC. Soft errors in full.
- **B6 Scanner vessel (outside the chip):** the EUV source. Tin droplets 25 um at 70 m/s, 50 kHz, pre-pulse then main pulse, 13.5 nm light, Mo/Si mirrors, vacuum [S]. Boss rhythm is the 20 us cycle (L5).
- **B7 Lattice (tier D):** silicon unit cells, 0.543 nm, tunnelling doors [B].

## 8. Shrink abilities (carrier tiers)

| Id | Name | Gets you | Opens | Real basis |
|---|---|---|---|---|
| `pad_grip` | Pad Grip (PG-1) | start | B1, the hub | Adhesion beats weight at small size [B]. |
| `cling` | Stiction Cling | pick up in B1 (room: bump field) | via shafts, side walls | Van der Waals and capillary forces hold small things on walls [B]. L3. |
| `shrink_1` | Reticle Step I (PL-2) | elite in B1 arena | port P1, B2, via pockets in B1 | 20x smaller: 2.0 um to 100 nm [D]. Plan view. |
| `shrink_2` | Reticle Step II (FN-3) | elite in B2 (clock tree hub) | contact pillar port, B3, fin gaps | 10x smaller: 100 nm to 10 nm [D]. Fits a 34 nm fin gap with 24 nm to spare [D]. |
| `tunnel` | Barrier Tunnel (hook) | boss reward | thin walls (about 1 nm class) with a pass chance | Tunnelling falls off exponentially with thickness [B]. L8. |
| `shrink_3` (stub) | Reticle Step III (LT-4) | later | B7 | 6.25x smaller: 10 nm to 1.6 nm [D]. |

Print port rule (view change, see `design.md` D15):
- A port opens only when the player owns its ability. Without it the port shows the ability it needs (A6).
- The shrink is the **descent**: one continuous log-scale zoom into a feature on screen, with a ruler that counts down (`engine/descent/`). The hero keeps its size on screen and the world grows around it. The hops are 20x and 10x, from the `SCALE.md` tier table (A5).
- An exposure flash (13.5 nm false colour, L6) hides the view swap. A text card shows the carrier and its size: "TIER B: PLAN VIEW. 100 nm".
- The first descent of a save starts with a lead-in shot of the hair (A5). Later descents can be skipped.
- Keys 1, 2 and 3 switch tiers in test mode only.

## 9. Enemies (4 types, plus a boss)

Every enemy has one physical hazard, one view, one silhouette that differs from the hero, and a telegraph. One AI brain can wear three bodies (side, plan, solid), but each type below is drawn mainly in its home view. See `refPrompt` in the summary.

### E1. Killer Particle (`killer_particle`), home view: side (B1). Also appears in B2 and B3 as small variants.
- **Hazard:** contamination. A killer particle is about half the feature size [B]. With a 30 nm wire pitch that is about 15 nm. A hair is 70 um / 15 nm = about 4,700 times wider [D]. The ratio depends on the node, so do not print a round "1000 times".
- **Look:** a jagged gray crystal ball with 7 to 9 spikes, pink-white glints (iron, sodium contamination). Spiky, round. No right angles.
- **Behaviour:** drifts by random walk (Brownian motion, D = kT / 6 pi eta r [D]). When it touches a wall it sticks (stiction, L3). It charges when it sees the hero. Wind-up 24 frames (spikes flare). Touch damage, plus it lodges on you and slows you until shaken off.
- **Counter:** hit it while it drifts; roll through its dash. Kill it before it sticks to a wire: a stuck particle makes a "defect" tile (killer defect).

### E2. Via Void (`via_void`), home view: side (B1)
- **Hazard:** electromigration. Current pushes metal atoms. A void opens at the cathode end. A void under a via opens the circuit [S: ISPD slides, patents]. MTTF = A J^-n exp(Ea / kT) [S].
- **Look:** a dark round hole with a bright copper ring and thin tendrils, set in a wire or a via floor. Soft round, no corners.
- **Behaviour:** sits in a wire. It grows while current flows (a visible heat shimmer). At full size it opens a gap in the floor for 3 s (a pit) and spits copper beads in an arc. Wind-up 30 frames (ring brightens).
- **Counter:** kill it small. Short wires (1 to 10 um) are immune (Blech effect [S]), so Blech-short wire tiles are safe tiles. Heat speeds it up (Tj).

### E3. Single-Event Upset (`seu_strike`), home view: top down (B2)
- **Hazard:** soft errors. Atmospheric neutrons and alpha particles flip stored bits. Rates are measured in FIT per Mbit (JESD89) [S]. ECC is the counter [S].
- **Look:** a ring with 8 radial rays, magenta-white, seen from above. A target glyph. No boxes.
- **Behaviour:** marks the floor with a growing ring (36 frame telegraph), then strikes. Anything in the ring flips: a floor tile switches state (open to wall, or wall to open), enemies switch type, the hero is stunned for 20 frames. It strikes in patterns of 3.
- **Counter:** stand outside the ring; use a flipped wall as cover. ECC module item blocks one flip.

### E4. Hot Carrier (`hot_carrier`), home view: 3D (B3)
- **Hazard:** hot carrier injection. Fast carriers gain enough energy to damage the gate oxide. Threshold voltage drifts [B].
- **Look:** a bright orange-white ball with a long comet tail. Round, with a trail.
- **Behaviour:** bounces fast between fin walls. Each hit on the gate skin leaves a scar (a 5 px dark pit, wear). Many scars make a gate tile fail (dead tile). It locks on the hero after 2 bounces. Wind-up 18 frames (tail shortens, ball flares).
- **Counter:** parry with the mirror shield (it reflects 70% [S/D]); roll when the tail shortens.

View spread: E1 side, E2 side, E3 top down, E4 3D. One more in side where it fits (E2).

## 10. Boss: LATCH-UP (`latchup`), B3 arena

- **Hazard:** latch-up. A parasitic four-layer PNPN structure between the n and p devices acts as a thyristor. It turns on regeneratively when the product of its two parasitic transistor gains is at least 1 [B]. It holds while the supply gives the holding current. Well and substrate ties lower the base resistance and raise the holding current. Guard rings collect base currents [S: TI SCAA124, patents]. Power cycling clears it [B].
- **Note (unverified):** latch-up susceptibility in FinFET nodes. The mechanism is in the wells and substrate of bulk CMOS [S]. Treat the FinFET detail as [U].
- **Look:** a four-slab stack (P, N, P, N) as a rotating tower, each slab a different tint. A bright current column forms between slabs when it latches. Hero is boxy; the boss is stacked slabs with a glowing core: bigger, striped, vertical, no antenna.
- **Arena:** a well junction in the 3D view, 200 nm across. Four well taps (contacts) sit at the corners. A supply switch (power gate) sits at the rim.
- **Meter:** the loop gain shown as a ring around the boss. At 1.0 it latches.
- **Phases:**
  1. **Trigger (100% to 70%).** It injects current spikes: three expanding rings (24 frame telegraph). Parryable.
  2. **Regeneration (70% to 35%).** The two parasitic transistors feed each other; the gain meter rises over time. The player must plug well taps (stand on a tap for 2 s) to lower the meter. Each tap plugged lowers the gain by 0.25. Tap holds are interrupted by hot-carrier adds.
  3. **Latch (35% to 0%).** If the meter reaches 1.0 it latches: a current column fills the centre (damage zone, cannot be rolled or parried). It holds until the player hits the supply switch (power cycle), then the boss staggers for 4 s and takes full damage.
- **Moves (4, one non-parryable):** current rings (parry), well sweep (roll), hot-carrier volley (parry), latched column (cannot be parried; leave the zone or cut power).
- **Kill:** three power cycles. Reward: `tunnel`, codex entry, KGD credits.

## 11. Weapons (4)

| Id | Name | Class | Behaviour | Real basis |
|---|---|---|---|---|
| `probe_needle` | Probe Needle (W) | Fabrication (melee, fast) | 3-hit combo, last hit heavier. Light attack 4 wind-up, 3 active, 8 recovery frames. | Probe cards use fine tungsten-type needles to touch pads on a wafer [B, unverified material detail]. |
| `bondwire_whip` | Bond Wire Whip (Au) | Fabrication (melee, reach) | Long reach, slow. Verlet rope, pulls small enemies. Heavy 10/4/16. | Gold bond wire, 25 um [S]. |
| `fib_emitter` | FIB Emitter (Ga+) | Signal (ranged) | Charge then fire a beam that mills thin walls. Costs Charge. | Focused ion beam tools mill, cross-section and edit chips with a gallium ion beam [S: SCALE.md section 7]. It is the tool that prints the carriers. |
| `mirror_shield` | Mo/Si Mirror | Tolerance (shield) | Block takes 30%. Parry (12 frame window) reflects 70% of a projectile's damage back. | Mo/Si mirrors reflect about 70% at 13.5 nm [S]. 0.7 is the real number. |

Class colours: Fabrication = copper (#d9772c), Signal = cyan (#3fe0ff), Tolerance = violet (#7a52e0). Each stat point adds 15% damage to matching items [V: Dead Cells snippet; design].

## 12. Items

| Id | Name | Effect | Real basis |
|---|---|---|---|
| `decap` | Decoupling Capacitor | Absorbs the next hit (a shield of 20 Integrity for 6 s). | Decaps hold local charge to smooth supply droops [B]. |
| `heat_spreader` | Heat Spreader | Drops Tj by 30 C over 3 s. | Spreaders move heat out of hot spots [B]. |
| `ecc_module` | ECC Module | Once per run, survive a killing blow or a bit flip. | ECC corrects one bit error and detects two [B]. |
| `getter` | Getter Layer | Pulls drops and particles toward you. | Gettering traps impurities in silicon [B]. |
| `test_structure` | Test Structure | Deployable turret, 20 s, cooldown 25 s. | Test structures sit in the scribe lane [B]. Pieces of them survive on the strip at the die edge. |
| `antifuse` | Antifuse | One-use: opens a locked via or door. | Antifuses are one-time programmable links [B]. |
| `bin_chip` | Binned Die | Loot with a bin grade (speed, leakage). Higher bin = stronger. | Dies from one wafer are sorted by speed and leakage [B]. |

Currencies: **KGD credits** (known-good die; kept after death) and **scrap** (lost on death). Dead Cells maps to cells and gold [V].

## 13. The hub: Scribe Lane (the strip at the die edge)

- **Where:** the die edge of the sample. A scribe lane (kerf) is the strip between dies on the wafer, where test structures and alignment marks live [B]. A lane is about 60 to 80 um wide, and wider (to about 150 um) where it holds test keys [S: SCALE.md]. The saw cuts down the middle. Each die keeps a strip of the lane, a few tens of um wide, with cut pieces of the test structures [B]. The seal ring runs between the strip and the circuits [B].
- **Layout:** side view. The player walks along the die edge, so the hub can be as long as it needs (L1). One screen is 48 um wide. The hub is about 1.7 screens.
- **Landmarks:** a human hair lying across the sample (70 um = 700 px thick, so it is a wall taller than the screen) [B]; the sawn edge of the die on one side (a rough cliff); the seal ring as a low copper wall with one gap; a fiducial cross on the floor (the hero's namesake); a row of cut test pads.
- **Stations:**
  - **Metrology table:** codex and the lot report.
  - **Carrier printer:** the FIB tool's deposition point. Spend KGD to unlock carriers, upgrades, starting items.
  - **Probe rack:** pick the starting weapon. (Real: FA labs probe single wires with fine needles [B].)
  - **Yield board:** set the process level 0 to 5 (a tighter process: more reward, more defects).
  - **Wafer map:** shows the lot's 25 wafers. Each sample die came from one of them. Each run uses one sample die.
- **Physics:** a wafer map is a real tool: pass and fail bins drawn on the wafer [B]. FA starts from it to choose samples.

## 14. The roguelite run loop: sample dies from one lot

1. At the hub, pick a **lot**. A lot is 25 wafers (one FOUP) [S]. The lab holds one failed sample die from each wafer. The lot id sets the seed: `seed = hash(lotId, slot)`.
2. Each run uses one **sample die** (slot 1 to 25, the wafer it came from). Dying scraps the carrier. FA is destructive, so a sample is used once per run. Replaying a slot gives the same layout; that is a license for daily seeds (L).
3. Biomes are fixed in order (B1, then B2, then B3) with a concept graph each (8 to 12 rooms in B1 and B2; 6 plus an arena in B3). Hand-made room chunks are placed by the graph with a seed. See `design.md` and the room schema in `research/worldgen-structure.md`.
4. **Process variation:** every room rolls a yield check: P(clean) = exp(-A x D0) [D]. A failed roll adds a defect: a cracked wall, a trapped particle, a void, or a dud (blocked) cell. Level 0 medium room: 95.1% clean. Level 5 large room: 44.9% clean.
5. Pick up items, scrap, stat scrolls (`fabrication`, `signal`, `tolerance`). Between rooms, a door shows its yield risk and its reward (Hades-style door info).
6. On death: keep KGD, codex, carriers, shortcuts, blueprints. Lose scrap, items, run stats.
7. A finished sample prints a **lot report**: yield percent, kills, time, codex found.
8. **Persistent:** carrier tiers, shortcuts (ports, vias), codex, blueprints, KGD, process level unlocks. One save (`hairline.save.v1`).

Pacing target for the first session: 30 to 45 min. Tutorial 0 to 5, B1 to minute 15, B2 to minute 25, B3 and boss to minute 40, hook at 45 [proposal; tune by bot and playtest].

## 15. Lighting mood per biome

All light is a game license (L4), coloured by real sources. Details and hexes in `ART_DIRECTION.md`.

| Biome | Mood | Key light | Accent | Real source |
|---|---|---|---|---|
| Hub | calm, lit, workshop | warm lamp 3200 K feel (#ffd79a) | cyan test pads | a lab microscope lamp. Stylised (L4) |
| B1 | warm copper against cold cyan, dark dielectric | copper orange from hot wires | cyan electron glow | thermal glow (blackbody ramp) [B], current as glow (L4) |
| B2 | cold blue plan, bright rails | cool blue-white from above (Lz about 24 px) | violet EUV pulses, amber hot rows | EUV 13.5 nm shown as violet false colour [D] |
| B3 | deep indigo, glowing oxide skin | mint-white HfO2 glow | orange hot carrier sparks, magenta latch-up | high-k layer, hot carriers [S/B] |
| Boss | tense, split | magenta current column | cyan taps | latch-up current (L4) |

Dark rooms stay readable: ambient floor 12 to 18% of albedo, tinted. The hero carries a faint lamp.

## 16. Visual rule shared by all views

Same renderer, same G-buffer, same lights, same palette quantizer. Hero outline 1 px #1a1220. Rim light on the hero in the biome accent colour. See `ART_DIRECTION.md`.

## 17. Controls (summary)

Keyboard: move A/D or arrows, jump Space or W, roll Shift or L, attack J, parry K, skill I, shrink/interact E. Shrink works only at a print port with the ability owned (A6). Keys 1, 2, 3 exist in test mode only. Top down and 3D: WASD move, mouse aim, same buttons. Pad and touch use the same actions. Touch shows a stick and 5 buttons (44 px minimum).

## 18. Codex entries list

Each entry: id, title, fact, source. Entries unlock by scan (hold interact near the thing). Text is short. Sources must be real; entries with [U] stay hidden until the fact is verified.

| id | Title | Fact (short) | Source | Tag |
|---|---|---|---|---|
| `c_hair` | The hair | 70 um. To a chip it is a boulder: about 2,300 wire pitches wide. | SCALE.md ratios | [B]/[D] |
| `c_process_not_person` | Why a process, not a person | A 10 nm cube of silicon has about 50,000 atoms. | SCALE.md | [D] |
| `c_fiducial` | Fiducial | Reference marks give tools a coordinate system. | MIT stepper SOPs; US 5020006 | [S] |
| `c_scribe` | The scribe lane | Test structures and alignment marks sit between dies. The saw cuts the lane. A strip stays on each die edge. | textbook; lane width from patent text | [B]/[S] |
| `c_fa_lab` | Failure analysis | A failed part is opened (decapsulation) and stripped layer by layer (delayering) to find the defect. | UF sample-prep lecture; UMD CALCE FA page; US 11664238 | [S] |
| `c_fib` | The ion beam | A focused ion beam mills, cuts cross-sections and deposits metal lines tens of nm wide. | FIBID reviews (SCALE.md section 7) | [S] |
| `c_transistor_1947` | The transistor is not alien | Bell Labs, December 1947: Bardeen, Brattain, Shockley. Nobel 1956. First device was germanium. Public 30 June 1948. The main source of the alien claim is Philip Corso's 1997 book "The Day After Roswell". It says Roswell debris led to the integrated circuit. It gives no evidence. A 1998 radio interview (Jack Shulman on the Art Bell show) repeated the idea for the transistor. | Corso and Birnes, "The Day After Roswell", 1997; Art Bell archive; USAF Roswell report 1994 | [S]/[B] |
| `c_myth_roswell` | Roswell and the chip | The 1947 debris was a Project Mogul balloon train. | USAF 1994 report | [S] |
| `c_bondwire` | Bond wire | Typical gold wire is 25 um across. | OSTI 1120610 | [S] |
| `c_layers` | Layers, not hundreds | Logic chips have about 10 to 15+ metal layers. Hundreds belong to 3D NAND. | Wikipedia BEOL | [S] |
| `c_damascene` | Copper and barriers | Dual damascene copper (IBM 1997). A barrier layer stops copper reaching the dielectric. Thin barriers hurt electromigration life. | patents (barrier), textbook | [S]/[B] |
| `c_electromigration` | Electromigration | Black's equation; Ea about 0.5 to 1.2 eV; a void under a via opens the circuit. | KU Leuven; ISPD slides | [S] |
| `c_blech` | Short wires survive | Below a critical J x L, a line does not void. | ISPD slides | [S] |
| `c_lowk` | Low-k dielectric | k 2.5 to 3.0 against 3.9 for SiO2. | textbook | [B] |
| `c_cell_rows` | Cell rows and rails | Rows flip so neighbours share a power rail. | Southampton notes; US 8513978 | [S] |
| `c_keep_lens` | The Keep Lens | A play guide, not a fact: keep the wiring in the frame, lay it down elsewhere, hold the key to put the wiring back. | game rule (round 16) | [L] |
| `c_manhattan` | Preferred direction | Layers alternate direction (Manhattan routing). | US 6900540; Smith | [S] |
| `c_node_names` | Node names lie | "3 nm" is not a length. | Wikipedia 2 nm process; WikiChip | [S] |
| `c_soft_error` | Soft errors | Neutrons and alphas flip bits; FIT per Mbit; JESD89; ECC fixes one bit. | AMD UG116; Infineon AN54908 | [S] |
| `c_yield` | Yield | Y = exp(-A D0). 1 cm2 at 0.1: 90.5%. 6 cm2: 54.9%. | textbook | [D] |
| `c_binning` | Binning | One design, different speed and leakage per die. | textbook | [B] |
| `c_fin` | The fin | Intel 14 nm fin: 42 pitch, 42 tall, 8 wide, in nm. | AnandTech; WikiChip | [S] |
| `c_highk` | High-k | HfO2 gate dielectric, Intel 45 nm, 2007. | Intel 2007 release | [S] |
| `c_nanosheet` | Nanosheets | IBM 2 nm test chip: 3 sheets of 5 x 40 nm, gate length 12 nm. | IBM Research; Tom's Hardware | [S] |
| `c_hot_carrier` | Hot carriers | Fast carriers damage the gate oxide. | Sze and Ng | [B] |
| `c_latchup` | Latch-up | PNPN path, holding current, taps and guard rings, power cycle. | TI SCAA124; patents | [S] |
| `c_jesd78` | Testing latch-up | JESD78: a supply overvoltage test (typically 1.5 x the maximum) and a current injection test (typically +100 and -100 mA). | TI SCAA124; JEDEC JESD78 (revision text not opened) | [S] |
| `c_low_re` | Swimming in syrup | Re about 1e-4 to 1e-5; reciprocal motion gives no net travel. | Purcell 1977 | [S] |
| `c_brownian` | Brownian jitter | 50 nm particle in water: about 3 um RMS in 1 s. | textbook | [D] |
| `c_stiction` | Stiction | Surface forces beat weight at small size. | textbook | [B] |
| `c_euv_source` | The EUV source | Tin droplets, 25 um, 70 m/s, 50 kHz, pre-pulse and CO2 main pulse. (later biome) | TRUMPF; Laser Focus World | [S] |
| `c_plasma` | The plasma | 25 to 50 eV electron temperature: about 290,000 to 580,000 K. Hidden until the eV range has a source. | none yet (arXiv 2602.03583 exists, numbers not seen) | [U]/[D] |
| `c_mirrors` | Mirrors | Mo/Si about 70% at 13.5 nm. 11 reflections: about 2% survives. | Creol; ASML | [S]/[D] |
| `c_ml_scale` | Why 10,000 times a hair | Wafer 300 mm is about 4,290 hairs across. | SCALE.md | [D] |
| `c_licence` | Game license | Where the game bends physics: gravity, light, time, speed, tunnelling, open space (L9), a powered carrier (L10), the fluid film (L11). | SCALE.md section 4 | [L] |
| `c_video_check` | Checking a viral video | 52 claims, with verdicts. | `research/hardscifi-scale.md` section 4 | [S]/[B] |

## 19. Not in the slice

Biomes B4 to B7, tier D, EUV source boss, weapon blueprints beyond 4, daily seeds, multiplayer. Tunnel gate is a hook only.

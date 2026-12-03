# Hairline: SCALE (single source of truth)

Every size and physical number the game uses is here. Other docs link here. If a number changes, change it here first.

This file follows `AUDIT.md` (2026-12-03): the FA lab premise (A1), the carrier sizes (A2) and licenses L9 to L11. Section 7 lists what was re-checked on that day and what is still unverified.

Tags: **[S]** found in a web search (source named). **[B]** textbook or standard industry fact, not re-checked. **[D]** derived, arithmetic shown. **[L]** game license (a chosen value, not physics). **[U]** unverified: do not print in the codex as fact.
Source files: `research/hardscifi-scale.md` (H), `research/view3d-and-transitions.md` (V3), `research/topdown-view.md` (TD). Sources named in full at the end.

## 1. The ladder (real sizes)

| Item | Value | Tag | Source and note |
|---|---|---|---|
| Human hair width | 70 um (real range about 17 to 181 um) | [B] | H. Game value 70 um. |
| Gold bond wire | 25 um diameter (typical) | [S] | Sandia study (OSTI 1120610) uses 25 um Au wire; patent text says 25 um wire gives a 40 to 50 um stud bump. |
| C4 solder bump | about 80 um diameter at a 100 um pitch. A common pitch is 150 um | [S] | Semiconductor Engineering article and patent text (search summaries, 2026-12-03). The old garbled slide is dropped. Not on the game's die, which is wire bonded. |
| Gold stud bump | 40 to 50 um, made from 25 um wire | [S] | Patent text (first pass). Used for the B1 stud bump field. |
| Phone SoC package | about 10 to 15 mm square | [B] | H. |
| Phone SoC die | about 80 to 150 mm2 (about 10 mm square) | [B] | H. TechInsights style die analyses. |
| Reticle field | 26 mm x 33 mm = 858 mm2 | [B] | H. ASML materials. |
| Wafer | 300 mm diameter, about 775 um thick | [B] | H. SEMI M1. |
| Wafer lot carrier (FOUP) | holds 25 wafers of 300 mm (13 and 26 slot types also exist) | [S] | Entegris FOUP datasheets (search summary, 2026-12-03). SEMI E47.1 is the mechanical standard; its text was not opened. Used for the run loop. |
| Scribe lane (dicing street) | about 60 to 80 um. About 150 um where it holds test keys or marks | [S] | Patent text: "60 um to 80 um", "about 62 um", "approximately 150 micrometers" (USPTO results); Wikipedia "Die singulation": about 75 um (search summaries, 2026-12-03). Examples, not a standard. |
| Saw kerf | about 30 to 50 um | [U] | Not sourced. Used only to say that a strip of lane stays on each die edge. |
| Metal layers (logic) | about 10 to 15+ | [S] | Wikipedia "Back end of line". Never "hundreds". |
| Min metal pitch | Intel 4: 30 nm. TSMC N5: 28 nm. TSMC N7: 40 nm. Intel 14 nm: 52 nm | [S] | WikiChip pages (H, V3). |
| Wire width | about half the pitch: 12 to 20 nm at the bottom | [D] | Half-pitch rule. |
| Standard cell row height | about 6 to 8 tracks x 30 to 40 nm = 180 to 320 nm | [D]/[U] | Track count not sourced (not searched on 2026-12-03). Game uses 240 nm. |
| Contacted gate pitch | Intel 14 nm: 70 nm. Intel 10 nm: 54 nm. Intel 4: 50 nm | [S] | V3, H. |
| Fin (Intel 14 nm) | pitch 42, height 42, width 8 nm | [S] | V3 (AnandTech, WikiChip). Used for biome 3. |
| Fin (Intel 22 nm Tri-gate) | pitch 60, height 34, width about 13 nm | [S] | V3. |
| Fin (Intel 10 nm) | pitch 34, height 53, width about 7 nm | [S] | V3. |
| Nanosheet (IBM 2 nm test chip) | 3 sheets, each 5 nm thick x 40 nm wide, gate length 12 nm, pitch 44 nm, stack about 75 nm | [S] | V3: IBM Research blog, Tom's Hardware. Stack height may include more than the sheets. |
| High-k gate dielectric | HfO2 based, first in volume at Intel 45 nm (2007). EOT 1.0 nm at 45 nm | [S] | V3: Intel press release 2007-11-11. |
| HfO2 layer thickness (modern) | about 2 nm | [U] | Game uses 2 nm. Search on 2026-12-03 found only "under 3.0 nm" for one planar stack. No node value. |
| Gate spacer | about 5 to 8 nm | [U] | Game uses 6 nm. Search on 2026-12-03 found one patent range (two spacers, 3 to 10 nm together). No node value. |
| Silicon lattice constant | 0.543 nm. Nearest Si-Si bond 0.235 nm | [B] | H. |
| Silicon atom density | about 50 atoms per nm3 (5.0e22 per cm3) | [B] | Standard value. Used in the "why a process" codex entry. |
| FIB deposition feature size | a few tens of nm. 38 nm W-C wires in one study. About 160 nm for a plain Ga beam pillar | [S] | FIBID and FEBID reviews, a cryo W-C study, a Zeiss note (search summaries, 2026-12-03). Basis for the carrier printer. |
| Molecular motor size | about 10 nm class. Kinesin steps 8 nm | [U]/[S] | Step size from a review (search summary). The 10 nm body size is from memory, not re-checked. Basis for L10. |
| Node names ("5 nm", "3 nm") | Marketing. Not a length | [S] | H, V3 (Wikipedia "2 nm process"). Never use them as a size. |
| Mean free path of air | about 68 nm at sea level | [B] | H. |
| Low-k dielectric | k about 2.5 to 3.0 (SiO2 is 3.9) | [B] | H. |

## 2. Derived ratios (all [D])

| Ratio | Arithmetic | Result |
|---|---|---|
| Hair to wire pitch | 70 um / 30 nm | about 2,300 pitches |
| Hair to Si lattice | 70 um / 0.543 nm | about 129,000 cells |
| Hairs across a wafer | 300 mm / 70 um | about 4,290 |
| Hairs across a die | 10 mm / 70 um | about 143 |
| Gate in lattice cells | 15 nm / 0.543 nm | about 28 |
| Fin width in cells | 8 nm / 0.543 nm | about 14.7 |
| Sheet thickness in cells | 5 nm / 0.543 nm | about 9.2 |
| IBM gate length in cells | 12 nm / 0.543 nm | about 22 |
| Effective width per 14 nm fin | 2 x 42 + 8 | 92 nm |
| Effective width per 10 nm fin | 2 x 53 + 7 | 113 nm |
| Effective width per IBM sheet | 2 x (40 + 5) | 90 nm (270 nm for 3 sheets) |
| Fin gap (14 nm) | 42 - 8 | 34 nm |
| Atoms in a 10 nm cube of Si (tier C carrier) | 10^3 x 50 = 1,000 x 50 | about 50,000 |
| Killer particle at a 30 nm pitch | 30 nm / 2 | about 15 nm |
| Hair to killer particle | 70 um / 15 nm = 70,000 / 15 | about 4,700 (depends on the node) |

## 3. Tier table (the shrink ladder)

Each tier has a view, a pixel size, and a carrier size. Render target is 480x270. Lengths across a feature are to scale. Lengths along a path are compressed (rule L1). Carrier sizes are from audit A2. The nm per px values did not change.

| Tier | View | World | nm per game px | Screen covers | Carrier (hero) size | Hero in px | Tag |
|---|---|---|---|---|---|---|---|
| A | side | Opened package, bond wire, upper copper stack | 100 nm | 48 um x 27 um | 2.0 um wide, 3.4 um tall | 20 x 34 (with antenna) | [L] |
| B | top down | Die floor plan, standard cells, M1 to M3 seen from above | 5 nm | 2.4 um x 1.35 um | 100 nm wide | 20 px wide | [L] |
| C | 3D (orthographic, 2:1 dimetric) | FinFET and nanosheet | 0.4167 nm (200 nm across 480 px) | 200 nm x 112.5 nm | 10 nm wide | 24 px wide | [L], from V3 |
| D (stub) | later | Atomic lattice | 0.05 nm | 24 nm x 13.5 nm | 1.6 nm = 3 cells | 32 px | [L] |

Arithmetic for the table [D]:
- Screen: 480 px x 100 nm = 48 um. 270 px x 100 nm = 27 um. 480 x 5 nm = 2.4 um. 270 x 5 nm = 1.35 um. 270 x 0.4167 nm = 112.5 nm. 480 x 0.05 nm = 24 nm.
- Hero width: 2,000 nm / 100 = 20 px. 100 nm / 5 = 20 px. 10 nm / 0.4167 = 24 px. 1.6 nm / 0.05 = 32 px.
- Hero height in tier A: 34 px x 100 nm = 3.4 um.
- Tier D carrier: 3 x 0.543 nm = 1.63 nm.

Shrink ratios [D]: A to B is 20x (2.0 um / 100 nm). B to C is 10x (100 nm / 10 nm). C to D is 6.25x (10 nm / 1.6 nm). The descent uses the first two hops (audit A5). The pixel scale steps are 20x (100 / 5), 12x (5 / 0.4167) and 8.33x (0.4167 / 0.05).

Check that the carrier fits its world (all [D] from the numbers above):
- Tier A, 100 nm per px.
  - Hero 2.0 um = 20 px wide. Collider about 14 x 28 px = 1.4 um x 2.8 um.
  - Upper-metal power wires are about 1 um class thick [U] = 10 px. The top layers and the RDL are thicker [B, not re-checked]. The game draws walkable wires 16 to 40 px thick (1.6 to 4 um). The hero stands on a wire 20 px or wider.
  - Gold bond wire 25 um = 250 px across. It nearly fills the 270 px screen height. A room shows one side of it.
  - Gold stud bump 40 to 50 um = 400 to 500 px. It is terrain, not a prop.
  - Hair 70 um = 700 px. It is 2.6 screens tall (700 / 270).
  - Scribe lane strip: if the lane is 80 um and the kerf 40 um [U], each die keeps (80 - 40) / 2 = 20 um = 200 px of lane.
- Tier B, 5 nm per px.
  - Hero 100 nm = 20 px wide.
  - Min pitch wires (30 nm) are 6 px apart and 3 px wide (15 nm). The hero spans 100 / 30 = 3.3 pitches. It cannot walk between single wires. It rides on top of them.
  - For play, lowest-layer wires are grouped into buses of 4 tracks (4 x 6 = 24 px wide) that act as walls. Channels between buses are at least 8 tracks (48 px = 240 nm), so the 20 px hero passes with 14 px each side. This grouping is a game license (L2).
  - Cell row height 240 nm = 48 px [U value]. Gate pitch 50 nm = 10 px. The screen shows 2,400 / 240 = 10 rows across.
- Tier C, 0.4167 nm per px.
  - Hero 10 nm = 24 px wide.
  - Fin gap 34 nm = 81.6 px, drawn 82 px. The hero fits between fins with 82 - 24 = 58 px to spare.
  - Fin width 8 nm = 19.2 px, drawn 19 px. The hero is wider than a fin top by 5 px, so it does not fit inside a fin and overhangs a fin top.
  - Fin height 42 nm = 100.8 px, drawn 101 px. Gate pitch 70 nm = 168 px.
  - HfO2 skin 2 nm [U] = 4.8 px, drawn 5 px: a visible glowing layer.
- Tier D (stub), 0.05 nm per px. One silicon cell 0.543 nm = 10.9 px. The hero is 3 cells wide.
- Round 6: the descent's look ahead from tier C ends at 1.6 nm / 24 px = 0.0667 nm per px (the 24 px rig is the tier D carrier to scale). Tier D itself stays 0.05 nm per px. The Si(100) surface numbers the look ahead draws (surface cell a / sqrt 2 = 0.384 nm, dimer row pitch 0.768 nm, step a / 4 = 0.136 nm) are derived from the lattice constant above and are not checked in a source yet [U]: do not print them in the codex.

## 4. Game licenses (all bends of physics, small)

- L1. Lengths along a path are compressed. A real bond wire loop is about a millimetre long [B, unverified]. A room shows tens of micrometres of it. Cross-section sizes stay to scale.
- L2. Tier B wires are grouped into buses (see above).
- L3. Gravity in tier A: the carrier has a pad grip and is pulled to a surface. Real forces at this size are surface forces (van der Waals, capillary), not weight [B]. Tier C keeps the pull toward the surface the carrier stands on.
- L4. Light. Visible light is 400 to 700 nm [B]. Tier A features (about 1 um) are near the wavelength. Tiers B and C are far below it, so rays and shadows are a game tool, not physics. Glow colours are false colour (see ART_DIRECTION.md).
- L5. Time. A real EUV droplet cycle is 20 us. A game beat is 0.5 to 1.5 s.
- L6. Carrier print is instant (a cutscene of 2 to 3 s). Real FIB deposition of a part takes minutes [B, not re-checked].
- L7. Speeds. The hero runs at human-feeling speeds in every tier. Real swimmers at this size move by viscous drag, not by gait (Purcell 1977).
- L8. Quantum tunnelling pass chance in the atomic tier is a gameplay rule shaped by the real thickness dependence (see section 5).
- L9. Open space. A finished chip is solid: dielectric fills every gap between wires and fins. The game's die is a failure analysis sample. Its package was opened and its dielectric was etched away, so the structures stand free. Real delayering removes one layer at a time, attacks metal too, and leaves rough or collapsed structures [S: section 7]. The game shows the structures standing as drawn. That is the license.
- L10. The carrier is a powered machine. Real FIB deposition makes passive parts: lines, pads, pillars [S]. Tier A (2.0 um) and tier B (100 nm) are sizes that FIB deposition can make. Tier C (10 nm) is below what it makes today. It is in the size range of molecular motors (about 10 nm class [U]). A machine that small with its own power and control is beyond current fabrication. The game assumes it.
- L11. The medium. Brownian motion and low Reynolds numbers need a fluid. The game assumes a thin fluid film on the sample (for example rinse water left after a wet etch). A real FIB tool works in vacuum, and a sample there is dry. The two do not exist at the same moment. The game assumes both.

## 5. Physics numbers used by mechanics

| Phenomenon | Formula and numbers | Tag | Source |
|---|---|---|---|
| Reynolds number | Re = rho v L / mu. 100 nm particle in water at 1 mm/s: 1e-4. Microscale swimmers about 1e-4 to 1e-5 | [D]/[S] | H; arXiv 2011 review set (scallop theorem) found by search. |
| Scallop theorem | A reciprocal motion gives no net motion at Re near 0 | [S] | Purcell, Am. J. Phys. 45(1), 1977 (title and claim confirmed by search; page numbers not opened). |
| Brownian motion | D = kT / (6 pi eta r). r = 50 nm, water, 300 K: D = 4.4e-12 m2/s. 1 s RMS step in 1D about 3 um | [D]/[B] | H. |
| Electromigration (Black) | MTTF = A J^-n exp(Ea / kT). Ea about 0.5 to 1.2 eV (Cu), about 1 eV (Co, Ru). n often near 2 | [S] | KU Leuven (lirias 551608); Cambridge MRS Cu Ea paper (H). |
| Blech effect | Lines with J x L below a critical product do not form voids. Short lines (1 to 10 um) are protected | [S] | ISPD slides and a patent found by search. |
| EM void under a via | A void covering the via bottom opens the circuit. Thicker barriers add current crowding | [S] | Patents found by search (barrier layer results). |
| Heat and EM | A 10 C rise can raise EM degradation about 50% in some heat-sensitive designs | [S] | One patent. Treat as "about". |
| Junction limit | about 105 to 125 C. Hot spots can exceed 100 W/cm2 | [B] | H. |
| Cu line resistivity | Rises as width shrinks (surface and grain scattering). Electron mean free path in Cu about 39 nm | [S]/[B] | Patent text (search); H. |
| Hot carrier injection | Fast carriers damage the gate oxide. Threshold voltage drifts | [B] | Textbook. Search found only the name in lists. Cite Sze and Ng. |
| Latch-up | A parasitic four-layer PNPN structure forms a low-impedance path between supply rails. It holds while the supply keeps feeding the holding current. Well and substrate ties lower the base resistance and raise the holding current. Guard rings collect base currents | [S] | TI app note SCAA124; patents (US 6420221, 5438005, 5055903). |
| Latch-up condition | Regenerative turn-on when the product of the two parasitic transistor gains is at least 1 | [B] | Weste and Harris, "CMOS VLSI Design". Not re-checked. |
| JESD78 | JEDEC latch-up test: a supply overvoltage test (1.5 x the maximum operating voltage, or a stated maximum stress voltage) and a current injection test (+100 mA and -100 mA on signal pins, typical) | [S] | TI app note SCAA124 ("typical values are 100 mA", "1.5 x VMAX"); a listing of the JESD78 text (Level A, +100 mA and -100 mA). Search summaries, 2026-12-03. The current revision seen is JESD78F.02 (2023); its text was not opened. Say "typical" in the codex. |
| Soft errors | Neutrons and alpha particles flip stored bits. Rates in FIT per Mbit, test method JESD89 | [S] | AMD UG116; Infineon AN54908 (H). |
| Yield (Poisson) | Y = exp(-A x D0). 1 cm2 at D0 = 0.1 per cm2: 90.5%. 6 cm2: 54.9% | [D] | H. |
| Killer particle | About half the feature size. At a 30 nm pitch: about 15 nm. A hair is about 4,700 times wider (section 2) | [B]/[D] | H. The old "a hair is 1000 times a killer particle" is void: the ratio depends on the node. |
| Quantum tunnelling | Leakage through oxides about 1 nm thick. Probability falls exponentially with thickness | [B] | H. |
| Tin droplet | 25 um, 70 m/s, 50 kHz. Cycle 20 us. Travel per cycle 70 m/s x 20 us = 1.4 mm | [S]/[D] | TRUMPF; patent US 10955752 (H). |
| EUV photon | 13.5 nm = 92 eV (1240 / 13.5) | [D] | H. |
| Tin plasma temperature | 25 to 50 eV electron temperature for efficient 13.5 nm emission. 1 eV = 11,604 K, so 30 eV = about 348,000 K. 25 to 50 eV = about 290,000 to 580,000 K | [U]/[D] | The eV range is not verified. arXiv 2602.03583 (Musikhin, Morozov, Griffith, Yatom, Diallo, "Multi-Diagnostic Characterization of Laser-Produced Tin Plasmas for EUV Lithography", 2026; J. Appl. Phys. 139, 173305) exists [S]. It measures a tin-coated wire hit by a 1064 nm laser, not a droplet source. Its temperature numbers were not seen (arxiv.org is blocked here). The conversion is [D]. Keep `c_plasma` hidden until the range has a source. |
| Conversion efficiency | about 5% of CO2 laser energy becomes in-band EUV (4.7% in one paper) | [S] | Frontiers in Adv. Optical Technologies paper (H). |
| Mirror reflectivity | Mo/Si multilayer about 69 to 70% at 13.5 nm. 11 reflections: 0.7^11 = 2% | [S]/[D] | Creol paper; ASML (H). |
| Mirror smoothness | about 0.1 nm rms | [S] | Zeiss (H). |
| Pre-pulse | Flattens a 30 um droplet to over 100 um before the main pulse | [S] | Laser Focus World (H). |

## 6. Run numbers (design, with real shape)

| Item | Value | Tag |
|---|---|---|
| Wafers per lot | 25 | [S] (FOUP) |
| Sample dies per lot in the FA lab | 25, one per wafer (slot 1 to 25) | [L] |
| Defect density D0 by process level 0 to 5 | 0.05, 0.08, 0.12, 0.18, 0.27, 0.40 per cm2 | [L] |
| Room area for yield roll | 0.5 cm2 (small), 1 cm2 (medium), 2 cm2 (large) | [L] |
| Room clean chance | exp(-A x D0). Level 0, medium room: 95.1%. Level 5, large room: 44.9% | [D] |
| Tj throttle | 105 C. Damage above 125 C | [B] |

## Sources (names)

- Hardscifi: `research/hardscifi-scale.md` with WikiChip (Intel 4, N5, N7), AnandTech 17448, Cerebras, Apple Newsroom, TRUMPF, Laser Focus World, Frontiers in Adv. Optical Tech., Zeiss, ASML, Tom's Hardware, KU Leuven EM paper, AMD UG116.
- View 3D: `research/view3d-and-transitions.md` with AnandTech "Intel's 14nm Technology in Detail", WikiChip 10 nm, IBM Research 2 nm blog, Tom's Hardware, Intel 2007 high-k release.
- This pass (search): arXiv 2602.03583 (tin plasma); Sandia/OSTI 1120610 (25 um Au wire); TI SCAA124 and patents (latch-up); ISPD 2019 slides and patents (EM, Blech, self-heating); Purcell 1977 and arXiv 1011.3051, 1410.4321 (low Re).
- Textbooks, memory: Sze and Ng, "Physics of Semiconductor Devices"; Colinge, "FinFETs and Other Multi-Gate Transistors"; Weste and Harris, "CMOS VLSI Design".
- Audit pass (2026-12-03, search summaries only; arxiv.org and en.wikipedia.org could not be opened): TI SCAA124 and a JESD78 listing (latch-up test levels); Entegris FOUP datasheets; USPTO patent text on scribe lines and dicing streets; Wikipedia "Die singulation"; Semiconductor Engineering on flip-chip bumps; UF sample-prep lecture (Asadi), UMD CALCE failure analysis page, US 11664238 (delayering); FIBID and FEBID reviews (arXiv 2510.03694, arXiv 1709.05835), a Zeiss ORION NanoFab note; Corso and Birnes, "The Day After Roswell" (1997), as described by secondary pages.

## 7. Verification status (audit pass, 2026-12-03)

Method: web search. The answers are search summaries. No source page was opened in full, because fetches to arxiv.org and en.wikipedia.org failed (hosts not allowed in this session). A fact is marked verified only if a named source in the summary states it.

Verified in this pass (now [S]):
- FOUP holds 25 wafers of 300 mm (vendor datasheets). The SEMI standard text was not opened.
- Scribe lane width: 60 to 80 um, with wider lanes for test keys (patent text; Wikipedia gives about 75 um).
- JESD78: +100 mA and -100 mA current injection and a 1.5 x maximum voltage supply test, as typical values (TI SCAA124; a listing of the standard). The revision in force was not opened.
- C4 bump: the 90 um slide is replaced by "about 80 um at a 100 um pitch" (industry article).
- Failure analysis practice: decapsulation by acid or plasma; delayering by plasma etch of the dielectric, wet etch of the metal, and polishing; FIB cross-sections (university lecture, university FA page, patent).
- FIB deposition makes features a few tens of nm wide (reviews; 38 nm in one study).
- Philip Corso's 1997 book "The Day After Roswell" says Roswell debris led to integrated circuit chips, fiber optics and lasers (several secondary pages agree).
- arXiv 2602.03583 exists, with the title and authors given above.

Re-computed, no source needed ([D]): every row of section 2, the tier table, the fit checks, 10 nm cube = 50,000 atoms, hair to killer particle = about 4,700.

Still unverified ([U]), do not print as fact:
- Tin plasma temperature 25 to 50 eV (the cited paper's numbers were not seen).
- Standard cell track count and the 240 nm row height.
- HfO2 thickness 2 nm and gate spacer 6 nm (no node-specific source).
- Upper-metal wire thickness "about 1 um class".
- Saw kerf width, and so the width of the lane strip left on a die.
- Bond wire loop length (L1), pads at the die edge, FIB deposition time (L6).
- Molecular motor body size "about 10 nm" (only the 8 nm kinesin step was seen).
- Latch-up detail in FinFET nodes (the mechanism is sourced for bulk CMOS).
- Drawn values of the descent lead-in (round 4, picture choices with no source): hair cuticle 3 um thick in 0.5 um layers, cortex cells 4 um, ball bond 45 um wide and 30 um high, bond pad grains about 1.5 um. The 70 um hair, the 25 um wire and the 10 mm die are in section 1.
- Drawn values of round 5 (picture choices with no source, reported by the descent agent): cuticle scale rows 3.5 um apart, visible scale length 8 um, copper grains 1.5 um. The tier C view factors are derived, not sourced: KX = sqrt(2) x s1 and KZ = s1 / cos 30 deg for the 2:1 dimetric view [D].
- Purcell 1977 page numbers; Weste and Harris latch-up condition (textbook, not re-checked).

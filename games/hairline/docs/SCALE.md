# Hairline: SCALE (single source of truth)

Every size and physical number the game uses is here. Other docs link here. If a number changes, change it here first.

Tags: **[S]** found in a web search (source named). **[B]** textbook or standard industry fact, not re-checked. **[D]** derived, arithmetic shown. **[L]** game license (a chosen value, not physics). **[U]** unverified: do not print in the codex as fact.
Source files: `research/hardscifi-scale.md` (H), `research/view3d-and-transitions.md` (V3), `research/topdown-view.md` (TD). Sources named in full at the end.

## 1. The ladder (real sizes)

| Item | Value | Tag | Source and note |
|---|---|---|---|
| Human hair width | 70 um (real range about 17 to 181 um) | [B] | H. Game value 70 um. |
| Gold bond wire | 25 um diameter (typical) | [S] | Sandia study (OSTI 1120610) uses 25 um Au wire; patent text says 25 um wire gives a 40 to 50 um stud bump. |
| C4 solder bump | about 90 um diameter, 40 um tall (garbled slide) | [S]/[U] | Slide deck found by search, OCR garbled. Treat as "about 100 um". |
| Phone SoC package | about 10 to 15 mm square | [B] | H. |
| Phone SoC die | about 80 to 150 mm2 (about 10 mm square) | [B] | H. TechInsights style die analyses. |
| Reticle field | 26 mm x 33 mm = 858 mm2 | [B] | H. ASML materials. |
| Wafer | 300 mm diameter, about 775 um thick | [B] | H. SEMI M1. |
| Wafer lot carrier (FOUP) | holds up to 25 wafers of 300 mm | [B]/[U] | SEMI FOUP standard. Not re-checked. Used for the run loop. |
| Metal layers (logic) | about 10 to 15+ | [S] | Wikipedia "Back end of line". Never "hundreds". |
| Min metal pitch | Intel 4: 30 nm. TSMC N5: 28 nm. TSMC N7: 40 nm. Intel 14 nm: 52 nm | [S] | WikiChip pages (H, V3). |
| Wire width | about half the pitch: 12 to 20 nm at the bottom | [D] | Half-pitch rule. |
| Standard cell row height | about 6 to 8 tracks x 30 to 40 nm = 180 to 320 nm | [D]/[U] | Track count not sourced. Game uses 240 nm. |
| Contacted gate pitch | Intel 14 nm: 70 nm. Intel 10 nm: 54 nm. Intel 4: 50 nm | [S] | V3, H. |
| Fin (Intel 14 nm) | pitch 42, height 42, width 8 nm | [S] | V3 (AnandTech, WikiChip). Used for biome 3. |
| Fin (Intel 22 nm Tri-gate) | pitch 60, height 34, width about 13 nm | [S] | V3. |
| Fin (Intel 10 nm) | pitch 34, height 53, width about 7 nm | [S] | V3. |
| Nanosheet (IBM 2 nm test chip) | 3 sheets, each 5 nm thick x 40 nm wide, gate length 12 nm, pitch 44 nm, stack about 75 nm | [S] | V3: IBM Research blog, Tom's Hardware. Stack height may include more than the sheets. |
| High-k gate dielectric | HfO2 based, first in volume at Intel 45 nm (2007). EOT 1.0 nm at 45 nm | [S] | V3: Intel press release 2007-11-11. |
| HfO2 layer thickness (modern) | about 2 nm | [U] | Game uses 2 nm. |
| Gate spacer | about 5 to 8 nm | [U] | Game uses 6 nm. |
| Silicon lattice constant | 0.543 nm. Nearest Si-Si bond 0.235 nm | [B] | H. |
| Silicon atom density | about 50 atoms per nm3 (5.0e22 per cm3) | [B] | Standard value. Used in the "why a process" codex entry. |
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
| Atoms in a 6 nm cube of Si | 6^3 x 50 = 216 x 50 | about 10,800 |

## 3. Tier table (the shrink ladder)

Each tier has a view, a pixel size, and a carrier size. Render target is 480x270. Lengths across a feature are to scale. Lengths along a path are compressed (rule L1).

| Tier | View | World | nm per game px | Screen covers | Carrier (hero) size | Hero in px | Tag |
|---|---|---|---|---|---|---|---|
| A | side | Package, bond wire, upper copper stack | 100 nm | 48 um x 27 um | 1.2 um wide, 2.4 um tall | 12 x 24 (with antenna) | [L] |
| B | top down | Die floor plan, standard cells, M1 to M3 seen from above | 5 nm | 2.4 um x 1.35 um | 60 nm wide | 12 x 12 footprint | [L] |
| C | 3D (orthographic, 2:1 dimetric) | FinFET and nanosheet | 0.4167 nm (200 nm across 480 px) | 200 nm x 112 nm | 6 nm wide | about 14 px wide | [L], from V3 |
| D (stub) | later | Atomic lattice | 0.05 nm | 24 nm | 1.6 nm = 3 cells | about 32 px | [L] |

Shrink ratios: A to B is 20x (1.2 um to 60 nm). B to C is 10x (60 nm to 6 nm). C to D is about 3.75x (6 nm to 1.6 nm). All [D] from the table.

Check that the carrier fits its world:
- Tier A: hero 1.2 um wide. Upper-metal power wires are about 1 um class thick [U]. Drawn at 12 to 40 px. Hero stands on a 12 px wire.
- Tier B: hero 60 nm. Min pitch wires (30 nm) would be 6 px apart and 3 px wide. For play, lowest-layer wires are grouped into buses of 4 tracks (24 px wide) that act as walls. This grouping is a game license (L2).
- Tier C: hero 6 nm. Fin gap is 34 nm = 82 px, so the hero fits between fins. Fin width 8 nm = 19 px, so it does not fit inside a fin. HfO2 skin 2 nm = 5 px: a visible glowing layer.

## 4. Game licenses (all bends of physics, small)

- L1. Lengths along a path are compressed. A real bond wire loop is about a millimetre long [B, unverified]. A room shows tens of micrometres of it. Cross-section sizes stay to scale.
- L2. Tier B wires are grouped into buses (see above).
- L3. Gravity in tier A: the carrier has a pad grip and is pulled to a surface. Real forces at this size are surface forces (van der Waals, capillary), not weight [B]. Tier C keeps the pull toward the surface the carrier stands on.
- L4. Light. Visible light is 400 to 700 nm [B]. Tier A features (about 1 um) are near the wavelength. Tiers B and C are far below it, so rays and shadows are a game tool, not physics. Glow colours are false colour (see ART_DIRECTION.md).
- L5. Time. A real EUV droplet cycle is 20 us. A game beat is 0.5 to 1.5 s.
- L6. Carrier print is instant (a cutscene of 2 to 3 s).
- L7. Speeds. The hero runs at human-feeling speeds in every tier. Real swimmers at this size move by viscous drag, not by gait (Purcell 1977).
- L8. Quantum tunnelling pass chance in the atomic tier is a gameplay rule shaped by the real thickness dependence (see section 5).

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
| JESD78 | JEDEC latch-up test: supply overvoltage test, and a current injection test (about 100 mA on signal pins, per a secondary page) | [S]/[U] | Check the standard before quoting the 100 mA. |
| Soft errors | Neutrons and alpha particles flip stored bits. Rates in FIT per Mbit, test method JESD89 | [S] | AMD UG116; Infineon AN54908 (H). |
| Yield (Poisson) | Y = exp(-A x D0). 1 cm2 at D0 = 0.1 per cm2: 90.5%. 6 cm2: 54.9% | [D] | H. |
| Killer particle | About half the feature size | [B] | H. |
| Quantum tunnelling | Leakage through oxides about 1 nm thick. Probability falls exponentially with thickness | [B] | H. |
| Tin droplet | 25 um, 70 m/s, 50 kHz. Cycle 20 us. Travel per cycle 70 m/s x 20 us = 1.4 mm | [S]/[D] | TRUMPF; patent US 10955752 (H). |
| EUV photon | 13.5 nm = 92 eV (1240 / 13.5) | [D] | H. |
| Tin plasma temperature | 25 to 50 eV electron temperature for efficient 13.5 nm emission. 1 eV = 11,604 K, so 30 eV = about 348,000 K. 25 to 50 eV = about 290,000 to 580,000 K | [S]/[D] | arXiv 2602.03583, "Multi-Diagnostic Characterization of Laser-Produced Tin Plasmas for EUV Lithography" (search summary). The video's "200,000 C" is the right order of magnitude. |
| Conversion efficiency | about 5% of CO2 laser energy becomes in-band EUV (4.7% in one paper) | [S] | Frontiers in Adv. Optical Technologies paper (H). |
| Mirror reflectivity | Mo/Si multilayer about 69 to 70% at 13.5 nm. 11 reflections: 0.7^11 = 2% | [S]/[D] | Creol paper; ASML (H). |
| Mirror smoothness | about 0.1 nm rms | [S] | Zeiss (H). |
| Pre-pulse | Flattens a 30 um droplet to over 100 um before the main pulse | [S] | Laser Focus World (H). |

## 6. Run numbers (design, with real shape)

| Item | Value | Tag |
|---|---|---|
| Wafers per lot | 25 | [B] (FOUP) |
| Defect density D0 by process level 0 to 5 | 0.05, 0.08, 0.12, 0.18, 0.27, 0.40 per cm2 | [L] |
| Room area for yield roll | 0.5 cm2 (small), 1 cm2 (medium), 2 cm2 (large) | [L] |
| Room clean chance | exp(-A x D0). Level 0, medium room: 95.1%. Level 5, large room: 44.9% | [D] |
| Tj throttle | 105 C. Damage above 125 C | [B] |

## Sources (names)

- Hardscifi: `research/hardscifi-scale.md` with WikiChip (Intel 4, N5, N7), AnandTech 17448, Cerebras, Apple Newsroom, TRUMPF, Laser Focus World, Frontiers in Adv. Optical Tech., Zeiss, ASML, Tom's Hardware, KU Leuven EM paper, AMD UG116.
- View 3D: `research/view3d-and-transitions.md` with AnandTech "Intel's 14nm Technology in Detail", WikiChip 10 nm, IBM Research 2 nm blog, Tom's Hardware, Intel 2007 high-k release.
- This pass (search): arXiv 2602.03583 (tin plasma); Sandia/OSTI 1120610 (25 um Au wire); TI SCAA124 and patents (latch-up); ISPD 2019 slides and patents (EM, Blech, self-heating); Purcell 1977 and arXiv 1011.3051, 1410.4321 (low Re).
- Textbooks, memory: Sze and Ng, "Physics of Semiconductor Devices"; Colinge, "FinFETs and Other Multi-Gate Transistors"; Weste and Harris, "CMOS VLSI Design".

# Hairline: hard sci-fi scale research

Author: research agent. Purpose: the real science behind the descent from a hair to atoms.
Rule from the user: hard sci-fi, as accurate as possible.

## How to read the confidence tags
- **[S]** = found in a web search in this session. The source is named.
- **[B]** = background knowledge (textbooks, standard industry facts). Not re-checked in this session. A codex entry should cite a book or paper before shipping.
- **[D]** = derived by me from other numbers. The arithmetic is shown.
- **[U]** = unverified. Do not ship as fact. Use "about" or cut it.

Web access was limited to search summaries. Most pages could not be fetched whole. Treat every [S] as "supported by a search result", and re-open the source for the final codex.

## 0. The two big facts for the codex
1. The transistor was invented at Bell Labs in December 1947 by John Bardeen, Walter Brattain and William Shockley. [B] (Nobel Prize in Physics 1956 [B].) It is not alien technology. The first device was germanium, not "silicon and arsenic". [B] The press announcement was 30 June 1948, not "the end of 1947". [B]
2. The alien claim comes from Jack Shulman of American Computer Company on the Art Bell radio show, 11 February 1998. He claimed alien switching devices went to Bell Labs. No evidence was offered. [S: Art Bell Archive, https://artbellarchive-org.pages.dev/episode/february-11-1998-roswell-alien-technology-jack-shulman ; NEXUS magazine piece "Jack Shulman & UFO Technology" on archive.org]. The Roswell debris was identified by the US Air Force as a Project Mogul balloon train (a secret array to detect Soviet nuclear tests). [S: USAF report 1994, https://www.nsa.gov/news-features/declassified-documents/ufo/assets/files/report_af_roswell.pdf ; https://muller.lbl.gov/teaching/physics10/Roswell/USMogulReport.html]

## 1. Scale table (the single source for SCALE.md)

| Item | Value | Tag | Source / note |
|---|---|---|---|
| Human hair width | about 17 to 181 um across people. Use 70 um | [B] | Common range, e.g. Wikipedia "Hair". The video also says "a human hair". Use 70 um for the game. |
| Smartphone chip package | about 10 to 15 mm square (SoC in PoP) | [B] | Package sizes vary. Mark as "about". |
| Phone SoC die | about 80 to 150 mm2 (about 10 mm by 10 mm) | [B] | Die analyses (TechInsights, Chipworks) give A-series dies near 100 mm2. Not re-checked. |
| Video: "an inch by an inch" | 645 mm2 | [D] | Too big for a phone chip. That is nearer a large GPU. The reticle limit is 26 mm x 33 mm = 858 mm2 [B]. |
| Cerebras WSE-3 | 46,225 mm2 on one wafer, 4 trillion transistors, TSMC 5 nm | [S] | Cerebras press release https://www.cerebras.ai/press-release/cerebras-announces-third-generation-wafer-scale-engine ; The Register https://www.theregister.com/a/5289286 ; IEEE Spectrum https://spectrum.ieee.org/amp/cerebras-chip-cs3-2667497526 |
| Apple M3 Ultra | 184 billion transistors, but as two M3 Max dies joined by UltraFusion (10,000+ links) | [S] | Apple Newsroom, March 2025, https://apple.com/newsroom/2025/03/apple-reveals-m3-ultra-taking-apple-silicon-to-a-new-extreme |
| Wafer | 300 mm diameter, about 775 um thick | [B] | SEMI M1 standard. 450 mm was dropped. |
| Reticle field | 26 mm x 33 mm on the wafer (858 mm2). High-NA: half field, 26 x 16.5 mm | [B] | ASML materials. |
| Metal layers (BEOL) | roughly 10 to 15+ for leading logic. Not "hundreds" | [S]/[B] | Wikipedia "Back end of line": "more than 10 metal layers". The hundreds-of-layers figure belongs to 3D NAND flash, not logic. |
| Wire pitch, lowest layers | Intel 4: minimum metal pitch 30 nm. Intel 7: 40 nm. TSMC N5: 28 nm. TSMC N7: 40 nm | [S] | WikiChip: https://fuse.wikichip.org/news/6720/a-look-at-intel-4-process-technology/2 ; https://en.wikichip.org/wiki/N5 ; https://en.wikichip.org/wiki/N7 |
| Wire pitch, upper layers | grows by about 2x or more up the stack, to hundreds of nm and um for power layers | [B] | Pattern widely reported. Exact values are proprietary. |
| Wire width | about half the pitch, so about 12 to 20 nm at the bottom | [D] | Half-pitch rule of thumb. |
| Contacted gate pitch (CPP) | Intel 4: 50 nm. Intel 7: 54 to 60 nm (sources differ). TSMC N5: 51 nm. TSMC N7: 57 to 64 nm | [S] | Same WikiChip pages and AnandTech https://www.anandtech.com/show/17448 |
| Fin pitch | Intel 10 nm / Intel 7: 34 nm. Intel 4: 30 nm | [S] | WikiChip IEDM 2017 piece https://fuse.wikichip.org/news/525/iedm-2017-isscc-2018-intels-10nm-switching-to-cobalt-interconnects/6 |
| Fin width | about 6 to 8 nm; fin height about 40 to 50 nm | [U] | Typical in papers, not found in this session. Use "about 7 nm". |
| Gate length | about 12 to 20 nm at "5 nm" to "3 nm" names | [U] | Not found this session. Flag as "about". |
| Transistor types | planar (to about 2011), FinFET (Intel 22 nm, 2011; foundries 2014 to 2015), gate-all-around nanosheet (Samsung 3 nm 2022; TSMC N2 and Intel 18A RibbonFET around 2025) | [B] | Verify dates against vendor pages before shipping. |
| Node names | Marketing. "5 nm" and "3 nm" are not a gate length or a pitch. Intel 7 is the old Intel 10 nm. | [S]/[B] | Intel renamed 10 nm to "Intel 7": see AnandTech/WikiChip above. TechInsights on Intel 4 scaling: https://www.techinsights.com/ko/node/37849 |
| Silicon lattice constant | 0.543 nm (0.5431 nm). Nearest Si-Si bond 0.235 nm | [B] | Standard. |
| Gate in lattice units | 15 nm gate / 0.543 nm = about 28 unit cells | [D] | Use to correct "a couple of atoms wide". |
| Copper | Dual damascene copper wires, IBM 1997. Resistivity rises in narrow lines (electron mean free path about 39 nm) | [B] | Textbook. |
| Cobalt | Intel 10 nm used cobalt in the lowest layers (M0, M1) | [S] | WikiChip IEDM 2017 article above. |
| Ruthenium | Research candidate to replace Cu in the narrowest lines; Co and Ru lines show electromigration Ea near 1 eV | [S] | KU Leuven https://lirias.kuleuven.be/retrieve/551608 |
| Low-k dielectric | Carbon-doped oxide with k about 2.5 to 3.0 (SiO2 is 3.9). Air gaps lower it more | [B] | Textbook. |
| Vias | Vertical metal plugs between layers. Via resistance is a scaling bottleneck | [B] | Wikipedia "Back end of line". |
| Total wire length | Unverified. A 100 km claim is not supported. Estimate: about 100 mm2 x 12 layers, at 60% fill and 40 nm pitch gives roughly 100 to 400 km. Wide upper layers lower this | [D]/[U] | My estimate used die area x layers x fill / pitch. It is only an order of magnitude and is very sensitive to fill. Do not quote a number in the codex. Say "many kilometres, estimated". |

Scale ladder for the game (ratios, [D]): hair 70 um; die 10 mm (about 140 hairs); wire pitch 30 nm (hair is about 2,300 pitches wide); gate 15 nm; Si lattice 0.543 nm (hair is about 130,000 lattice cells wide).

## 2. EUV lithography (ASML)

| Item | Value | Tag | Source / note |
|---|---|---|---|
| Wavelength | 13.5 nm (photon energy about 92 eV) | [B] | ASML. 92 eV = 1240 / 13.5. [D] |
| Source type | Laser-produced plasma. Tin droplets hit by a CO2 laser (10.6 um) | [S] | TRUMPF https://trumpf.com/en_GB/products/lasers/euv-drive-laser ; Laser Focus World https://www.laserfocusworld.com/articles/2017/08/the-secret-of-euv-generation.html |
| Droplet size | about 20 to 30 um | [S] | TRUMPF / Laser Focus World above. 20 um droplet, 4.7% conversion: Frontiers in Adv. Optical Technologies https://frontiersin.org/journals/advanced-optical-technologies/articles/10.1515/aot-2015-0025/full |
| Droplet speed | about 70 m/s (= 252 km/h) | [S]/[D] | A patent gives about 70 m/s https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10955752 . The video's 250 km/h matches. |
| Rate | 50,000 per second (50 kHz). One shot every 20 us | [S] | TRUMPF page: "about 50,000 droplets per second". |
| Pre-pulse | A weak pulse flattens or puffs the droplet from about 30 um to over 100 um (a pancake or mist) so the main pulse couples in better | [S] | Laser Focus World pre-pulse article https://www.laserfocusworld.com/lasers-sources/article/16557052/lithography-pre-pulse-technology-scales-euv-source-power |
| Main pulse | CO2 laser. More than 20 kW, up to 30 kW mean power. Amplified more than 10,000 times | [S] | TRUMPF pages above. |
| Conversion efficiency | about 5% of laser energy becomes in-band EUV | [S] | 4.7% in the Frontiers paper. |
| Source output | 250 W class at the intermediate focus (shown by about 2014) | [S] | Laser Focus World / Cymer. Later tools are higher. [U] |
| Plasma temperature | Video says over 200,000 C. Not found in this session. ASML-type sources often say "about 220,000 K" | [U] | Cite an ASML or paper when shipping. Do not compare to "the sun" without saying which part. |
| Collector and optics | Multilayer Mo/Si mirrors. About 69 to 70% reflectivity at 13.5 nm, narrow band (about 3.7%) | [S] | Paper on collector reflectivity (Creol) https://api.creol.ucf.edu/Publications/3802.pdf ; ASML/Zeiss pages. |
| Stack losses | With about 11 reflections (6 projection plus illuminator), 0.7^11 = 2%. About 2% of the source light reaches the wafer | [D] | Mirror count from ASML materials [B]. Great for a "light is scarce" mechanic. |
| Mirror smoothness | Zeiss: scaled to the size of Germany, the biggest bump (the Zugspitze) would be about 0.1 mm. Surface quality about 0.1 nm rms | [S] | Zeiss https://www.zeiss.com/semiconductor-manufacturing-technology/inspiring-technology/euv-lithography.html ; Zeiss talk https://euvlsymposium.lbl.gov/pdf/2011/pres/Olaf%20Conradi.pdf |
| Why vacuum | Every material, including air, absorbs 13.5 nm light. Optics are reflective, in vacuum. Hydrogen gas near the collector cleans tin | [B] | ASML. Not re-checked. |
| Tin debris | Ions erode mirrors, so a capping layer protects them. Tin sticks to the collector | [S] | Laser Focus World. |
| Reticle (mask) | Reflective, not transmissive. 4x reduction. 6-inch (152 mm) plate | [B] | ASML / SEMI. |
| High-NA | EXE:5000: NA 0.55 (up from 0.33), 8 nm resolution, first modules shipped to Intel in December 2023. Half-field | [S] | ASML https://www.asml.com/products/euv-lithography-systems/twinscan-exe-5000 ; https://www.asml.com/en/news/stories/2024/5-things-high-na-euv |
| Price | Low-NA NXE about EUR 170 million. High-NA about EUR 350 million (about USD 380 million), from press reports, not an ASML price list | [S] | Tom's Hardware https://www.tomshardware.com/tech-industry/manufacturing/asmls-high-na-chipmaking-tool-will-cost-dollar380-million-the-company-already-has-orders-for-10-to-20-machines-and-is-ramping-up-production |
| Remote shutdown | Bloomberg, 21 May 2024, citing anonymous sources: ASML and TSMC can disable EUV machines remotely if China invades Taiwan, via the service and update channel. ASML declined to comment on a "kill switch" | [S] | https://www.bloomberg.com/news/articles/2024-05-21/asml-tsmc-can-disable-chip-machines-if-china-invades-taiwan ; The Register https://www.theregister.com/2024/05/21/asml_kill_switch/ |
| Origin | EUV research began in a US consortium (EUV LLC) with national labs, with Intel. ASML joined later | [B] | Not re-checked here. Verify "LLNL, Sandia, LBNL" before shipping. |

## 3. Physics that changes with scale (gameplay hooks)

All numbers are [D] unless a source is given. Use them to drive mechanics.

| Phenomenon | Real physics | Number | Gameplay idea | Tag |
|---|---|---|---|---|
| Reynolds number | Re = rho v L / mu | 100 nm particle in water at 1 mm/s: Re = 1000 x 1e-3 x 1e-7 / 1e-3 = 1e-4. Inertia is gone. Hair-scale in air: Re of 1 to 100 | Hair tier: air gusts, momentum. Wet or fluid tiers: no glide, motion stops when thrust stops. | [D] |
| Brownian motion | D = kT / (6 pi eta r). RMS step = sqrt(2Dt) | r = 50 nm, water, 300 K: D = 4.4e-12 m2/s. 1 s RMS step in 1D about 3 um | Small carriers jitter. A "thermal noise" stat grows as size shrinks. | [D]/[B] |
| Mean free path of air | About 68 nm at sea level | | Below this, air is not a fluid. Particles fly ballistic. | [B] |
| Van der Waals, stiction | Surfaces within nm stick. Adhesion beats weight below about 1 mm | | Carriers stick to walls. Need a "release" move. | [B] |
| Capillary force | Water films pull narrow structures together. Pattern collapse in wet cleaning is real | | Wet zone hazard; tall fins collapse. | [B] |
| Electromigration | Black's equation: MTTF = A J^-n exp(Ea/kT). Current pushes metal atoms. Ea about 0.5 to 1.2 eV for copper paths, about 1 eV for Co and Ru; n is fitted, often near 2 | | Thin wires carry a "current load". Overload makes voids and opens. Heat lowers life exponentially. | [S] KU Leuven https://lirias.kuleuven.be/retrieve/551608 ; Cambridge MRS paper on Cu Ea https://www.cambridge.org/core/product/2E4C05D7EF9AD0AFDFDAD46C5E6441A3 |
| Hot carriers | Fast carriers get enough energy to damage gate oxide. Slow drift in threshold | | A "wear" meter on the gate tier. | [B] |
| Quantum tunnelling | Gate leakage through oxides about 1 nm thick. High-k hafnium oxide fixed it (Intel 45 nm, 2007). Source-drain tunnelling limits very short gates | | Atomic tier: thin walls are leaky. Player can pass thin barriers with a chance based on thickness. | [B] |
| Soft errors | Atmospheric neutrons (cosmic-ray secondaries) and alpha particles from packaging flip stored bits. Rates are in FIT per megabit, set by JESD89 | | Random bit-flip events that change a room or enemy state. ECC is the counter. | [S] AMD UG116 https://docs.amd.com/r/en-US/ug116/SEU-and-Soft-Error-Rate-Measurements ; Infineon AN54908 |
| Thermal limit | Junction limit about 105 to 125 C. Hot spots can exceed 100 W/cm2 | | Heat zones. Clock throttling slows time. | [B] |
| Contamination | A "killer particle" is about half the feature size. Cleanrooms are ISO 14644-1 classes. A hair is 1000x larger than killer particles | | The hair is a boulder to the chip. Dust is a monster. | [B] |
| Yield and defects | Poisson model: Y = exp(-A D0). A 1 cm2 die at D0 = 0.1 per cm2 gives 90%. A 6 cm2 die gives 55% | | Run = wafer lot. Room integrity rolls like yield. Big dies fail more. | [D]/[B] |
| Binning | One design, different speed and leakage per die. Parts sold in tiers | | Dropped loot has a "bin" grade. | [B] |

Game licence notes: the player is a process, not a shrunken body. Use these licences: (1) gliding in tiers where Re is tiny; (2) instant carrier print; (3) shortened timescales (a real droplet cycle is 20 us).

## 4. Claim-by-claim check of the video transcript

Verdicts: TRUE, FALSE, EXAGGERATED (partly true, framed to shock), UNVERIFIED.

| # | Time | Claim | Verdict | Check and source |
|---|---|---|---|---|
| 1 | 0:00 | Zoom from a hair into a CPU with an electron microscope | PLAUSIBLE, unverified | Hair-to-chip is possible with SEM and TEM. The footage source is not known. [U] |
| 2 | 0:11 | Features "a couple of atoms wide" | EXAGGERATED | Gates are about 15 nm, about 28 Si unit cells [D]. Only some films (gate dielectric, about 1 nm) are a few atoms thick [B]. |
| 3 | 0:16 | Chips are "often cited as fallen angel technology" | FALSE as framing | Opinion of the video. No evidence. Chips come from documented industrial research. |
| 4 | 0:26 | A "city" with skyscrapers "hundreds of layers tall" | FALSE for logic | About 10 to 15+ metal layers [S Wikipedia BEOL]. Hundreds of layers is 3D NAND. |
| 5 | 0:37 | Only one company can do this | EXAGGERATED | Only ASML sells EUV scanners [B]. Many fabs make chips with older DUV. The video later admits this. |
| 6 | 0:45 | A chip is an inch by an inch | EXAGGERATED | Phone SoC about 100 mm2, near 10 mm square [B]. |
| 7 | 0:47 | Over 100 km of wires | UNVERIFIED | No source found. My estimate gives hundreds of km for dense dies, but fill is unknown [D]. Say "tens to hundreds of km, estimated". |
| 8 | 0:54 | "I don't think lasers can achieve this precision" | FALSE | EUV uses lasers and optics. Fine; the claim is a feeling. |
| 9 | 1:08 | Transistors: electrons = 1, none = 0 | SIMPLIFIED | A transistor is a switch controlled by a gate voltage. Logic levels are voltage levels, not electron counts [B]. |
| 10 | 1:28 | A former Bell Labs employee, later a chairman, "admitted" it | EXAGGERATED | Jack Shulman said he interned at Bell Labs in the 1960s and made claims on the Art Bell show on 11 Feb 1998. No evidence. [S Art Bell Archive] |
| 11 | 1:53 | Smaller transistors mean shorter signals, so faster | MOSTLY TRUE | Shorter wires cut delay and energy. Wire resistance now limits it [B]. |
| 12 | 2:05 | Intel's newest i9 has about 25 billion transistors | UNVERIFIED | Intel does not give counts for recent parts. [U] |
| 13 | 2:16 | Intel stopped disclosing transistor counts | MOSTLY TRUE | True of recent parts per reports [B]. Not re-checked. |
| 14 | 2:20 | Apple M3 Ultra has 184 billion transistors | TRUE, with a caveat | It is two M3 Max dies joined. [S Apple Newsroom] |
| 15 | 2:24 | Cerebras WSE-3 has 4 trillion transistors | TRUE | [S Cerebras press release; IEEE Spectrum] |
| 16 | 2:40 | Moore's law: doubling every two years | TRUE as a trend, not a law | Moore's 1965 paper said yearly. In 1975 he said two years. The pace has slowed [B]. |
| 17 | 2:49 | Photolithography projects light through a stencil onto a wafer | TRUE | Reticle (mask) image, 4x reduction. EUV uses a reflective mask [B]. |
| 18 | 3:02 | Only one company makes the top-end machines | TRUE | ASML for EUV [B]. |
| 19 | 3:11 | The machine costs about USD 400 million | EXAGGERATED | Low-NA about EUR 170 million. High-NA about EUR 350 million (about USD 380 million), reported [S Tom's Hardware]. |
| 20 | 3:16 | Molten tin droplets about the size of white blood cells | ROUGHLY TRUE | Droplets are about 20 to 30 um [S]. White blood cells are about 7 to 20 um [B]. |
| 21 | 3:21 | 250 km/h | TRUE | About 70 m/s = 252 km/h [S patent]. |
| 22 | 3:21 | Lasers shoot each drop three times within 20 microseconds | MIXED | 20 us is the period between droplets at 50 kHz [D]. Pre-pulse plus main pulse is real [S]. Pulse count varies by design. [U] |
| 23 | 3:26 | "Not a single laser misses" | EXAGGERATED | Positioning is held to micrometres with feedback. Misses and dose errors exist; the system controls them [U]. |
| 24 | 3:32 | Plasma over 200,000 C | PLAUSIBLE, unverified | Often quoted near 220,000 K. Not found in this session [U]. |
| 25 | 3:35 | "40 times hotter than the sun" | EXAGGERATED | True only against the sun's surface (about 5,800 K). The sun's core is about 15 million K [B]. |
| 26 | 3:40 | 50,000 droplets per second | TRUE | [S TRUMPF]. |
| 27 | 3:43 | Light passes through a series of mirrors, then the stencil | TRUE, with a detail | The mask is a mirror too. About 2% of the light survives [D]. |
| 28 | 3:56 | Accuracy like a laser from the Moon hitting a penny | UNVERIFIED | Zeiss uses a Moon analogy with a golf ball or ping-pong ball [S]. Penny not found. |
| 29 | 4:01 | The smoothest objects in the universe | EXAGGERATED | Zeiss: about 0.1 nm rms [S]. Superb, but the universe claim is hyperbole. |
| 30 | 4:06 | Earth-size mirror: largest bump a playing card | CLOSE | Zeiss says Germany-size gives 0.1 mm [S]. Earth is about 15x wider than Germany, so about 1.5 mm. A card is about 0.3 mm [D]. Same order of magnitude. |
| 31 | 4:16 | We don't know how many transistors will be printed until after | FALSE | Transistor count is fixed by the design. What varies is which dies work and how fast [B]. |
| 32 | 4:25 | A "roll of the dice" decides i5, i7, i9 | HALF TRUE | Binning is real, but it sorts working dies by speed and by fused-off cores. Some tiers are different designs [B]. |
| 33 | 4:48 | Tech boomed in the late 1940s to 1950s | TRUE but explained | Wartime research, big labs, and government money [B]. |
| 34 | 5:03 | Transistor, IC, fiber optics, solar cells, hard drives, lasers within about 10 years | MOSTLY TRUE | Transistor 1947, IC 1958 to 1959, solar cell 1954, hard drive 1956, laser 1960, low-loss fibre 1970. "About 10 years" is loose [B]. |
| 35 | 5:15 | The Roswell UFO crash was in July 1947 | TRUE as an event, FALSE as UFO | Debris was found in 1947. The USAF report says a Project Mogul balloon [S USAF 1994 report]. |
| 36 | 5:31 | "We now know it was a downed non-human craft" | FALSE | No evidence. The 1994 and 1997 USAF reports explain it [S]. |
| 37 | 5:50 | Three Bell Labs engineers invented the transistor in December 1947 | TRUE | Bardeen, Brattain, Shockley. Nobel Prize 1956 [B]. |
| 38 | 6:03 | Jack Shulman interned at Bell Labs in the 60s, later chairman | UNVERIFIED | Shulman's own account. [S Art Bell Archive] |
| 39 | 6:19 | The army delivered alien devices of silicon and arsenic in Sept 1947 | FALSE | No evidence. The first transistor used germanium [B]. |
| 40 | 6:25 | Named "transfer resistor", hence "transistor" | TRUE (name only) | John R. Pierce coined "transistor" in 1948 from "transconductance" and "varistor", in the common account; "transfer resistor" is the usual gloss [B]. |
| 41 | 6:30 | Announced at the end of that year | FALSE | The invention was shown to Bell Labs on 16 and 23 Dec 1947. The public announcement was 30 June 1948 [B]. |
| 42 | 6:34 | Truman ordered a cover story | FALSE / no evidence | Nothing supports it. |
| 43 | 6:44 | Jack Morton directed the transistor project and later was a VP | MOSTLY TRUE | He was VP of Electronic Technology at Bell Labs [S IEEE Spectrum "How Bell Labs Missed the Microchip"; NAS memorial]. |
| 44 | 6:48 | Morton said the inventors were "three idiots" | UNVERIFIED | Only found in the Art Bell show text. No primary source. [U] |
| 45 | 6:53 | Morton found burnt in his car in New Jersey, Dec 1971, two men jailed 18 years | PARTLY VERIFIED | A charred body was found in a burning car at Neshanic Station NJ on 11 Dec 1971 and was Morton's [S National Academies]. The murder and 18-year sentences were not confirmed in my search [U]. A link to the transistor is unsupported. |
| 46 | 7:09 | Philip Corso wrote The Day After Roswell (1997) and died in 1998 | TRUE as dates, claims FALSE | Dates: [B], not re-checked. His claim that Roswell debris led to the IC has no evidence. IC credit: Kilby (TI, 1958) and Noyce (Fairchild, 1959) [B]. |
| 47 | 7:30 | Only ASML knows how to make modern chips | EXAGGERATED | ASML makes the EUV tools. TSMC, Samsung, Intel and others make the chips. The video corrects itself at 7:45. |
| 48 | 7:36 | The machine was developed by Intel and the DOE in a US nuclear weapons lab | MOSTLY TRUE | EUV LLC consortium with US national labs, including weapons labs [B]. Verify names before shipping [U]. |
| 49 | 8:00 | 13.5 nm light | TRUE | [B], [D]. |
| 50 | 8:26 | Bloomberg 2024: ASML can switch off machines remotely | REPORTED, not confirmed | Bloomberg, 21 May 2024, anonymous sources. ASML declined to comment on a kill switch [S Bloomberg; The Register]. |
| 51 | 8:37 | The technology is alien | FALSE | See section 0. |
| 52 | 8:57 | Tesla engraves "Made on earth by humans" on its chips | UNVERIFIED | Reported for Tesla's in-car chip; not checked [U]. It is a joke by the makers, not a clue. |

## 5. What to use in the build (short list)

1. Ladder: hair 70 um, die 10 mm, pitch 30 nm, gate about 15 nm, Si 0.543 nm.
2. Droplet cycle: 50 kHz means a 20 us beat. Droplet 25 um at 70 m/s. Pre-pulse then main pulse. Use as the boss rhythm.
3. Light is scarce: 13.5 nm EUV, about 2% reaches the wafer.
4. Yield: Y = exp(-A D0). Use it for run generation and room integrity.
5. Electromigration: Black's equation as a wire "load and heat" meter.
6. Codex entry for the myth: the transistor came from Bell Labs in 1947. Cite Bardeen, Brattain, Shockley, Nobel 1956.

## 6. Open items to verify before shipping any codex text
- Plasma temperature (find an ASML or paper source).
- Fin width, gate length, nanosheet dimensions (IEDM / VLSI papers).
- Total wire length (find a die analysis).
- Phone SoC die area and metal layer count (TechInsights).
- EUV LLC history and lab names.
- Dates for the first FinFET and gate-all-around products.
- Morton 1971 case details; Intel i9 transistor count; Tesla chip text.

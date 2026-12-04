## ADDED Requirements

### Requirement: Carrier tiers
The game SHALL have tiers A, B and C with fixed views and carrier sizes from `SCALE.md`: 2.0 um, 100 nm and 10 nm. The hero SHALL be 20 px wide in tiers A and B and 24 px wide in tier C.

#### Scenario: Tier card
- **WHEN** the player enters tier C
- **THEN** a card reads "TIER C: 3D. 10 nm" and the HUD shows the carrier FN-3

### Requirement: Shrink is the gate between views
In normal play the player SHALL be able to change tier only at a print port and only with the matching ability owned. Keys 1, 2 and 3 SHALL change the tier only in test mode (`?test`). A tier change SHALL play the descent zoom (see `engine-rendering`).

#### Scenario: No ability
- **WHEN** the player without `shrink_2` touches the contact pillar port
- **THEN** the port stays closed and shows the ability it needs

#### Scenario: Number keys in normal play
- **WHEN** the player presses 1, 2 or 3 on the normal page
- **THEN** the tier does not change

#### Scenario: Away from a port
- **WHEN** the player with `shrink_1` presses interact away from a print port
- **THEN** the tier does not change

#### Scenario: Elite reward
- **WHEN** the player kills the biome 1 elite
- **THEN** `shrink_1` drops and a codex entry on the 20x step unlocks

### Requirement: Scale rules
Cross-section sizes SHALL match `SCALE.md`. Lengths along a path MAY be compressed and SHALL be listed as a game license.

#### Scenario: Fin gap
- **WHEN** the hero stands between two fins in biome 3
- **THEN** the gap is 82 px (34 nm at 0.4167 nm per px), the fin is 19 px wide, and the 24 px hero (10 nm) fits in the gap

#### Scenario: Hair
- **WHEN** the player looks at the hair in the hub
- **THEN** it is 700 px thick (70 um at 100 nm per px)

### Requirement: One position across tiers
The game SHALL store the hero position in nm and a tier id, and remap it around an anchor when the tier changes.

#### Scenario: Round trip
- **WHEN** the player goes from tier A to B to A through the same port
- **THEN** the hero appears at the same port within 1 px

### Requirement: Ability gates
Abilities SHALL be `cling`, `shrink_1`, `shrink_2` and `tunnel` (a hook). `tunnel` SHALL pass thin barriers with a chance that falls with thickness.

#### Scenario: Thin wall
- **WHEN** the hero with `tunnel` presses into a 1 nm class wall
- **THEN** the hero passes on some tries, and a thicker wall passes less often

### Requirement: Carrier print is a licence
The game SHALL say, in the codex, where the shrink bends physics. The list SHALL include open space in a solid chip (L9), a powered carrier (L10) and the fluid film (L11).

#### Scenario: Read the licence
- **WHEN** the player opens the entry "Game licence"
- **THEN** it lists gravity, light, time, speed, tunnelling, open space, the powered carrier and the fluid film, each with a short reason

### Requirement: The shrink is earned (user direction, 2026-12-03)
A new run SHALL start without the shrink skill. A print port SHALL be visible and locked until the player owns the key for it, and a locked port SHALL show a small view of the next scale. The guardian at the end of the side area SHALL drop print key P1. The plan area SHALL give the second key the same way.

#### Scenario: Locked port
- **WHEN** the player stands at a print port without its key and presses interact
- **THEN** the port stays shut, a line says that the key is missing, and the small view of the next scale stays on the port

#### Scenario: Guardian drops the key
- **WHEN** the player defeats the side area guardian after about 2 to 3 minutes of play and picks up print key P1
- **THEN** the first descent plays immediately and the save records the key

#### Scenario: New run
- **WHEN** the player starts a new run
- **THEN** the hero has no print key and each port is locked

#### Scenario: Through the side area
- **WHEN** a new run starts
- **THEN** the hero stands in the first of three side rooms, a hatch at the far end of each room leads to the next one, and the run (health, flasks, kills) is carried through each hatch

#### Scenario: Locked port
- **WHEN** the hero stands at a port before owning its key and presses interact
- **THEN** the port stays shut, the message names the missing key, and the port shows a window into the next scale with a carrier moving in it

#### Scenario: Guardian
- **WHEN** the hero brings the guardian of the side area or the plan room to half health
- **THEN** it sheds two more foes once, and when it falls its print key lies on the floor where it fell

### Requirement: The staged descent (user direction, 2026-12-03)
The first descent SHALL dive without a cut from the hair to the carrier. The hero SHALL shrink to one pixel before the camera follows. Each hop SHALL pass five or more layers of real structure. The first viewing of a hop SHALL play four phases in order: buildup, held beat, dive and arrival. The carrier sizes in `SCALE.md` SHALL stay.

#### Scenario: Dive from the hair to the carrier
- **WHEN** the player takes the first descent
- **THEN** the view starts at the hair (70 um) and dives without a cut to the 100 nm carrier
- **AND** the on-screen magnification is about 700 times
- **AND** the hero shrinks to one pixel before the camera follows
- **AND** the player sees five or more layers of real structure in each hop

#### Scenario: Phase lengths
- **WHEN** the player sees a hop for the first time
- **THEN** the hop takes 9 to 12 seconds
- **AND** the buildup takes about 2.5 seconds and the held beat about 0.3 seconds
- **AND** the dive takes about 5 seconds, and its speed follows an exponential curve
- **AND** the arrival takes about 2.5 seconds and shows a still wide view, a name card with the place and the scale, and one chord
- **AND** no foe attacks during the arrival

#### Scenario: First viewing
- **WHEN** the player sees a hop for the first time
- **THEN** the four phases play in order, the scale rail counts down through each power of ten in real units, and skip does nothing in the first 2 seconds

#### Scenario: Repeat viewing
- **WHEN** the player takes a hop that they have seen before
- **THEN** a 3 second cut of the dive plays and the player can skip it

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion
- **THEN** the hop is a cross-fade with the scale readout and no camera dive

#### Scenario: Measured
- **WHEN** `qa/hairline/descent.strip.mjs` and the descent timing test run
- **THEN** the pictures show five layers and the hero as one pixel, and the test reports the on-screen magnification and the length of each phase inside the limits above

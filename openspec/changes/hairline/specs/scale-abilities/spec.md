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

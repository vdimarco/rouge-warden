## ADDED Requirements

### Requirement: Carrier tiers
The game SHALL have tiers A, B and C with fixed views and sizes from `SCALE.md`: 1.2 um, 60 nm and 6 nm.

#### Scenario: Tier card
- **WHEN** the player enters tier C
- **THEN** a card reads "TIER C: 3D. 6 nm" and the HUD shows the carrier FN-3

### Requirement: Shrink is the gate between views
The player SHALL be able to change tier only at a print port and only with the matching ability.

#### Scenario: No ability
- **WHEN** the player without `shrink_2` touches the contact pillar port
- **THEN** the port stays closed and shows the ability it needs

#### Scenario: Elite reward
- **WHEN** the player kills the biome 1 elite
- **THEN** `shrink_1` drops and a codex entry on the 20x step unlocks

### Requirement: Scale rules
Cross-section sizes SHALL match `SCALE.md`. Lengths along a path MAY be compressed and SHALL be listed as a game license.

#### Scenario: Fin gap
- **WHEN** the hero stands between two fins in biome 3
- **THEN** the gap is 82 px (34 nm at 0.4167 nm per px) and the fin is 19 px wide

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
The game SHALL say, in the codex, where the shrink bends physics.

#### Scenario: Read the licence
- **WHEN** the player opens the entry "Game licence"
- **THEN** it lists gravity, light, time, speed and tunnelling, each with a short reason

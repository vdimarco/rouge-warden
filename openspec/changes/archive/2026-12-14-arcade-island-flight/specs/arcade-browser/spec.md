## ADDED Requirements

### Requirement: Travel between islands
The illustrated game browser SHALL animate travel between neighboring stops with a red floatplane and scenery in perspective when 3D rendering is supported. Movement SHALL respond to scrolling and reverse when the visitor turns back.

#### Scenario: Flying to the next game
- **WHEN** the player scrolls from the lake with normal motion enabled
- **THEN** the plane flies across a landscape toward a ring, and the next game becomes playable without an intervening click

#### Scenario: A different route
- **WHEN** the player continues on to other stops
- **THEN** the landscapes change along the way

#### Scenario: Interrupt or skip
- **WHEN** the player changes direction, opens the directory, or chooses another game from the index
- **THEN** the old flight cannot override the new selection

#### Scenario: Alternate graphics support
- **WHEN** 3D graphics are unavailable or the player requests reduced motion
- **THEN** navigation still works with a lightweight transition or an immediate change respectively

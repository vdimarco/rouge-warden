## MODIFIED Requirements

### Requirement: Travel between islands
The illustrated game browser SHALL generate a distinct animated journey for each neighboring pair in a collection, with a fresh itinerary on a new visit. Each journey SHALL follow scroll progress reversibly and keep the next cover playable without an intervening click.

#### Scenario: Flying to the next game
- **WHEN** a player scrolls from the lake with normal motion enabled
- **THEN** the camera follows a journey inspired by the water and arrives at the next game

#### Scenario: A different route
- **WHEN** a visitor browses a collection in order
- **THEN** successive crossings have distinct settings and movement, and no two crossings in that collection use the same combination of setting, traveler, camera and reveal

#### Scenario: Turn back
- **WHEN** a visitor reverses a gesture or returns along the same route
- **THEN** the journey retraces the same scenery without regenerating partway

#### Scenario: New visit
- **WHEN** a visitor reloads the arcade
- **THEN** the browser uses fresh randomness to generate a new itinerary without changing the games

#### Scenario: Interrupt or skip
- **WHEN** the player changes direction, opens the directory, or chooses another game from the index
- **THEN** the old trip cannot override the new selection

#### Scenario: Alternate graphics support
- **WHEN** 3D graphics are unavailable or the player requests reduced motion
- **THEN** navigation still works with varied lightweight transitions or an immediate change respectively

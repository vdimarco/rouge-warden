## ADDED Requirements

### Requirement: Connect the two games on a journey
Every generated crossing SHALL start in a setting associated with the first game and lead into one associated with the next game. The player SHALL see a recognizable object from each game in order.

#### Scenario: Leave the fishing dock
- **WHEN** a player scrolls from Reel It In to Shore of the Ancients
- **THEN** the fishing lake and a bobber give way to ancient coastal ruins and a relic before the next cover appears

#### Scenario: Change course
- **WHEN** a player scrolls backwards between neighboring games
- **THEN** the same objects and settings pass in reverse order

#### Scenario: Set out again immediately
- **WHEN** the scroll position rounds to the starting cover and the player immediately moves forward
- **THEN** the next crossing begins on that first input

#### Scenario: Another visit or collection
- **WHEN** a player returns or browses a filtered collection including Lab games
- **THEN** the two games determine the scenery and collectibles while the generator can vary the trip

#### Scenario: Fallback and reduced motion
- **WHEN** a desktop or portrait phone cannot use WebGL
- **THEN** the lightweight transition still shows both game identities and reduced motion still skips the ride

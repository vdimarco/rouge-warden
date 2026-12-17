## ADDED Requirements

### Requirement: Your last body waits in the next run
The game SHALL remember the body the hero died in and place it in the next run, in the biome where it fell, until it is beaten.

#### Scenario: A death is remembered
- **WHEN** the hero dies in a run
- **THEN** meta keeps the biome, the room depth and the melee, ranged and skill items the hero carried, and a reload keeps them

#### Scenario: It waits off the main road
- **WHEN** a later run enters the biome where the body fell
- **THEN** Nona says the body is near, and the body stands on a floor in a side room of that biome (treasure, then terminal, then rune), facing the door the hero came in by
- **AND** the forward path does not need that room, so the player can skip it

#### Scenario: It fights the way you did
- **WHEN** the hero enters its room
- **THEN** the banner reads YOUR LAST BODY, the body is drawn with the hero's rig in a ghost tint, and it fights with a blade, or with a gun when its prize is a ranged weapon
- **AND** every attack has a readable wind-up of at least 0.3 s, as for every enemy

#### Scenario: Beating it gives a weapon back
- **WHEN** the body is beaten
- **THEN** it drops the first of its items that the run did not start with (else its melee weapon), the banner reads YOU TOOK IT BACK, and it does not come back

#### Scenario: A newer death replaces it
- **WHEN** the hero dies again before beating it
- **THEN** the newer body replaces the older one

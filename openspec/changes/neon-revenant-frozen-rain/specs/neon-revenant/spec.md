## ADDED Requirements

### Requirement: A parry freezes the rain
A successful parry by the hero SHALL stop the rain for a short window and freeze drops near the hero into ledges.

#### Scenario: The rain stops
- **WHEN** the hero parries an attack and no freeze is running or cooling down
- **THEN** the rain holds still and turns icy blue for about 1.4 s, the screen shakes a little and a chime plays
- **AND** the first time in a run, the banner reads FROZEN RAIN

#### Scenario: Ice ledges
- **WHEN** the rain freezes
- **THEN** up to four drops freeze in a set pattern above and ahead of the hero, only in cells that are empty, and the hero can stand on them
- **AND** enemies' ground is not changed

#### Scenario: The ice melts
- **WHEN** the freeze ends or the hero leaves the room
- **THEN** every ice ledge is gone, the ground is as it was, and a new freeze can start only after a 1.5 s cooldown

### Requirement: A swing throws the ice
A swing during a freeze SHALL send the hanging drops in reach flying forward.

#### Scenario: The ice aims at an enemy
- **WHEN** the hero swings while drops hang within reach
- **THEN** each of those drops flies the way the hero faces, aimed at the middle of the nearest enemy or boss in front, else down to the hero's chest height
- **AND** the first enemy or boss it touches takes 14 damage

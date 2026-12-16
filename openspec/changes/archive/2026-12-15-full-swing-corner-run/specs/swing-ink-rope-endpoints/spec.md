## ADDED Requirements

### Requirement: Continuous swing strand
The chase camera SHALL show one continuous tapered strand per cast, with a light filament and fine ink edge. Motion SHALL follow the physical hand, cast and attachment independently of the screen boundary.

#### Scenario: Fast swing
- **WHEN** a player catches a building on a phone or desktop
- **THEN** the strand starts at the moving hand, ends at the real contact and settles smoothly as tension rises

#### Scenario: After release
- **WHEN** the player lets go
- **THEN** the strand separates from the hand, recoils toward the old contact and fades within 150 ms

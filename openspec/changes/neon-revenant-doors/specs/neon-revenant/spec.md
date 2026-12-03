## ADDED Requirements

### Requirement: Doors keep the direction of travel
Leaving a room by a door on one side SHALL arrive at a door on the other side of the next room.

#### Scenario: Going right
- **WHEN** the player walks out of a room's right door
- **THEN** the hero appears at the next room's left door and the minimap shows that room to the right

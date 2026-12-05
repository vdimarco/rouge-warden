## ADDED Requirements

### Requirement: A held rope waits for the player
A rope the player is holding SHALL stay attached until the finger lifts or the button is released. It SHALL NOT let go because a timer elapsed or because the body touched a wall.

#### Scenario: Five seconds on a building
- **WHEN** the player holds a rope on a building for 5 seconds with the button still down
- **THEN** the rope is still attached and the game has logged no snap

### Requirement: A blocked line is skipped when the rope fires
When a mouse or pad rope fires, the game SHALL try the ring face when it is within 16 body-heights of the hand, then a building, then sky. A candidate whose line from the hand is blocked by a wall SHALL be skipped. While the gold-ring lesson is the target, the ring face and any other point on its tower past 16 body-heights SHALL be skipped. Another building keeps its real distance. Sky SHALL stay inside 16 body-heights.

#### Scenario: A street hold beside a car
- **WHEN** the player holds the left button for 5.5 seconds on the street beside the first traffic car, at 1280, after the first click has taken the pointer lock
- **THEN** the rope is still attached and the game has logged no snap

#### Scenario: The gold ring from the start roof
- **WHEN** the player holds the left button on the start roof while the gold-ring lesson is the target and the ring is about 63 m away
- **THEN** the rope attaches within 0.6 s to a point at most 28.8 metres away, not to the ring tower

### Requirement: The gold ring is its own tower
While the gold-ring lesson is the target and the ring is in reach, the rope SHALL attach to the face the ring is painted on.

#### Scenario: Thirty shots
- **WHEN** the player fires 30 ropes at the gold-ring lesson from the start roof
- **THEN** all 30 attach to that tower

### Requirement: Sky stays inside 16 body-heights
With no mission or ring inside 16 body-heights and no building inside 6, the rope SHALL take a sky point 10 body-heights ahead along the velocity and 12 up, pulled in so it is at most 16 body-heights from the chest.

#### Scenario: Open water
- **WHEN** the player fires over open water
- **THEN** the sky anchor is at most 28.8 metres from the chest

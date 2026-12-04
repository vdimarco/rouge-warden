## ADDED Requirements

### Requirement: Lessons teach moves by doing them
The game SHALL offer one lesson when the player enters a new room, without pausing play or locking any move.

#### Scenario: Learning a move
- **WHEN** a lesson is showing and the player performs the move the asked number of times
- **THEN** the lesson is marked learned and does not return

#### Scenario: Opting out
- **WHEN** the player skips a lesson or turns the tutorial off
- **THEN** play continues unchanged, on desktop and on a touch screen

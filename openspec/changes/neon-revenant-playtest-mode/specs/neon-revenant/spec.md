## ADDED Requirements

### Requirement: Play-test mode is opt-in
The game page SHALL record a run for review only when its address contains `playtest`.

#### Scenario: Normal visit
- **WHEN** a player opens the game without `playtest` in the address
- **THEN** no recorder is shown and no `neon_playtest` event is sent

#### Scenario: Play-test visit
- **WHEN** a player opens the game with `?playtest`
- **THEN** a recorder shows, says what it sends, and sends the run in short batches
- **AND** speech is recognised only after the player presses TALK

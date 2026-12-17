# arcade-game-tracking Specification

## Purpose

Use the shared arcade tracker to attribute visits and play time to each game under its catalog ID.

## Requirements

### Requirement: Consistent game attribution
Games with missing tracking SHALL load the shared arcade tracker once with their switcher ID.

#### Scenario: Play a newly tracked game
- **WHEN** a player opens a repaired game and starts playing on the arcade
- **THEN** views and plays use that game's ID and the existing production-only capture rules

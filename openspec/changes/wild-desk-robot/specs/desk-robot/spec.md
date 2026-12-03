## ADDED Requirements

### Requirement: Opt-in desk robot reactions
The game SHALL contact a local desk-robot sidekick only in a browser that opted in with `?reachy=1`.

#### Scenario: Not opted in
- **WHEN** a player who never opted in dies or finishes a quest
- **THEN** no request is made to the local machine

#### Scenario: Opted in
- **WHEN** an opted-in player dies or finishes a quest
- **THEN** one `death` or `win` event is posted to `http://127.0.0.1:8765/event`

#### Scenario: Sidekick not running
- **WHEN** the post fails
- **THEN** the game continues with no visible error

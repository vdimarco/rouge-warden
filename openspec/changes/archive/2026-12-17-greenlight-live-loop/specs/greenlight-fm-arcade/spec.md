## ADDED Requirements

### Requirement: Perform a live loop
Advanced SHALL let players anticipate, record and replay a four-bar phrase alongside traffic.

#### Scenario: Play early and hold
- **WHEN** a player presses a pad ahead of a beat and holds it
- **THEN** notes land on successive beats and the recorded notes appear on the score and recur in the next cycle

#### Scenario: Rescue and improvise
- **WHEN** a player taps a junction or performs with recording off
- **THEN** the saved score stays intact and unrelated notes do not reset the request

#### Scenario: Pause the performance
- **WHEN** a phone player opens the editor or leaves the tab
- **THEN** held notes end and the transport pauses without losing the phrase

#### Scenario: Anticipate the next request
- **WHEN** a player finishes a request before the last bar ends
- **THEN** the next request is previewed during the last bar and an early first note can land on beat one

#### Scenario: Keep the performance
- **WHEN** a player completes a shift or chooses Finish take on a browser with recording support
- **THEN** the captured game audio can be played and downloaded locally without microphone access or an upload

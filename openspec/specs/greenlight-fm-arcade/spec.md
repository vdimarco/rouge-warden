# greenlight-fm-arcade Specification

## Purpose

Players can find Greenlight FM in every Cottage Arcade view, mix music and manage traffic on phones and desktops, and switch games without losing control of the shift.

## Requirements

### Requirement: Greenlight FM discovery
The arcade SHALL expose Greenlight FM at /greenlight-fm/ from the illustrated homepage and Strategy in the Alley, classic row and Corridor, and in All Games with matching dates.

#### Scenario: Find a machine
- **WHEN** a player browses Strategy, searches by title or subtitle, or sorts by New or Updated
- **THEN** Greenlight FM is present and launches the same game route

### Requirement: Music and traffic
Greenlight FM SHALL retain Rush and Advanced on desktop and mobile and go quiet in a hidden tab.

#### Scenario: Play and leave
- **WHEN** the player starts a shift and opens the arcade switcher
- **THEN** the shift pauses and the arcade offers other games

#### Scenario: Start a broadcast
- **WHEN** a phone or desktop player starts Rush or opens Advanced and starts a mix
- **THEN** the waterfront is playable and switching away from the tab silences the broadcast

#### Scenario: Classic cabinet on small screens
- **WHEN** a visitor selects the game in Strategy at 320, 390 or 1280 pixels wide
- **THEN** the marquee title fits, only the subtitle may hide in short windows, and a coin followed by Start opens Greenlight FM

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

### Requirement: Arrange a song live
Advanced SHALL let players switch between two independently editable phrases and perform a drum fill during the shift on phones and desktops.

#### Scenario: Change sections
- **WHEN** a player queues Chorus during a verse
- **THEN** the score changes at the next available bar, the first chorus starts with the player's phrase and a different backing, and a note played early for the downbeat goes to the incoming section

#### Scenario: Return to a part
- **WHEN** the player edits the chorus, returns to Verse and later recalls Chorus
- **THEN** each section retains its own notes, including after Remix

#### Scenario: Perform a fill
- **WHEN** a player holds Fill or F through multiple beats and releases in anticipation of beat one
- **THEN** the roll accelerates, the full beat returns on the downbeat with a bonus, and both saved scores stay intact

#### Scenario: Leave a performance
- **WHEN** a player pauses or hides the game while holding Fill
- **THEN** the roll stops without a stuck input or an automatic bonus on resume

#### Scenario: Play alongside traffic
- **WHEN** playing in portrait, landscape or desktop layouts
- **THEN** both section selectors and Fill remain reachable alongside the four signals and existing instrument controls

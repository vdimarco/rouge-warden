## ADDED Requirements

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

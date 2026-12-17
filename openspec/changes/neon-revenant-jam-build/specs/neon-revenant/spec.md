## ADDED Requirements

### Requirement: The jam build stands alone
The OpenGame Jam build SHALL be a ZIP with `index.html` at its root that runs from any folder with no network and sends nothing anywhere.

#### Scenario: Opened from a folder with no network
- **WHEN** the ZIP is unpacked and `index.html` is served from any folder, with the network off
- **THEN** the game boots and plays, because every script and data file is in the ZIP and is loaded by a relative path

#### Scenario: No tracking
- **WHEN** a player plays the jam build, with or without `?playtest`
- **THEN** no analytics or play-test events are sent, because neither script is in the build

#### Scenario: No arcade pieces
- **WHEN** the jam build's page loads
- **THEN** it shows no GAMES button and its title is "NEON REVENANT"

#### Scenario: The window changes size
- **WHEN** the browser window is resized during a run
- **THEN** the canvas fills the window, as on the arcade page

### Requirement: The jam build stays small
The jam ZIP SHALL stay at or under 1.5 MB and the unpacked build at or under 3 MB, checked by `node tools/neon-revenant-jam/check.mjs`.

#### Scenario: Size check
- **WHEN** the build check runs
- **THEN** it fails if either budget is passed

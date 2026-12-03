## ADDED Requirements

### Requirement: Every element has a fact
Every mechanic, enemy, place and codex entry SHALL have a real physical or engineering basis written in `BIBLE.md` with a number from `SCALE.md`.

#### Scenario: Review
- **WHEN** a critic reads `BIBLE.md`
- **THEN** each enemy, the boss, each weapon, each item and each biome has a "Physics" line or a basis column

### Requirement: Entries cite sources and confidence
A codex entry SHALL show a fact and a source (book, paper, vendor page, standard, or search result). A fact marked unverified SHALL NOT show.

#### Scenario: Unlock an entry
- **WHEN** the player scans a void in a via
- **THEN** the card "Electromigration" shows Black's equation and its source line

#### Scenario: Unverified fact
- **WHEN** an entry has an unverified key number
- **THEN** it stays hidden or shows "about", and the data file marks it

### Requirement: Game licence notes
Where the game bends physics, the entry SHALL say "game licence" and say what is bent.

#### Scenario: Gravity
- **WHEN** the player scans the pad grip
- **THEN** the card says real forces here are surface forces, and that the pull toward a surface is a licence

### Requirement: Myth correction
The codex SHALL state that the transistor was invented at Bell Labs in December 1947 by Bardeen, Brattain and Shockley, and SHALL NOT state that it is alien.

#### Scenario: Read the myth entry
- **WHEN** the player opens "The transistor is not alien"
- **THEN** it names the inventors, the date, the 1956 Nobel Prize, the 1998 radio show origin of the claim, and the 1994 Air Force report on the Mogul balloons

### Requirement: Scale facts are consistent
Numbers in the game, codex and docs SHALL match `SCALE.md`.

#### Scenario: Fin numbers
- **WHEN** the fin entry and the biome 3 art are compared
- **THEN** both use pitch 42, height 42, width 8 nm

### Requirement: Fact check of the source video
The codex SHALL include an entry that lists true and false claims from the user's video, from `research/hardscifi-scale.md`.

#### Scenario: Open the video check
- **WHEN** the player opens "Checking a viral video"
- **THEN** it lists claims with TRUE, FALSE, EXAGGERATED or UNVERIFIED verdicts

# stacko

## ADDED Requirements

### Requirement: Stacko plays a full run

Stacko SHALL play eight antes of three rounds, each with a score target, a count of drops and a count of skips, and SHALL open the Bazaar after every round won.

#### Scenario: A round is won

- **GIVEN** a round in play
- **WHEN** the score reaches the target
- **THEN** the round ends, the payout is shown, and the Bazaar offers four abilities

#### Scenario: A round is lost

- **GIVEN** a round in play
- **WHEN** the stack reaches the top, or the drops run out below the target
- **THEN** the run ends and the player can start a new one

#### Scenario: One screen

- **GIVEN** the Bazaar at 375 by 812 or at 1280 by 720
- **WHEN** it opens
- **THEN** every offer, slot and button is on screen and nothing scrolls

### Requirement: Stacko has a machine in every view

Stacko SHALL have a cabinet in the Corridor, an entry in All Games, a cabinet in the homepage Lab row, a card on the Lab page, and dates for the New and Updated orders.

#### Scenario: The Corridor

- **GIVEN** the Corridor in its arcade order
- **WHEN** the player walks to the end of THE LAB
- **THEN** cabinet 49 is Stacko, after Neon Stack, and opening it loads `/stacko/`

#### Scenario: All Games

- **GIVEN** the homepage All Games list
- **WHEN** the player searches "stacko"
- **THEN** the Stacko tile is listed

### Requirement: Stacko is quiet when hidden

Stacko SHALL make no sound while its page is hidden.

#### Scenario: The tab is hidden

- **GIVEN** a run with music playing
- **WHEN** the page is hidden
- **THEN** the audio context is suspended until the page is visible again

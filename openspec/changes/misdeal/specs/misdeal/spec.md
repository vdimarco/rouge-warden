# misdeal

## ADDED Requirements

### Requirement: Misdeal plays a full run

Misdeal SHALL play three rooms of three tables, with a Pit Boss at the third table of each room, and SHALL open the Back Room after every table won but the last.

#### Scenario: A table is won

- **GIVEN** a table in play
- **WHEN** a dealt piece pushes the stack past the red line
- **THEN** the stacker is buried, the tally is shown, and the Back Room opens unless that was the last table

#### Scenario: A table is lost

- **GIVEN** a table in play
- **WHEN** the deck runs out before the stacker is buried
- **THEN** a Marker is spent and the table is played again, or the run ends when no Marker is left

### Requirement: Misdeal has a machine in every view

Misdeal SHALL have a cabinet in the Corridor, an entry in All Games, a cabinet in the homepage Lab row, a card on the Lab page, a place in the Riftwalk Lab list, and dates for the New and Updated orders.

#### Scenario: The Corridor

- **GIVEN** the Corridor in its arcade order
- **WHEN** the player walks to the end of THE LAB
- **THEN** cabinet 51 is Misdeal, after Stacko, and opening it loads `/misdeal/`

#### Scenario: All Games

- **GIVEN** the homepage All Games list
- **WHEN** the player searches "misdeal"
- **THEN** the Misdeal tile is listed

#### Scenario: Riftwalk

- **GIVEN** the Lab in Riftwalk
- **WHEN** the player pages through the Lab monitors
- **THEN** one monitor shows Misdeal and opens `/misdeal/`

### Requirement: Misdeal is quiet when hidden

Misdeal SHALL make no sound while its page is hidden.

#### Scenario: The tab is hidden

- **GIVEN** a run with music playing
- **WHEN** the page is hidden
- **THEN** the audio context is suspended until the page is visible again

# flipside-duel

## ADDED Requirements

### Requirement: Flipside Duel plays a daily duel

Flipside Duel SHALL deal every player the same 50 pieces each day and SHALL play them against a rival's recorded run of that day, one turn at a time: the player's pieces fall onto the floor and the rival's stack down from the ceiling.

#### Scenario: The first duel of the day

- **GIVEN** a device with no Flipside Duel save
- **WHEN** the player opens `/flipside-duel/`
- **THEN** the intro card names the House Bot as the rival, and Tap to duel starts piece 1 of 50

#### Scenario: A player is squeezed out

- **GIVEN** a duel in play
- **WHEN** a piece cannot fit in the gap between the floor and the ceiling
- **THEN** that side loses, and the result card shows WIN or LOSS with both scores

#### Scenario: Nobody is squeezed

- **GIVEN** a duel in play
- **WHEN** both sides have played 50 pieces and neither was squeezed out
- **THEN** the higher score wins

#### Scenario: SPILL

- **GIVEN** a cleared row has left blocks hanging above the floor
- **WHEN** the player presses F, taps SPILL or flicks up before their next piece starts
- **THEN** the hanging blocks land on the rival's ceiling and the gap shrinks

### Requirement: The arcade copy needs no Reddit account

The arcade copy SHALL run with no Reddit account and no network beyond the page itself, SHALL save its progress on the device under its own `arcade.flipside-duel.*` keys, and SHALL say so in a banner on its cards.

#### Scenario: A run is kept

- **GIVEN** a player who finished their official duel
- **WHEN** they reload the page
- **THEN** today's board still lists their run

#### Scenario: Duel your own run

- **GIVEN** a player who finished their official duel as u/you
- **WHEN** they press Play as another Redditor
- **THEN** the page reloads as a second Redditor, whose rival is u/you's run of the day

#### Scenario: Reset

- **GIVEN** a device with a Flipside Duel save
- **WHEN** the player presses Reset
- **THEN** the page reloads as u/you with an empty board, and no other game's save is touched

#### Scenario: The banner keeps off the board

- **GIVEN** a duel in play, on a 390 by 844 phone or a 1280 by 800 window
- **WHEN** a piece is falling
- **THEN** the banner is hidden, and the score strip, the next piece and the SPILL, pause and sound buttons are all uncovered

### Requirement: Flipside Duel has a machine in every view

Flipside Duel SHALL have a cabinet in the Corridor, an entry in All Games and the in-game switcher, a cabinet in the homepage Lab row, a card on the Lab page, a place in the Riftwalk Lab list, and dates for the New and Updated orders.

#### Scenario: The Corridor

- **GIVEN** the Corridor in its arcade order
- **WHEN** the player walks to the end of THE LAB
- **THEN** cabinet 52 is Flipside Duel, after Misdeal, and opening it loads `/flipside-duel/`

#### Scenario: All Games

- **GIVEN** the homepage All Games list
- **WHEN** the player searches "flipside" or "squeeze"
- **THEN** the Flipside Duel tile is listed

#### Scenario: The homepage Lab row

- **GIVEN** the homepage at 390, 320 or 1280 wide
- **WHEN** the player opens the Lab row
- **THEN** Flipside Duel is its last cabinet, after Misdeal, its marquee shows the whole title, and START loads `/flipside-duel/`

#### Scenario: The switcher in the game

- **GIVEN** the intro, pause or result card
- **WHEN** the player presses Games in the banner
- **THEN** the arcade's game switcher opens, and the duel does not start

#### Scenario: Riftwalk

- **GIVEN** the Lab in Riftwalk
- **WHEN** the player pages through the Lab monitors
- **THEN** one monitor shows Flipside Duel and opens `/flipside-duel/`

### Requirement: Flipside Duel is quiet when hidden

Flipside Duel SHALL make no sound while its page is hidden.

#### Scenario: The tab is hidden

- **GIVEN** a duel with sound playing
- **WHEN** the page is hidden
- **THEN** the audio context is suspended until the page is visible again

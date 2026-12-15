## MODIFIED Requirements

### Requirement: Hold on to walls in flat play
In flat play, the rider SHALL grip a wall when walking into it or making a slow direct approach. Airborne contacts SHALL preserve useful motion along the wall. A held line in flight or attached SHALL continue through contact. Headset play SHALL NOT climb.

#### Scenario: Fly into a wall
- **WHEN** the player flies directly into a wall at speed with free hands
- **THEN** the rider converts part of the approach into a wall run or controlled downward slide, without a frame of zero velocity
- **AND** the player can jump off or cast immediately

#### Scenario: Walk into a wall
- **WHEN** the player walks into a wall from a roof or the street
- **THEN** the player holds on and can climb, jump or swing away

#### Scenario: Headset
- **WHEN** a headset player flies into a wall
- **THEN** the player does not hold on

### Requirement: A brushed wall does not stop a swing
A glancing hit SHALL preserve lateral speed. During a direct fast impact the character and chase camera SHALL ease into the new movement and give one impact response. A line already in use SHALL remain usable until released. The player SHALL be able to continue across the wall or leave it on the original controls.

#### Scenario: Brush a wall mid-swing
- **WHEN** the rider travels along a wall at 20 m/s and approaches it at 10 m/s without steering into it
- **THEN** the rider keeps at least 90 percent of the sideways speed on contact without sticking or turning straight up

#### Scenario: Fall into a wall
- **WHEN** the player falls at 14 m/s while steering into a wall at 3 m/s
- **THEN** the wall catches the rider and slows the descent

#### Scenario: Catch while holding a swing
- **WHEN** a held cast is in flight or attached as the rider reaches the facade
- **THEN** contact preserves the line and a high attachment can guide the rider up without adding impact energy

#### Scenario: Tap-only phone play
- **WHEN** the player plays 12 s from the start roof with taps only
- **THEN** the average speed is at least 15 m/s

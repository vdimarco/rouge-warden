# swing-climbing Specification

## Purpose
In Full Swing flat play, how the hero holds on to walls, climbs, tops out and clings to roof antennas.

## Requirements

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

### Requirement: Climb with the keys or the climb pad
On a wall, W or the up arrow SHALL climb up and S or the down arrow down, at 6 m/s. A/D or the left/right arrows SHALL move along the wall, toward the view's left or right. Space SHALL jump off, and a rope SHALL swing the player off. A phone SHALL show a climb pad (up, down, left, right, JUMP) only while the player holds a wall.

#### Scenario: Climb up and along
- **WHEN** the player holds W (or the up arrow) for 0.5 s, then D for 0.5 s
- **THEN** the player climbs 3 m, then moves 3 m to the right along the wall, and stays on the wall

#### Scenario: Jump off
- **WHEN** the player presses Space (or JUMP on the phone pad)
- **THEN** the player leaves the wall with speed out from it and up, and does not grab it again at once

#### Scenario: Phone climb pad
- **WHEN** a phone player holds a wall and holds the up arrow for 0.5 s
- **THEN** the player climbs 3 m and stops when the arrow is let go; the pad hides once the player leaves the wall

#### Scenario: Tap off a wall
- **WHEN** a phone player on a wall taps
- **THEN** a rope fires and the player leaves the wall

### Requirement: Tops, bottoms and overhangs
At the top of a wall the player SHALL step on to the roof. Climbing down to a roof or the street SHALL stand the player there. Under an overhang the player SHALL move out to its face and climb on.

#### Scenario: Top of a building
- **WHEN** the player climbs to the top of a building
- **THEN** the player stands on its roof

#### Scenario: Climb the Needle
- **WHEN** the player climbs the Needle from the street
- **THEN** the player goes round the collars and the deck, and can stand on the deck (262 m), the pod roof (286 m), the mast (322 m) and the antenna tip (360 m)

### Requirement: Roof antennas
Every tower over 60 m SHALL carry one to three roof antennas that a rope catches and the player can climb. They SHALL keep 9 m clear of the start, the gold ring, the clogs, the trial starts and the safe spots.

#### Scenario: Rope an antenna
- **WHEN** the player aims at a roof antenna and fires
- **THEN** the rope attaches to it

#### Scenario: Climb an antenna
- **WHEN** the player flies into an antenna and climbs up
- **THEN** the player stands on its top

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

### Requirement: Run along a building and swing out of the turn
In flat play, sustained left or right input SHALL carry the rider along a wall, around clear outside corners of that building and onto the adjoining face. A valid swing SHALL leave the wall with forward momentum.

#### Scenario: Side approach in either direction
- **WHEN** the rider approaches a wall at speed with free hands and holds the matching direction with the keys or left thumb
- **THEN** the rider runs along the face and rounds a clear corner without changing input or crossing the building
- **AND** the body and camera follow the new direction without a cut

#### Scenario: Start from a grip
- **WHEN** the player holds a full lateral input from a stationary grip for more than half a second
- **THEN** the rider accelerates into a run while short adjustments and lighter input remain available for climbing

#### Scenario: Cast from the run
- **WHEN** the rider casts at a reachable structure during or after a turn
- **THEN** the rider carries at least 90 percent of the current horizontal speed into the cast and attaches to a real structure
- **AND** a failed cast leaves the run intact

#### Scenario: Unsupported turn
- **WHEN** the next face is missing or the route is blocked
- **THEN** the rider cannot run across open air or through an obstacle

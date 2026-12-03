## ADDED Requirements

### Requirement: The hero
The player SHALL control FIDUCIAL, with Integrity, junction temperature Tj and Charge. Tj SHALL throttle at 105 C and hurt above 125 C.

#### Scenario: Hot wire
- **WHEN** the hero stands on a hot power wire
- **THEN** Tj rises, a thermometer on the HUD fills toward amber, and at 105 C the hero moves slower

### Requirement: Combat
The hero SHALL have a light and a heavy attack with a combo, a parry, a slip-roll and a skill. Hits SHALL show a flash, hit stop and a number.

#### Scenario: Three-hit combo
- **WHEN** the player presses attack three times within the combo window with the Probe Needle
- **THEN** three strikes play and the third is heavier

#### Scenario: Parry a projectile
- **WHEN** the player parries a Hot Carrier with the Mo/Si Mirror in the 12 frame window
- **THEN** the carrier returns with 70% of its damage and the player takes none

#### Scenario: Block
- **WHEN** the player blocks outside the parry window
- **THEN** the player takes 30% of the damage

### Requirement: Weapons
The slice SHALL have 4 weapons: Probe Needle, Bond Wire Whip, FIB Emitter and Mo/Si Mirror. Each SHALL have a class colour and distinct feel.

#### Scenario: Choose a weapon
- **WHEN** the player takes a weapon from the probe rack
- **THEN** the weapon shows in the HUD with its class colour and its stats

### Requirement: Items
The slice SHALL have Decoupling Capacitor, Heat Spreader, ECC Module, Getter Layer, Test Structure, Antifuse and Binned Die.

#### Scenario: ECC Module
- **WHEN** the player holds an ECC Module and takes a killing blow
- **THEN** the player survives with 1 Integrity, the module is used up, and a "single bit corrected" message shows

### Requirement: Enemies
The slice SHALL have 4 enemy types: Killer Particle, Via Void (side), Single-Event Upset (top down) and Hot Carrier (3D). Each SHALL have a tell and a different silhouette from the hero.

#### Scenario: Via Void grows
- **WHEN** a Via Void sits in a wire with current for 6 seconds
- **THEN** it grows, opens a pit in the floor for 3 seconds, and spits copper beads

#### Scenario: Strike telegraph
- **WHEN** a Single-Event Upset marks the floor
- **THEN** a ring grows for 36 frames, then strikes, and anything inside flips state

#### Scenario: Particle sticks
- **WHEN** a Killer Particle touches a wall
- **THEN** it sticks, and if left for 5 seconds it makes a defect tile

### Requirement: Boss
The boss SHALL be Latch-up. It SHALL have 3 phases, 4 moves (one that cannot be parried), 4 well taps and a supply switch.

#### Scenario: Plugging a tap
- **WHEN** the hero stands on a well tap for 2 seconds
- **THEN** the loop gain ring falls by 0.25

#### Scenario: Latch
- **WHEN** the loop gain reaches 1.0
- **THEN** a current column fills the centre, it cannot be rolled or parried, and it holds until the supply switch is hit

#### Scenario: Power cycle
- **WHEN** the hero hits the supply switch while the boss is latched
- **THEN** the boss staggers for 4 seconds and takes full damage

#### Scenario: Win
- **WHEN** the boss has been power cycled three times
- **THEN** it is defeated and the hero gets `tunnel`, a codex entry and KGD credits

### Requirement: Run loop
A run SHALL be one sample die from a failed 25-wafer lot (one sample per wafer, slot 1 to 25). Death SHALL scrap the carrier, keep KGD credits, codex and unlocks, and lose scrap and items.

#### Scenario: Death
- **WHEN** the hero dies in biome 2
- **THEN** a lot report shows, KGD credits and codex are kept, scrap and items are lost, and the hero returns to the Scribe Lane

#### Scenario: Process level
- **WHEN** the player sets process level 3 at the yield board
- **THEN** rooms roll with a higher defect density and rewards rise

### Requirement: Save
The game SHALL save one profile in local storage and resume a run after a reload.

#### Scenario: Reload in a run
- **WHEN** the page is reloaded in the middle of a run
- **THEN** the run resumes in the same room with the same seed, health and items

### Requirement: Controls
The game SHALL support keyboard, gamepad and touch with the same actions. Touch buttons SHALL be at least 44 px on the shorter side.

#### Scenario: Phone play
- **WHEN** the game runs at 390 wide
- **THEN** a left stick, the attack, jump, roll and use buttons, the parry and flask buttons and a pause button show, none is cut off, none lies over another, and none is smaller than 44 px

#### Scenario: Phone on its side
- **WHEN** the game runs at 844 by 390
- **THEN** the same controls show at the left and right of the picture, each at least 44 px

#### Scenario: Sound waits for the player
- **WHEN** the title screen is open and no key or touch was made
- **THEN** no sound context exists, and the first key or tap starts the sound

#### Scenario: Small phone at 320
- **WHEN** the game runs at 320 wide
- **THEN** the controls and HUD still fit

#### Scenario: Desktop at 1280
- **WHEN** the game runs at 1280 wide
- **THEN** the picture is scaled by a whole number and the HUD text is readable

### Requirement: Playable slice (round 5)
The page `/hairline/` SHALL play one run through three rooms: the side room at 2.0 um, the plan room at 100 nm after print port P1, and the solid room at 10 nm with Latch-up after print port P2. Each room has enemies. The pattern cache of a room shows when the room is cleared.

#### Scenario: A run
- **WHEN** the player presses Enter on START, kills an enemy with J in the side room, and uses port P1 and port P2
- **THEN** the plan room and the solid room open in turn with the Integrity, the flasks and the kill count carried over, and Latch-up stands in the solid room with its bar on the HUD

#### Scenario: Death and a new sample
- **WHEN** Integrity reaches 0
- **THEN** the death band opens, a press opens the lot report, the save counts the run, and a press starts a new run in the side room with the print patterns kept

#### Scenario: A cleared room
- **WHEN** the last enemy of a room dies
- **THEN** the pattern cache of that room shows, and the print port opens once the pattern is taken

#### Scenario: Latch-up takes damage
- **WHEN** the hero swings the needle at the foot of the stack in the solid room
- **THEN** the Latch-up bar on the HUD goes down

### Requirement: HUD (round 5)
In play the HUD SHALL show Integrity as a bar and a number, the flasks, the carrier tier with its size (A 2.0 um, B 100 nm, C 10 nm), the cells and the scrap. In the solid room it SHALL show the Latch-up bar with three phase marks. The HUD SHALL be drawn at whole pixels of the 480 x 270 picture, and no HUD part SHALL lie over another.

#### Scenario: Damage
- **WHEN** an enemy hits the hero
- **THEN** the Integrity bar and its number fall, and a trail shows the lost part for a short time

#### Scenario: Tier label
- **WHEN** the hero arrives in the plan room through port P1
- **THEN** the HUD reads "B 100 nm"

#### Scenario: Menus
- **WHEN** the player presses the pause key in play
- **THEN** the sim stops and a menu offers resume, settings, controls and the codex

### Requirement: Sound (round 5)
All sound SHALL be made in the browser with the Web Audio API, with no sample file. No sound context SHALL exist before a key or a tap. Each room SHALL have a bed, combat events SHALL have effects, Latch-up SHALL have a theme, and the descent SHALL have a falling tone. The page SHALL go silent when it is hidden. The output SHALL not clip.

#### Scenario: A hit
- **WHEN** the needle hits an enemy
- **THEN** a hit effect plays in the same tick

#### Scenario: Hidden page
- **WHEN** the tab is hidden during play
- **THEN** the sound context is suspended, and a key or a tap does not wake it until the tab shows again

#### Scenario: Volume
- **WHEN** the player sets the volume to 0 in the settings
- **THEN** no sound is heard and the setting is kept in the save

### Requirement: Mouse buttons (user direction, 2026-12-03)
On a desktop, the left mouse button SHALL attack and the right mouse button SHALL parry. The browser menu SHALL stay shut over the game and SHALL open on page controls. Touch and pen input SHALL use the touch controls.

#### Scenario: Left click
- **WHEN** the player presses the left mouse button on the game during play
- **THEN** the hero attacks as with the attack key

#### Scenario: Right click
- **WHEN** the player presses the right mouse button on the game
- **THEN** the hero parries and no browser menu opens

#### Scenario: Click on a page control
- **WHEN** the player clicks a button or a link on the page
- **THEN** the control works and the hero does not attack

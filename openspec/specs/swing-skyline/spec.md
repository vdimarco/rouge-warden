# swing-skyline Specification

## Purpose

Provide uninterrupted sunset flight with assisted swings on flat screens.

## Requirements

### Requirement: Skyline flight
Flat players SHALL be able to fly through a sunset district with a centered chase view and a hand-anchored line.
#### Scenario: Assisted swing
- **WHEN** a player lets the hero dive without input
- **THEN** the line catches before street level and releases into a climb
#### Scenario: Manual release
- **WHEN** the player releases a held swing
- **THEN** the hero enters free flight and can catch again

### Requirement: Continuous swing motion
Skyline SHALL show a continuous hand contact during the swing and varied aerial poses after strong launches in landscape and portrait.
#### Scenario: Consecutive launches
- **WHEN** a player rides two automatic arcs
- **THEN** successive launches use different rotations and the body unfolds above the skyline
#### Scenario: Let go
- **WHEN** a touch or space hold ends on an attached line
- **THEN** the line detaches immediately and recedes while the hero continues flying

### Requirement: Reward controlled launches
Skyline SHALL let players earn extra momentum through a well-timed manual release while preserving unassisted viewing.
#### Scenario: Timed release
- **WHEN** a player releases touch or space while the line shines gold
- **THEN** they gain speed and a streak, with the best streak kept across visits when storage is available
#### Scenario: Trick choice
- **WHEN** a player swipes up or holds the up arrow while releasing on a strong climb
- **THEN** the hero turns a somersault and opens back into flight
#### Scenario: Quiet view
- **WHEN** a player hides the prompts in the pause menu
- **THEN** the view stays clear of scoring text and an automatic swing can continue without input

### Requirement: Living avenue
Skyline SHALL present an animated city in phone portrait and landscape with lighting and sound that respond to the flight.
#### Scenario: Street to waterfront
- **WHEN** the hero drops between buildings and emerges over the river
- **THEN** moving traffic, changing light and the bridge remain visible around the centered hero
#### Scenario: Audio control
- **WHEN** a player pauses or switches sound off
- **THEN** reactive wind and line cues fall silent

### Requirement: Playable Skyline city
The flat mission game SHALL combine Skyline presentation and one-thumb swing gestures with free movement and mission progress.
#### Scenario: Swing with one hand
- **WHEN** a phone player holds the swing control, drags sideways and releases
- **THEN** a real city rope carries them, the drag steers and releasing launches them
#### Scenario: Timed launch
- **WHEN** a held rope is released in its gold window
- **THEN** the release adds momentum with visible feedback, and an upward gesture requests a flip
#### Scenario: Free exploration
- **WHEN** the player moves, jumps, clings or interacts with city activities
- **THEN** the original collision, controls, objectives and saved progress work with the new appearance
#### Scenario: Ride
- **WHEN** the player chooses the automatic ride
- **THEN** the uninterrupted Skyline route and its hold, drag and release controls remain available
#### Scenario: Give the stick priority
- **WHEN** the player moves the stick while also dragging on the Swing pad
- **THEN** the stick controls the heading until the left thumb lifts
#### Scenario: Optional motion aiming
- **WHEN** the player enters the city with touch
- **THEN** the camera starts steady and the Motion button enables tilt aiming

### Requirement: High-rise traversal
The flat game SHALL present an unobstructed city vista and a fluid, unarmed rider with wrist lines.
#### Scenario: Start in the city
- **WHEN** a player starts the mission game on a phone in either orientation
- **THEN** the camera shows the rider above a layered skyline and the opening mission remains playable
#### Scenario: Swing
- **WHEN** a player takes off, catches a line, steers and lets go
- **THEN** the wrist leads the reach, the torso and legs follow the swing and the camera follows travel without covering the rider with a prop
#### Scenario: Handheld props
- **WHEN** a player walks, aims or swings in flat play
- **THEN** the character carries no plunger and can still attach to interactive targets

### Requirement: Readable mission flight
A city chase SHALL make a first intercept achievable with the taught controls, while preserving manual tricks and the assisted ride.
#### Scenario: Chase from the lookout
- **WHEN** a player follows the phone swing prompts in portrait or landscape
- **THEN** the flight approaches the runner, progress and height remain legible, and a reachable catch is distinguished from flying overhead
#### Scenario: Swing through shade
- **WHEN** the rider drops past a sunlit building
- **THEN** the body responds to direction and speed, the light responds to surroundings, and the line leads from the working wrist
#### Scenario: Timed objective
- **WHEN** a player resumes a saved mission or approaches a time trial
- **THEN** the player can prepare before the clock starts and no hidden second mission silently runs
#### Scenario: Touch without sensors
- **WHEN** a touch player denies motion access and builds full focus during combat
- **THEN** the finisher is available and timing cues agree with the selected settings
#### Scenario: Interrupt play
- **WHEN** a player leaves a held swing and returns
- **THEN** city play waits for explicit resume without immediately dropping the held line
#### Scenario: Launch or update
- **WHEN** a player opens either game from the menu, reconnects after an update or lacks graphics support
- **THEN** the device gets current guidance, a coherent playable build or a readable recovery screen

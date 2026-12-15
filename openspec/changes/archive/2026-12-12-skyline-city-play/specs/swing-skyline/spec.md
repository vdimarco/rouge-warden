## ADDED Requirements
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

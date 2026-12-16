# Swing ink rope endpoints

## Purpose
Keep the hand, the visible line and its contact on a structure aligned as the rider and camera move.

## Requirements

### Requirement: Ink rope endpoints remain current
The visible strand and the reported rope endpoints SHALL track the same hand and target through a swing.

#### Scenario: Attached building ink rope
- **WHEN** an attached ink rope is updated with a moving hero hand
- **THEN** reported hand and anchor endpoints reflect that update even though the mesh rope is suppressed.
#### Scenario: Release and inputs
- **WHEN** mouse or keyboard rope input releases
- **THEN** existing detach and alternate-hand behavior remains unchanged.

### Requirement: Continuous swing strand
The chase camera SHALL show one continuous tapered strand per cast, with a light filament and fine ink edge. Motion SHALL follow the physical hand, cast and attachment independently of the screen boundary.

#### Scenario: Fast swing
- **WHEN** a player catches a building on a phone or desktop
- **THEN** the strand starts at the moving hand, ends at the real contact and settles smoothly as tension rises

#### Scenario: After release
- **WHEN** the player lets go
- **THEN** the strand separates from the hand, recoils toward the old contact and fades within 150 ms

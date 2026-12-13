# swing-fluidity Specification

## Purpose

Keep the player and controls legible during phone and desktop traversal.

## Requirements

### Requirement: Smooth traversal
The flat player SHALL animate every update and the chase camera SHALL ease through a catch and release while preserving direct look and immediate obstacle clearance.

#### Scenario: Let go
- **WHEN** a player releases at 22 m/s in an open straight swing at 60 Hz
- **THEN** the change of framing stays below 0.4 m per frame and manual turning still applies in that frame

#### Scenario: Motion
- **WHEN** the player runs or swings in Full
- **THEN** the rig updates between the former 12 Hz key poses and the comic effects remain available

### Requirement: Touch composition
The phone layout SHALL keep the player and aiming lane clear of the introductory controls.

#### Scenario: Rotate and tap
- **WHEN** play opens on a 390 by 844 or 844 by 390 phone and the player touches the city
- **THEN** the touch guidance stays away from the centre, dismisses on touch, and the top controls, score and hearts remain legible

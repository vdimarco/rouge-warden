## ADDED Requirements

### Requirement: Pace the crossing
A full automatic trip SHALL take about 2.5 seconds with gentle acceleration and deceleration. The two covers and the changing landscape SHALL enter and leave gradually.

#### Scenario: Ride from one cover to the next
- **WHEN** a visitor scrolls one step with the wheel, navigation button or keyboard
- **THEN** the ride eases out of the first cover, gives both games time on screen and settles at the next cover in about 2.5 seconds

#### Scenario: Drag part of the way
- **WHEN** a phone user drags, pauses and lets go
- **THEN** the scenery follows the finger and the remaining animation is proportional to the distance left

#### Scenario: Reduce motion
- **WHEN** reduced motion is on
- **THEN** the next cover is still available immediately

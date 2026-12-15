# swing-staging Specification

## Purpose

Keep the figure, swing line and painted city legible in motion across phone and desktop views.

## Requirements

### Requirement: Readable aerial performance
The game SHALL keep the jacket insignia attached to the player and show the swing line tightening from the hand against district-specific city colours.
#### Scenario: Catch
- **WHEN** the player taps on a portrait or landscape phone or holds E on desktop
- **THEN** the line leaves the active hand, its travelling ripple settles under tension, and the player banks through the arc
#### Scenario: City
- **WHEN** the player looks down the starting avenue
- **THEN** the buildings show painted artwork and distinct light and shadow, with usable windows and targets still visible

### Requirement: Swing choreography
The hero SHALL carry movement through catches and releases without losing contact with the loaded line.

#### Scenario: Hold and let go
- **WHEN** the player holds a line through the swing on desktop or touch and releases
- **THEN** the trailing leg extends, one knee drives up, and the arms open as the line unloads

#### Scenario: Falling
- **WHEN** the same fall starts at different game clock times
- **THEN** changes in downward velocity do not introduce jumps in free arm motion

# swing-presentation Specification

## Purpose

Coordinate the city, camera, HUD and drawn effects around the trajectory of the player.

## Requirements

### Requirement: Coherent motion
The game SHALL stage motion effects around the action and keep the centre clear during flight on desktop and phones.

#### Scenario: Launch and return
- **WHEN** a player swings with E or a phone tap in Full
- **THEN** a fast arc draws tapered strokes behind the shoes, the desktop checklist condenses in flight and returns on landing, and the phone retains its progress chip

#### Scenario: Frame rates
- **WHEN** the same straight path is sampled at 30, 60 and 120 Hz
- **THEN** the trail lengths agree within one spacing interval and no trail spans a teleport

#### Scenario: Comfort
- **WHEN** a player selects Calm or Off during a burst
- **THEN** the burst and shoe ribbons clear and do not replay when Full returns

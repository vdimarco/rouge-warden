# swing-electric-ink Specification

## Purpose

Keep the hero readable against a multi-colour skyline and communicate speed and heavy hits through drawn effects.

## Requirements

### Requirement: Printed city and motion
The game SHALL distinguish shaded towers with coloured inks and show short drawn trails on fast airborne movement in Full flat play.

#### Scenario: Launch
- **WHEN** a player leaves the roof with E or a touch swing in Full on desktop or phone
- **THEN** the skyline has distinct colour planes and the moving shoes trace the arc without obscuring the target

#### Scenario: Rest and comfort
- **WHEN** the player lands or uses Calm or Off
- **THEN** shoe trails disappear and Calm and Off suppress the impact flash

#### Scenario: Combat
- **WHEN** a nearby enemy winds up and the player lands a heavy hit in Full
- **THEN** a contrasting warning appears over the head and the hit briefly breaks into radial printed shards

# Full Swing adaptive flat rendering

## Purpose
Keep flat play responsive under changing load while preserving proven detail levels and native interface resolution.

## Requirements

### Requirement: Responsive flat rendering under sustained load
Active flat gameplay SHALL trial a smaller 3D buffer after sustained mean frame intervals over 25 ms, retain it only with at least 10% improvement, and never go below half its original linear resolution.

#### Scenario: Sustained GPU load
- **WHEN** three seconds of active gameplay average over 25 ms per frame with a majority of intervals over 25 ms
- **THEN** the drawing ratio falls 15%, bounded at half its starting ratio
- **AND** camera aspect and native DOM interface remain unchanged

#### Scenario: CPU or presentation limit
- **WHEN** the next comparable window fails to improve mean frame intervals by 10%
- **THEN** the prior ratio is restored and further reductions wait for the next playthrough or viewport reset

#### Scenario: Another attempt
- **WHEN** a flat player begins another mission or Gauntlet run on desktop or touch
- **THEN** measurement restarts with the last proven detail level and no data from an unfinished trial

#### Scenario: Detail recovery
- **WHEN** a reduced buffer runs smoothly for a sustained period
- **THEN** try a single step toward native detail and roll back a harmful step without oscillating

#### Scenario: Inactive and XR gameplay
- **WHEN** gameplay is hidden, held, paused or XR-presenting
- **THEN** it cannot trigger a flat resolution change and breaks timing continuity

#### Scenario: Window resize
- **WHEN** the flat viewport changes dimensions
- **THEN** the original bounded device ratio is restored and sampling restarts

#### Scenario: Release evidence
- **WHEN** proposed for release
- **THEN** matched hardware FPS, frame-time tails, long frames and input-to-submit measurements, visual evidence and current review/checks justify release
- **AND** remaining failures and affected-browser limits remain disclosed

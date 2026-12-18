# swing-anchor-integrity Specification

## Purpose

Ensure every assisted swing has physical support and every catch or missed cast preserves continuous travel.

## Requirements

### Requirement: Supported swings and continuous travel
Every automatic player swing SHALL use a reachable solid structure. A missed swing SHALL preserve free movement. Hand-offs SHALL preserve the rider's position.

#### Scenario: No attachment nearby
- **WHEN** either wrist tries to catch over open water or high outside the city's reach using keyboard, mouse, controller or touch
- **THEN** no line, attachment, launch or kick is produced
- **AND** the rider falls with unchanged momentum and gets miss feedback

#### Scenario: Real contact
- **WHEN** holding Swing in range of a usable face, antenna, reachable roof or crane
- **THEN** the anchor is on that structure and the other wrist cannot latch onto the same building
- **AND** a missed second attempt keeps the held line

#### Scenario: Lesson swing from the start roof
- **WHEN** holding Swing in chase view on the start roof while the gold-ring tower is inside rope range and farther than 16 body-heights
- **THEN** a rope attaches within 0.6 s and the attach point stays within 16 body-heights, aimed at that tower
- **AND** a cast over open water or high outside the city still attaches nothing

#### Scenario: Opening pursuit
- **WHEN** playing the pursuit in portrait or landscape
- **THEN** the first two launches still use the real descending hoists and timed releases reach the street crew

#### Scenario: Skyline catch
- **WHEN** the rider catches on manual or automatic play
- **THEN** forward travel is continuous through the catch and the line reaches a solid facade or pier

#### Scenario: An intervening wall
- **WHEN** the assisted arc points inside a tower or onto a roof hidden by its front wall
- **THEN** the line catches the near surface before the hidden point

#### Scenario: Recovering near shore
- **WHEN** a neutral touch cast near the waterfront misses in the direction of travel
- **THEN** it can catch a high wall inland only through a clear ray within normal reach
- **AND** directed taps and first person retain their aim

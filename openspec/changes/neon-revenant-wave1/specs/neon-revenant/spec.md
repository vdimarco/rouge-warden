## ADDED Requirements

### Requirement: Boss break bar
Each boss SHALL have a break bar that only charged hits, parries and slams can fill to the top.

#### Scenario: Light hits alone
- **WHEN** the player only uses light hits and rolls
- **THEN** the bar stops below full and the boss is never broken

#### Scenario: A full bar
- **WHEN** a charged hit fills the bar
- **THEN** the boss is stunned for about 3 seconds and takes critical damage

### Requirement: Cold open
A first visit SHALL start play without a title screen.

#### Scenario: First visit
- **WHEN** a new player presses a key or taps the game
- **THEN** the run starts in the Undercroft and the first prompt is shown

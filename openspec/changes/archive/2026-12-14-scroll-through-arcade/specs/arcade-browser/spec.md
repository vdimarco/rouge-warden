## ADDED Requirements

### Requirement: Scroll through the arcade

The browser SHALL give each game a full-screen stop with a narrative hook, a play action, its position and a preview of the following destination. Players SHALL be able to navigate vertically by touch, wheel, buttons or keyboard without opening a game. The cover strip SHALL be available from the position control.

#### Scenario: A summer afternoon at the lake

- **WHEN** a player arrives at the first stop on a phone or desktop
- **THEN** Reel It In shows blue water, green pines, a sunny afternoon and a matching cover in the game index

#### Scenario: Advancing through scenes

- **WHEN** a player scrolls down from the lake and then up from Shore of the Ancients
- **THEN** the journey advances one stop and returns, updating the artwork, position, next destination and play link without launching a game

#### Scenario: Jump to a cover

- **WHEN** a player chooses a cover or a search result
- **THEN** the selected game becomes the current stop and the next vertical gesture proceeds from that game

#### Scenario: Reduced motion

- **WHEN** reduced motion is enabled
- **THEN** the browser skips the animated transition and ambient motion while all navigation remains available

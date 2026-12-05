## ADDED Requirements

### Requirement: The home fits small windows
The collection buttons and All Games SHALL fit the window at every supported size, so no control is cut off, covered or pushed past the edge, and the machines keep their height.

#### Scenario: Collection buttons in an 800x600 window
- **WHEN** the arcade home opens in a window 800x600
- **THEN** the seven collection buttons sit on one row, each at least 44px tall, and the marquees of Light Years Home, Ahead of the Light and Frostwing show their whole title on one or two lines with nothing cut

#### Scenario: The end of All Games on a phone
- **WHEN** a player scrolls All Games to the end at 360x740
- **THEN** the last tile is wholly below the sticky header and inside the window

#### Scenario: The All Games header on a phone
- **WHEN** All Games opens at any width from 320 to 900px
- **THEN** the board does not scroll sideways, every rank button, the search box, Close and Menu are on screen and at least 44px tall, and no control covers the board's title where the title shows

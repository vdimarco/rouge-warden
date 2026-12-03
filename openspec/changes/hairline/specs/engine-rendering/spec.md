## ADDED Requirements

### Requirement: Pixel-exact output
The game SHALL render the world to a 480x270 target and show it with an integer scale and nearest filtering. It SHALL NOT smooth or blur the pixel grid.

#### Scenario: Full HD window
- **WHEN** the window is 1920x1080
- **THEN** the picture is scaled 4x, every game pixel is a 4x4 block, and edges are hard

#### Scenario: Phone width 390
- **WHEN** the window is 390 wide in portrait
- **THEN** the picture uses the largest whole scale that fits, shows bars, and no pixel is blurred

#### Scenario: Camera movement
- **WHEN** the camera moves by a fraction of a pixel
- **THEN** pixels do not shimmer, and the picture moves in whole pixels

### Requirement: No character sprite sheets
Characters, enemies and the boss SHALL be drawn live from shapes and parts. They SHALL be lit, with a normal per pixel.

#### Scenario: Light moves past the hero
- **WHEN** a coloured light passes the hero
- **THEN** the lit side of the hero changes with the light direction and a 1 px rim shows on the back edge

### Requirement: Palette limit
Each biome SHALL use its own palette from `ART_DIRECTION.md` plus the shared set. Final colours SHALL come only from those.

#### Scenario: Biome 1 frame
- **WHEN** a frame of biome 1 is captured
- **THEN** every pixel colour is in the biome 1 palette or the shared palette

### Requirement: Outline and silhouette
Characters and interactables SHALL have a 1 px outline from depth jumps. The hero SHALL read as a cream square with an amber antenna pixel at 6x6 px.

#### Scenario: Hero among enemies
- **WHEN** the hero stands in a room with all four enemy types
- **THEN** the hero is the only boxy shape with an antenna, and each enemy is a spiky ball, a round hole, a ring or a comet

### Requirement: Three views, one renderer
The game SHALL provide a side view (tier A), a top down view (tier B) and a 3D view (tier C). All SHALL share the G-buffer, the lights, the post passes and the palette.

#### Scenario: Same look across views
- **WHEN** the player moves from tier A to tier B to tier C
- **THEN** the hero keeps its colours and shape, and the pixel size, outline and bloom style stay the same

### Requirement: View transition
When the player uses a print port, the game SHALL show a carrier print scene of 2 to 3 seconds, swap the view under an exposure flash, and show a card with the new tier and its size.

#### Scenario: First shrink
- **WHEN** the player uses port P1 with `shrink_1`
- **THEN** a violet sweep crosses the screen, the view dissolves by dither and zoom to the plan view, no pop is seen, and the card reads "TIER B: PLAN VIEW. 60 nm"

#### Scenario: Repeat shrink
- **WHEN** the player has used a print port before and presses skip
- **THEN** the scene ends within 0.5 seconds and the new view is ready

### Requirement: Graphics recovery
The game SHALL survive a lost WebGL context and a resize.

#### Scenario: Context lost
- **WHEN** the browser loses the WebGL context and restores it
- **THEN** the game pauses, rebuilds its resources, and resumes in the same room

### Requirement: Test mode
The game SHALL support `?test`, which steps game time by a fixed step and allows pixel reads.

#### Scenario: Software WebGL
- **WHEN** the page runs in headless Chromium with software WebGL and `?test`
- **THEN** a script can step N frames and read a frame without waiting for wall time

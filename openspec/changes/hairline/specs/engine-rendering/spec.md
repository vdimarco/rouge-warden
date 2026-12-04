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

### Requirement: Flat steps, dither only in bands
Surfaces SHALL be shaded in flat ramp steps. The ordered dither SHALL appear only in a narrow band at the boundary between two ramp steps, about a quarter of a step wide. No surface SHALL be a full-area checker.

#### Scenario: Flat lit floor
- **WHEN** a 16x16 px area of a floor under even light is read
- **THEN** at most a quarter of its pixels differ from the main colour

#### Scenario: Gradient across a wall
- **WHEN** a light falls off across a wall
- **THEN** the wall shows flat bands of colour with a thin dithered edge between two bands

### Requirement: Outline and silhouette
Characters and interactables SHALL have a 1 px outline from depth jumps. Level pieces SHALL follow one outline rule. The hero SHALL read at a quarter of its size as a cream block with a cyan bar and one amber antenna pixel.

#### Scenario: Hero among enemies
- **WHEN** the hero stands in a room with all four enemy types
- **THEN** the hero is the only boxy shape with an antenna, and each enemy is a spiky ball, a round hole, a ring or a comet

### Requirement: Three views, one renderer
The game SHALL provide a side view (tier A), a top down view (tier B) and a 3D view (tier C). All SHALL share the G-buffer, the lights, the post passes and the palette.

#### Scenario: Same look across views
- **WHEN** the player moves from tier A to tier B to tier C
- **THEN** the hero keeps its colours and shape, and the pixel size, outline and bloom style stay the same

### Requirement: The descent is the shrink transition
When the player uses a print port, the game SHALL play the descent. The descent SHALL be one continuous log-scale zoom into a feature on screen, of about 3 seconds. The hero SHALL keep its size on screen while the world grows. A ruler SHALL show the real scale and count down. A card SHALL show the new tier and its size.

#### Scenario: First shrink
- **WHEN** the player uses port P1 with `shrink_1`
- **THEN** the camera dives into the bond pad, the ruler counts down from the 10 um range to the 100 nm range, the hero stays 20 px wide, a window to the plan view opens under the hero and grows to the whole screen before the palette changes, the hero is re-printed from the feet up, no flash and no pop is seen, and the card reads "TIER B: PLAN VIEW. 100 nm"

#### Scenario: First descent of a save
- **WHEN** the player shrinks for the first time in a save
- **THEN** a lead-in shot of the hair (70 um, 175 px across at 400 nm per px) plays for 1.4 s before the 3 s zoom, with the carrier drawn to scale (5 px) and a true scale bar

#### Scenario: Labels at 480 x 270
- **WHEN** any frame of a descent is shown, down or up
- **THEN** no HUD text touches another text, a mark, the hero or the tier card, and none leaves the screen

#### Scenario: Going back up
- **WHEN** the player de-prints at a port used before
- **THEN** the same hop plays in reverse

#### Scenario: Repeat shrink
- **WHEN** the player has used a print port before and presses skip
- **THEN** the scene ends within 0.5 seconds and the new view is ready

### Requirement: The descent swaps the view with no flash
During the descent, the view SHALL swap to the next tier with no full-screen flash. The next tier SHALL show in a window on the surface under the hero before the swap. The game SHALL print the hero again part by part from the feet up.

#### Scenario: Window opens before the swap
- **WHEN** the descent zooms in toward the next tier
- **THEN** a window under the hero shows the next tier before the palette changes
- **AND** the window grows to the whole screen, and no frame shows a full-screen flash

#### Scenario: Hero is printed again
- **WHEN** the view has swapped to the next tier
- **THEN** the hero appears part by part from the feet up

### Requirement: Descent zoom hops follow the carrier scale
The descent SHALL zoom by the carrier size hops in `SCALE.md`: 20x from tier A to tier B and 10x from tier B to tier C. The game SHALL NOT use the 30 tick dither dissolve alone for a tier change in normal play.

#### Scenario: Tier A to tier B
- **WHEN** the player shrinks from tier A to tier B
- **THEN** the carrier grows 20x on screen during the zoom

#### Scenario: Tier B to tier C
- **WHEN** the player shrinks from tier B to tier C
- **THEN** the carrier grows 10x on screen during the zoom

#### Scenario: No dissolve-only tier change
- **WHEN** the player changes tier in normal play
- **THEN** the game plays the descent zoom, and a dither dissolve alone does not replace it

### Requirement: Graphics recovery
The game SHALL survive a lost WebGL context and a resize.

#### Scenario: Context lost
- **WHEN** the browser loses the WebGL context and restores it
- **THEN** the simulation does not step while the context is lost, the game rebuilds its resources, and it resumes in the same room with the same state

### Requirement: Test mode
The game SHALL support `?test`, which steps game time by a fixed step and allows pixel reads.

#### Scenario: Software WebGL
- **WHEN** the page runs in headless Chromium with software WebGL and `?test`
- **THEN** a script can step N frames and read a frame without waiting for wall time

#### Scenario: Normal play has no test hooks
- **WHEN** the page runs without `?test`
- **THEN** `window.__hl` does not exist, and keys 1, 2 and 3 do not change the view

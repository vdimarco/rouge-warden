## ADDED Requirements

### Requirement: Lit pixels with coloured lights
The game SHALL light every pixel with normal-mapped point and spot lights. A light SHALL have a position, colour, radius, intensity and a shadow flag.

#### Scenario: Copper wire near a cyan light
- **WHEN** a cyan light sits near a copper wire in biome 1
- **THEN** the wire shows a cyan-tinted highlight on the near side and keeps its copper tone on the far side

### Requirement: Shadows
Solid walls and tiles SHALL cast shadows from shadowed lights. Soft edges SHALL widen with distance from the blocker.

#### Scenario: Hero in a lit room
- **WHEN** the hero stands between a lamp and a wall
- **THEN** the hero's shadow falls on the wall with a soft edge, and the shadow moves as the hero moves

### Requirement: Dark rooms stay readable
Ambient light SHALL never fall below 12% of albedo. The hero SHALL carry a faint light.

#### Scenario: Darkest room
- **WHEN** the darkest room of the slice is shown
- **THEN** its mean luminance is above 8% and the hero is still the brightest warm shape

### Requirement: Emissive glow
Emissive pixels SHALL feed bloom in low-res space and add light to neighbours.

#### Scenario: Hero visor
- **WHEN** the hero stands in a dark corridor
- **THEN** the cyan visor panel glows with a brighter core and a chunky halo that stays cyan

### Requirement: Flat light steps (round 4)
Light SHALL fall off in flat ramp steps. Dither SHALL appear only in a band at most 2 px wide where two steps meet. A halo round a lamp SHALL be flat rings with no dither. A lit shape SHALL keep its shading under a strong lamp: the lit colour SHALL stop at the top step of its ramp.

#### Scenario: Lamp pool on a wall
- **WHEN** a lamp lights a flat wall in the side view
- **THEN** the pool shows flat steps, and the dithered line between two steps is 2 px wide or less

#### Scenario: Hero under the stage lamp
- **WHEN** the hero stands in the pool of the stage lamp
- **THEN** its body still shows light, mid and dark tones and no part is pure white

### Requirement: Key light shadows (round 4)
The top down view and the 3D view SHALL have one key light. Raised pieces SHALL throw a hard-edged shadow in its direction, two ramp colours darker than the lit surface, with no dither. The shadow length SHALL follow the height of the piece.

#### Scenario: Block on the plan floor
- **WHEN** the plan room is shown with the key light travelling to the lower left
- **THEN** the free block, the frame and the hero each throw a hard shadow to the lower left, and the floor to the upper right of the block is not shaded

### Requirement: Beam of light (round 4)
A lamp SHALL be able to throw a beam: a cone in 2 or 3 flat steps on the wall behind it, with a pool of light where it meets the floor.

#### Scenario: Stage lamp in the side view
- **WHEN** the side room is shown
- **THEN** a teal beam in three flat steps falls from the lamp to the stage, nothing crosses it, and the stage top shows a warm pool

### Requirement: Top down lights
In the top down view, lights SHALL sit above the floor. Tall objects SHALL cast longer shadows than low ones.

#### Scenario: Power rail and pad
- **WHEN** a lamp lights a bond pad and a flat wire in biome 2
- **THEN** the pad casts a long shadow and the wire casts a short drop shadow

### Requirement: 3D lights
In the 3D view, one light SHALL cast a shadow map shadow and small lights SHALL use contact shadows or none.

#### Scenario: Fin canyon
- **WHEN** the hero walks between two fins
- **THEN** a fin throws a shadow on the oxide floor and the HfO2 skin glows

### Requirement: Quality ladder
The game SHALL offer Low, Medium and High lighting. It SHALL drop one level if the 30-frame average of the frame work time stays above 12 ms for 2 seconds. The work time is the time the game spends in update and draw for one frame. It SHALL NOT be the interval between frames, which is 16.7 ms on every 60 Hz display.

#### Scenario: Slow laptop
- **WHEN** the frame work time stays above 12 ms for 2 seconds on High
- **THEN** the game drops to Medium, the pixel grid does not change, and a small icon shows the new level

#### Scenario: Fast machine on a 60 Hz display
- **WHEN** each frame takes 4 ms of work and frames arrive every 16.7 ms
- **THEN** the game stays on High

#### Scenario: Player choice
- **WHEN** the player picks Low in settings
- **THEN** the game keeps Low until the player changes it

### Requirement: Frame budget
Lighting and post passes SHALL stay under 5 ms of GPU time at High on a mid laptop iGPU (to be measured).

#### Scenario: Perf HUD
- **WHEN** the perf HUD is on
- **THEN** it shows per-pass times and flags any pass over its budget

# Neon Stack runner

## Requirements

### The stacked runner stays visible and keeps its colours

At tilt 55, yaw 0, 90, 180 and 270, the idle runner is visible in all eight headings. Within two tiles of a lit sign the figure keeps its own colours and gains a 1 px ring in that sign's colour. The ring goes around the figure. Crouch, hack and spotted, with the heist off, cover the same screen height as the stack at that yaw.

#### Scenario: Eight headings

- GIVEN seed 4, 390×844, tilt 55, the runner at (2.5, 5.2), pose idle
- WHEN the heading is 0, 45, 90, 135, 180, −135, −90 or −45
- AND the yaw is 0, 90, 180 or 270
- THEN the ochre pixel count is at least three quarters of the count at heading 0 for that yaw

#### Scenario: A sign tints the ring, not the body

- GIVEN the runner stands 1.15 tiles north of the cross sign and that sign is lit
- WHEN the frame is drawn at yaw 0, 90, 180 or 270
- THEN body pixels outnumber sign-green pixels
- AND sign-green is between 4% and 22% of body plus green
- AND at least 12 of 16 bearings from the body centre hit the ring
- AND the green centroid sits within 5 art pixels of the body centre

#### Scenario: Flat cards match the stack's screen span

- GIVEN the heist is off, tilt 55, yaw 90, pose hack or spotted
- WHEN the card is placed
- THEN its opaque box projects to the same screen top and bottom as the stack's corners

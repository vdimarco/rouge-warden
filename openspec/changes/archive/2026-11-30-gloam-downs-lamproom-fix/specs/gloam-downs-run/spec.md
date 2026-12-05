## MODIFIED Requirements

### Requirement: The hall's life and sound
The hall SHALL have life from `life.js` (dust, embers, the well's water, haze, the lanterns and lamps as lamps that brighten near the lamplighter, and glints that wake at a station; at most 1,200 dabs) and a bed from `beds.js` (a room tone, placed drips and crackles, and near voices that fade out at their edge), with the Lamp-room's music.

#### Scenario: Life and bed in the hall
- **WHEN** the hall shows for 10 s
- **THEN** life draws at most 1,200 dabs, a shelf lamp within 4 m is brighter than one 8 m away, and the bed's level is under the music's. Check: Node test `gloam-downs-life.test.mjs`, and `node qa/lab/gloam-downs-music-demo.mjs beds`.

#### Scenario: A near voice has no step at its edge
- **WHEN** the lamplighter walks out from the Ember bell, the well, the kiln or a fire past the edge of its voice
- **THEN** the voice's gain falls by less than 0.01 a centimetre and reaches -60 dB at the edge; the blade rack's one-shot chink keeps its level. Before: the bell's hum was -8 dB at 4.0 m and silent at 4.01 m. Check: Node test `gloam-downs-sound.test.mjs` ("no step at a voice's edge").

### Requirement: The Lamp-room by lamplight
The Lamp-room SHALL read as a lamp-lit stone hall with the run door as its landmark: a calm dark floor, warm pools under the lanterns and fires, a dark plank door framed by light, and a lamp road out from the terrace. Lit walls SHALL keep their stone. No beam SHALL cross the hall over the head. It SHALL keep the Sunken Gaol's look and copy nothing from another game. No station SHALL move.

#### Scenario: The door is the goal at the start
- **WHEN** the hall loads with a new save at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720
- **THEN** the run door's box is in the frame, its crown (the arch and the crown lamp) is at least 1.4 times as bright as the frame, and its planks are darker than the crown. Before (first pass): the planks were a pale panel with red stripes. Check: e2e `gloam-downs-hall-look.e2e.mjs`.

#### Scenario: The light runs toward the door
- **WHEN** the hall loads with a new save at 1280x720
- **THEN** the top third of the start view is brighter than the bottom third, and red over blue is 0.06 or more. Before the first pass: 0.236 on top, 0.292 at the bottom; first pass: red over blue 0.058. Check: e2e `gloam-downs-hall-look.e2e.mjs`.

#### Scenario: A station sits in its own light
- **WHEN** the lamplighter walks to the kiln, the Ember bell, the run door, the trophy wall and the map table at 1280x720
- **THEN** each object keeps its shape and colour (the kiln a stone hood with a fire, the bell a bell in its frame, the door dark planks with bands and a ring), no band or row of discs runs over the view, and no light lies over the figure. Check: the station shots at device scale 2 (`final/` in the session scratch folder), looked at one by one.

#### Scenario: The hall grows warmer with the save
- **WHEN** the save has a kindled count of 7 and 12 runs
- **THEN** five of the six hall cressets burn, the door's jamb holds two groups of five scratches, and 4% or more of the 1280x720 start view changes against a new save; a new, old or empty save shows none and does not throw. Check: Node test `gloam-downs-hub.test.mjs` and e2e `gloam-downs-hall-look.e2e.mjs`.

#### Scenario: The terrace leads out
- **WHEN** the lamplighter stands on the terrace
- **THEN** four lamp posts stand on the moor before it, each with a lamp that life gives a halo and moths, and no flat green squares show. Check: Node test `gloam-downs-life.test.mjs` (the road lamps' halos, no fireflies) and the terrace shot.

#### Scenario: The hall stirs, and holds still with reduced motion
- **WHEN** the hall shows, and again with reduced motion
- **THEN** life draws haze, dust by the pane window and a swaying core at each lantern, at most 1,200 dabs and none in fire slots 34 to 37, and a station's glints wake while the lamplighter stands at it; with reduced motion nothing of life sways, falls, wanders, bobs or rises, the yaw never turns by itself, and 1% or fewer of the start view's pixels change over 0.5 s. Check: Node test `gloam-downs-life.test.mjs`, e2e `gloam-downs-life.e2e.mjs`, `gloam-downs-camera-calm.e2e.mjs hallrm` and `gloam-downs-hall-look.e2e.mjs`.

#### Scenario: The hall sounds like where you stand
- **WHEN** the lamplighter stands by the kiln, by the Ember bell, by the blade rack, and on the mat
- **THEN** the kiln's roar is louder and to the right by the kiln and silent from the mat, the bell hums only within 4 m, the blade rack chinks once within 2 m, and gain and pan settle over about 0.3 s; the sound stops when the page is hidden. Check: Node test `gloam-downs-sound.test.mjs` and `node qa/arcade/quiet.mjs --only=lab/gloam-downs-hall`. Audio was not judged by ear.

### Requirement: The hall's budget and load
The hall SHALL hold at most 210,000 splats (160,000 scenery, 46,000 growth objects), download at most 0.42 MB gzip with a walk file of at most 4 KB, and bake in at most 20 s. On the phone profile (1.6 Mbit/s, 150 ms, CPU slowed 4 times) its first frame SHALL come within 4.0 s cold and 1.5 s warm.

#### Scenario: The budget
- **WHEN** `lamproom` is baked
- **THEN** its counts and sizes are inside the budget, and the other places bake byte for byte as before. Check: `node games/gloam-downs/bake.mjs lamproom --check`, and `node games/gloam-downs/bake.mjs all --worlds <dir>` compared with the committed files.

#### Scenario: The phone load
- **WHEN** the hall loads on the phone profile with an empty cache, and again with a warm one
- **THEN** the first frame comes within 4.0 s and 1.5 s. Check: e2e `gloam-downs-hub.e2e.mjs`. No real phone runs here.

### Requirement: The Lamp-room keeps the mouse free
In the Lamp-room no click SHALL ask for the pointer lock, whatever the Mouse lock setting, and closing a station's card SHALL not take the mouse. A click on a station within 3 m SHALL open it every time, and the card SHALL stay open until the lamplighter walks more than 3.4 m off. The hint SHALL say "Hold the right button and drag to look".

#### Scenario: Open, close and open again
- **WHEN** at 1280x720 and 800x600 with Mouse lock on, the player clicks empty floor, clicks the well 2 m away, clicks Close, and clicks the well again
- **THEN** no request for the lock goes out, each click on the well opens it, and Close leaves the cursor. Before: Close took the mouse, and the next click on the well attacked instead. Check: e2e `gloam-downs-camera-calm.e2e.mjs hall`.

#### Scenario: A click from near the edge of reach
- **WHEN** at 1280x720 the player clicks the well from 2.8 m
- **THEN** the well's card opens and is still open 0.4 s later. Before: from 2.5 to 3 m the card opened and shut on the next frame (`USE.shut` was 2.5 m, under the 3 m click). Check: e2e `gloam-downs-hub.e2e.mjs` (mouse) and Node test `gloam-downs-hub.test.mjs` (`USE.shut > USE.click`).

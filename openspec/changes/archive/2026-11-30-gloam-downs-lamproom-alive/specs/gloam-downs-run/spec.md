## ADDED Requirements

### Requirement: The Lamp-room by lamplight
The Lamp-room SHALL read as a lamp-lit stone hall with the run door as its landmark: a calm, dark floor with a worn strip from the mat to the door; a warm pool of light under each station's lantern, the sconces, the kiln and the fires, with darker floor between them; amber lanterns; the door under a crown lamp between two cressets, lit down its planks, with the widest pool before it; the Keeper's Lamp hung over the map table; and a cool moon beam through the pane window onto the floor. It SHALL keep the Sunken Gaol's stone, fire and painted look and copy nothing from another game. No station SHALL move.

#### Scenario: The door is the goal at the start
- **WHEN** the hall loads with a new save, at 1280x720, 390x844, 844x390, 800x600, 360x640 and 320x640
- **THEN** the run door's box (its corners projected by `__gloam.project`) is inside the frame, and at 1280x720 its mean luminance is at least 1.4 times the frame's and it falls in the brightest cell of a 4x4 grid. Before: the door's top was out of the 1280x720 frame. Check: the start shots at device scale 2 and `measure.py` (session scratch folder), numbers in tasks.md.

#### Scenario: The light runs toward the door
- **WHEN** the hall loads with a new save at 1280x720
- **THEN** the top third of the start view is brighter than the bottom third, and the bottom tenth is no brighter than the middle. Before: 0.236 on top, 0.292 at the bottom, the bottom tenth the brightest (0.336). Check: `measure.py` on the start shot.

#### Scenario: A station sits in its own light
- **WHEN** the lamplighter walks to each of the 12 stations with keys at 1280x720, 390x844 and 844x390
- **THEN** each shot shows the station's object, the lamplighter is drawn whole (no light lies over the figure), and no rafter or lamp covers the figure. Check: the station shots at device scale 2 (`after/` in the session scratch folder), looked at one by one.

#### Scenario: The hall grows warmer with the save
- **WHEN** the save has kindled items, patterns, an unlock, a key and Ember 2 (kindled count 7), and 12 runs
- **THEN** five of the six hall cressets burn and the door's jamb holds two groups of five scratches; a new save shows none, and an old or empty save shows none and does not throw. Check: Node test `gloam-downs-hub.test.mjs` ("the hall cressets light as the save grows"), and the grown start shot.

#### Scenario: The hall stirs, and holds still with reduced motion
- **WHEN** the hall shows, and again with reduced motion
- **THEN** life draws haze, dust only in the two moon beams, fireflies only on the terrace, and a swaying core at each lantern and the Keeper's Lamp, at most 1,200 dabs and none in fire slots 34 to 37; standing at a station wakes its glints (the map table's route lamps one after another); with reduced motion nothing of life sways, falls, wanders, bobs or rises, and the yaw never turns by itself. Check: Node test `gloam-downs-life.test.mjs` (the Lamp-room check), e2e `gloam-downs-life.e2e.mjs`, e2e `gloam-downs-camera-calm.e2e.mjs hallrm`, and the reduced-motion start shots 0.5 s apart.

#### Scenario: The hall sounds like where you stand
- **WHEN** the lamplighter stands by the kiln, by the Ember bell, by the blade rack, and on the mat
- **THEN** the kiln's roar is heard louder and to the right by the kiln and not at all from the mat, the bell hums only within 4 m, the blade rack chinks once on coming within 2 m, and gain and pan settle over about 0.3 s; the hall's sound stops when the page is hidden and comes back when shown. Check: Node test `gloam-downs-sound.test.mjs` ("the hall's bed follows the lamplighter") and `node qa/arcade/quiet.mjs --only=lab/gloam-downs-hall`. Audio was not judged by ear.

## MODIFIED Requirements

### Requirement: The hall's life and sound
The hall SHALL have life from `life.js` (dust in the torch light, the kiln's fire, the well's water, haze, dust in the moon beams, fireflies on the terrace, the lanterns and the Keeper's Lamp as lamps that sway and brighten near the lamplighter, and glints that wake at a station, at most 1,200 dabs) and a bed from `beds.js` (a room tone, a drip at the well and the kiln's crackle placed by where the lamplighter stands, and near voices: the bell's hum, the well's water, the kiln's roar, the fires at the front and over the door, and the blade rack's chink), with the Lamp-room's music.

#### Scenario: Life and bed in the hall
- **WHEN** the hall shows for 10 s
- **THEN** life draws at most 1,200 dabs, a shelf lamp within 4 m is brighter than one 8 m away, and the bed's level is under the music's. Check: Node test `gloam-downs-life.test.mjs`, and `node qa/lab/gloam-downs-music-demo.mjs beds`.

### Requirement: The hall's budget and load
The hall SHALL hold at most 210,000 splats (160,000 scenery, 46,000 growth objects), download at most 0.425 MB gzip with a walk file of at most 4 KB, and bake in at most 20 s. On the phone profile (1.6 Mbit/s, 150 ms, CPU slowed 4 times) its first frame SHALL come within 4.0 s cold and 1.5 s warm.

#### Scenario: The budget
- **WHEN** `lamproom` is baked
- **THEN** its counts and sizes are inside the budget, and the other places bake byte for byte as before. Check: `node games/gloam-downs/bake.mjs lamproom --check`, and `node games/gloam-downs/bake.mjs gaol` compared with the committed files.

#### Scenario: The phone load
- **WHEN** the hall loads on the phone profile with an empty cache, and again with a warm one
- **THEN** the first frame comes within 4.0 s and 1.5 s. Check: e2e `gloam-downs-hub.e2e.mjs`. No real phone runs here.

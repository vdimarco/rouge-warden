## MODIFIED Requirements

### Requirement: The Lamp-room by lamplight
The Lamp-room SHALL read as a lamp-lit stone hall with the run door as its landmark: a calm dark floor, warm pools under the lanterns and fires, a dark plank door framed by light, a lit way of lamp posts to the door, and a lamp road out from the terrace. The middle of the start view SHALL not be its dark hole. Lit walls SHALL keep their stone. No beam SHALL cross the hall over the head. It SHALL keep the Sunken Gaol's look and copy nothing from another game. No station SHALL move.

#### Scenario: The door is the goal at the start
- **WHEN** the hall loads with a new save at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720
- **THEN** the run door's box is in the frame, its crown (the arch and the crown lamp) is at least 1.4 times as bright as the frame, and its planks are darker than the crown. Before (first pass): the planks were a pale panel with red stripes. Check: e2e `gloam-downs-hall-look.e2e.mjs`.

#### Scenario: The middle of the start view is lit
- **WHEN** the hall loads with a new save at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720
- **THEN** four short dark posts line the floor between the well and the map table, each with an amber lantern on its top and a warm pool under it; the centre of the frame is at least as bright as the frame and under 1.6 times it; no lantern covers the map table; no mint flecks show by the lanterns. Before: the middle was 0.191 against a frame of 0.211 at 1280x720, and 0.183 against 0.211 at 844x390. First pass: a far lamp sat on the map table's corner, and 512 mint pixels showed in the middle of the 1280x720 view. Check: e2e `gloam-downs-hall-look.e2e.mjs` ("the middle is no dark hole and no blown spot", and "the lanterns stand clear of the map table, and no mint flecks": each lantern's disc through `__gloam.project` outside the table's box, and 8 or fewer mint pixels round the lanterns on a shot with the buttons hidden), Node test `gloam-downs-life.test.mjs` (a halo and no moth at each lit way lamp), and the start shots at device scale 2 looked at.

#### Scenario: The bake's start view has no dark middle
- **WHEN** `lamproom` is baked with `--check`
- **THEN** the middle band of the CPU start view, less the lamplighter, is at least the frame's mean, and 1% or fewer of the whole frame's pixels are near white. Before: 0.88 times the mean. Check: `node games/gloam-downs/bake.mjs lamproom --check` ("no dark middle", and "nothing blown out", which counts the whole frame).

#### Scenario: Walking past the middle stations
- **WHEN** the lamplighter stands on the strip between the posts, at the ability post, at the well and before the map table at 1280x720
- **THEN** the posts stand clear of each station, each post is a wall the lamplighter stops at, the near posts' centres are 3.0 m apart (about 2.86 m of clear walk), each station keeps its shape and colour, and no post frames the lamplighter as a pale gallows (dark wood, no arm over the path, amber glass; near-white pixels in the map view no more than main's 0.11% plus 0.1). First pass: 0.43%. Check: `bake.mjs lamproom --check` (every station reached, within 6 m of the path), Node test `gloam-downs-hub.test.mjs` ("the lit way": each post a wall in the walk map, 1 m or more from each station's standing point, 2.5 m or more between the near pair), e2e `gloam-downs-hub.e2e.mjs` (stations reached, clicked and opened), and the walk shots at device scale 2 looked at one by one, with their near-white pixels counted.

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

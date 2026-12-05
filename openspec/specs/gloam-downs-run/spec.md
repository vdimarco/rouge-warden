# gloam-downs-run Specification

## Purpose

The Gloam Downs run between the Lamp-room and the downs: the hall as a baked place and its stations, the gear (blades, off-hands, abilities, panes, wicks, relics and colour sets), each blade's look, the pause card's Gear list and the pacing checks. When a requirement names design.md, it means `openspec/changes/archive/2026-11-29-gloam-downs-hub/design.md`.

This spec so far holds only the requirements of `gloam-downs-hub`. The earlier Gloam Downs changes (`add-gloam-downs`, `gloam-downs-real-game`, `gloam-downs-growth`, `gloam-downs-screens-life`, `gloam-downs-fair-fight`) still wait under `openspec/changes/` and will add the base run, the foes, the growth, the screens and the fair fight when they are archived.

## Requirements

### Requirement: The Lamp-room is a place
Between runs the Lamp-room SHALL be a baked place, `lamproom`, with an open front, the painted look of the five places and no foes. The title's Lamp-room button, the end of a run and a win SHALL load it, with the lamplighter at the spawn facing the run door. It SHALL never show in the Map.

#### Scenario: The title opens the hall
- **WHEN** the player presses Lamp-room on the title
- **THEN** `__gloam.place()` is `lamproom`, the lamplighter stands at (0, 3.8), no foe slot is awake, and the start view's mean luminance is between 0.22 and 0.34, the flagstones' mean luminance is 0.18 or more, the flagstones are warm (red over blue 0.10 or more), and 1% or fewer of its pixels are near white. Check: the CPU picture of `node games/gloam-downs/bake.mjs lamproom --check`, and the page's picture at 390x844 and 1280x720 in e2e `gloam-downs-hub.e2e.mjs` (`ONLY=light`: mean 0.18 to 0.40, bright 0.2% to 10%, near white 2% or fewer, flagstones 0.15 or more and red over blue 0.08 or more, a little wider for the HUD and the page's framing).

#### Scenario: A death walks back to the hall
- **WHEN** a run ends in a death and the player closes the summary
- **THEN** the hall loads and the well's card holds the run's recap. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: The hall camera
In the hall the view SHALL look in over the open front, its yaw within 63 degrees of facing the back wall and turned toward the front where a side wall would come between (see "The hall camera turns gently"), with no cutaway and its eye never behind a wall. A station in reach SHALL draw the view toward its object. With its card open, the object SHALL show beside or over the lamplighter, never behind it. Moves SHALL follow the view.

#### Scenario: Walk back to the open front
- **WHEN** the lamplighter stands before the run door facing the front and walks toward the front for 6 s, at 1280x720 and 390x844
- **THEN** the view is never a cutaway, its pitch stays at most 0.95, its distance at least 6 m, and its eye inside the walls or past the open front. Check: Node test `gloam-downs-hub-rules.test.mjs`, and the screenshots `front-walk-*.png` of `gloam-downs-hub-layout.e2e.mjs`.

#### Scenario: The station's object in view
- **WHEN** a station's card is open at 1280x720 or 800x600
- **THEN** the object's screen point is on the screen and outside the lamplighter's screen box. Check: Node test `gloam-downs-hub-rules.test.mjs`, and the station screenshots of `gloam-downs-hub-layout.e2e.mjs`.

### Requirement: Stations in the hall
The hall SHALL have these 12 stations, each with its own object: the lamp shelf (wares), the kiln (patterns), the pane window (panes), the wick rack (unlocks), the blade rack (blades), the off-hand stand (off-hands), the ability post (abilities), the trophy wall (keys), the Ember bell, the map table, the well and the run door. Each SHALL be reachable on the walk map and within 6 m of the spawn-to-door path.

#### Scenario: Every station is in reach
- **WHEN** the bake checks `lamproom`
- **THEN** each of the 12 station marks is reachable from the spawn with `reachable`, and each is within 6 m of the path to the door. Check: `node games/gloam-downs/bake.mjs lamproom --check`, and Node test `gloam-downs-hub.test.mjs`.

### Requirement: Station cards
Within 1.6 m of a station and facing it within 70 degrees, the hall SHALL show the station's name and its Use key. Use SHALL open a card with only that station's rows, made by the same row makers and Buy, Kindle and Set rules as the quick list. Esc, B, the close button, a move across (A, D or the touch stick) held 0.3 s or being 2.5 m away SHALL close it. The lamplighter SHALL stand still while it is open. Only the lamp shelf, kiln, pane window and wick rack SHALL show the bank line.

#### Scenario: The lamp shelf shows only wares
- **WHEN** the lamplighter walks to the lamp shelf and presses E
- **THEN** a card opens with one row a ware and no pattern, pane or unlock row. Check: e2e `gloam-downs-hub.e2e.mjs`.

#### Scenario: Only a shop shows the bank line
- **WHEN** the blade rack's card and then the lamp shelf's card open
- **THEN** the blade rack's card has no "Banked" line and the lamp shelf's has one. Check: e2e `gloam-downs-hub.e2e.mjs`.

#### Scenario: Walk away to close
- **WHEN** the lamp shelf's card is open and the player holds Left for 0.3 s
- **THEN** the card is shut and the lamplighter walks. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: Station input
Use SHALL be E or Enter on keys, A on a pad, a click on the prompt or on a station within 3 m, and a Use button of at least 44 px on touch. In a card, arrows, W and S, the d-pad or the stick SHALL move the focus (held, they never shut it), and Enter, A, a click or a tap SHALL press. Every station SHALL work with keys alone, a pad alone, a mouse and touch alone.

#### Scenario: Buy with a pad alone
- **WHEN** a pad walks to the lamp shelf, presses A, moves to Mantle's Buy and presses A with 50 glim banked
- **THEN** Mantle is level 1 and 10 glim is banked. Check: e2e `gloam-downs-hub.e2e.mjs`.

#### Scenario: Buy with touch alone
- **WHEN** at 390x844 with touch, the player walks with the stick to the kiln, taps Use and taps Kindle on a found pattern with enough glim
- **THEN** the pattern is kindled. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: Station cards in every layout
A station card SHALL sit beside its station at 800x600 and 1280x720, at most 360 px wide and 16 px inside the screen; a bottom sheet at most 55% high at 320x640, 360x640 and 390x844, with the station in view above it; and a side sheet at most 45% wide and no taller than its rows at 844x390. It SHALL never cover the Lab bar, its close button SHALL cover none of its text, and it SHALL scroll inside itself.

#### Scenario: Six layouts
- **WHEN** the lamp shelf's card opens at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720
- **THEN** it follows the rule for each size, every button is reachable by scroll, the station's screen point is outside the card, and the close button overlaps no text of the card. Check: e2e `gloam-downs-hub-layout.e2e.mjs`.

### Requirement: The quick list
Tab, the pad's View button or a touch List button of at least 44 px SHALL open one card with every station's rows, anywhere in the hall. It SHALL keep the rules of today's Lamp-room card: focus kept in the card, Buy off and focusable when glim is short, and the Ember row after a first win.

#### Scenario: Tab opens everything
- **WHEN** the lamplighter stands at the spawn and the player presses Tab
- **THEN** one card shows headings in the order Blades, Off-hands, Abilities, Panes, Patterns, Wares, Unlocks, Keys, Ember, each with its rows, and Esc shuts it. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: The hall grows
The hall SHALL show what the save owns and nothing else: a ware's lamp with one lit ring a level, an unlit lamp on the kiln for each found pattern and a lit one on its hood for each kindled one, set panes as coloured glass and shutters on slots not bought, a lit wick for each unlock, each kindled blade on the blade rack, each kindled off-hand on the stand, a trophy for each key and a plaque for each elite put out once (kept in the lasting save).

#### Scenario: Buy lights a ring
- **WHEN** Mantle goes from level 2 to 3 at the lamp shelf
- **THEN** Mantle's third ring range gets its baked density back, the cue log has `buy`, and the other ranges do not change. Check: Node test `gloam-downs-hub.test.mjs`, and e2e `gloam-downs-hub.e2e.mjs`.

#### Scenario: An elite's plaque
- **WHEN** the Wardmother is put out in a run and the save is reloaded
- **THEN** the save's `eliteFalls` holds `wardmother` and the hall shows its plaque and no other. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: A first key goes on the wall
- **WHEN** the save gains Crow step and the hall loads
- **THEN** the Crow step trophy's range is shown and the Bell drop trophy's range is at density 0. Check: Node test `gloam-downs-hub.test.mjs`.

### Requirement: Try the build at the ability post
In the hall, Attack, Roll, the off-hand and both abilities SHALL work at the ability post, with the abilities' and the off-hand's cooldowns at a quarter of their length, damage numbers over the post, and nothing spent. Its card SHALL let the player put any two kindled abilities in the slots to try, in the hall only.

#### Scenario: A bomb at the post
- **WHEN** the lamplighter throws Lantern bomb at the post
- **THEN** the post shows 28, and the bomb is ready again 2 s later. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: Begin the run from the hall
The map table SHALL show the seed's route as five lamps, with Begin the run, Wander and Explore. The Ember bell SHALL pick the Ember level among those open. Walking through the run door or pressing Use at it SHALL begin a run at that level. While the hall shows, the page SHALL fetch the run's first place's bytes.

#### Scenario: Through the door
- **WHEN** Ember 2 is picked at the bell and the lamplighter walks through the door
- **THEN** a run starts at Ember 2 in its route's first place. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: The beacon shrine
At a lit beacon, nothing SHALL load. The beacon card's "Go to the shrine" SHALL leave the lamplighter at the beacon with a station card open beside it, with tabs Wares, Patterns and Panes, switched by Left and Right, LB and RB, or a tap. It SHALL spend the glim carried first, then the bank.

#### Scenario: Switch tabs with keys and a pad
- **WHEN** the shrine is open on Wares and the player presses Right, then RB, then Left
- **THEN** the tab is Patterns, then Panes, then Patterns, each with its own rows. Check: e2e `gloam-downs-hub.e2e.mjs`.

#### Scenario: Spend at the shrine
- **WHEN** the lamplighter lights the Gaol's beacon with 50 carried and 30 banked, opens the shrine and buys Mantle 1 for 40
- **THEN** no place loads, 10 is carried and 30 is banked. Check: Node test `gloam-downs-hub.test.mjs`, and e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: The hall's life and sound
The hall SHALL have life from `life.js` (dust, embers, the well's water, haze, the lanterns and lamps as lamps that brighten near the lamplighter, and glints that wake at a station; at most 1,200 dabs) and a bed from `beds.js` (a room tone, placed drips and crackles, and near voices that fade out at their edge), with the Lamp-room's music.

#### Scenario: Life and bed in the hall
- **WHEN** the hall shows for 10 s
- **THEN** life draws at most 1,200 dabs, a shelf lamp within 4 m is brighter than one 8 m away, and the bed's level is under the music's. Check: Node test `gloam-downs-life.test.mjs`, and `node qa/lab/gloam-downs-music-demo.mjs beds`.

#### Scenario: A near voice has no step at its edge
- **WHEN** the lamplighter walks out from the Ember bell, the well, the kiln or a fire past the edge of its voice
- **THEN** the voice's gain falls by less than 0.01 a centimetre and reaches -60 dB at the edge; the blade rack's one-shot chink keeps its level. Before: the bell's hum was -8 dB at 4.0 m and silent at 4.01 m. Check: Node test `gloam-downs-sound.test.mjs` ("no step at a voice's edge").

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

### Requirement: The hall with reduced motion
With reduced motion, the camera SHALL NOT glide to frame a station, the walls SHALL never turn the yaw by itself, a card SHALL show at once, a new light SHALL come on at once, and life SHALL follow its reduced rules. Where a side or the back wall would come between the eye and the lamplighter, the eye SHALL rise instead, as a cut, until it looks down over the wall (up to a pitch of 1.45 rad), and only then come in (to no less than 2 m), so no wall is ever between the eye and the lamplighter.

#### Scenario: Reduced motion
- **WHEN** the page runs with reduced motion and a ware is bought at the shelf
- **THEN** the camera does not move, and the ring is lit on the next frame. Check: e2e `gloam-downs-camera-calm.e2e.mjs rmbuy` (the drawn view before and after the buy, and the hall's shown objects).

#### Scenario: By the east wall with reduced motion
- **WHEN** with reduced motion the lamplighter stands at (3, 3) with the view yaw at 0.70 and walks right for 1 s to the pane window by the east wall, at 1280x720 and 390x844; and in the Node test from (±3, ±3) at four yaws, walking each of the four ways for 1.5 s, at the six layouts
- **THEN** the yaw never changes, and the line from the eye to the lamplighter's chest passes over the wall's 4.4 m top (measured 0.34 to 0.44 m over it, from a pitch of about 1.4). Before: the eye stood at (10.5, 5.6, 3.8), outside the wall, and the screen showed only wall. Check: Node test `gloam-downs-hub-rules.test.mjs` ("C5") and e2e `gloam-downs-camera-calm.e2e.mjs hallrm` (shot `hall-rm-*.png`).

#### Scenario: No turn by itself with reduced motion
- **WHEN** with reduced motion the lamplighter runs past the side stations as in "Past a side station", with no look input
- **THEN** the yaw never changes. Before: it cut 0.87 and then 1.59 m by the blade rack. Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 7").

### Requirement: The hall's budget and load
The hall SHALL hold at most 210,000 splats (160,000 scenery, 46,000 growth objects), download at most 0.42 MB gzip with a walk file of at most 4 KB, and bake in at most 20 s. On the phone profile (1.6 Mbit/s, 150 ms, CPU slowed 4 times) its first frame SHALL come within 4.0 s cold and 1.5 s warm.

#### Scenario: The budget
- **WHEN** `lamproom` is baked
- **THEN** its counts and sizes are inside the budget, and the other places bake byte for byte as before. Check: `node games/gloam-downs/bake.mjs lamproom --check`, and `node games/gloam-downs/bake.mjs all --worlds <dir>` compared with the committed files.

#### Scenario: The phone load
- **WHEN** the hall loads on the phone profile with an empty cache, and again with a warm one
- **THEN** the first frame comes within 4.0 s and 1.5 s. Check: e2e `gloam-downs-hub.e2e.mjs`. No real phone runs here.

### Requirement: Char and Soot
Char SHALL stack to 5 on a foe, each stack dealing 1 a second for 4 s from the last added, and the 5th SHALL burst for 20 and clear them. Soot SHALL deal 2 a second for 6 s; a sooted foe put out SHALL pass 4 s of Soot to each foe within 2.5 m, once. The Barrow Reeve SHALL take only Char's burst.

#### Scenario: Five stacks burst
- **WHEN** a Snuffer gets 5 Char in 1 s
- **THEN** it takes 20 at the 5th and has 0 stacks after. Check: Node test `gloam-downs-states.test.mjs`.

#### Scenario: Soot passes on
- **WHEN** a sooted Snuffer is put out with two foes 2 m away and one 3 m away
- **THEN** the two have 4 s of Soot and the third has none. Check: Node test `gloam-downs-states.test.mjs`.

### Requirement: Blind and Mark
A blind foe's next attack started within 3 s (1.5 s for a heavy foe) SHALL play and deal 0. A Mark SHALL last 4 s, and the lamplighter's next hit on the foe SHALL burst it for 22. The Barrow Reeve SHALL take neither.

#### Scenario: A blind hook misses
- **WHEN** a blind Snuffer hooks the lamplighter in reach
- **THEN** the hook plays and the lamplighter's health does not change. Check: Node test `gloam-downs-states.test.mjs`.

### Requirement: Ticks never interrupt
A tick of Char, Soot or a burn, the gear's burns too, SHALL NOT make a foe flinch, wear its poise, stop a wind-up, add to the combo or give glim. Ticks on one foe SHALL deal at most 8 a second together, but for a lit Oil slick's ground fire. The Barrow Reeve SHALL take no tick. A burst of Char or Mark SHALL be a hit under the fair-fight rules.

#### Scenario: A gear burn is no hit
- **WHEN** a Smouldering cut burns a Snuffer for 2 s
- **THEN** its two ticks are ticks, not hits, the combo counts the cut alone, and a tick in a second already at 8 deals nothing. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: The Reeve takes no tick
- **WHEN** a Smouldering cut lands on the Barrow Reeve
- **THEN** it gets no burn, no tick hurts it, and its poise does not change. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: A ticking foe still swings
- **WHEN** a Snuffer with 5 s of Soot and 4 Char starts its hook
- **THEN** the hook lands on time, its poise is unchanged, and the ticks deal at most 8 in that second. Check: Node test `gloam-downs-states.test.mjs`.

### Requirement: Sure cuts
A sure cut SHALL deal 1.5 times, after the added bonuses, with a brighter spark, a 1-step longer hit stop and the `sure` cue. A hit SHALL be sure from Sure hand on a stunned, held or blind foe, from Shutter, or by one roll a blade hit from the seed's `sure` stream at Whetstone's 4% a level plus Steady's 6% for each held item with it.

#### Scenario: Steady adds to Whetstone
- **WHEN** with Whetstone 1, a Steady blade and a Steady Sling, 4,000 blade hits roll
- **THEN** 14% to 18% are sure, each took one roll of the sure stream, and no hit dealt an extra blow. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: Sure hand on a held foe
- **WHEN** with Sure hand the first cut hits a foe held by Ember snare
- **THEN** the hit deals 1.5 times the same cut on a free foe, and the cue log has `sure`. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: The ward shell
The lamplighter SHALL have a shell that takes damage before health. All sources together SHALL hold at most 40% of the max health (50% with the Ward set), each with its own time, and Horn lamp SHALL make each 20% bigger a level. The HUD SHALL show it as a pale band over the health bar.

#### Scenario: The shell takes the blow
- **WHEN** with a 20 shell and 100 health a hook deals 16
- **THEN** the shell is 4 and health is 100. Check: Node test `gloam-downs-kit.test.mjs`, and e2e `gloam-downs-run.kit.e2e.mjs`.

### Requirement: New Flame abilities
Wick lash, Shard fan and Oil slick SHALL be Flame abilities with the cooldowns, costs and numbers of design.md "New abilities". Each SHALL have a tell before its effect and its cue with `ability: <id>`, and SHALL scale with Flame, bright lamps, Gloam cooldowns and Smoked glass as the other abilities do.

#### Scenario: Wick lash
- **WHEN** Wick lash is used with two Snuffers on a line 3 m and 4.5 m ahead
- **THEN** each takes 14 and burns for 3 s. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Shard fan
- **WHEN** Shard fan is used at a Snuffer 4 m ahead
- **THEN** it takes 6 and 1 Char for each shard that hits, up to 30; five hits make 5 Char, which bursts for 20. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Burn lights the slick
- **WHEN** a Lantern bomb bursts on an Oil slick with a foe in it
- **THEN** the slick burns for 4 s and the foe takes 5 every 0.5 s. Check: Node test `gloam-downs-kit.test.mjs`, and e2e `gloam-downs-run.kit.e2e.mjs`.

### Requirement: New Ward abilities
Bell toll, Ember shell and Post lamp SHALL be Ward abilities with the numbers of design.md "New abilities", and the same tells, cues and scaling as the other abilities.

#### Scenario: Bell toll
- **WHEN** Bell toll rings with a Snuffer and an Ironback within 3.5 m
- **THEN** the Snuffer is stunned 0.8 s and the Ironback loses 40 poise. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Ember shell bursts
- **WHEN** an Ember shell breaks with a foe 2 m away
- **THEN** the foe takes 15 and burns 2 s. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Back to the post lamp
- **WHEN** a Post lamp stands 6 m away and the player uses it again
- **THEN** the lamplighter is at the lamp 0.15 s later, safe on the way, and the lamp is gone. Check: Node test `gloam-downs-kit.test.mjs`, and e2e `gloam-downs-run.kit.e2e.mjs`.

### Requirement: New Gloam abilities
Tack scatter, Shutter, Moth swarm and Gloam blink SHALL be Gloam abilities with the numbers of design.md "New abilities", and the same tells, cues and scaling as the other abilities.

#### Scenario: Tack scatter
- **WHEN** a Snuffer walks over a tack
- **THEN** it takes 4, 1 Char and a 30% slow for 1 s, and that tack is gone. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Shutter
- **WHEN** Shutter is used with two Snuffers near and not winding up
- **THEN** neither starts an attack for 2 s, and the next blade hit within 3 s is sure. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Moths seek fire
- **WHEN** Moth swarm is used with a burning foe 6 m away and a free foe 2 m away
- **THEN** the moths go to the burning foe. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Blink and Mark
- **WHEN** Gloam blink passes through a Snuffer and the next cut hits it
- **THEN** the cut deals its damage plus 22. Check: Node test `gloam-downs-kit.test.mjs`, and e2e `gloam-downs-run.kit.e2e.mjs`.

### Requirement: New panes
Cinder, Spill, Rush, Thirst, Shard and Cracked glass SHALL be panes with the colours, costs and rules of design.md "New buffs". A Spill chain SHALL stop after 3. Cracked glass SHALL crack after 3 hits taken in a place and give nothing until the next beacon.

#### Scenario: Cinder glass
- **WHEN** with Cinder glass the lamplighter is at 25% health and cuts
- **THEN** the cut deals 30% more than at full health. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Spill stops at 3
- **WHEN** with Spill glass a foe put out sets off a chain through five foes on low health
- **THEN** at most 3 bursts happen. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Cracked glass cracks
- **WHEN** with Cracked glass the lamplighter takes a third hit in a place
- **THEN** the bonus is 0, the cue log has `crack`, and the bonus is back after the next beacon. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: New wicks
Sure hand and Char wick SHALL join the wick pool, and Count wick and Shell wick SHALL join it once Wick crate is bought, with the rules of design.md "New buffs". Count wick's free bomb SHALL count as an ability use.

#### Scenario: Count wick
- **WHEN** with Count wick a combo reaches 12 hits with a foe 5 m away
- **THEN** a Lantern bomb at 75% power bursts on it, and Hot glass counts it. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Wick crate opens wicks
- **WHEN** Wick crate is not bought
- **THEN** no seed's offer holds Count wick or Shell wick. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: New relics and kindlings
Char edge, Soot heel, Glass drink and Thorn roll SHALL be relics with the moves, rules and kindlings of design.md "New buffs". Thorn roll's damage SHALL NOT make a foe flinch.

#### Scenario: Glass drink kindled
- **WHEN** with Glass drink and Spare oil the lamplighter drinks
- **THEN** the shell is 30 for 5 s. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: New wares and unlocks
The lamp shelf SHALL sell Whetstone (90, 200, 360) and Horn lamp (120, 280), and the wick rack SHALL sell Blade rack (150) and Wick crate (180), with the rules of design.md "New buffs".

#### Scenario: Whetstone is seeded
- **WHEN** two runs with the same seed and Whetstone 3 make the same 200 blade hits
- **THEN** the same hits are sure, and about 12% of them. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: Gloam dash
The Fen-wick's first fall SHALL give the lasting key Gloam dash. With it, Roll in the air SHALL dash 3.5 m level, safe for 0.15 s, once until the lamplighter lands. Its trophy SHALL go up on the hall's wall.

#### Scenario: Dash once in the air
- **WHEN** with Gloam dash the lamplighter jumps and presses Roll twice in the air
- **THEN** it moves 3.5 m on the first press and nothing on the second. Check: Node test `gloam-downs-kit.test.mjs`, and e2e `gloam-downs-run.kit.e2e.mjs`.

### Requirement: Colour sets
Three of one colour among the held blade, the held off-hand, the slotted abilities, set panes and held relics (by their move's colour) SHALL turn on that colour's set, with the rules of design.md "New buffs". The HUD's colour row SHALL ring a colour whose set is on.

#### Scenario: The Gloam set
- **WHEN** Smoke step and Moth swarm are slotted and Storm glass is set, and Smoke step is used
- **THEN** Moth swarm's cooldown drops by 1 s more than without the set, and Gloam is ringed. Check: Node test `gloam-downs-kit.test.mjs`.

### Requirement: Gaining the new things
The new abilities, panes, blades and off-hands SHALL be patterns, found and kindled as the others are. A pattern drop SHALL pick a kind with odds ability 40, pane 30, blade 15, off-hand 15 (45:35:0:20 before Blade rack), passing an empty kind to the next, then one from the seed's `pattern` stream.

#### Scenario: Same seed, same patterns
- **WHEN** two runs with the same seed and save put out the same foes
- **THEN** they drop the same patterns. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: No blade patterns before Blade rack
- **WHEN** 1,000 pattern drops are drawn for a save without Blade rack
- **THEN** none is a blade, and the kinds are within 3 points of 45:35:0:20. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: The power budget
Held alone, each new buff SHALL add at most 20% damage a second on the bot's reference string against a Snuffer, or at most 25% effective health. Pacing SHALL be measured again with 60 bots a skill after this change and the fair-fight change both land, against the fair-fight targets, and no build family SHALL clear a place more than 15% faster than the mean of all families.

#### Scenario: One buff alone
- **WHEN** the test measures each new buff alone on the reference string
- **THEN** none adds more than 20% damage a second or 25% effective health. Check: Node test `gloam-downs-kit.test.mjs`.

#### Scenario: Pacing after both changes
- **WHEN** the bot runs 60 runs a skill at 0.3, 0.5 and 0.9 on the merged code
- **THEN** the fair-fight targets hold, and design.md records the numbers. Check: `node qa/lab/gloam-downs-bot.mjs`.

### Requirement: Categories and slots
Everything the player can gain SHALL sit in one category: Blade (1 slot), Off-hand (1 slot), Abilities (2 slots), Panes (1 to 3 slots), Wicks (one pick a beacon, at most 5 a run), Relics (from elites, at most 5), Sparks (the colour levels), Patterns (plans), and the lasting wares, unlocks, keys and Ember. A run SHALL hold at most one item a gear slot.

#### Scenario: One item a slot
- **WHEN** a run holds a blade, an off-hand and two abilities and the lamplighter takes a found blade
- **THEN** the run holds one blade, the found one, and the old one lies on the ground. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Gear grows with its colour
Every blade, off-hand and ability SHALL have one colour, and its numbers SHALL grow with that colour's level by `colourPower`. The blade's damage bonus SHALL use the held blade's colour in place of Flame alone, so the Lamp blade keeps today's numbers.

#### Scenario: A Ward blade grows with Ward
- **WHEN** the Bell maul is held with Ward 3 and Flame 0, and again with Ward 0 and Flame 3
- **THEN** its cut deals 30% more in the first case than with no sparks, and the same as with no sparks in the second. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: The Lamp blade keeps its numbers
- **WHEN** a save from before this change cuts a Snuffer with Flame 2
- **THEN** the cut deals what it dealt before this change. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Blades
The Lamp blade (Flame, from the first run), Hook blade (Flame), Twin knives (Gloam) and Bell maul (Ward) SHALL be blades with the strings, speeds, reach and damage of design.md "Blades", drawn with today's cut poses. Once Blade rack is bought, the other three SHALL join the pattern drops. A run SHALL start with the blade picked at the blade rack, plain.

#### Scenario: The twin string
- **WHEN** with Twin knives the player presses Attack four times on a Snuffer
- **THEN** four cuts land at 90% damage each, and the fourth adds 1 Char. Check: Node test `gloam-downs-gear.test.mjs`, and e2e `gloam-downs-run.gear.e2e.mjs`.

#### Scenario: The bell slam
- **WHEN** with the Bell maul the player holds Attack 0.5 s with two foes within 2.5 m
- **THEN** each takes 30. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: The start blade
- **WHEN** the Hook blade is kindled and picked at the blade rack, and the run begins
- **THEN** the run holds the Hook blade, plain, with no traits. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: Each blade's own look
Each blade SHALL have its own look on the lamplighter, in the run and in the hall: the Lamp blade the short lit cleaver it always was, the Hook blade a long blade with a hooked tip, the Twin knives a short knife in each hand (the second in the lantern hand, held point back along the forearm), and the Bell maul a long haft with a heavy bell-shaped head. Out of a swing, a run's lamplighter SHALL carry the blade up over the right shoulder, not stuck out sideways.

#### Scenario: Two knives, two hands
- **WHEN** the Twin knives are held, at rest and through a cut
- **THEN** one knife starts at the right hand on the blade's bone, the other at the lantern hand on the lantern arm, more than 0.45 m apart, and the left knife stays out of the column under the lantern hand where the lantern hangs. Check: Node test `gloam-downs-blades.test.mjs`, and the contact sheet of e2e `gloam-downs-blades.e2e.mjs`.

#### Scenario: The blade carried at rest
- **WHEN** a run's lamplighter stands with any blade and swings nothing
- **THEN** the blade stands up over its right shoulder: the tip's rise over the hand is more than 0.7 of the blade's length, out to the right and not ahead; the Hook blade's hook shows at the top. Check: Node test `gloam-downs-blades.test.mjs`, and the contact sheet of e2e `gloam-downs-blades.e2e.mjs`.

### Requirement: A hit lands where the blade shows
Each cut SHALL show the blade on the cut's own pose steps, so on the contact step of every cut of the string the shown tip is within 0.15 m of the cut's reach. The reach SHALL come first from the hand (up to 0.25 m) and a lunge of the figure (up to 0.4 m, the pose only), and only then from stretching the blade: at most 1.15 times its length on a plain string, and at most 1.5 times with Wide.

#### Scenario: The tip meets the reach
- **WHEN** each blade, plain, bright, with Wide, and blazing with Quick and Wide, plays its whole string
- **THEN** on each cut's contact step the tip's distance from the lamplighter's middle is within 0.15 m of that cut's reach, no blade is drawn more than 1.15 times its length (1.5 with Wide), and the Bell maul's head comes down over the landing pose's blend in and lands inside its slam's ring. Check: Node test `gloam-downs-blades.test.mjs`.

### Requirement: The tier on the blade's edge
The edge SHALL show the tier as the HUD marks it: plain, the lamp's amber on the tip; bright, gold down the whole cutting edge (the edge that faces out of a swing); blazing, the palest flame down both edges and down the middle of each flat. The lit lines SHALL be thicker than the blade, so each face shows them.

#### Scenario: The tier on the edge
- **WHEN** a held Hook blade goes from plain to bright to blazing
- **THEN** its lit edge changes colour each time, and more of the edge shows at each tier (bright 2.5 times plain's lit dots or more, blazing 1.5 times bright's); the Lamp blade's baked rim takes the same colours; and in the close view of each blade the lit pixels grow by 300 or more from plain to bright and the palest ones by 300 or more from bright to blazing. Check: Node test `gloam-downs-blades.test.mjs`, and e2e `gloam-downs-blades.e2e.mjs` (`ONLY=tiers`).

### Requirement: Found gear and the rack in their own shapes
A found blade or off-hand on the ground SHALL show its own shape with its tier on its edge, and the hall's blade rack SHALL hold each blade in its own shape.

#### Scenario: A blade on the ground
- **WHEN** a bright Hook blade lies in a place
- **THEN** it stands stuck in the ground tip down in its own shape with a gold edge, a ring of its colour round its foot and one gold dab for its tier. Check: Node test `gloam-downs-blades.test.mjs`, and e2e `gloam-downs-blades.e2e.mjs`.

### Requirement: The pause card's Gear list
The pause card SHALL have a Gear button that shows, in place of the route and the buttons, a row for the blade, the off-hand and each ability: its name, tier, traits (one line each, with what they do) and what the item does with its main numbers. Each row SHALL be a button of at least 44 px that keys and a pad reach; Escape, B and Back SHALL go back to the pause card. It SHALL fit the window at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720 with no sideways scroll.

#### Scenario: Gear in the pause card
- **WHEN** a run holds a bright Smouldering Hook blade and a blazing Quick, Wide Sling, and the player pauses and presses Gear
- **THEN** the list reads "Hook blade", "bright", "Smouldering" and "reach 2.4 m", then "Sling", "blazing", "Quick" and its cooldown; Down moves through the four rows to Back, the d-pad does the same, and Escape or B go back. Check: e2e `gloam-downs-blades.e2e.mjs` at the six layouts, and Node test `gloam-downs-blades.test.mjs`.

### Requirement: The Gear list reads cleanly
In the pause card's Gear list each row's words and mark SHALL sit inside its borders, the focused row's ring SHALL show whole, and nothing behind the card, such as the loading screen still fading out, SHALL show through it.

#### Scenario: A pause just after arriving
- **WHEN** the player pauses in a place soon after it loads and opens Gear, at each of the six layouts
- **THEN** each row's first and last line are 3 px or more inside its borders, the first row's focus ring is 4 px or more inside the scrolling list, and the loading screen is fully hidden. Check: e2e `gloam-downs-blades.e2e.mjs` (`ONLY=pause`).

### Requirement: Swap gear on the ground
A found blade or off-hand SHALL lie on the ground with a glow in its colour. Standing on it SHALL show the compare toast. Holding Attack 0.4 s on a blade, or Off-hand 0.4 s on an off-hand, SHALL take it and leave the old one there with its tier and traits, using nothing first; a tap SHALL still cut or use. Only the compare toast SHALL say how to swap. Ability lamps SHALL swap as today.

#### Scenario: Hold to swap a blade
- **WHEN** the lamplighter stands on a bright Hook blade holding a plain Lamp blade and holds Attack 0.4 s
- **THEN** the run holds the bright Hook blade, the plain Lamp blade lies there, and the cue log has `swap`. Check: e2e `gloam-downs-run.gear.e2e.mjs`.

#### Scenario: Hold to swap an off-hand uses nothing
- **WHEN** the lamplighter holding a Buckler stands on a Sling and holds Off-hand 0.4 s
- **THEN** it holds the Sling, the Buckler was not raised and no cooldown runs. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: A tap still cuts
- **WHEN** the lamplighter stands on a blade and taps Attack
- **THEN** the first cut plays and the held blade is the same. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: The off-hand slot and its input
The off-hand SHALL have its own button and cooldown: V or O on keys, the middle mouse button, RB on a pad (facing the foe moves to R3), and an Off-hand touch button of at least 44 px beside the ability buttons. A run SHALL start with the off-hand picked at the off-hand stand, plain, or none. Every off-hand SHALL work with keys alone, a pad alone, a mouse and touch alone.

#### Scenario: The off-hand on every input
- **WHEN** with the Sling held the player presses V, then the middle mouse button, then RB, then taps the Off-hand button, each after its cooldown
- **THEN** the Sling throws four times. Check: e2e `gloam-downs-run.gear.e2e.mjs`.

#### Scenario: Facing on R3
- **WHEN** a pad presses R3 with a foe 3 m to the side
- **THEN** the lamplighter turns to face it. Check: e2e `gloam-downs-run.gear.e2e.mjs`.

### Requirement: The Buckler
The Buckler (Ward, from the first run, 1.2 s) SHALL be raised for 0.6 s. A blow in its first 0.2 s SHALL be parried: 0 damage, a light foe staggered 0.6 s, a heavy foe losing 30 poise, and the next cut sure. A blow later in the raise SHALL deal 40%. A blow in the roll's safe time or the 1.0 s after a hit SHALL NOT be parried. A new save SHALL have the Buckler picked.

#### Scenario: A parry
- **WHEN** a Snuffer's hook lands 0.1 s after the Buckler is raised
- **THEN** health does not change, the Snuffer staggers 0.6 s, the cue log has `parry`, and the next cut is sure. Check: Node test `gloam-downs-gear.test.mjs`, and e2e `gloam-downs-run.gear.e2e.mjs`.

#### Scenario: No parry in the safe time
- **WHEN** a hook lands in the roll's safe time 0.05 s after the Buckler is raised
- **THEN** no parry plays and no sure cut is readied. Check: Node test `gloam-downs-hub-rules.test.mjs`.

#### Scenario: A late block
- **WHEN** a 20 hook lands 0.4 s after the Buckler is raised
- **THEN** it deals 8. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: The other off-hands
Iron cuff (Ward), Sling and Fire pot (Flame), Lamp chain and Shade lamp (Gloam) SHALL be off-hands with the costs, cooldowns and rules of design.md "Off-hands". Each SHALL have a tell before its effect and its cue. An off-hand's hit SHALL NOT be blade damage, and SHALL follow the fair-fight rules.

#### Scenario: Lamp chain
- **WHEN** Lamp chain is used with a Snuffer 6 m ahead
- **THEN** the lamplighter is beside it 0.2 s later, safe on the way, and it takes 6 and a Mark. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: Shade lamp
- **WHEN** Shade lamp is raised with one Snuffer 3 m ahead and one 3 m behind
- **THEN** the one ahead is Blind and the one behind is not. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: Sling on a burning foe
- **WHEN** the Sling hits a burning Snuffer 8 m away
- **THEN** it takes 8 and 1 Char. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Quality tiers
Found gear SHALL come in three tiers: plain (power x1.0, no trait), bright (x1.25, 1 trait) and blazing (x1.35, 2 different traits). Power SHALL multiply the item's damage, heals and shell points after its colour, and SHALL NOT change a cooldown, a time or a reach. A start item SHALL be plain, except Belt 3's start abilities, which SHALL be bright.

#### Scenario: A blazing bomb
- **WHEN** a blazing Lantern bomb with no Flame bursts on a Snuffer
- **THEN** it deals 28 x1.35, rounded once, and its cooldown is 8 s. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Tiers by place depth
A gear drop's tier SHALL come from the row of design.md "Drop tables" for the place's depth in the route, from plain 90, bright 10, blazing 0 at depth 0 to 35, 42, 23 at depth 4. An elite or a cache SHALL use the next row. Each Keen eye level SHALL move 4 points from plain to bright, each Ember level 2 points from plain to blazing, and plain SHALL never go under 10.

#### Scenario: Deeper drops are better
- **WHEN** 10,000 tiers are drawn at each depth with no Keen eye and Ember 0
- **THEN** each depth's shares are within 1.5 points of its row, and blazing grows with depth. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: The first place drops no blazing gear
- **WHEN** a foe in the run's first place drops gear with no Keen eye and Ember 0
- **THEN** it is plain or bright. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Gear drops
Each foe put out SHALL roll once for gear: 3% and 1% more a Keen eye level, 60% for an elite, at most 3 a place. The kind SHALL be ability 50, blade 25, off-hand 25 (65:0:35 before Blade rack), and the item one kindled item of that kind. The kind and item SHALL come from the seed's `gear` stream, the tier from `tier`, the traits from `trait`, each with its own counter.

#### Scenario: Same seed, same gear
- **WHEN** two runs with the same seed and save put out the same foes
- **THEN** they drop the same gear with the same tiers and traits, and a third run that skips one wick pick still drops the same gear. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Traits
A bright item SHALL roll 1 trait and a blazing item 2 different ones, from the traits of design.md "Traits" that fit its kind: Smouldering, Steady, Gleaning, Charring, Quick, Wide, Weighted, Hoarding, Shelling and Dimming. Traits on two items SHALL add. Their ticks SHALL count in the tick cap, their shells in the shell cap, and Steady's chance SHALL add to Whetstone's.

#### Scenario: Smouldering burns
- **WHEN** a bright blade with Smouldering cuts a Snuffer
- **THEN** the Snuffer burns for 2 s, and the burn never makes it flinch. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: Gleaning heals on a kill
- **WHEN** a Sling with Gleaning puts out a foe with max health 100
- **THEN** health rises by 2. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: Traits fit the kind
- **WHEN** 1,000 blazing abilities are drawn
- **THEN** none has Weighted or Dimming, and none has the same trait twice. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Patterns for every category
A pattern SHALL be the plan of any ability, pane, blade or off-hand not there from the first run. Kindled at the kiln, it SHALL join that category's drops, and a blade or off-hand SHALL also show at its rack or stand. The pattern pool SHALL hold 37: 17 abilities, 12 panes, 3 blades and 5 off-hands.

#### Scenario: A kindled off-hand drops
- **WHEN** the Fire pot pattern is kindled and a run's gear roll picks an off-hand
- **THEN** the Fire pot may drop, and it hangs on the off-hand stand in the hall. Check: Node test `gloam-downs-gear.test.mjs`, and Node test `gloam-downs-hub.test.mjs`.

### Requirement: The gear row on the HUD
The HUD SHALL show the gear row: tiles for the Blade, Off-hand, Ability 1 and Ability 2, a small tile for each open pane slot, and the wick count. Each tile SHALL show its category glyph, a colour edge with the colour's corner shape, and the tier mark (none, one pip, two pips). The off-hand and ability tiles SHALL show the cooldown. A label SHALL name every slot, tier and trait.

#### Scenario: The row by category
- **WHEN** a run holds a bright Hook blade with Smouldering, the Buckler, Lantern bomb and nothing in slot 2
- **THEN** the row shows a blade tile with a Flame edge and one pip, a shield tile with a Ward edge, a lamp tile, and a dashed empty tile, and the label names each. Check: e2e `gloam-downs-gear-hud.e2e.mjs`.

#### Scenario: Read on a grey screen
- **WHEN** the gear row is drawn in greyscale
- **THEN** the corner shapes and pips still tell each colour and tier apart. Check: e2e `gloam-downs-gear-hud.e2e.mjs`.

### Requirement: The gear row in every layout
At 1280x720 and 800x600 the gear row SHALL sit at the bottom left with 40 px tiles. At 390x844, 360x640 and 320x640 it SHALL sit under the life row in one line of at most 300 px with 32 px tiles, and at 844x390 under the life row with 28 px tiles. It SHALL never cover the Lab bar, the boss bar, the stick or a touch button. The touch Off-hand and ability buttons SHALL show the same marks at 44 px or more.

#### Scenario: Six layouts
- **WHEN** a run with all four gear slots full shows at 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720
- **THEN** the gear row follows the rule for each size, overlaps no control, and the touch buttons are at least 44 px with their marks. Check: e2e `gloam-downs-gear-hud.e2e.mjs`, with screenshots under `SHOTS`.

### Requirement: Locked gear at the rack and stand
The blade rack and the off-hand stand SHALL list every blade and off-hand, the ones not kindled greyed and locked, each saying where it comes from: the kiln for a found pattern, else a run's pattern drops, after the Blade rack unlock for a blade.

#### Scenario: Locked gear shows
- **WHEN** a new save opens the blade rack
- **THEN** it lists the Lamp blade to pick and the Hook blade, Twin knives and Bell maul locked, each saying how to find it. Check: Node tests `gloam-downs-hub.test.mjs` and `gloam-downs-hub-rules.test.mjs`.

### Requirement: Cards by category
Every choice card and station row SHALL start with its category glyph and word, show its colour edge, its tier mark when it has one, and a line a trait. On a ground blade, off-hand or ability lamp, the compare toast SHALL show the held item over the found one with tiers, traits and the way to swap, in two lines with no numbers at 320x640, and SHALL never cover a touch button.

#### Scenario: The compare toast
- **WHEN** the lamplighter at 320x640 stands on a blazing Sling while holding a plain Buckler
- **THEN** a two-line toast shows "Off-hand: Buckler" over "Off-hand: Sling, blazing" with its two traits and "Hold Off-hand to swap", clear of the touch buttons. Check: e2e `gloam-downs-gear-hud.e2e.mjs`.

#### Scenario: A pane card shows its category
- **WHEN** the beacon shrine's Panes tab opens
- **THEN** each row starts with the pane glyph and the word Pane and has its colour edge, and no row has a tier mark. Check: e2e `gloam-downs-hub.e2e.mjs`.

### Requirement: The save keeps the gear
The save SHALL keep the start `blade` and `offhand`, and in a run the held blade, off-hand and abilities as `{ id, tier, traits }`, the gear on the ground with its place, and the draw counters (the sure stream's too), so a reload gives the same gear, drops and sure cuts. `clean()` SHALL make an unknown tier plain, keep only known traits that fit, differ and fit the tier's count, and make an unknown blade the Lamp blade and an unknown off-hand none.

#### Scenario: A reload keeps the gear
- **WHEN** a run holding a bright Twin knives with Quick is saved and loaded
- **THEN** it holds the bright Twin knives with Quick, and the next gear drop is the same as without the reload. Check: Node test `gloam-downs-gear.test.mjs`.

#### Scenario: An old save moves to v4
- **WHEN** a v3 save with a run holding a bright Lantern bomb loads
- **THEN** it is v4 with its glim, wares and kindled list kept, the Lamp blade and Buckler picked, the run holding the Lamp blade plain and no off-hand, and the bomb bright with no trait. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: The gear budget
One trait alone and each off-hand alone SHALL keep the one-buff rule. Each plain blade SHALL deal within 10% of the Lamp blade's damage a second on the reference string against a Snuffer. A bright item with its trait SHALL add at most 40%, and a blazing item with its two traits at most 60%, to the damage a second of the same item plain.

#### Scenario: Tiers stay inside the budget
- **WHEN** the test measures every blade, off-hand and ability plain, bright with each trait, and blazing with each pair of traits
- **THEN** each is inside its limit. Check: Node test `gloam-downs-gear.test.mjs`.

### Requirement: Two thumbs on a touch screen
On a touch screen the stick and any number of touch buttons SHALL be held at once, in any order. A button SHALL stay held while any finger is on it, and lifting one finger SHALL end nothing another finger holds. A finger still down when the page gets focus back SHALL take the stick or the look again when it moves.

#### Scenario: Walk and swing
- **WHEN** at 390x844 and 844x390 the player holds the stick with one thumb and then holds Attack, Roll, Jump, Ability 1, Ability 2, Heal or the off-hand with the other, and then the same in the other order
- **THEN** the stick and the button are both held, the button acts (a cut, a roll, a jump, a cooldown starts, or the input is held), and after the button lifts the stick still walks the lamplighter more than 0.8 m in 0.4 s. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: Two buttons at once
- **WHEN** the stick is held and Attack and Roll, Ability 1 and Ability 2, or Attack and Jump are pressed together
- **THEN** all three are held and both buttons act. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: Lift one finger
- **WHEN** two fingers rest on Attack and one lifts
- **THEN** Attack stays held and pressed, and lets go when the second lifts. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: A finger keeps its job
A finger that lands on a touch button, or within 14 px of its drawn edge right of the middle of the screen, SHALL hold that button and SHALL never move the stick or turn the view. A finger that lands elsewhere on the view SHALL hold the stick (on the left half, and on an upright phone only below 0.45 of the height, while no stick is held) or turn the view, and SHALL never press a button.

#### Scenario: A finger keeps its job
- **WHEN** a finger starts on Roll and slides to the left half, or starts on the view and slides over Attack
- **THEN** the first moves neither the stick nor the view; the second turns the view and presses nothing. Check: e2e `gloam-downs-touch.e2e.mjs`.

#### Scenario: A near miss
- **WHEN** a finger lands 8 px off Roll's drawn edge, away from the other buttons
- **THEN** Roll is pressed and the view does not turn. Check: e2e `gloam-downs-touch.e2e.mjs`, and Node test `gloam-downs-touch.test.mjs` for `pickButton`.

#### Scenario: High on the left of an upright phone
- **WHEN** at 390x844 and 320x640 with touch a finger lands at (0.25 W, 0.3 H) and drags 60 px right, and another lands at (0.25 W, 0.8 H)
- **THEN** the first turns the view by more than 20° (measured 37° and 45°), the stick does not show under it and the lamplighter does not move; the second holds the stick. At 844x390, 800x600 and 1280x720 the whole left half still holds the stick. Check: e2e `gloam-downs-camera-calm.e2e.mjs touch`, and Node test `gloam-downs-touch.test.mjs` for `stickTakes`.

### Requirement: Focus comes back to a held thumb
A finger still on the glass when the page gets focus back SHALL take the stick (left half) or the look again as soon as it moves, without being lifted.

#### Scenario: Focus comes back
- **WHEN** the window loses focus while a thumb holds the stick, and the thumb then moves
- **THEN** the stick takes it again and the lamplighter walks. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: Keys, mouse and pads unchanged
Keys, the mouse and pads SHALL work as before this change. With no touch screen, no touch button and no stick SHALL show.

#### Scenario: Keys and the mouse unchanged
- **WHEN** at 1280x720 with no touch the player holds W, presses J, and clicks the view
- **THEN** no touch button and no stick show, W walks, and J and the click swing. Check: e2e `gloam-downs-touch.e2e.mjs`.

### Requirement: The touch buttons' layout
At 320x640, 390x844, 360x640, 844x390, 800x600 and 1280x720 with touch, Attack SHALL be the largest button, 80 px or more, in the bottom-right corner inside the safe areas, and every other button SHALL be 60 px or more, on rings around Attack with Roll and Jump nearest. Every pair SHALL be 8 px or more apart, and no button SHALL cover the HUD, the tools, the Lab bar, the gear row, the stick or another button. On an upright phone every button SHALL lie right of the middle.

#### Scenario: Six layouts
- **WHEN** a run is in play with two abilities and an off-hand at each of the six sizes with touch
- **THEN** Attack is 80 px or more, the others 60 px or more, every pair 8 px apart or more, all inside the screen and on nothing else, right of the middle on an upright phone, and the stick rests at the bottom left clear of the HUD. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `run-*.png` under `SHOTS`), and Node test `gloam-downs-touch.test.mjs` for the plan at those sizes and 442 phone sizes.

### Requirement: Heal in reach
Heal SHALL take the nearest slot to the bottom-right corner after Roll and Jump, 250 px or less from that corner, because it is pressed in a pinch.

#### Scenario: Heal in reach
- **WHEN** a run is in play at each of the six sizes with touch
- **THEN** Heal is the nearest button to the bottom-right corner after Roll and Jump, and 250 px or less from it. Check: Node test `gloam-downs-touch.test.mjs` ("Heal is the nearest button after Roll and Jump"), which fails on the first layout (Heal 287 to 322 px out on upright phones).

### Requirement: The stick at rest and the Use prompt
The stick SHALL rest at the bottom left as a ring marked MOVE, on nothing else (on a tablet it rests over the gear row), and come under the thumb when it lands on the left half. In the Lamp-room the Use prompt SHALL sit where neither thumb rests: over the buttons on an upright phone, between the stick and the buttons otherwise.

#### Scenario: The stick clear of the gear row
- **WHEN** a run is in play, or the lamplighter stands in the Lamp-room, at 800x600 and 1280x720 with touch, where the gear row sits at the bottom left
- **THEN** the resting stick and its MOVE are not on the gear row, the HUD marks or the tools, and the Use prompt is not on the gear row. Check: e2e `gloam-downs-touch.e2e.mjs` ("the resting stick and its MOVE are on nothing else", "not on the gear row"), and Node test `gloam-downs-touch.test.mjs` ("the stick rests 8 px or more over the gear row").

#### Scenario: The Use prompt
- **WHEN** the lamplighter stands at a station in the Lamp-room at each of the six sizes with touch
- **THEN** the Use prompt is 44 px or more, inside the screen, on no button, the stick or the HUD, 24 px or more from the stick's ring and out of the bottom-left corner. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `hall-*.png`).

### Requirement: The touch buttons' look
Each touch button SHALL show its own icon over a short word, 10 px or more (12 px on Attack) and inside its disc: a blade for Attack, a roll for Roll, an up arrow for Jump, a flask with the flasks left for Heal, and each ability's and off-hand's own icon. A cooling ability SHALL show the seconds left in large figures over a pale sweep on a darker disc. The buttons SHALL be dark discs with a rim in their colour, drawn with CSS and inline SVG only.

#### Scenario: Icons and the press
- **WHEN** a run is in play at 390x844 and 844x390 and a thumb holds Attack
- **THEN** every button shows an SVG icon and its word, and Attack shows its press state. Check: e2e `gloam-downs-touch.e2e.mjs` (screenshots `press-*.png`), viewed at 1x; and at 3x by the build's screenshot `run-390x844-3x.png`.

#### Scenario: Words that fit
- **WHEN** a run is in play at each of the six sizes with touch, with the Buckler, the Chain or the Shade in the off-hand
- **THEN** every button's word is 10 px or more (12 px on Attack) and lies 4 px or more inside its disc. Check: e2e `gloam-downs-touch.e2e.mjs` ("every button's word ... fits its disc").

#### Scenario: A cooling ability
- **WHEN** Ability 1 is used on touch
- **THEN** its button shows the seconds in figures 18 px or more on a darker disc, and the ready one keeps its word. Check: e2e `gloam-downs-run.abilities.e2e.mjs`.

### Requirement: The press and the first-run hint
A press SHALL light the rim, glow in the button's colour and press the disc in; under reduced motion it SHALL not scale. A first-run hint SHALL name the stick and Attack, on no HUD, gear row, tool, stick or button and never on the Use prompt, until the player has moved for 0.6 s and pressed Attack (Jump in the explorer), and SHALL not show again after that.

#### Scenario: The first-run hint
- **WHEN** a touch player who has not seen the hint stands in the Lamp-room, then walks with the stick for 0.6 s and presses Attack
- **THEN** the hint shows by the stick at 390x844, 320x640 and 844x390, clear of every button, and then goes and is saved. Check: the build's screenshots `hall-*-coach.png`, viewed; the save rule is in `main.js coachTick`, read in review.

#### Scenario: The hint covers nothing
- **WHEN** a touch player who has not seen the hint is in a run at each of the six sizes, and in the Lamp-room at 844x390 away from a station and then at one
- **THEN** the hint is inside the screen and on no HUD, gear row, tool, stick or button; at the station it gives way to the Use prompt. Check: e2e `gloam-downs-touch.e2e.mjs` (part `coach`, screenshots `hint-*.png`).

#### Scenario: Reduced motion
- **WHEN** the page is open with reduced motion and a button is pressed
- **THEN** its transform stays none and only the glow shows. Check: the `prefers-reduced-motion` rule in `index.html` (`.act.on { transform: none }`), read in review; no browser check runs with reduced motion for this.

### Requirement: Walking with the blade
While a cut of the string plays on the ground, after the wind-up's lunge (through the active time and the recovery), the stick or keys SHALL walk the lamplighter on at the cut's stride: a share of the speed the same input gives with no cut, 0.9 for a cut and 0.8 for the finisher, times the blade's share (0.85 for the Bell maul, else 1). The facing SHALL hold while it walks. With no stick or key held, a cut SHALL stop dead after its lunge, as before.

#### Scenario: Hold Attack and walk
- **WHEN** on level ground the stick is held full forward (or tilted 0.55) and Attack is held for 4 s with the Lamp blade, the Hook blade or the Twin knives, or pressed every 20 steps with the Bell maul (its held Attack is the slam)
- **THEN** the lamplighter covers at least 72% of the distance the same stick covers with no Attack (60% with the Bell maul). Measured: full stick, free 6.4 m/s; held Attack Lamp blade 4.96 (was 1.81), Hook blade 4.65 (was 1.60), Twin knives 5.42 (was 2.04), Bell maul tapped 4.02 (was 1.24). Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A cut slows the walk but never stops it
- **WHEN** the lamplighter walks with the stick held, Attack is pressed once and the stick stays held until the cut ends
- **THEN** no step of the cut is slower than 45% of the free walk, and the cut ends at 75% or more of it, for every blade. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: A planted cut stays planted
- **WHEN** Attack is pressed with no stick or key held
- **THEN** the lunge covers its 0.45 m and the lamplighter then stands still until the cut ends, as before. Check: Node test `gloam-downs-walk.test.mjs`, and `gloam-downs-run.test.mjs` for the string's lunges and timings.

#### Scenario: A cut off a drop
- **WHEN** Attack is pressed as the feet leave a 2 m drop with the stick held forward
- **THEN** the cut plays on and the stick keeps steering in the air at the cut's stride; the speed never falls under 75% of the full run while the cut plays in the air. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: Two thumbs and keys in the page
- **WHEN** at 390x844 with touch one finger holds the stick forward and another holds Attack for 0.8 s, and at 1280x720 W and J are held together for 0.8 s, each from the same spot on level ground as a walk with the stick or W alone
- **THEN** a cut shows while Attack is held, the lamplighter covers 60% or more of the distance the stick or W alone covers (0.86 measured at both; 0.37 before), and the page throws no error. Check: e2e `gloam-downs-walk.e2e.mjs`.

#### Scenario: The legs step in a walked cut
- **WHEN** the stick walks the lamplighter through a cut
- **THEN** the legs take most of the walk's stride over the swing's stance; standing or lunging, the swing's own legs show as before. Check: `play.js` reads `strideK` only while `moves.js` sets `s.stride`, so the swing poses of `gloam-downs-run.swing.e2e.mjs` and `gloam-downs-run.test.mjs` (standing) are unchanged; the walked cut is looked at in the screenshots of `gloam-downs-walk.e2e.mjs` (`SHOTS=<dir>`).

### Requirement: The blade walk keeps the string on its target
While the soft aim's target lives within its 4.5 m range, only the part of the stick along the facing SHALL walk a cut, and the walk SHALL stop 0.25 m short of the target's edge, as the lunge does. A stick pointed away from the target SHALL stand the body. The lunge, the soft aim, the reach, the damage, the hit's timings and ranges, the roll, the parry and the camera SHALL NOT change, for keys, the mouse, a pad and touch at every layout.

#### Scenario: The string stays on its target
- **WHEN** a post stands 1.6 m ahead and Attack is held 3 s with each blade (the Bell maul tapped), with the stick straight at the post or 10°, 22.5° or 45° off the line
- **THEN** the string lands as many hits as with no stick (Lamp blade 9, Hook blade 8, Twin knives 11, Bell maul 8), and the lamplighter ends within 1.6 m of the post's centre (0.65 m measured), not walked past it. Before this fix: Lamp blade 1 hit with the stick straight, the lamplighter 8 m past the post; real Snuffers at 20° took 4 hits of 8. Check: Node test `gloam-downs-walk.test.mjs`.

#### Scenario: The string keeps its pace and its aim
- **WHEN** Attack is held with the stick forward, to the side, or not at all
- **THEN** every hit of the string starts on the same step in all three, the facing does not turn while the stick walks the cut sideways, and a lunge toward a post still stops 0.25 m short of its edge. Check: Node test `gloam-downs-walk.test.mjs`.

### Requirement: Walking with the blade stays fair
Walking during a cut SHALL NOT make a run harder for a player of skill 0.3, foes SHALL still land only fair hits, and no place SHALL be a death spike. To keep the first places from going free, foes SHALL deal ×1.15, ×2, ×1.85, ×2.25 and ×2 damage at place depth 0 to 4 (it was ×1, ×1.45, ×1.72, ×2.3 and ×2.05).

#### Scenario: The pacing bot
- **WHEN** the pacing bot plays 60 bots at skill 0.3 and at skill 0.5 from seed 1, before and after this change
- **THEN** at skill 0.3 the share of first runs that reach place 2 and place 3, the median first-win run and the share of runs won are no worse than before (measured with the final table: place 2 83% to 97%, place 3 62% to 70%, first win run 2 and 2, runs won 52% to 63%, damage taken a run 560 to 499), and at skill 0.5 at least 95% of first runs reach place 3 and the first win is still run 1 (measured: 100% to 98%, run 1 and 1, runs won 93% to 92%). Check: `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 0.3 1` and `... 60 0.5 1`; the figures are in `design.md` "Pacing".

#### Scenario: No death spike
- **WHEN** the pacing bot plays 60 bots at skill 0.3 from seed 1, and 40 from seed 5
- **THEN** its `spike:` line has each of places 1 to 4 at 1.5 times their mean death rate or less and Barrow Crown under 2 times (measured: seed 1 0.45, 1.38, 1.26, 0.91 and 1.53; seed 5 0.43, 1.34, 1.30, 0.92 and 1.56; with the walk and the old table it was 0.36, 0.32, 1.48, 1.85 and 2.22). The damage-a-foe steps from place 2 on stay within 0.9 to 1.6, except place 1 to place 2 (0.52), as the second place's foes cost the least health a foe; that step was under 0.9 before this change too (0.57). Check: `WORKERS=2 node qa/lab/gloam-downs-bot.mjs 60 0.3 1` and `40 0.3 5`; `gloam-downs-foes.test.mjs` pins the table and the hooks it gives (23 at the first place, 40 at the second and at Barrow Crown).

#### Scenario: No endless flinch
- **WHEN** a bot mashes Attack and walks at the nearest of three Snuffers for 10 s
- **THEN** at least 2 hooks hit, and each comes from a Snuffer that is braced, that a cut found braced in the 0.25 s before the hook landed, or that was not hit in the second before. Check: Node test `gloam-downs-fair.test.mjs`, and the other fight tests (`gloam-downs-foes.test.mjs`, `gloam-downs-foes-ai.test.mjs`, `gloam-downs-fair-checks.test.mjs`, `gloam-downs-boss.test.mjs`).

### Requirement: Every item has its own icon
Every item a player can hold, pick, buy or find (blades, off-hands, abilities, panes, wicks, wares, unlocks, keys, relics, colours, tiers, traits, Ember levels, the run's things) SHALL have its own icon, one per item id, in one sprite. Each SHALL be a bold silhouette with a dark ink outline, no line under 1.2 units of its 24 unit grid, in the item's colour family, and each kind SHALL keep one shape language.

#### Scenario: No item without an icon
- **WHEN** a new item id is added to any item table
- **THEN** the Node check fails until its icon is drawn; today all 120 ids have one and no symbol is left over. Check: Node test `gloam-downs-icons.test.mjs` (it fails on the code before this change).

#### Scenario: Icons read small
- **WHEN** any icon is drawn at 20 px and at 48 px
- **THEN** it has its ink outline and a fill, its thinnest line is 1.2 grid units or more, no two icons are drawn the same, and an item with a colour is drawn in that colour's hue. Check: Node test `gloam-downs-icons.test.mjs`; the contact sheet at both sizes is looked at.

#### Scenario: The shield reads as a shield
- **WHEN** the Buckler, a trait, a pane, the pattern lamp and the ability lamp are drawn
- **THEN** the Buckler is a round shield crossed by two steel bands with a lit boss and a glancing spark, not rings round one centre; a trait's diamond is a mid plum with a light rim, so it shows on the dark cards; a pane's gift is drawn at 0.6 of the icon or more inside a thin frame; and the pattern lamp carries a pattern on its glass, so it differs from the ability lamp. Check: Node test `gloam-downs-icons.test.mjs`; the contact sheet is looked at.

### Requirement: Items show their icons wherever they show
Wherever an item shows (station cards, quick list, Gear list, beacon and shrine cards, unlocks, keys, recap patterns, the HUD's gear row, colour row and relic marks, the compare toast, pick-up toasts, Ember levels, touch buttons), its icon SHALL show beside or above its name, 20 px or more, inside its row and over none of its words. Rows with buttons SHALL stay 44 px or more, and keys and a pad SHALL still move through them, at the six layouts and with reduced motion.

#### Scenario: The quick list
- **WHEN** the hall's quick list opens at any of the six layouts
- **THEN** each blade, off-hand, ability, key, ware, unlock and pattern row shows its own icon at 20 px or more inside its row, over none of its words, and each row with a button is 44 px or more with its button. Check: e2e `gloam-downs-icons.e2e.mjs`.

#### Scenario: In a run
- **WHEN** a run holds the Hook blade, the Buckler, Lantern bomb and Flare, and the pause card's Gear list opens, then a beacon offers two wicks
- **THEN** the HUD's gear row and (on touch) the Off-hand and ability buttons draw those four items' icons, the Gear list rows show them at 20 px or more clear of their words, and each wick card shows its wick's icon in its glass, at every layout and with reduced motion at 360x640, with no page error. Check: e2e `gloam-downs-icons.e2e.mjs`; screenshots `quick-`, `gear-`, `wicks-` and `hud-<size>.png` with `SHOTS=<dir>`.

#### Scenario: Small icons still read
- **WHEN** a run holds two panes, a traited blade and a traited ability, a Sling lies under the lamplighter with the Buckler held, and a beacon shows the colour row
- **THEN** the HUD's pane tiles draw their pane's icon at 20 px or more inside the tile; the Gear list's trait and tier icons are 20 px or more; the compare toast's colour corner marks are 9 px or less and its icons 18 px or more; and each colour in the colour row keeps its icon, word and count on one line inside its pill, at every layout. Check: e2e `gloam-downs-icons.e2e.mjs`.

#### Scenario: A pick-up names its item by its icon
- **WHEN** a run's toast says an ability, an off-hand, a blade, a key or a relic was taken, or a cache gave glim, a spark or a flask
- **THEN** the toast starts with that item's or thing's icon; a wick that shares its name with an unlock (Ember tongue, Glim heart, Last ember) shows the wick. Check: Node test `gloam-downs-icons.test.mjs`.

#### Scenario: The touch buttons keep working
- **WHEN** a touch run holds an off-hand and two abilities
- **THEN** the Off-hand and ability buttons show those items' icons from the same sprite in their colours, and stay 44 px or more. Check: e2e `gloam-downs-icons.e2e.mjs` and `gloam-downs-touch.e2e.mjs`.

### Requirement: The off-hand and abilities say how to use them
Next to an off-hand's or an ability's icon, the page SHALL show the key or button for the input in use (keys V, F, G; a pad RB, LB, LT; touch the button's word, such as PARRY) and a line of at most 60 characters on what it does. On touch the line SHALL say the word is a button. The compare toast SHALL name the key or button to swap. The help lines SHALL name the off-hand's key, and the touch line SHALL find its button by icon and word.

#### Scenario: How do I use the shield
- **WHEN** a player with keys opens the Gear list or the off-hand stand with the Buckler
- **THEN** the Buckler's row reads "V tap as a blow comes: staggers the foe; late, still blocks"; with a pad its key is RB, on touch "PARRY button: tap as a blow comes..."; Lantern bomb in slot 1 reads F (LB, BOMB) and in slot 2 G (LT); standing on a found Sling, the compare toast says "Hold V to swap" (RB, PARRY). Check: Node test `gloam-downs-icons.test.mjs`; e2e `gloam-downs-icons.e2e.mjs` checks V and PARRY in the quick list and the Gear list, and the compare toast's words.

### Requirement: The hall camera turns gently
The yaw that the hall's walls push by themselves SHALL turn at no more than 2.5 rad/s, read for where the aim will be 0.3 s on. The part that stops the player's own turn into a wall or past 63 degrees SHALL go at once. Out past the open front the view SHALL be free of the walls. The player's pitch SHALL stay inside the hall's limits, and a drag SHALL be drawn within about 0.06 s.

#### Scenario: Past a side station
- **WHEN** inside the hall the lamplighter runs from (±3, 6), (±4, 0) and (0, −4) at 16 headings from view yaws ±0.6 and ±1.1, at 1280x720 and 390x844, with no look input
- **THEN** the view turns by itself by no more than 2.5 rad/s, 0.0417 rad in a step, and the eye moves no more than 0.5 m in a step (measured 0.042 rad and 0.34 m; before: 0.06 rad a step). Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 7").

#### Scenario: Round the open front's corner
- **WHEN** the lamplighter runs from (0, 3.8) and (±3, 6) out by the open front and round its corners at 16 headings from yaws ±0.6 and ±1.1, at the six layouts
- **THEN** the view turns by no more than 0.07 rad in a step and the eye moves no more than 0.5 m (measured 0.042 rad and 0.35 m; before: a snap of 0.62 rad and 3.9 to 4.9 m at (−9.8, 10.4)). Check: Node test `gloam-downs-hub-rules.test.mjs` ("fix 8").

#### Scenario: A drag back down from the top
- **WHEN** in the hall at the six layouts the player drags the pitch far up (2 rad asked), then a little down (0.05 rad), then 0.36 rad down over 0.2 s
- **THEN** the small drag moves the drawn pitch down at once (measured 0.014 rad; before: it went up, and 70 px of drag did nothing), and 85% of the long drag is drawn by its end. Check: Node test `gloam-downs-camera-calm.test.mjs hallpitch`.

### Requirement: Mouse lock switch
In a run, the pause card SHALL show a "Mouse lock off" / "Mouse lock on" switch of 44 px or more where there is a mouse and the browser has the Pointer Lock API, and never on a touch-only screen. It SHALL be off by default and SHALL be saved in this browser (localStorage, read and written inside try/catch). With it on, a mouse click on Resume or another button that goes back to play SHALL take the mouse; Enter or Space on a button, a pad's press, Escape and the end of a loading screen SHALL not.

#### Scenario: Turn Mouse lock on
- **WHEN** at 1280x720 the player pauses, clicks Mouse lock and clicks Resume with the mouse
- **THEN** the switch says "Mouse lock on", the setting is in localStorage, and the mouse is taken. After a reload the switch says "Mouse lock on" before any pause, and a mouse click on Begin the run takes the mouse. Check: e2e `gloam-downs-camera-calm.e2e.mjs desk`.

#### Scenario: No lock without a click
- **WHEN** with Mouse lock on the player presses Escape and then Enter on the focused Resume; and, in another run, the boss files load while the loading screen shows
- **THEN** play goes on and no request for the lock goes out; the hint says a click takes the mouse; a left click on the view then takes it. Check: e2e `gloam-downs-camera-calm.e2e.mjs desk` and `boss`.

#### Scenario: The switch in six layouts
- **WHEN** the pause card opens with a mouse at 1280x720, 390x844, 844x390, 320x640, 360x640 and 800x600, at device scale 2, and at 390x844 on a touch-only phone
- **THEN** with a mouse the switch is 44 px or more, on top at its centre, the card fits inside the screen, and every button of the card is 44 px or more with its words inside it on at most two lines and no two buttons overlapping (on a screen 520 px wide or less the second row goes two by two; before, at 320x640 "Shake on" ran into the switch and "Mouse lock off" took three lines); on the touch-only phone the pause card has no switch. Check: e2e `gloam-downs-camera-calm.e2e.mjs shots` (screenshots under `SHOTS`).

### Requirement: No one-step pull-in with no turn
With no turn of the view and the figure in sight (hidden for no more than 0.15 s), the follow camera SHALL come in by no more than 0.6 m in one step: where its way in meets a wall it SHALL come in by no more than 0.55 m and rise by no more than 4 rad/s to the nearest clear point. Only an eye that is itself inside the scenery, or a figure hidden longer, SHALL go on in at once to the first clear point.

#### Scenario: A run down the Barrows' bank
- **WHEN** on Barrow Crown's walk map the lamplighter runs straight ahead (W) for 1.5 s from 35 starts between x 0.5 and 2.1 and z −4.5 and −1.5, the view at yaw π, at 1280x720, 800x600 and 844x390
- **THEN** no step with no turn and the figure in sight brings the drawn distance in by more than 0.6 m (measured at most 0.43 m; before: 1.55 m at step 14). At most 4 steps per layout go in at once under the two exceptions (measured 1 and 3). Check: Node test `gloam-downs-camera-calm.test.mjs step`.

### Requirement: The Lamp-room keeps the mouse free
In the Lamp-room no click SHALL ask for the pointer lock, whatever the Mouse lock setting, and closing a station's card SHALL not take the mouse. A click on a station within 3 m SHALL open it every time, and the card SHALL stay open until the lamplighter walks more than 3.4 m off. The hint SHALL say "Hold the right button and drag to look".

#### Scenario: Open, close and open again
- **WHEN** at 1280x720 and 800x600 with Mouse lock on, the player clicks empty floor, clicks the well 2 m away, clicks Close, and clicks the well again
- **THEN** no request for the lock goes out, each click on the well opens it, and Close leaves the cursor. Before: Close took the mouse, and the next click on the well attacked instead. Check: e2e `gloam-downs-camera-calm.e2e.mjs hall`.

#### Scenario: A click from near the edge of reach
- **WHEN** at 1280x720 the player clicks the well from 2.8 m
- **THEN** the well's card opens and is still open 0.4 s later. Before: from 2.5 to 3 m the card opened and shut on the next frame (`USE.shut` was 2.5 m, under the 3 m click). Check: e2e `gloam-downs-hub.e2e.mjs` (mouse) and Node test `gloam-downs-hub.test.mjs` (`USE.shut > USE.click`).

### Requirement: The boss camera never plunges
The boss camera's distance SHALL change by no more than 0.6 m in a step, and its eye SHALL never be inside the scenery, also while it eases in and out of the follow view. With something between and the eye clear, it SHALL hold its distance for up to 0.3 s while its pitch rises, then come in at no more than 15 m/s. With the eye in the scenery, the pitch SHALL rise at once, or else the eye SHALL come in by no more than 0.55 m a step.

#### Scenario: Round the boss on Barrow Crown
- **WHEN** on Barrow Crown's walk map the boss stands at the arena's centre and the lamplighter on rings of 4, 5.5 and 6.8 m round it every 15°, at the six layouts; 2 s with no input, then 3 s of a mouse turn at 2.1 rad/s
- **THEN** no step changes the drawn distance by more than 0.6 m (measured at most 0.5 m; before: 49 to 70 jumps per layout, up to 9.25 m) and the eye is never in the hill (before: 7 to 18 steps). The boss camera's other checks still hold: in at no more than 15 m/s past a pillar, the frame in 95% of 481 pairs, and the turn after 0.6 s. Check: Node test `gloam-downs-camera-calm.test.mjs boss` and `gloam-downs-camera.test.mjs`, and e2e `gloam-downs-run.boss.e2e.mjs`.

### Requirement: The pad's look stick
The pad's right stick SHALL have a radial dead zone of 0.15. Past it, the tilt SHALL be rescaled to 0..1 and squared, along the stick's own direction, so there is no step at the dead zone's edge, a diagonal keeps both its parts, and full tilt is full speed (2.6 rad/s of yaw). The left stick SHALL be as before.

#### Scenario: Light, diagonal and full tilts
- **WHEN** the Node test reads a pad with the right stick at (0.95, 0.17), (0.19, 0), (0.14, 0), (1, 0), (0.71, 0.71) and every 0.01 from 0 to 1
- **THEN** the first keeps a pitch part (before: 0), 0.19 gives under 0.01 (before: 0.19), 0.14 gives 0, full tilt gives 1 straight or diagonal, and the output never steps by more than 0.03 per 0.01 of tilt. Check: Node test `gloam-downs-camera-calm.test.mjs pad`.

### Requirement: Stacked kicks shake
The camera's kick SHALL be squeezed smoothly toward its cap of 0.15 m before the noise, so stacked heavy kicks shake and do not jitter. With reduced motion, or the Shake switch off, there SHALL be no kick.

#### Scenario: A slam, a phase change and a hard hit at once
- **WHEN** the Node test adds a slam (0.22), a phase change (0.3) and a hit of 22 at once and steps 120 ticks
- **THEN** the kick stays at 0.15 m or less and moves no more than 6 cm from one frame to the next (measured 0.106 m and 4.4 cm; before: 0.179 m in one frame). Single hits keep their size: the finisher's median peak is 3.5 cm. Check: Node test `gloam-downs-feel.test.mjs`.

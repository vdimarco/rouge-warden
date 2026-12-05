## ADDED Requirements

### Requirement: The hero
The player SHALL control FIDUCIAL, with Integrity, junction temperature Tj and Charge. Tj SHALL throttle at 105 C and hurt above 125 C.

#### Scenario: Hot wire
- **WHEN** the hero stands on a hot power wire
- **THEN** Tj rises, a thermometer on the HUD fills toward amber, and at 105 C the hero moves slower

### Requirement: Combat
The hero SHALL have a light and a heavy attack with a combo, a parry, a slip-roll and a skill. Hits SHALL show a flash, hit stop and a number.

#### Scenario: Three-hit combo
- **WHEN** the player presses attack three times within the combo window with the Probe Needle
- **THEN** three strikes play and the third is heavier

#### Scenario: Parry a projectile
- **WHEN** the player parries a Hot Carrier with the Mo/Si Mirror in the 12 frame window
- **THEN** the carrier returns with 70% of its damage and the player takes none

#### Scenario: Block
- **WHEN** the player blocks outside the parry window
- **THEN** the player takes 30% of the damage

### Requirement: Weapons
The slice SHALL have 4 weapons: Probe Needle, Bond Wire Whip, FIB Emitter and Mo/Si Mirror. Each SHALL have a class colour and distinct feel.

#### Scenario: Choose a weapon
- **WHEN** the player takes a weapon from the probe rack
- **THEN** the weapon shows in the HUD with its class colour and its stats

### Requirement: Items
The slice SHALL have Decoupling Capacitor, Heat Spreader, ECC Module, Getter Layer, Test Structure, Antifuse and Binned Die.

#### Scenario: ECC Module
- **WHEN** the player holds an ECC Module and takes a killing blow
- **THEN** the player survives with 1 Integrity, the module is used up, and a "single bit corrected" message shows

### Requirement: Enemies
The slice SHALL have 4 enemy types: Killer Particle, Via Void (side), Single-Event Upset (top down) and Hot Carrier (3D). Each SHALL have a tell and a different silhouette from the hero.

#### Scenario: Via Void grows
- **WHEN** a Via Void sits in a wire with current for 6 seconds
- **THEN** it grows, opens a pit in the floor for 3 seconds, and spits copper beads

#### Scenario: Strike telegraph
- **WHEN** a Single-Event Upset marks the floor
- **THEN** a ring grows for 36 frames, then strikes, and anything inside flips state

#### Scenario: Particle sticks
- **WHEN** a Killer Particle touches a wall
- **THEN** it sticks, and if left for 5 seconds it makes a defect tile

### Requirement: Boss
The boss SHALL be Latch-up. It SHALL have 3 phases, 4 moves (one that cannot be parried), 4 well taps and a supply switch.

#### Scenario: Plugging a tap
- **WHEN** the hero stands on a well tap for 2 seconds
- **THEN** the loop gain ring falls by 0.25

#### Scenario: Latch
- **WHEN** the loop gain reaches 1.0
- **THEN** a current column fills the centre, it cannot be rolled or parried, and it holds until the supply switch is hit

#### Scenario: Power cycle
- **WHEN** the hero hits the supply switch while the boss is latched
- **THEN** the boss staggers for 4 seconds and takes full damage

#### Scenario: Win
- **WHEN** the boss has been power cycled three times
- **THEN** it is defeated and the hero gets `tunnel`, a codex entry and KGD credits

### Requirement: Run loop
A run SHALL be one sample die from a failed 25-wafer lot (one sample per wafer, slot 1 to 25). Death SHALL scrap the carrier, keep KGD credits, codex and unlocks, and lose scrap and items.

#### Scenario: Death
- **WHEN** the hero dies in biome 2
- **THEN** a lot report shows, KGD credits and codex are kept, scrap and items are lost, and the hero returns to the Scribe Lane

#### Scenario: Process level
- **WHEN** the player sets process level 3 at the yield board
- **THEN** rooms roll with a higher defect density and rewards rise

### Requirement: Save
The game SHALL save one profile in local storage and resume a run after a reload.

#### Scenario: Reload in a run
- **WHEN** the page is reloaded in the middle of a run
- **THEN** the run resumes in the same room with the same seed, health and items

### Requirement: Controls
The game SHALL support keyboard, gamepad and touch with the same actions. Touch buttons SHALL be at least 44 px on the shorter side.

#### Scenario: Phone play
- **WHEN** the game runs at 390 wide
- **THEN** a left stick, the attack, jump, roll and use buttons, the parry and flask buttons and a pause button show, none is cut off, none lies over another, and none is smaller than 44 px

#### Scenario: Phone on its side
- **WHEN** the game runs at 844 by 390
- **THEN** the same controls show at the left and right of the picture, each at least 44 px

#### Scenario: Sound waits for the player
- **WHEN** the title screen is open and no key or touch was made
- **THEN** no sound context exists, and the first key or tap starts the sound

#### Scenario: Small phone at 320
- **WHEN** the game runs at 320 wide
- **THEN** the controls and HUD still fit

#### Scenario: Desktop at 1280
- **WHEN** the game runs at 1280 wide
- **THEN** the picture is scaled by a whole number and the HUD text is readable

### Requirement: Playable slice (round 5)
The page `/hairline/` SHALL play one run through three rooms: the side room at 2.0 um, the plan room at 100 nm after print port P1, and the solid room at 10 nm with Latch-up after print port P2. Each room has enemies. The pattern cache of a room shows when the room is cleared.

#### Scenario: A run
- **WHEN** the player presses Enter on START, kills an enemy with J in the side room, and uses port P1 and port P2
- **THEN** the plan room and the solid room open in turn with the Integrity, the flasks and the kill count carried over, and Latch-up stands in the solid room with its bar on the HUD once the stack is awake (round 15: P2 lands on the Gate Deck, a shrunk core sinks its gate, a hatch goes down to the Stack Deck, and the core fits its socket there)

#### Scenario: Death and a new sample
- **WHEN** Integrity reaches 0
- **THEN** the death band opens, a press opens the lot report, the save counts the run, and a press starts a new run in the side room with the print patterns kept

#### Scenario: A cleared room
- **WHEN** the last enemy of a room dies
- **THEN** the pattern cache of that room shows, and the print port opens once the pattern is taken

#### Scenario: Latch-up takes damage
- **WHEN** the hero swings the needle at the foot of the stack in the solid room
- **THEN** the Latch-up bar on the HUD goes down

### Requirement: HUD (round 5)
In play the HUD SHALL show Integrity as a bar and a number, the flasks, the carrier tier with its size (A 2.0 um, B 100 nm, C 10 nm), the cells and the scrap. In the solid room it SHALL show the Latch-up bar with three phase marks. The HUD SHALL be drawn at whole pixels of the 480 x 270 picture, and no HUD part SHALL lie over another.

#### Scenario: Damage
- **WHEN** an enemy hits the hero
- **THEN** the Integrity bar and its number fall, and a trail shows the lost part for a short time

#### Scenario: Tier label
- **WHEN** the hero arrives in the plan room through port P1
- **THEN** the HUD reads "B 100 nm"

#### Scenario: Menus
- **WHEN** the player presses the pause key in play
- **THEN** the sim stops and a menu offers resume, settings, controls and the codex

### Requirement: Sound (round 5)
All sound SHALL be made in the browser with the Web Audio API, with no sample file. No sound context SHALL exist before a key or a tap. Each room SHALL have a bed, combat events SHALL have effects, Latch-up SHALL have a theme, and the descent SHALL have a falling tone. The page SHALL go silent when it is hidden. The output SHALL not clip.

#### Scenario: A hit
- **WHEN** the needle hits an enemy
- **THEN** a hit effect plays in the same tick

#### Scenario: Hidden page
- **WHEN** the tab is hidden during play
- **THEN** the sound context is suspended, and a key or a tap does not wake it until the tab shows again

#### Scenario: Volume
- **WHEN** the player sets the volume to 0 in the settings
- **THEN** no sound is heard and the setting is kept in the save

### Requirement: Mouse buttons (user direction, 2026-12-03)
On a desktop, the left mouse button SHALL attack and the right mouse button SHALL parry. The browser menu SHALL stay shut over the game and SHALL open on page controls. Touch and pen input SHALL use the touch controls.

#### Scenario: Left click
- **WHEN** the player presses the left mouse button on the game during play
- **THEN** the hero attacks as with the attack key

#### Scenario: Right click
- **WHEN** the player presses the right mouse button on the game
- **THEN** the hero parries and no browser menu opens

#### Scenario: Click on a page control
- **WHEN** the player clicks a button or a link on the page
- **THEN** the control works and the hero does not attack

### Requirement: Tells and hit feedback (round 6)
Every enemy and boss attack SHALL show a danger shape on the floor or in the air before it can hurt: an outline in the danger colour, a flat fill of the same colour that grows through the wind-up, and a white outline on the last 4 ticks. The same drawing SHALL be used in the side, plan and solid rooms. A needle hit SHALL show a spark at the contact point and a flash on the enemy, and a kill SHALL throw scrap chips. An enemy that flies SHALL be drawn in front of the hero.

#### Scenario: A wind-up in the plan room
- **WHEN** a Killer Particle starts its dash wind-up in the plan room
- **THEN** a red line with a red fill runs from it toward the hero before the dash can hurt, and the outline turns white on the last 4 ticks

#### Scenario: The Latch-up ring
- **WHEN** Latch-up sends a current ring across the deck of the solid room
- **THEN** the wind-up shows as a red disc that grows at the vent, and the ring is a 3 px red band with a white core and a dark edge that follows the deck

#### Scenario: A hit lands
- **WHEN** the needle hits an enemy
- **THEN** a white-cyan spark of 10 to 14 px shows at the contact point for 12 ticks, the enemy flashes white, and the hit sound plays on the same tick

#### Scenario: A kill
- **WHEN** the needle kills an enemy
- **THEN** 4 to 12 scrap chips fly along the direction of the blow

#### Scenario: Stun
- **WHEN** an SEU strike stuns the hero
- **THEN** the hero's visor goes dark with marks over the head, and a status icon shows next to the Integrity bar on the HUD

### Requirement: Attack token (round 6)
At most one enemy SHALL be in wind-up at a time in a room. A new wind-up SHALL start no sooner than 30 ticks after the last one started, and no wind-up SHALL start in the first 90 ticks after the hero enters a room. The boss SHALL ask for the token like the other enemies; its latch at loop gain 1 SHALL not need it.

#### Scenario: Entering a room
- **WHEN** the hero enters the plan room with three enemies in it
- **THEN** no enemy starts a wind-up for 90 ticks (1.5 seconds)

#### Scenario: Three enemies want to attack
- **WHEN** three enemies are in range of the hero at the same time
- **THEN** only one danger shape of a wind-up is on screen, and the next wind-up starts 30 ticks or more after it

### Requirement: Boss win through the page (round 6)
Latch-up SHALL be drawn in the solid room with its own figure: a tower of four layers on three legs with a core window. The HUD SHALL show the loop gain under the Latch-up bar, amber below 80 percent and red from there. A player who beats Latch-up on `/hairline/` SHALL get the lot report with the run counted as cleared.

#### Scenario: Gain meter
- **WHEN** the loop gain of Latch-up passes 80 percent
- **THEN** the gain meter under the boss bar turns red, and when the gain reaches 100 percent the bar reads LATCHED and blinks

#### Scenario: Win
- **WHEN** the hero brings the Latch-up bar to 0 in the solid room
- **THEN** the lot report opens, and the save counts one more cleared run

### Requirement: Arcade machine (round 6)
Hairline SHALL have its machine in every view of the Cottage Arcade: a cabinet in the Corridor, an entry in the game dates, an entry in All Games, and a cabinet at the end of the Action row on the homepage. The game page SHALL offer the arcade's game list through a GAMES button that is at least 44 px on its shorter side and does not cover the HUD or the touch controls.

#### Scenario: Homepage
- **WHEN** the player opens the Action row on the homepage at 390, 320 or 1280 px wide
- **THEN** HAIRLINE is the last cabinet of the row with its whole title on the marquee, and a token and Start open `/hairline/`

#### Scenario: All Games
- **WHEN** the player searches All Games for "hairline"
- **THEN** the Hairline tile shows with its art and opens `/hairline/`

#### Scenario: Back to the arcade from the game
- **WHEN** the player clicks or taps GAMES on the game page, on a desktop or on a phone in either direction
- **THEN** the game list opens with Hairline marked as the current game, and the click does not make the hero attack

#### Scenario: Test page
- **WHEN** the page is opened with `?test`
- **THEN** no GAMES button is shown

### Requirement: Level 1 quests, relics and levels (round 12)
The side area SHALL have a quest giver, the Tender, whose quests give relics that change what the hero can do. Kills SHALL give XP, and levels SHALL raise Integrity and bolt damage. The progress SHALL stay through a death.

#### Scenario: Talk to the Tender
- **WHEN** the hero stands at the Tender in the Scribe Line and the player presses E, or up with the hero on the floor
- **THEN** a panel shows the Tender's first line and the first quest starts; each further press of E or up shows the next line, and the panel closes after the last line or when the hero walks away

#### Scenario: The first relic
- **WHEN** the strays of the Scribe Line are gone and the player talks to the Tender
- **THEN** the hero gets the Gecko Pads, the banner names the relic, the hero can cling to a wall and kick off it, and the next quest starts

#### Scenario: A place that a relic opens
- **WHEN** the hero stands under the shaft in the Test Keys without the Gecko Pads
- **THEN** no jump, hop or run reaches the capacitor on the ledge; with the pads, a climb from wall to wall reaches it, and taking it shows its name

#### Scenario: Stronger with each quest and level
- **WHEN** the hero brings the capacitor to the Tender, breaks the guardian, or reaches a new level
- **THEN** the bolt does twice the damage (Arc Lens), Integrity rises by 25 (Core Plating), or Integrity rises by 10 and the bolt by 1 with full health (level), and the HUD shows the level and the current quest

#### Scenario: Kept through a death
- **WHEN** the hero dies and a new run starts
- **THEN** the quests done, the relics, the items and the XP are kept, and the rooms start again

### Requirement: Turn the view in the side zone (round 13)
A turn room SHALL be a block seen from one of four sides, with collision from the flat picture of the current view. The hero SHALL start with one view, and a relic SHALL add the second. The way to the guardian of the side zone SHALL need both views.

#### Scenario: One view only
- **WHEN** the hero is in the Parallax Hall without the Parallax Prism and the player presses Q, R, the left trigger or the TURN button
- **THEN** the view does not turn and the game shows "THE VIEW WILL NOT TURN YET"

#### Scenario: The prism gives the second view
- **WHEN** the hero brings the capacitor to the Tender
- **THEN** the hero gets the Parallax Prism, and in the Parallax Hall each press of TURN changes between the front view and the right view, with the room name and the view's name on screen

#### Scenario: The room turns
- **WHEN** the hero has two views and the player presses TURN
- **THEN** for half a second the room turns a quarter round its vertical axis: the platforms swing round, their sides shade as they turn, the deck holds still and the hero moves round with the room; then the new view starts with the hero on the same floor

#### Scenario: A gap that one view closes
- **WHEN** the hero plays the Parallax Hall in the front view only, or in the right view only
- **THEN** the gallery with the Arc Lens and the high hatch is out of reach; a climb in the right view to the shelf, a turn to the front view and a jump reach it

#### Scenario: The floor stays under the hero
- **WHEN** the hero stands on a platform or the floor and turns the view
- **THEN** the hero stands on the same platform in the new view; a turn that would put the hero inside a wall does not happen and the game says so

#### Scenario: Touch and keys
- **WHEN** the game runs on a phone in portrait or landscape, or with a keyboard or a pad
- **THEN** TURN is a 44 px or larger button next to pause, the Q and R keys, or the left trigger, and it can be rebound on the controls screen

### Requirement: Keep a view in the plan zone (round 14)
The plan room SHALL have signal wiring on its floor, and port P2 SHALL need power from it in full play. The hero SHALL find the Keep Lens in the plan room. With the lens, the hero SHALL keep the wiring under a frame ahead of it and lay it down in another place. The only piece that gives P2 power SHALL lie in a sealed bay that the hero sees but cannot enter.

#### Scenario: No power at the port
- **WHEN** the hero stands at port P2 with the print key and the wire does not reach the port
- **THEN** the port reads NO POWER, E does not start the descent, and taking the guardian's key does not start it either

#### Scenario: The lens
- **WHEN** the hero walks over the Keep Lens on the plan floor
- **THEN** the hero gets the relic, a frame of 4 x 4 cells shows on the floor ahead of the hero, and on a phone the TURN button shows and reads LENS

#### Scenario: Keep a view over a wall
- **WHEN** the hero stands below the sealed bay facing it and presses Q, R, the left trigger or LENS
- **THEN** the game shows VIEW KEPT, and the kept wiring shows faint inside the frame as the hero walks

#### Scenario: Lay it down
- **WHEN** the hero presses the button again with a view kept
- **THEN** the kept wiring takes the place of the wiring under the frame, with the same turn; a source, the contact, the walls and the sealed bay do not change

#### Scenario: Power
- **WHEN** the turn from the bay is laid exactly on the gap at the end of the bus
- **THEN** the wire to P2 lights cyan, the game shows P2 HAS POWER, and E at P2 runs the descent to the solid room; one cell off, the wire does not reach and the hero can keep the bay's piece again

#### Scenario: The room stays solved
- **WHEN** the hero leaves the plan room and comes back, or dies and plays again
- **THEN** P2 still has power

#### Scenario: Touch, keys and pad
- **WHEN** the game runs on a phone in portrait or landscape, or with a keyboard or a pad
- **THEN** the lens uses the same control as the turn (the TURN or LENS button of 44 px or more next to pause, Q or R, or the left trigger)

### Requirement: Size by distance in the solid zone (round 15)
In full play the stack of the solid room SHALL sleep until its core fits. Latch-up SHALL not come out while the stack sleeps. A small loose core SHALL lie on the deck near the arrival pad.

#### Scenario: The stack sleeps
- **WHEN** the hero arrives in the solid room through port P2 for the first time
- **THEN** the game shows THE STACK SLEEPS. ITS CORE IS GONE, Latch-up is not there, a small pulsing cube lies on the deck near the pad, and a dark square socket lies at the foot of the stack
- **AND** the stack looks dead: its glass and pad windows are dark with no glow, its plates are dull, and no light pools at its foot

#### Scenario: The stack stays awake
- **WHEN** the hero leaves the solid room and comes back, or dies and plays again
- **THEN** the stack is awake and Latch-up is there

### Requirement: Held core keeps its size in the sight (round 15)
A held core SHALL keep the size it fills in the hero's sight. The core SHALL move along the hero's line of sight until it touches the stack or the edge of the deck. The core SHALL grow with the distance.

#### Scenario: Lift the core
- **WHEN** the hero stands beside the core and presses Q, R, the left trigger or LIFT
- **THEN** the core leaves the deck and shows where the hero's sight holds it, with two dashed lines of sight to its edges; far from the core, the same press shows GO NEAR THE CORE TO LIFT IT

#### Scenario: Size by distance
- **WHEN** the hero holds the core and faces the stack, then walks back from it or toward it
- **THEN** the core stays against the stack's face and keeps its size on the screen: it grows as the hero walks back and shrinks as the hero walks in; over the socket a tag reads TOO SMALL, FITS, TOO BIG or LINE IT UP

#### Scenario: Let go
- **WHEN** the hero presses the button again with the core held
- **THEN** the core stays where it is, at the size it has there; if it does not fit, the game says why and the hero can lift it again, with a new size in the sight

#### Scenario: Touch, keys and pad
- **WHEN** the game runs on a phone in portrait or landscape, or with a keyboard or a pad
- **THEN** the core uses the same control as the turn (the button of 44 px or more next to pause reads LIFT, then DROP while the core is held; Q or R; the left trigger); the button hides once the stack is awake

### Requirement: Stack socket takes a fitting core (round 15)
A socket on the deck at the foot of the stack SHALL take a core of 24 to 32 px.

#### Scenario: The stack wakes
- **WHEN** the hero lets go of the core on the socket at a size from 24 to 32 px
- **THEN** the stack takes the core, its glass glows cyan again, its plates are gold again, the socket lights cyan, the game shows THE STACK WAKES, and Latch-up comes out with its bar on the HUD

### Requirement: Gate Deck shrinks the core (round 15 c)
Port P2 SHALL land on the Gate Deck. On the Gate Deck the hero SHALL make a big core small (7 to 14 px) to sink a gate. The hero SHALL not reach the hatch down to the stack before the gate sinks.

#### Scenario: The gate is shut
- **WHEN** the hero arrives through port P2
- **THEN** the hero stands on the Gate Deck: a fence with a dim shut gate and a red lamp runs across it, a big cube lies near the pad, the game shows THE GATE IS SHUT. ITS CORE IS TOO BIG, and the hatch past the gate cannot be reached

#### Scenario: Shrink the core
- **WHEN** the hero lifts the big core from beside it, faces the gate and walks in
- **THEN** the core stays against the gate and shrinks as the hero nears it; over the slot the tag reads TOO BIG until the hero is close, then FITS; a drop too far back says TOO BIG FOR THE SOCKET

#### Scenario: The gate opens
- **WHEN** the hero lets go of the core on the slot at 7 to 14 px
- **THEN** the gate sinks into a dark slot with cyan edges, a small lit cube sits in it, the game shows THE GATE OPENS, and the hero can walk through to the hatch; the gate stays open after a death or a return

#### Scenario: The fight goes on when the gate opens
- **WHEN** the hero kills a foe on the Gate Deck and then sinks the gate
- **THEN** the dead foe stays dead and the other foes keep their health

#### Scenario: The held core stays out of the walls
- **WHEN** the hero holds the core next to a wall or a fence at any facing
- **THEN** no part of the core goes into the wall; the core comes closer and, if it must, grows smaller

#### Scenario: A dead hero cannot use the core or a hatch
- **WHEN** the hero dies while holding the core, or while standing on a hatch
- **THEN** pressing LIFT, DROP or E does nothing until the run starts again

#### Scenario: A print key does not carry a dead hero down
- **WHEN** the hero takes a print key and dies before its descent starts
- **THEN** the hero keeps the key's ability, no descent starts, and the run ends as a death

#### Scenario: The hero walks behind and in front of the fence
- **WHEN** the hero walks along the fence on either side
- **THEN** the fence hides the hero only where it is nearer, and the hero hides the fence only where the hero is nearer

#### Scenario: The hatches
- **WHEN** the hero stands on a hatch and presses E
- **THEN** the room fades and the hero stands on the matching hatch of the other deck: down from the Gate Deck to the Stack Deck, and back up

### Requirement: Menus answer the mouse (round 16)
Every menu SHALL work with a mouse as well as with keys, a pad and touch.

#### Scenario: Esc menu by mouse
- **WHEN** the player presses Esc in play and moves the mouse over CODEX
- **THEN** CODEX is highlighted and the cursor is a hand; a click opens the codex, and the hero does not swing

#### Scenario: Leaving the pause menu by mouse
- **WHEN** the pause menu is open and the player clicks RESUME, clicks outside the panel, or right clicks
- **THEN** play resumes, and the click does not reach the hero

#### Scenario: Settings by mouse
- **WHEN** the player clicks the value of a setting
- **THEN** the setting changes; on VOLUME the left half steps down and the right half steps up; ERASE SAVE still needs two clicks

#### Scenario: A window that is not 16:9
- **WHEN** the window is 1280x800 or 390x844 and the player points at a menu row
- **THEN** the row under the pointer is the one that highlights

### Requirement: The Keep Lens tells how it works (round 16)
The plan room SHALL tell a first-time player how to keep and lay wire, with the key bound now for the input they use.

#### Scenario: Taking the lens
- **WHEN** the hero takes the Keep Lens
- **THEN** a card shows what the lens does and the bound key (Q/R on keys, LT on a pad, LENS on touch), and it stays until the first lay; the codex gains The Keep Lens

#### Scenario: The frame prompt
- **WHEN** the hero owns the lens in the plan room
- **THEN** the frame ahead shows the bound key and KEEP, or LAY while a view is held, and the HUD shows the held view

#### Scenario: P2 with no power
- **WHEN** the hero uses P2 before the wire reaches it
- **THEN** the message says NO POWER and what to do next: find the Keep Lens, or keep a turn of wire and lay it in the gap; the P2 contact and the open end of the bus are drawn

#### Scenario: A lay that does not give power
- **WHEN** the player lays a view that does not join the bus to P2, or cuts the bus
- **THEN** the message says there is still no power, or that the bus is cut and how to put it back

#### Scenario: Putting the wiring back
- **WHEN** the player holds the lens key for one second
- **THEN** the room's wiring is as it was on entry, a held view is dropped, and WIRING PUT BACK shows

### Requirement: The player can see what to find (round 16)
The current goal and every thing the player must find or use SHALL stand out from the background art.

#### Scenario: The first goal
- **WHEN** full play starts in the Scribe Line
- **THEN** an arrow bobs over the Tender, the Tender has an amber rim, and a TENDER tag shows

#### Scenario: A goal off screen
- **WHEN** the current goal is in the room but off screen
- **THEN** an arrow at the screen edge points toward it

#### Scenario: No marker where it gets in the way
- **WHEN** a menu, a talk, a turn, the death frames or the descent is on screen
- **THEN** no goal marker shows; with reduced motion the marker does not bob

#### Scenario: The core and the socket
- **WHEN** the hero is in a solid room with a loose core
- **THEN** the core and the waiting socket are marked, CORE and SOCKET tags show near them, and a hero behind the core is drawn through it


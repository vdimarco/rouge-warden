# Hollow Crown

## ADDED Requirements

### Requirement: The game starts from the title screen

The page at `/hollow-crown/` SHALL show the title screen: an illustrated view of Ardenmere and its broken crown, "HOLLOW CROWN" in pixel letters, and a menu with Play, How to play and Settings. Music SHALL start only after the first key press, click or tap.

#### Scenario: Opening the page

- GIVEN a browser with WebGL2
- WHEN the player opens `/hollow-crown/`
- THEN the title screen shows within 3 seconds on a desktop, with a prominent Play button and the other menu choices, and no sound plays

#### Scenario: First input starts the music

- GIVEN the title screen
- WHEN the player presses any key or taps
- THEN the title music starts and the menu takes keyboard focus on Play

#### Scenario: No WebGL2

- GIVEN a browser without WebGL2
- WHEN the player opens the page
- THEN a plain message says the game needs WebGL2 and links back to the arcade

### Requirement: The player chooses a side, a hero and the match settings

From Play the player SHALL choose Emberhold or Veilwood, then one of sixteen heroes shown as lit models with role, a one-line pitch, four abilities and a difficulty tag, then bot difficulty (Easy, Normal, Hard) and team size (5v5 or 3v3). Defaults are Emberhold, 3v3 and Normal. Menus SHALL work with mouse, keyboard, touch and gamepad.

#### Scenario: Picking a hero with the keyboard

- GIVEN the hero screen
- WHEN the player moves focus with the arrow keys and presses Enter on Mirrow
- THEN Mirrow's model turns on its plinth, her abilities are listed, and Start begins a match where the player is Mirrow

#### Scenario: Default match

- GIVEN the side screen
- WHEN the player presses Enter three times
- THEN a 3v3 Normal match starts with the player on the Emberhold at the Hearth Pool

### Requirement: Teams of three or five fight on a three-lane map

A match SHALL put the player and four bot allies against five bots (two and three with 3v3) on Ardenmere, a 128 x 128 tile map with three lanes, a river, four jungles, the Cinder Hollow and the Crownfall. Each lane has a Watch, a Keep and a Gate per side. Each base has two Spires and a Crownstone. A structure cannot be damaged until the one before it falls. Breaking the enemy Crownstone wins.

#### Scenario: Creeps march

- GIVEN a match has started
- WHEN the clock reaches 0:15
- THEN each Gate sends three melee creeps and one ranged creep down its lane, and the waves meet near the middle of each lane

#### Scenario: A protected tower

- GIVEN the enemy Watch in the middle lane still stands
- WHEN the player attacks the enemy Keep behind it
- THEN the Keep takes no damage

#### Scenario: The Spire stage ends at 6:00

- GIVEN one enemy Spire has fallen and the other still stands
- WHEN the match clock reaches 6:00
- THEN the player's team can damage the enemy Crownstone, and the standing Spire loses 5 armor each minute and no longer heals or cuts damage while no creep of the player's team is near

#### Scenario: Winning

- GIVEN both enemy Spires have fallen
- WHEN the player's team breaks the enemy Crownstone
- THEN the Crownstone cracks and bursts into a stepped column of light, play slows for 1 second, and the victory screen shows the shard carried into the ring with each player's kills, deaths, assists, last hits, gold, damage and healing

#### Scenario: Losing

- GIVEN the enemy team breaks the player's Crownstone
- WHEN the match ends
- THEN the defeat screen shows the same stats with Play again, Change hero and Title buttons

### Requirement: The hero moves, attacks, casts and levels up

The player's hero SHALL move to a right-clicked point along a path around walls and units, attack the unit right-clicked, and cast Q, W, E and R with their targeting (point, unit, direction, no target). Abilities SHALL show cooldown and mana cost. The hero earns experience from nearby enemy deaths, levels to 12, and spends one skill point per level. R opens at levels 5, 9 and 12.

#### Scenario: Last hit

- GIVEN an enemy creep has less health than the player's attack damage
- WHEN the player's attack lands on it
- THEN the creep breaks into pixel shards, a coin sound plays, the bounty shows in gold numbers over the creep, and the player's gold rises by that amount

#### Scenario: Skill shot

- GIVEN the player is Sela with Fuse Bolt ready
- WHEN the player presses Q with the cursor east of the hero
- THEN a bolt flies east, sticks in the first enemy hit, and pops 0.8 seconds later with a stepped amber flash and its light pool on the ground

#### Scenario: Not enough mana

- GIVEN the hero has less mana than an ability's cost
- WHEN the player presses that ability's key
- THEN nothing is cast, the button flashes, and a short error sound plays

#### Scenario: Level up

- GIVEN the hero gains enough experience to reach level 2
- WHEN the level changes
- THEN a "+" appears over the abilities and U, then an ability key (or tapping the "+"), spends the point

#### Scenario: No level-up key closes the browser

- GIVEN a match in progress on desktop
- WHEN the player presses Ctrl or Cmd with Q, W, E or R
- THEN the game does nothing with it, and no default key uses Ctrl or Cmd

#### Scenario: Ability icon arms the aim

- GIVEN a learned point ability is ready
- WHEN the player clicks its icon on the HUD, then left-clicks the ground
- THEN the ability is cast at the clicked point, not at the hero's feet; a right click or Esc instead drops the aim

#### Scenario: A HUD click never fires an armed aim

- GIVEN an ability is armed from its icon or its key
- WHEN the player left-clicks another ability icon, the minimap or the open shop
- THEN nothing is cast; another icon arms that ability, and the same icon again drops the aim

### Requirement: Items are bought at the fountain

The shop SHALL sell 25 items (R5 P5B: 8 with a use), opening with B or the shop button when the hero is within 14 tiles of its fountain, or after a waystone channel at one of its team's outer towers. Recommended items for the hero SHALL be shown first, in a Core row (the 5 items of the line chosen against the enemy team) and a Next row. Gold starts at 450 and rises by 1.5 per second from 0:15.

#### Scenario: Buying boots

- GIVEN the hero stands at the fountain with 450 gold
- WHEN the player opens the shop and buys Roadwalker Boots
- THEN gold drops by 400, the boots appear in an item slot, and the hero moves faster

#### Scenario: Shop out of reach

- GIVEN the hero is in a lane far from base
- WHEN the player presses B
- THEN the shop opens in view-only mode with a note that items can be bought at the fountain

#### Scenario: Waystone at an outer tower

- GIVEN the hero stands within 4 tiles of its team's outer tower, away from the fountain
- WHEN the player opens the shop and presses WAYSTONE, and takes no enemy damage and casts nothing for 3 s
- THEN the shop can buy, until the hero walks away from the tower, dies or the tower falls; enemy damage or a cast during the 3 s breaks the channel

#### Scenario: Builds follow the enemy team

- GIVEN an enemy team with more steel (attack) heroes than arcane (spell) heroes
- WHEN the match starts
- THEN the hero's Core row holds the steel line (more armor), against more arcane heroes the arcane line (more spell resist), and on a tie the mixed line; no line repeats an item

#### Scenario: The shop button glows

- GIVEN the hero can afford the next item of its build and can buy (fountain or open waystone)
- WHEN the HUD is drawn
- THEN the shop button pulses gold until the item is bought or the hero leaves

#### Scenario: Counters work

- GIVEN a hero with Ashen Brand hits an enemy, or a hero uses Tidecall Locket on a stunned ally
- WHEN the enemy is healed, or the locket lands
- THEN the heal is cut by 40% for 3 s, or the stun is gone and the ally takes a 150 shield for 3 s

#### Scenario: Towers spare a level-1 hero

- GIVEN a level-1 hero walks into an enemy tower's range
- WHEN the tower shoots it
- THEN a shot takes at most 15% of its HP and the hero lives at least 4 s; the shot grows by 8% a level to full damage at level 6

### Requirement: Jungle camps, the river guardian and the boss

Each side SHALL have four camps (two small, one medium, one large) that spawn at 0:30 and respawn 45 seconds after they are cleared. Mirefin SHALL spawn at Wellstone Ford at 2:00. Cindermaw SHALL spawn in the Cinder Hollow at 4:00, telegraph its Magma Spit and Shell Quake with stepped ground markers, and give Regent's Ember and Second Wick to the team that kills it.

#### Scenario: Pulling a camp too far

- GIVEN the player has attacked a Thornback pack
- WHEN the player walks more than 8 tiles from the camp
- THEN the Thornbacks walk back and heal fully

#### Scenario: Killing Cindermaw

- GIVEN a team brings Cindermaw to zero health
- WHEN it dies
- THEN both teams see a banner and hear a horn, and the killing team's heroes show the Regent's Ember mark

### Requirement: Day, night, fog of war and brush

The match SHALL run a 5-minute day-night cycle (dawn, day, dusk, night) that changes the light and the vision radius (13 tiles by day, 7 by night). Areas no ally can see SHALL be dark under fog of war; explored areas SHALL show darker and desaturated; enemies in fog SHALL not be drawn. Units in brush SHALL be hidden from units outside until they attack.

#### Scenario: Night falls

- GIVEN the match clock reaches 2:30
- WHEN dusk turns to night over 20 seconds
- THEN the "Night falls" banner shows, torches and braziers light with a small flare, point lights carry the scene, and the visible area around the hero shrinks

#### Scenario: An enemy in brush

- GIVEN an enemy hero stands in brush and the player's hero stands outside it
- WHEN the player looks at the brush
- THEN the enemy is not drawn and cannot be clicked, until it attacks

### Requirement: The world is drawn as lit pixel art

Every frame SHALL be rendered in 3D at a low resolution and scaled up with texels of one size and no blur beyond the one device pixel across a texel edge. The default High pixel size SHALL target 540 rows. Fine, Small, Medium and Large SHALL remain available. Low graphics MAY keep the classic grid for the frame budget, and the settings SHALL then show the pixel size the frame draws.

#### Scenario: Lighting and ground across zoom levels

- WHEN a player pans over a lane
- THEN Units SHALL have a dark outline one base pixel wide (two texels on the fine grid), never a light one; rims, the night halo and river foam SHALL keep the same on-screen width on every pixel size. Fog-of-war edges SHALL not show tile-sized stairs. Ground materials (path, grass, paving) SHALL meet in curves at the fine pixel size, not along cell sides, and unknown fog SHALL hide the ground's pattern. Lit surfaces SHALL show 3 shading bands (4 on metal, glass, crystal and water). Each light SHALL make a pool of 3 or 4 stepped rings on the ground. The 3D scene SHALL use at most 48 colors before compositing illustrated UI artwork. Panning SHALL not make static pixels crawl.

#### Scenario: Hero size on screen

- GIVEN a 1280 x 720 window at default zoom
- WHEN the player's hero stands on a lane
- THEN the hero is at least 21 base pixels tall and a melee creep 16 to 18 (R4 P4A, D4: characters drawn 1.4x); a base pixel is one texel of the classic grid, two texels of the fine grid

#### Scenario: Fine pixels by default

- GIVEN a new player, or a player whose saved pixel size is the old default medium, at 1280 x 720 on Medium or High graphics
- WHEN a match is shown
- THEN the world is drawn at 854 x 480 texels, 1.5 screen pixels each, with the same view of the map as before; heroes, health bars and hit numbers keep their size on screen
- AND a pan moves the image smoothly with no texel changing colour on static ground (sharp-bilinear upscale, checked by shimmer.e2e)
- AND the settings offer fine, small, medium and large, and large shows the old big pixels

#### Scenario: High pixels draw on the phone's own pixels and never lose texel rows

- GIVEN a phone of 844 x 390 css pixels at device pixel ratio 3, Medium or High graphics, the high pixel size
- WHEN a match is shown
- THEN the canvas has 2532 x 1170 pixels and the world is drawn at about 1013 x 468 texels (2.5 screen pixels each), no fewer texel rows than before the ratio cap went to 3 (457)
- AND a Pixel 7 in landscape (ratio 2.625) shows at least 464 texel rows and an iPhone SE in landscape (ratio 2) at least 500, on Medium and on High (render.test)
- AND a whole scale is used only where it adds texels: a screen never snaps to a coarser whole scale
- AND a hero name plate is no larger on screen than before the ratio cap went to 3
- AND the HUD keeps its css size and every UI pixel is a whole number of screen pixels
- AND a unit shows a one-texel team line inside a one-texel ink line, and health bars keep their classic length on screen (render.test, fighters.e2e on high)

#### Scenario: Paths meet grass in curves

- GIVEN night at 1280 x 720 on fine pixels, with fog, shadows and lights off
- WHEN the camera is over a lane where a path meets grass or paving
- THEN the edge between the materials is a ragged curve: at most 25% of the edge steps between ground pixels lie in straight runs of 10 texels or more (ground-blend.e2e)
- AND with fog on, ground the player has never seen shows two flat dark colors (the floor and soft mist patches) over at least 75% of its pixels, with no path or tile blocks in it

#### Scenario: Low graphics shows the pixels it draws

- GIVEN a player whose pixel size is fine
- WHEN the player sets graphics to Low
- THEN the frame draws the classic grid and the pixel-size row reads MEDIUM, dimmed, with the note "Low graphics: medium pixels"; on Medium or High the row reads FINE again

#### Scenario: Light pool

- GIVEN night on the Crownscar
- WHEN a lamp post stands on the lane
- THEN the paving around it shows at least 3 hard-edged rings of light that get darker outward, with no smooth gradient

#### Scenario: Smooth pan, still pixels

- GIVEN the camera pans slowly across the map
- WHEN two frames are compared after undoing the whole-texel shift
- THEN every static pixel is the same color, while the view on screen moves smoothly

### Requirement: Fighters read in any fight

The player SHALL find their own hero and tell allies from enemies in any fight, on desktop and phone. Characters SHALL be drawn 1.3 to 1.4 times their model size, more at phone zooms.

#### Scenario: Reading units in a crowd

- WHEN teams overlap at night
- THEN Health bars SHALL be 2 px tall, no wider than their unit, and sit above the head. Allied and enemy units SHALL have outlines in their side's color. A hero hidden behind a building SHALL show a 1 px outline. At night no frame SHALL be mostly near-black outside the lamp pools, and lights SHALL not make lime or teal bands on the ground.

#### Scenario: Bars above heads in a fight

- GIVEN a 1280 x 720 window at default zoom and the player's hero casting near other units
- WHEN the frame is read
- THEN every bar is 2 px tall, no wider than the unit under it, and its bottom is above the unit's top pixel

#### Scenario: Allies and enemies by outline

- GIVEN a night clash of both sides
- WHEN the frame is drawn with and without team outlines
- THEN allied units have #2f6a8a outline pixels, enemies #7a1f24, and no other pixel changes

#### Scenario: Hero behind the keep

- GIVEN the player's hero walks behind the keep at the base
- WHEN the camera looks at the keep
- THEN a 1 px dashed line in the self color shows the hero's shape over the wall, and the wall is not filled
- AND on Low the line follows a capsule round the hero (no second hero draw), with the same colors and no fill

#### Scenario: Every clear unit in its band

- GIVEN the map scenes and the first teamfight cast of a live match (cast-1) at 1280 x 720, default zoom
- WHEN each unit that is not cut by the frame edge, not touching another unit and not cut by an occluder is measured
- THEN every hero is at least 21 low-res px tall and every lane creep (each model) 16 to 18 px

#### Scenario: Hero on a phone

- GIVEN a 390 x 844 or 844 x 390 screen
- WHEN the match shows the player's hero
- THEN the hero is at least 14 css pixels tall

#### Scenario: Night is dark, not black

- GIVEN a live match at night at 1280 x 720
- WHEN 4 frames along the walk are read
- THEN under 50% of the map pixels are near-black (luma under 40) in each, and dusk stays at least 5 lighter than night

#### Scenario: No light bands

- GIVEN dusk on the lanes with lamps, unit lights and spell lights
- WHEN the frame is drawn with and without lights
- THEN under 10% of the lamp fringe and under 10% of the ground lit by unit and spell lights turns lime or flat teal

### Requirement: Dusk is moody, not murky

At dusk the battlefield SHALL read lighter than at night at the same spot, with violet shade and warm lamp light. Cast shadows and dark ground SHALL be flat colors with no regular dot pattern. Lamp pools SHALL step down in the lamp's own colors to the ground, with no lighter green ring round them.

#### Scenario: Dusk against night at the same spot

- GIVEN a match at 1280 x 720 on Low with fog of war on
- WHEN the same 5 spots are shown at dusk and at night
- THEN the mean luma at dusk is at least 5 above night, and at most 45% of the dusk frame is near black

#### Scenario: No dot grid in the dark

- GIVEN a dusk frame with long tree shadows and unexplored fog of war
- WHEN the low-res frame is read
- THEN no grid of single dots on a 4-pixel spacing shows in the dark areas

#### Scenario: A lamp pool at dusk

- GIVEN an amber lamp on grass at dusk or at night
- WHEN its pool is drawn
- THEN rays from the lamp cross at least 3 shades, and the edge of the pool is not a lighter green than the grass without the lamp

### Requirement: Hits read and land

Every hit on a unit the player can see SHALL flash that unit white for 2 to 3 frames. Damage numbers SHALL show over the hit unit's bar in the 3 x 5 font (white for physical, violet for magic), with at most 6 on screen and the player's own hits first, and none when the damage-numbers setting is off.

#### Scenario: Impact and camera motion

- WHEN an ultimate strikes a visible unit
- THEN Big hits, kills and ultimate hits SHALL hold the poses of the hitter and the hit unit for 50 to 80 ms without slowing the match. An ultimate's hit on screen SHALL shake the camera by at most 2 pixels for at most 0.2 seconds, never with reduced motion.

#### Scenario: A hit shows a number

- GIVEN a fight on screen at 1280 x 720 with damage numbers on
- WHEN the player's hero strikes a creep
- THEN a number for the damage pops up over the creep's bar within 1 second, the creep flashes white, and no more than 6 numbers show

#### Scenario: Damage numbers off

- GIVEN damage numbers are off in the settings
- WHEN units take hits on screen
- THEN no number shows and the hit units still flash

#### Scenario: A kill lands

- GIVEN a creep on screen
- WHEN it dies
- THEN its death pose holds for 50 to 80 ms and then catches up, while the match clock keeps its pace

#### Scenario: An ultimate shakes the screen

- GIVEN the player's hero has learned its ultimate
- WHEN the ultimate hits an enemy on screen
- THEN the view shakes by at most 2 pixels for at most 0.2 seconds, and with reduced motion it does not shake

### Requirement: The HUD says why and shows where

A refused cast SHALL put a short line on the HUD that says why ("Recharging Ns" on a cooldown, "Learn it first" at rank 0, "Not enough mana", "Stunned or silenced") in the next drawn frame, flash the slot, and play a quiet clink; the line SHALL show at most once every 0.6 seconds. Cooldown seconds SHALL be at least 18 css px tall, centred over a radial sweep. Unlearned abilities SHALL show a padlock.

#### Scenario: Range and targeting cues

- WHEN the player prepares a cast
- THEN Holding an ability key, or arming an ability from its icon, SHALL show its cone, line or circle on the ground with a dotted ring of its cast range. Alt with nothing selected SHALL show the hero's attack range and dotted rings of its learned ability ranges. The cursor SHALL change in attack-move and while a cast waits for a click. The result screen's GOLD column SHALL show gold earned in the match, not gold in hand.

#### Scenario: Cast on cooldown

- GIVEN Q is on cooldown with 8.1 seconds left at 1280 x 720
- WHEN the player presses Q
- THEN "Recharging 9s" shows over the hero panel in the next frame and a clink plays, and a second press 0.3 seconds later shows no new line

#### Scenario: Unlearned ability

- GIVEN W has rank 0
- WHEN the player presses W or clicks its icon
- THEN "Learn it first" shows and the W slot flashes; the slot shows a padlock until W is learned

#### Scenario: Aim preview

- GIVEN a match on desktop
- WHEN the player holds a cone ability's key, or clicks a circle ability's icon and moves the mouse
- THEN a cone from the hero toward the cursor, or a circle at the cursor kept inside the cast range, shows with the dotted range ring, and it goes when the key is up or the aim is cancelled

#### Scenario: Ranges with Alt

- GIVEN nothing is selected
- WHEN the player holds Alt
- THEN the hero's attack ring and a dotted ring per learned ability range show around the hero

#### Scenario: Result gold

- GIVEN a match ends
- WHEN the result screen opens
- THEN each GOLD value equals the gold that hero earned in the match

### Requirement: Spells show where they land before they land

When a hero starts a cast (the sim's castStart, before the cast point), the ground SHALL show the spell's shape (a circle, a cone, or a line) at its full size with a dotted rim, in viewer-relative colours: teal for the viewer's team, red-orange for the other team. From the first frame the mark SHALL show a fill and a thick rim at full size, with a dark tone of the side colour outside the rim, so it reads over water, bright spell art and a crowd.

#### Scenario: Windup progression and visibility

- WHEN a cast progresses through its windup
- THEN A second fill SHALL grow to the rim by the cast and the mark SHALL go at the cast. An enemy Wren's cyan warning and area rings SHALL take the enemy colour. Hero area decals during the spell SHALL use the same colours with alpha at least 0.45. A windup of a caster hidden in fog SHALL not draw a mark round the caster. Every ultimate SHALL shake the camera (off with reduced motion).

#### Scenario: Enemy windup

- GIVEN the player is Emberhold in a fight at 1280 x 720
- WHEN an enemy Brannoc starts Bellows Blast
- THEN a red-orange cone with a dotted rim shows from Brannoc toward the aim in the same frame, its fill grows until the cast, and it goes at the cast

#### Scenario: Windup in a crowd or over art

- GIVEN a fight on a bridge with five heroes on the mark, or an enemy windup inside a large allied area ring
- WHEN the enemy hero starts the spell
- THEN the mark's red-orange rim with its dark outline shows round or beside the crowd in the first frame, and the judge can name its shape and side

#### Scenario: Line over water

- GIVEN an allied hero on a riverbank aims a line spell across a wooden bridge over the river
- WHEN the hero starts the spell
- THEN a solid teal arrow with a dark edge runs down the middle of the line to its far end, and the judge can name it a teal line

#### Scenario: Own side

- GIVEN the player is Veilwood
- WHEN an allied Veilwood hero starts a line or circle spell and an Emberhold hero starts one
- THEN the ally's mark is teal and the Emberhold mark is red-orange

#### Scenario: Hidden caster

- GIVEN an enemy hero in fog starts a cone spell
- WHEN the frame is drawn
- THEN no cone is drawn round that hero; a circle at a point the player can see still shows

#### Scenario: Ultimate

- GIVEN reduced motion is off
- WHEN any hero's ultimate lands or opens
- THEN the camera shakes once by 1 to 2 texels

### Requirement: Controls on desktop, touch and gamepad

The game SHALL support remappable keyboard and mouse controls, touch movement with drag aiming, and gamepads with independent movement and aim sticks.

#### Scenario: Default desktop bindings

- GIVEN an unmodified keyboard layout
- WHEN a match starts
- THEN right click orders a move or attack, A attack-moves, S stops, H holds, Shift queues an order, and right-clicking the minimap moves
- AND Q W E R use abilities, 1 to 6 use items, F opens the shop, B recalls, U then an ability learns it, and G triggers Hold Fast
- AND Tab opens the scoreboard, Space centers, Y locks the camera, Alt shows ranges, Esc cancels or pauses, the edges pan and the wheel zooms

#### Scenario: Touch aim

- GIVEN a phone in portrait and a match in progress
- WHEN the player drags from the W button toward an enemy and lifts the finger
- THEN a preview of the ability's area follows the finger while dragging, and the ability casts where the finger lifted

#### Scenario: Touch cancel

- GIVEN the player is dragging from an ability button
- WHEN the finger moves onto the cancel zone and lifts
- THEN nothing is cast and no mana is spent

#### Scenario: Touch auto attack

- GIVEN a phone, the setting Auto attack on TOUCH (the default) or ON, and the hero standing still or just let go of the move stick
- WHEN an enemy creep comes within the hero's attack range, and no enemy tower covers the fight
- THEN the hero attacks it with no tap, the target shows the target mark, enemy heroes that hit the player come first, then creeps, then heroes, then buildings, and the hero drops the target once it leaves a short leash (2.5 tiles past reach)

#### Scenario: Auto attack follows the input device

- GIVEN a desktop browser used with a mouse, in a window short enough for the phone layout (for example 1100x480), and Auto attack on TOUCH
- WHEN an enemy creep stands in the idle hero's attack range
- THEN the hero does not attack it by itself; on a phone (a coarse pointer, or after a touch) the same hero attacks it

#### Scenario: Auto attack keeps a hero picked on the roster

- GIVEN a phone with the hero auto attacking a creep (the target mark under the creep)
- WHEN the player taps the heads, then an enemy hero's row on the roster
- THEN the unit card shows that hero, not the hero's attack target, and the target mark stays under the creep; check: `heroes-read.e2e.mjs` heads part at 390x844 and 844x390, `touch-play.e2e.mjs` auto attack (`st.ringId`)

#### Scenario: A whole match by touch

- GIVEN a phone at 844x390 (390x844 turned), Medium graphics with the high pixel size, touch events only
- WHEN the player plays a 3v3 match to its end with ground taps, ability taps, the attack and recall buttons and the level-up +, never tapping a foe
- THEN every skill point is spent on a + (12 of 12 at level 12), the hero attacks and last-hits by itself, the result screen opens, and the page logs no error

#### Scenario: Nothing covers a level-up button

- GIVEN a phone in any supported layout (Playwright iPhone 13, iPhone SE, Pixel 7 and Galaxy S9+ presets in both orientations, 320x568, 360x640 and their landscape) at match start, with a free skill point, the first-match hint and the TAP TO SHOP sign showing
- WHEN the HUD is drawn
- THEN no panel (hint, shop sign, HUD block or other control) covers a level-up + or another touch control, and the hint is not over the hero's feet; check: `touch-play.e2e.mjs` start checks

#### Scenario: Touch attack button

- GIVEN a phone and a match in progress
- WHEN the player taps the large sword button by the abilities
- THEN the hero attack-moves toward the nearest enemy within 12 tiles; holding the button about a third of a second instead locks the attack on the nearest enemy hero; with no enemy near the game says "No target near"

#### Scenario: Touch level-up button

- GIVEN a phone in either orientation and a free skill point
- WHEN the player looks at the ability buttons
- THEN each ability that can rank up shows a gold + button of at least 44 css px beside or above its button, without covering the cooldown or another control, and tapping it ranks up that ability; tapping the hero strip still ranks up the suggested one

#### Scenario: Touch minimap and shop

- GIVEN a phone and a match in progress
- WHEN the player taps the minimap, or taps inside the open shop
- THEN the minimap tap moves the camera to that point and the game keeps running; taps in the shop never reach the world or the controls under it

#### Scenario: Gamepad

- GIVEN a connected gamepad
- WHEN the player moves the left stick and presses X
- THEN the hero walks in the stick's direction and casts Q at the auto-target

#### Scenario: Pause

- GIVEN a match in progress
- WHEN the player presses Esc with no targeting active, or the pause button
- THEN the simulation stops, sound lowers, and the pause menu offers Resume, Settings, Surrender (after 8:00) and Quit to title

#### Scenario: Cancel never pauses

- GIVEN the player pressed A (attack-move) or armed an ability
- WHEN the player presses Esc, or right-clicks the ground
- THEN Esc drops the mode and the game keeps running, and the right click is a move order; only a second Esc opens the pause menu

#### Scenario: Shift queues orders

- GIVEN the hero is walking somewhere
- WHEN the player holds Shift and right-clicks three points
- THEN the hero walks to them in order after its current order

#### Scenario: Minimap move

- GIVEN a match on desktop
- WHEN the player right-clicks a point on the minimap
- THEN the hero walks toward that point of the map

#### Scenario: Surrender ends the match

- GIVEN a match past 8:00
- WHEN the player chooses Surrender in the pause menu
- THEN the result screen opens within 3 seconds of match time, and Play again starts a new match

### Requirement: The layout fits desktop and phone screens

The HUD SHALL fit 1280 x 720 desktop, 390 x 844 portrait and 844 x 390 landscape. Nothing SHALL be cut off or overlap the minimap, hero bars, ability buttons, item slots, score and clock. Touch controls SHALL be at least 44 px on their shorter side.

#### Scenario: Portrait phone

- GIVEN a 390 x 844 screen
- WHEN a match is in progress
- THEN the score and clock are at the top, the minimap is at the top-left, the move stick is at the bottom-left, the ability buttons are at the bottom-right, and the hero is visible in the middle of the play area

#### Scenario: Landscape phone

- GIVEN an 844 x 390 screen
- WHEN a match is in progress
- THEN the minimap is at the top-right, the controls sit in the side margins, and the hero bars do not cover the hero

#### Scenario: Rotating the phone

- GIVEN a match in progress on a phone
- WHEN the phone turns from portrait to landscape
- THEN the game keeps running, the layout changes to landscape, and the base pixel size stays a whole-number scale

### Requirement: Bots play a full match

Bots SHALL lane, last-hit, use abilities, retreat when low, buy items in the bible order, take camps, fight Cindermaw and push. On Normal, bot-only test matches SHALL end between 7:00 and 10:00 (D3: a match takes 10 minutes at most) in at least 8 of 10 seeds, with no unit stuck for more than 5 seconds.

#### Scenario: Bot-only matches

- GIVEN `node qa/hollow-crown/bot.mjs 10 normal 1`
- WHEN the ten matches run
- THEN at least 8 end between 7:00 and 10:00, each with a winner or a draw at the hard stop, and the report lists no stuck units

### Requirement: Bot tiers and team play

Easy, Normal and Hard bots SHALL differ in skill only, not in gold: Hard gets no gold bonus, and reaction times are 450, 300 and 220 ms. Bots on a team SHALL pick one focus target in a fight, place Watcher Seeds on authored spots, and step out of enemy spell marks. No hero SHALL be on both teams, and 3v3 SHALL be the default until there are 10 heroes. The player SHALL choose the allied bots' tier apart from the enemy bots' tier.

#### Scenario: Choosing allied bots

- GIVEN the pick screen
- WHEN the player sets Allied bots to Easy and Enemy bots to Hard and presses READY
- THEN the match starts with Easy bots on the player's team and Hard bots on the other

#### Scenario: Default match size

- GIVEN the pick screen with nothing changed
- WHEN the player presses READY
- THEN a 3v3 match starts and no hero appears on both teams

#### Scenario: Last hits rank the tiers

- GIVEN `node qa/hollow-crown/bot.mjs 6 order 1` (6 matches a tier on seeds 1, 101, 201 and 301)
- WHEN the matches run
- THEN on every seed range mean last hits a hero by 10:00 rank Easy below Normal below Hard

#### Scenario: Farming between waves

- GIVEN a Normal or Hard lane bot with no enemy creep or hero in sight and a live camp near
- WHEN its lane is quiet
- THEN it clears the camp and goes back when the next enemy wave comes near; an Easy bot stays in lane

#### Scenario: Focus fire and wards

- GIVEN bot-only matches on Normal or Hard
- WHEN heroes fight
- THEN at least half of the hero damage in fights lands on the team's focus target, and at least 70% of Watcher Seeds stand on authored spots

#### Scenario: A team with one idle hero

- GIVEN 30 Normal matches where one hero on one side stands idle, each seed played with the idle hero on each side
- WHEN they run
- THEN the team with the idle hero wins at most 25%

### Requirement: Units never stand frozen

Heroes, creeps and monsters SHALL keep moving while they have somewhere to go: round buildings, through narrow ways and past standing allies. In bot-only matches no unit SHALL stand still for more than 5 seconds while it has a move order.

#### Scenario: A building between a unit and its goal

- GIVEN a unit ordered to a point behind a tower
- WHEN it reaches the tower
- THEN it walks round the tower on the open side and reaches the point within 4 seconds

#### Scenario: A hero walks past a gate on its lane

- GIVEN a hero 6 tiles before a standing gate (its own team's or the enemy's) on any of the three lanes, on either side
- WHEN the player orders a move to 6 tiles past the gate along the lane, or back
- THEN the hero walks round the gate in that lane, no more than a quarter longer than the straight line plus 1 tile, and gets there within 4 seconds; once the gate is destroyed the way is straight

#### Scenario: A chased unit behind a building

- GIVEN a unit that attacks a target standing at the far side of a building
- WHEN it has no clear line to the target
- THEN it walks a path, or round the building, and is in reach within 3 seconds

#### Scenario: A standing ally in a narrow way

- GIVEN a lane creep that stands in a way 1.5 tiles wide
- WHEN an allied creep walks through
- THEN the standing creep gives way and the walker passes

#### Scenario: A goal spot an ally holds

- GIVEN a hero ordered, again about once a second, to a spot where an allied hero stands
- WHEN it reaches the ally and can get no closer
- THEN it stops within 2 seconds instead of pushing into the ally

#### Scenario: Merging back into a busy lane

- GIVEN a creep pushed into the mouth of a side way, with its own wave walking past
- WHEN it cannot step out for a second because it keeps dodging the passing creeps
- THEN it walks straight out and lets the bodies sort out the contact

#### Scenario: Bot matches

- GIVEN `node qa/hollow-crown/bot.mjs 10 normal 1`, `10 easy 1`, `10 hard 21` and `10 series 41`
- WHEN the matches end
- THEN the gate "no unit stuck over 5 s" passes, apart from a hero the bot itself turns back and forth with new orders

### Requirement: A match ends within 10 minutes (D3)

A match SHALL end by 10:00 of match time: by a fallen Crownstone, or at the hard stop by buildings standing, then building health, then kills. An exact tie on all three SHALL be a draw. The ultimate SHALL be in reach by about 2:30, and Cindermaw SHALL be a fight that a grouped team can win.

#### Scenario: Normal bots finish inside the band

- GIVEN `node qa/hollow-crown/bot.mjs 10 normal 1`
- WHEN the ten matches end
- THEN at least 8 end between 7:00 and 10:00, none later, the mean hero level is at least 5 at 6:00 and 8 at 10:00, the mean final level is at least 10.5, and Cindermaw dies in at least 4

#### Scenario: Exact tie at the hard stop

- GIVEN both sides have the same buildings, building health and kills at 10:00
- WHEN the clock reaches the hard stop
- THEN `rules.winner()` is DRAW and the end reason is 'draw'

#### Scenario: Core build and level 12 by 8:00

- GIVEN `node qa/hollow-crown/bot.mjs 10 normal 1` (or hard)
- WHEN the match clock reaches 8:00
- THEN heroes hold at least 4.5 of their 5 build items on average and at least 70% hold all 5, and the mean hero level is near 12

#### Scenario: A pinned hero frees itself

- GIVEN a bot hero ordered to move covers under 0.3 tiles in a second with a camp monster, enemy creep or enemy hero touching it
- WHEN its next think runs
- THEN it attacks that unit for up to 2.5 s (while over 25% health), then walks on

### Requirement: A losing team has a way back, and the river has timed prizes (R4 P4D)

Gold SHALL follow play: no passive gold while dead, a lane share for creeps that die near a hero, XP on top for last hits and kills. A kill on a hero of the team ahead in net worth SHALL pay the other team extra gold scaled by the gap (Ember Tithe). From 8:30 the team ahead SHALL push harder (Crown surge) so a decided match ends on a Crownstone. Two Lantern wells and two Beacon stones SHALL give teams something to fight over off the lanes.

#### Scenario: A hero that only feeds falls behind

- GIVEN `node qa/hollow-crown/objectives.mjs 10 feed 1` (one hero a match walks into the enemy every second)
- WHEN the matches end
- THEN that hero's gold earned is at least 30% below the match's median gold earned, on average and in at least 8 of 10

#### Scenario: Ember Tithe

- GIVEN both teams have left base and team 1 leads team 0 in net worth by more than `tithe.gapFrom`
- WHEN a team-0 hero kills a team-1 hero
- THEN the killer and the assists share (gap - gapFrom) x perGap extra gold, at most `tithe.max`, and the HUD gets a `tithe` event and banner; a kill the other way pays no tithe

#### Scenario: The team behind earns faster (R5 P5B fix)

- GIVEN team 0 trails team 1 in net worth by more than `gold.catchUp.from`
- WHEN a second of match time passes
- THEN each team-0 hero gets `gold.catchUp.perK` more passive gold for each 1000 behind past `from`, at most `gold.catchUp.max`, and team 1 gets none extra

#### Scenario: A finished build still spends (R5 P5B fix)

- GIVEN a bot past its 5 core items with a full bag and gold for the next extra on its line
- WHEN it is at a shop
- THEN it sells its cheapest item and buys the extra, so `node qa/hollow-crown/economy.mjs 20 tiers 1 --objectives` keeps the median unspent gold at most 1500 on every tier

#### Scenario: A Lantern well

- GIVEN a lit well (2:00, then every 2:00 after a take)
- WHEN heroes of one team stand inside it with no enemy hero inside for 8 s
- THEN the well is taken: those heroes and allies within 10 tiles get Wellglow, the heroes inside share its gold and each gets 100 XP, and it lights again at the next 2:00 mark; with heroes of both teams inside the count stops

#### Scenario: A Beacon stone

- GIVEN an open Beacon stone (from 1:00)
- WHEN one team holds it alone for 8 s
- THEN the heroes inside each get 60 XP, and that team sees 10 tiles round it until the other team takes it back, which it cannot do for 20 s

#### Scenario: Bots fight over the objectives and stomps end

- GIVEN `node qa/hollow-crown/objectives.mjs 20 normal 1` (3v3) and `--size 5`
- WHEN the matches end
- THEN each well and beacon is contested by both teams in at least 60% of matches, at most 2 of 10 matches end on the time limit, and the team ahead at 6:00 still wins at least 65%

### Requirement: Ten heroes, and spells you can read in a crowd (R5 P5A)

The roster SHALL have ten heroes, five a faction, with a support saver, a mobile assassin, a ranged siege and a zone controller among them. Every hero windup SHALL show its shape and its side over the crowd, not only on the ground.

#### Scenario: Each new hero is fair in bot matches

- GIVEN `node qa/hollow-crown/heroes-wave1.mjs 50 1` (100 swap-draft 3v3 matches on Normal, picks from all ten heroes)
- WHEN the matches end
- THEN Pell, Hesper, Fenna and Ossery each win 40 to 60% of their matches, each of their abilities is cast at least once a match on average, and every match ends between 7:00 and 10:00

#### Scenario: Fenna saves an ally

- GIVEN an allied hero who is slowed and about to take a hit
- WHEN Fenna casts Cocoon on that ally
- THEN the slow is gone, the hit does no damage for 1.25 s, the ally cannot act meanwhile, and the cocoon opens with a heal

#### Scenario: A windup reads over a crowd

- GIVEN a teamfight on desktop (1280x720) or phone (390x844) and a hero that starts a cast
- WHEN the windup starts
- THEN a ring, wedge or arrow in the side colour (teal for the player's team, red-orange for the other), on a dark plate of the same side colour, shows above the caster's HP bar along with the ground mark, an enemy's faction ground art under it is dimmed, and nothing shows over a caster hidden in fog
- AND a judge names the shape and the team in all 8 teamfight frames of spellread.e2e at 1280x720 and in at least 6 of 8 at 390x844

### Requirement: Sixteen heroes, and spell art that does not drown the fight (R6 P6A)

The roster SHALL have sixteen heroes, eight a faction, and every hero SHALL be fair in drafted bot matches. Windup glyphs SHALL draw before other spell art, short casts SHALL show their glyph above the HP bar and the hit numbers, and spell ground SHALL NOT wash a fight frame in near-white.

#### Scenario: Every hero is fair in drafted bot matches

- GIVEN `node qa/hollow-crown/heroes-wave1.mjs <seeds> <first> --draft --heroes all --band 42,58` on two separate seed ranges of at least 200 seeds each (400 or more drafted 3v3 matches a range on Normal, each seed twice with the sides swapped), so each hero plays about 100 or more matches a range
- WHEN the matches end
- THEN each of the sixteen heroes wins 42 to 58% of its matches in each range, with its 95% interval reported, each ability is cast at least once a match on average, and every match ends by 10:00

#### Scenario: A melee windup reads over the bar and the numbers

- GIVEN a teamfight at 1280x720 or 390x844 and a hero that starts a short cast (melee or round itself)
- WHEN the windup starts
- THEN its glyph shows above the HP bar and the hit numbers, with a dark outline, in the side colour, even when the fight is full of other spell art

#### Scenario: Spell ground stays readable

- GIVEN the 8 teamfight frames of spellread.e2e at 1280x720
- WHEN each frame is compared with the same frame drawn without effects
- THEN near-white pixels (luma over 230) that the effects added cover at most 3% of the frame

#### Scenario: Ossery's brace does not freeze it

- GIVEN `node qa/hollow-crown/bot.mjs 10 normal 201 --size 3`
- WHEN Ossery casts Dig In
- THEN it is slowed 75% but not rooted, bots use each of its abilities at least once a match, and it is the unit that stands still longest in at most 3 of the 10 matches

### Requirement: Lantern flares call the team, and bots answer (R5 P5D)

The player SHALL be able to drop a lantern flare of three types (gather, danger, on my way) on the ground or on the minimap, on desktop and on touch. Allied bots SHALL walk to a gather flare, back off from a danger flare, and send danger flares of their own. A flare SHALL not move the hero or pin a unit.

#### Scenario: Alt + click drops a flare on desktop

- GIVEN a match at 1280x720
- WHEN the player holds Alt and left-clicks the ground (gather; on an enemy unit it is danger), right-clicks (danger), or Shift + left-clicks (on my way), or Alt + clicks the minimap
- THEN a flare in the type's colour (gold, red, green) draws on the ground with a light and its glyph, blinks on the minimap, plays its sound, and the hero gets no move order; a second flare within 1 s is refused with "too fast"

#### Scenario: A held finger opens the flare wheel on a phone

- GIVEN a match at 390x844 on touch
- WHEN the player holds a finger still on the world or the minimap for 0.45 s
- THEN a wheel of three 48 px buttons (danger, gather, on my way) opens; lifting in place drops gather, sliding left drops danger, sliding right drops on my way, sliding down cancels; a short tap still moves the hero

#### Scenario: Allied bots answer a gather flare

- GIVEN `node qa/hollow-crown/signals.test.mjs` (3 Normal matches, a gather flare every 20 s, 15 to 35 tiles from an allied bot in a straight walk)
- WHEN 3 s pass
- THEN at least 70% of those bots are 4 or more tiles nearer; a bot fighting for the boss or healing badly hurt may stay; the nearest bot answers a player's gather with an on-my-way flare

#### Scenario: Bots back off from danger and warn

- GIVEN the same matches with a danger flare 4 to 7 tiles from an allied bot
- WHEN 3 s pass
- THEN at least 70% of those bots are 3 or more tiles farther, and the bots send their own danger flares when two or more enemy heroes close on an ally who stands alone

#### Scenario: The refused line says how to fix it

- GIVEN a scripted 10-minute player at 1280x720 and at 390x844 (`ONLY=toast node qa/hollow-crown/pings.e2e.mjs`)
- WHEN it casts unlearned or cooling spells
- THEN "Learn it first" says "press U" on desktop and "tap the +" on touch, castFailed is at most 1.5 times castStart, and each line shows at most 1.5 s

#### Scenario: Bot matches have kills, and the sides are even

- GIVEN `node qa/hollow-crown/bot.mjs 20 normal 1` and `bot.mjs 20 swap 1` with and without `--tier hard`
- WHEN the matches end
- THEN a Normal match has at least 12 kills on average and none has fewer than 4, every match ends between 7:00 and 10:00, and each side wins 40 to 60% on Normal and on Hard

### Requirement: Recall home

A hero SHALL be able to recall: a 4 s channel on the spot that lands at the team's fountain. Enemy damage, a step, a cast or death SHALL break it. The rules SHALL emit `recallStart`, `recallCancel` and `recalled`.

#### Scenario: Recall key

- GIVEN the player's hero stands in a lane with no enemy near
- WHEN the player presses B (the sim's recall order)
- THEN the recall effect plays for 4 s and the hero appears at the fountain

#### Scenario: A hit breaks the recall

- GIVEN a hero is recalling
- WHEN an enemy hits it
- THEN the channel stops with `recallCancel` (reason 'damage') and the hero stays where it is

#### Scenario: Bots leave telegraph circles

- GIVEN a bot stands where a Spit or a Cairnback slam will land
- WHEN the telegraph shows
- THEN the bot steps out with a chance of 50%, 80% or 100% at Easy, Normal or Hard

### Requirement: Sound is synthesized and stops when hidden

Music, ambience and effects SHALL be synthesized with WebAudio, with no audio files. Music SHALL change with the day-night mood and add a fight layer during hero fights. The page SHALL go silent when hidden.

#### Scenario: Hidden tab

- GIVEN a match with music playing
- WHEN the tab is hidden
- THEN the sound stops and the simulation pauses, and both resume when the tab is shown again

### Requirement: Settings

Settings SHALL offer master, music and effects volume, edge pan, quick cast, damage numbers, pixel size, graphics level (High, Medium, Low), shadows, reduced motion and key remapping, saved between visits. Every setting SHALL change the game when it changes and SHALL be applied when the game starts.

#### Scenario: Quick cast off

- GIVEN quick cast is turned off
- WHEN the player presses Q
- THEN the aim waits for a left click instead of casting at once

#### Scenario: Reduced motion

- GIVEN reduced motion is on
- WHEN a heavy hit or Furnace Drop lands
- THEN the screen does not shake and flashes are slower

### Requirement: Battlefield info

The game SHALL show a unit card for the unit under the mouse on the next frame, with HP, mana, items, net worth and statuses with seconds left. Ctrl or Alt with a left click SHALL pin the card; a plain left click SHALL still attack. Ability and item tooltips SHALL show cooldown, mana, range and damage from the data. The scoreboard SHALL show net worth and damage.

#### Scenario: HUD interaction and coverage

- WHEN a player taps a HUD control
- THEN A click on the HUD SHALL never fire an armed cast. On portrait phones, in the default 3v3 match, lasting HUD blocks (panels and touch controls) SHALL cover at most 30% of the screen rows.

#### Scenario: Hover and pin

- GIVEN a match on a desktop screen
- WHEN the player moves the mouse over an enemy creep
- THEN its card shows on the next frame
- AND when the player holds Ctrl and clicks it, the card stays after the mouse leaves, and no attack order is sent

#### Scenario: A stun on the hero

- GIVEN the player's hero is stunned for 3 s and slowed for 5 s
- WHEN the HUD draws
- THEN a status strip next to the hero panel shows STUN 3 and SLOW 5, debuffs first

#### Scenario: A phone in portrait
- GIVEN a 3v3 match on a touch phone at 390x844, 360x640 or 320x568
- WHEN the HUD is drawn
- THEN the minimap, score, heads and pause share one top band, recall, Hold Fast and shop share the hero strip row
- AND the rows that any lasting HUD block covers are at most 30% of the screen height
- AND every touch control is still at least 44 css px on its shorter side
- AND attack, Q W E R, recall, Hold Fast, shop, pause, the minimap, HP, mana and gold are all on screen (`qa/hollow-crown/info.e2e.mjs`)

#### Scenario: Touch shop

- GIVEN a phone and the shop open
- WHEN no item has been tapped
- THEN the first recommended item's name and effect show, a BUY button of at least 44 css px buys it, and no item is shown twice

### Requirement: Kill moments

The game SHALL call out double and triple kills, a shutdown and a team wipe with an original banner and its own sound.

#### Scenario: A double kill

- GIVEN the player's hero kills an enemy hero
- WHEN it kills another within 10 s
- THEN the banner "Two lamps out" shows with the hero's name and the double sound plays

### Requirement: The edge of the map looks like a world (R4 P4F)

The game SHALL draw land past the edge of the map, so the camera that follows the hero never shows empty colour. Roads SHALL read as built, lamps SHALL mark landmarks, and forests SHALL mix several kinds of pine.

#### Scenario: The hero stands at the edge

- GIVEN a match at 1280x720 or 844x390 on a touch phone
- WHEN the player's hero stands at its spawn, at a map corner or at the side lanes
- THEN at most 3% of the frame is flat empty colour (#0b0e24), and land, trees or water continue past the edge

#### Scenario: A plank road

- GIVEN the Reedmarch plank road or a corner bridge by day
- WHEN the player looks at it
- THEN the deck shows separate boards: at least 4 colours and no colour over 60% of its pixels

#### Scenario: Lamps at night

- GIVEN the map at night
- WHEN the player looks at the lamps
- THEN there are at most 85 lamp posts, placed at towers, path mouths, base exits, bridges and the Crownfall avenue, and each lamp head shows a 1 to 2 px bright core

#### Scenario: A forest you can remember

- GIVEN any forest
- WHEN the player walks through it in two matches
- THEN it mixes 4 to 6 kinds of pine, and each tree stands at the same place with the same kind each match

### Requirement: The arcade machine stands in every view

Hollow Crown SHALL have a cabinet at the end of the Strategy row on the homepage, a Corridor cabinet, dates in the game-updates orders, and an All Games entry, and opening any of them SHALL load `/hollow-crown/`.

#### Scenario: Opening the cabinet

- GIVEN the arcade homepage at 1280, 390 and 320 px wide
- WHEN the player opens the Strategy row and starts the Hollow Crown cabinet
- THEN the marquee shows the whole title and subtitle, and the game's title screen loads

### Requirement: Draft, bans and the loading card (R5 P5C)

Before a match the player SHALL pick one hero and MAY ban one. Bots fill both teams by role, and the two teams SHALL never share a hero. The pick screen SHALL show cooldown, mana, range and damage for each ability. The loading card SHALL show both lineups and the bans.

#### Scenario: Picking with a ban

- GIVEN the pick screen at 1280 or 390 px wide
- WHEN the player bans a hero and picks another
- THEN the banned hero is on neither team, and the loading card lists both lineups and the ban

#### Scenario: Reading an ability

- GIVEN the pick screen with a hero selected
- WHEN the player looks at the info panel
- THEN each ability shows its cooldown, mana, range and damage, with no cut text

#### Scenario: Hero names on a phone

- GIVEN the pick screen at 390x844, 844x390 or 320x568
- WHEN the cards are drawn
- THEN every hero name sits inside its card frame, and the info panel still shows the numbers of each ability

### Requirement: Objectives and lights read in the world (R5 P5C)

Lantern wells and beacon stones SHALL stand in the world, at least 12 low-res px across at 1280 and 390, and change colour with their state. At night no band a quarter of the screen tall SHALL be more than 70% near-black. A view SHALL hold at most 4 flat lamp discs, and rain SHALL cover at most 10% of the frame.

#### Scenario: A stone opens

- GIVEN a beacon stone on screen
- WHEN it changes from closed to open to taken
- THEN its colour changes in the world

#### Scenario: Night on the lane

- GIVEN night mood at 390 and 1280
- WHEN the camera rests on the lane, base, top or river
- THEN the ground and paths stay readable, and lamp pools fade at their edges

### Requirement: Attacks, hurts, recall and teamfights read (R5 P5E)

Every attack SHALL show two anticipation poses, one smear pose just before contact, and two or three recovery poses. Creeps and camp monsters SHALL flinch when hit. A hero SHALL play its recall loop for the whole channel. In a crowd of 6 or more units, the bars and team rims of units other than the player's hero and its target SHALL dim to at most 50% alpha.

#### Scenario: A creep is hit

- GIVEN a creep in a lane
- WHEN it loses health
- THEN it flinches, at most once per 0.4 s

#### Scenario: Recall

- GIVEN a hero that starts a recall
- WHEN the channel runs
- THEN the hero plays the recall loop on every tick until it is recalled or the recall is cancelled

#### Scenario: A teamfight on desktop and phone

- GIVEN a teamfight at 1280x720 or 390x844
- WHEN 6 or more units overlap
- THEN the player's hero can be found in every frame, and teal and crimson team marks never mix on one unit

### Requirement: Practice, profile and the colorblind cue (R5 P5F)

The title SHALL offer a guided practice. The practice SHALL teach move, tower range, last hit, learn, cast, shop and recall, in that order, and SHALL teach tower range before the hero reaches the first enemy tower. The game SHALL keep a profile with match history and hero records in localStorage. The result screen SHALL group rows under team headers and show each hero's name. A colorblind setting SHALL add a shape cue to team markers.

#### Scenario: A new player starts the practice

- GIVEN the title screen at 1280x720 or 390x844
- WHEN the player picks Practice
- THEN a one-lane 3v3 match starts with easy bots, and a panel names the first step and a gold ring marks where to go

#### Scenario: The tower step

- GIVEN the practice move step is done
- WHEN the tower step shows
- THEN a red ring marks the enemy tower's reach, and a player who follows the steps takes no tower shot before 1:00

#### Scenario: The profile after a reload

- GIVEN a finished match
- WHEN the page reloads and the player opens Profile
- THEN the match is in the history and the hero's record counts it

#### Scenario: Result names

- GIVEN a result screen at 1280x720 or 390x844, at 3v3 or 5v5
- WHEN it shows
- THEN the player's team header comes first, and every row shows a hero name of at least 8 css px that does not clip

#### Scenario: Colorblind cue

- GIVEN the colorblind setting is on
- WHEN heroes are seen in a match
- THEN an enemy hero's ring has 4 notches and an ally's ring has none

### Requirement: The outcome follows play, and a blocked order still moves (R6 P6B)

The two sides SHALL be even: on the point-symmetric map, team 1's lane flow fields SHALL be team 0's turned half round, and new lane creeps SHALL face their way before they walk. A move or attack-move onto a blocked tile or a building SHALL walk to the nearest spot within 4 tiles of the click where the hero can stand; if there is none, the game SHALL show "Can't go there" for at least 1 s. The first-match hint SHALL not show during the guided practice.

#### Scenario: The two teams' lane fields are mirror images

- GIVEN `node qa/hollow-crown/nav.test.mjs` on Ardenmere
- WHEN the lane fields of team 0 (lane k) and team 1 (lane 2 - k) are built
- THEN every mirror cell has the same value and the opposite direction

#### Scenario: The sides win alike

- GIVEN `node qa/hollow-crown/balance.mjs 50 normal 1` and `50 normal 51` (swap matches: each seed twice, the picks on both sides)
- WHEN the matches end
- THEN each side wins 45 to 55% over the matches, and the report shows per side the structure damage from waves, heroes and the boss, the lanes lost, the objectives taken, and each hero's win rate with a 95% interval

#### Scenario: A click on a building walks to its edge

- GIVEN a hero at (10, 120) on Ardenmere at 1280x720 or 390x844
- WHEN the player right-clicks (17.1, 113.7) on the Crownstone, or taps it on touch
- THEN the hero moves within 0.5 s and stops within 2 tiles of the click; over 200 random blocked clicks near buildings the hero walks to a standable spot (ending within 1 tile of it) or the cue shows, and it never stands idle without the cue

#### Scenario: A click on your own gate or tower walks there

- GIVEN a desktop player whose hero stands near the own middle gate at 1280x720
- WHEN the player right-clicks the gate under the cursor
- THEN the hero walks toward the gate and the move marker pulses where the player clicked; the gate is not selected
- AND a first left click on the gate selects it (its card shows), and a second left click on it while it is selected walks the hero there with the marker

#### Scenario: A click deep in a wood gives the cue

- GIVEN a click with no standable spot within 4 tiles
- WHEN the player orders a move or attack-move there
- THEN the hero gets no order, a red ring marks the click, "Can't go there" shows for 1.4 s and a clink plays

#### Scenario: No first-match hint in practice

- GIVEN the title's Practice entry at 1280x720 or 390x844
- WHEN the guide starts
- THEN `practiceStep` is `move` and the first-match hint box does not show

#### Scenario: Normal and Hard heroes answer a creep push

- GIVEN at least two more visible enemy creeps than friendly creeps at a damaged, vulnerable lane building with no visible enemy hero there, between 2:00 and 4:00
- WHEN the team layer thinks (once a second)
- THEN Normal assigns one available defender per two extra creeps and Hard assigns one per five, leaving other heroes free to push
- AND Hard continues to cover those lane waves through minute six and can call the whole team back for a large base wave or an exposed Crownstone
- AND Easy skips coordinated wave defence

#### Scenario: An idle player's team does not win the probe

- GIVEN `node qa/hollow-crown/bot.mjs 5 probe 1` (the player's hero stands idle, Normal bots)
- WHEN the matches end
- THEN each match has at least 6 hero kills and the idle player's team wins at most 1 of the 5

### Requirement: Power comes from play, and the shop sells once (R6 P6C)

Levels and gold SHALL come mostly from play: last hits, creeps dying near the hero, kills and objectives. Passive income SHALL give at most 35% of a median hero's gold and XP by 10:00. The catch-up for a trailing hero or team SHALL lift only income from play. XP from play SHALL follow a pace toward level 12 near 7:45, and only a hero that was out on the map in the last 30 s SHALL get an XP boost.

#### Scenario: Rally and shop purchases

- WHEN a team falls behind and visits the shop
- THEN The team behind in hero kills SHALL take less damage from enemy heroes and deal more to them (Rally). On touch, a tap on a shop tile SHALL only select it, and BUY SHALL buy the selected item once. Items the hero owns that do not stack SHALL be greyed and not sold again.

#### Scenario: An idle hero falls behind

- GIVEN `node qa/hollow-crown/economy.mjs 10 idle 1 --objectives` (one hero of a team stands at its fountain)
- WHEN the matches reach 8:00
- THEN the idle hero is at least 3 levels below the median hero and has at most 50% of its gold, and passive income is at most 35% of the median hero's gold and XP by 10:00

#### Scenario: Active heroes still reach the ultimate

- GIVEN `node qa/hollow-crown/economy.mjs 12 tiers 1 --objectives`
- WHEN the Normal matches end (all by 10:00)
- THEN the median hero reaches level 12 between 7:30 and 8:30, at least 75% reach it by 10:00, the mean final level is at least 11, and the median hero reaches level 12 in at least half the matches

#### Scenario: A lead in kills does not run away

- GIVEN `node qa/hollow-crown/economy.mjs 12 tiers 1 --objectives` and `node qa/hollow-crown/bot.mjs 10 normal 1`
- WHEN the matches reach 10:00 or end
- THEN the mean gap in hero kills between the teams is at most 3.0, because the team behind in kills takes less damage from enemy heroes and deals more to them (Rally)

#### Scenario: Level 12 comes near the same time in fast and slow matches

- GIVEN `node qa/hollow-crown/economy.mjs 12 tiers 1 --objectives` and seed 101
- WHEN the Normal and Hard matches end
- THEN on each tier the median hero reaches level 12 between 7:30 and 8:30 and at least 75% of heroes reach it, and an idle hero at its fountain gets no XP boost

#### Scenario: A double tap buys one pair of boots

- GIVEN a phone at 390x844 with the shop open and gold for two pairs of boots
- WHEN the player taps the boots tile twice, then BUY twice, then double-taps BUY
- THEN the tile taps buy nothing, the hero holds exactly 1 pair of boots, the boots tile shows a dash for its price, and BUY reads OWNED and buys nothing

#### Scenario: Desktop one-click buy stays

- GIVEN the shop open at 1280x720 with a mouse
- WHEN the player clicks the boots tile once
- THEN the boots are bought; a second click on the owned tile buys nothing

#### Scenario: A tower does not burst a new hero

- GIVEN `node qa/hollow-crown/economy.mjs tower` (each hero at level 1 walks into an enemy Watch's range)
- WHEN the Watch shoots it, ramp included
- THEN no shot is over 15% of the hero's HP and the hero lives at least 4 s

### Requirement: A second way to play: Drawn Lots (R6 P6E)

The title menu SHALL offer Drawn Lots beside the normal match. In Drawn Lots every hero of both teams is drawn by lot, the player's hero and side too, with no hero on both sides, at 3v3 or 5v5. The player MAY trade the drawn hero once for a hero nobody holds. The match then plays the drawn lineups on Ardenmere with the chosen bot tier for both teams, under the 10-minute rule (D3). Play again after a Drawn Lots match SHALL open a fresh draw.

#### Scenario: The title opens the draw

- GIVEN the title at 1280x720 (mouse), 390x844 or 844x390 (touch)
- WHEN the player clicks or taps DRAWN LOTS
- THEN the Drawn Lots screen shows the drawn hero, both lineups, the bot tier, the team size, REDRAW and START, all inside the screen, with no control over another and every touch control at least 44 css px

#### Scenario: One redraw

- GIVEN a drawn lot
- WHEN the player presses REDRAW twice
- THEN the first press trades the player's hero for one no team held, the allies and the enemy stay, and the second press does nothing (the button reads DRAWN)

#### Scenario: START plays the drawn lineup

- GIVEN a drawn lot
- WHEN the player presses START
- THEN after the loading card the match has the lot's two lineups, side and hero, and the match runs with no page error (`qa/hollow-crown/lots.e2e.mjs`)

#### Scenario: Bots play the mode to an end with no stuck unit

- GIVEN `node qa/hollow-crown/lots.mjs 20 normal 1` (3v3) and `node qa/hollow-crown/lots.mjs 10 normal 101 --size 5`
- WHEN bots play every hero of each drawn lot to the result
- THEN every match ends by 10:00, at most 2 in 10 on the time limit, no unit is stuck over 5 s or stands still over 5 s while it wants to move, and every hero casts in every match

### Requirement: One kill count and clear boxes (R6 P6F)

The top HUD, the scoreboard K column and the result screen SHALL show the same hero-kill count. The result SHALL say why the winner won. HUD boxes SHALL NOT cover each other, the ally portraits or the score. A hero below level 3 SHALL see a warning before it walks into an enemy tower's range.

#### Scenario: Kill counts agree all match

- GIVEN a bot-played 10-minute match at 1280x720 or 390x844
- WHEN the top score, the K column sum and the end state are read every 10 s and on the result screen
- THEN all of them show the same two numbers (`qa/hollow-crown/kills.e2e.mjs`)

#### Scenario: The result says why

- GIVEN a match that ends on the Crownstone, a surrender or the time limit
- WHEN the result screen shows
- THEN a line under the time names the reason, for example "Veilwood Crownstone fell" or "Time: more buildings kept, 12 to 11" (the buildings the time rule counts), and no quarter band of the frame is more than 70% near-black

#### Scenario: The line under the title agrees with the player's row

- GIVEN a won match in which the player's hero ended 0/2/0, with one earlier win on that hero in the profile
- WHEN the result screen shows
- THEN the line under the title reads the match time and the hero's K/D/A from the player's own row ("Time 9:30   Brannoc 0/2/0")
- AND the hero's record, where it shows, is in words ("Record: 1 win, 0 losses"), never two numbers joined by a dash (`qa/hollow-crown/info.test.mjs`, `qa/hollow-crown/info.e2e.mjs`)

#### Scenario: Boxes stay apart on every layout

- GIVEN a first match or a guided practice at 390x844, 844x390 or 1280x720
- WHEN the hint, the practice panel, toasts, the pinned unit card, the ally portraits and the score are drawn
- THEN no two of them overlap by any pixel, and on a phone the unit card uses at most 12% of the height and folds to one row while the player deals or takes damage (`layout.e2e.mjs`)

#### Scenario: A new hero is warned before a tower

- GIVEN a level 1 or 2 hero walking at an enemy tower at 390x844
- WHEN it comes within 4 tiles of the tower's reach
- THEN the toast row shows "Tower ahead! Wait for creeps" before it enters range, in 10 of 10 runs, and no hero dies to a tower before 1:00 (`towerwarn.e2e.mjs`)

#### Scenario: The pick screen fits sixteen heroes

- GIVEN the pick screen at 390x844, 844x390 or 1280x720
- WHEN each hero is selected
- THEN every hero name sits inside its card frame and the info panel shows each ability's cooldown, mana, range and damage (`pick.e2e.mjs`)

#### Scenario: Attacks and hurts read at 30 and 60 fps

- GIVEN every attack and hurt clip on the engine animator at 30 and 60 fps
- WHEN the motion critic reads the poses shown on each display frame
- THEN attacks show 2 wind-up poses, a smear, the contact within one frame of the hit and 2 recovery poses, hurts flinch within one pose step and settle by 0.6 s, and every clip scores at least 7 of 10 at both rates (`motion-critic.mjs`)

### Requirement: Items show how to use them (R7 playtest)

Each item slot SHALL show the key or button that uses it. Usable (active) items SHALL look different from passive items and SHALL show their cooldown and charges. Hovering a slot, or holding it on a phone, SHALL say what the item does and how to use it. The first time the player gets a usable item, a short hint SHALL point at its slot, once per browser. A targeted item SHALL show the same aim preview as an ability, and a refused use SHALL give the same refusal cue.

#### Scenario: Slots show their keys

- GIVEN a match at 1280x720 with a mouse and keys
- WHEN the HUD is drawn
- THEN each of the six item slots shows its key (1 to 6, or the player's own binding) in its top left corner, and an empty slot shows it dimmed (`hud-feedback.e2e.mjs`, `item-use.e2e.mjs`)

#### Scenario: Active and passive items look different

- GIVEN the player holds a Mending Draught and a passive item
- WHEN the HUD is drawn
- THEN the draught has a gold frame and a gold corner mark, the passive item a plain inner frame, and the draught shows a cooldown sweep after use (`item-use.e2e.mjs`)

#### Scenario: The tooltip says how to use an item

- GIVEN the pointer over an item slot or a shop tile, or a 450 ms hold on a phone slot
- WHEN the tip opens
- THEN it says "Active item" or "Passive: always on", and for an active item "Press 1 or click to drink" (desktop), "Tap to drink" (phone), or "Press 1 to throw at the cursor" for a targeted item; with a pad in use it adds "Pad: LB + X"

#### Scenario: The shop's how-to line is whole on a narrow phone

- GIVEN the shop open at the fountain at 390x844 with the Mending Draught selected
- WHEN the panel is drawn
- THEN it shows "Tap its slot to drink" whole (the longest of "Active: tap its slot to drink", "Tap its slot to drink" and "Tap slot to drink" that fits), never a line cut before its verb, and at 1280x720 "Active: press its slot key to drink" (`item-use.e2e.mjs` checks the drawn width)

#### Scenario: A one-time hint after the first usable item

- GIVEN a browser that has not seen the item hint
- WHEN the player buys a usable item, or 8 s after the move hint with the starting draught
- THEN a panel over the slot says "Mending Draught is in slot 1. Press 1 to drink." (on a phone, where the buttons have no numbers, "Mending Draught is ready. Tap the glowing slot to drink."), the slot gets a gold pulse, a click or tap closes it, it closes after 12 s or on use, and it is not shown again after a reload (`item-use.test.mjs`, `item-use.e2e.mjs`)

#### Scenario: Targeted items aim like abilities

- GIVEN a targeted item such as Glimmer Dust
- WHEN its key is held or it is clicked in the HUD
- THEN the same ground preview as an ability shows its range and area, the next click places it, and a use on cooldown or with no target shows the refused line and sound

#### Scenario: Pad and practice teach items

- GIVEN a gamepad
- WHEN LB is held and X, Y, B, A, RB or RT is pressed
- THEN items 1 to 6 are used and no ability or attack starts
- AND the guided practice has a step "Use an item": buy a Mending Draught, then press its key or tap it (`practice.test.mjs`)

### Requirement: The player can tell who each hero is (playtest 2026-12-13)

Every hero on screen SHALL show its name over its health bar in its team colour, and the player's own hero SHALL be marked. Each hero other than the player's SHALL stand on a team ring that differs in colour and shape between allies and enemies, and creeps SHALL have none. Heroes SHALL be drawn clearly larger than creeps and SHALL keep a team rim at night. The HUD SHALL let the player match each head to a name, role, level and state, and show that hero's card.

#### Scenario: Name labels in a fight

- GIVEN a 5v5 match, a staged fight with eight heroes round the player's, and one enemy left in fog
- WHEN the frame is drawn at 1280x720, 390x844 or 844x390
- THEN every seen hero on screen has a label with its name (at least 3 letters) in its team colour, the player's own label is gold, whole and framed, the hero in fog has no label, every label is inside the screen, whole labels do not overlap, and letters are at least 10 css px tall (`heroes-read.e2e.mjs`)

#### Scenario: Colour-blind labels and team rings

- GIVEN the same fight
- WHEN Colorblind is on
- THEN allies' labels are blue and enemies' orange, and every seen hero other than the player's stands on a team ring, notched for enemies, while creeps have none (`heroes-read.e2e.mjs`)

#### Scenario: Heroes are larger than creeps

- GIVEN the same fight
- WHEN the scene is drawn
- THEN the median drawn hero height is at least 1.3 times the median creep height (`heroes-read.e2e.mjs`)

#### Scenario: Heads show who is who

- GIVEN a match at 1280x720
- WHEN the pointer is over an enemy head at the top
- THEN that hero's card shows its name and role, and a click keeps it pinned after the pointer moves away
- GIVEN a match on a phone (390x844 or 844x390)
- WHEN the player taps the head rows
- THEN a hero list opens with rows at least 44 css px tall, and a tap on a row shows that hero's card and closes the list (`heroes-read.e2e.mjs`)

#### Scenario: Names stay readable with the HUD busy

- GIVEN the same staged fight with the move hint, the item hint, a First Blood banner and a pinned unit card showing, and hit numbers over the fight
- WHEN the frame is drawn at 1280x720, 390x844 or 844x390
- THEN no HUD widget covers the player's own label, no HUD widget or hit number covers any whole label, every label is over its hero's bar or joined to it by a leader line, and every seen hero on screen still has a label (`heroes-read.e2e.mjs`)

#### Scenario: Names stay on top of spells in a real fight

- GIVEN a tight clump of nine heroes from both teams whose bots cast spells, with windup glyphs from two or more heroes and hit numbers in the same frame
- WHEN the frame is drawn at 1280x720, 390x844 or 844x390
- THEN every seen hero on screen that no HUD box hides has a name plate at full strength with at least its first 3 letters, every pixel of each plate is the plate's ink or its letter colour (no glyph, glow, outline, team mark, leader line or other plate drawn over it), no HUD box covers it, and no hit number overlaps a plate or another hit number (`heroes-read.e2e.mjs`)
- AND the same holds in 3 teamfight frames of a real 5v5 bot match with a fixed seed, with no staging

#### Scenario: Names in the player's own fight, with the follow camera

- GIVEN a real 5v5 bot match (seed 3, Hollin, Emberhold) and the camera that follows the player's hero, with the first-match move hint gone
- WHEN the player's first fight (2 or more seen enemies and 3 or more allies within 7 tiles) is drawn at 1280x720, 390x844 or 844x390, including a fight beside the kill feed and the ally heads
- THEN in 4 frames every seen hero on screen that no HUD box hides has a whole name plate at full strength, and the kill feed counts as HUD only where its heads draw (`heroes-read.e2e.mjs`, part `follow`)

#### Scenario: A name under the HUD does not count

- GIVEN the label keep-out switched off and an ally moved so that its name plate sits on the hero panel
- WHEN the readable check runs
- THEN it reports that hero as not labelled; with the keep-out back on, the plate moves off the panel and the hero is readable again (`heroes-read.e2e.mjs`)

#### Scenario: Heroes stand out from scenery

- GIVEN the fine pixel size, by day and by night
- WHEN trees, towers, bridges, props and heroes are drawn
- THEN hero and creep outlines are one base pixel wide (two texels), and scenery outlines are one texel, so heroes carry the strongest lines (before and after shots in `games/hollow-crown/shots/feedback-followup/`)


### Requirement: The fountain of health is easy to find and to read (playtest 2026-12-13)

Each team's fountain SHALL be drawn in the world, larger than before, with moving water, on a glowing pool that marks exactly the ground where it heals, in that team's colours. A hero healing there SHALL show it: green plus signs and motes on the hero, the HP it got back as a green number, and a soft chime for the player's own hero.

#### Scenario: Finding a heal

- WHEN a wounded hero leaves a fight
- THEN The minimap SHALL mark each fountain with a plus icon, and the fountain's card (hover on desktop, a tap on touch) SHALL say what it does. When the player's hero is low on health and out of a fight, the game SHALL say once a match where to heal, with the live recall key, and the guided practice SHALL name the fountain once.

#### Scenario: The pool shows at the start view

- GIVEN a new match (seed 4, Brannoc, Emberhold)
- WHEN the first frames are drawn at 1280x720 or 390x844, by day or by night
- THEN the fountain model is drawn with no health bar, its centre is on screen, the pool's fill and rings sit at exactly the heal radius (`ECONOMY.fountain.healRadius`, 6 tiles), and at least 25% of the pixels in the pool's edge band differ from the same frame without the pool (`fountain.e2e.mjs`)

#### Scenario: A hurt hero heals in the pool

- GIVEN the player's hero at 25% HP inside its fountain's radius
- WHEN a second of play passes
- THEN its HP rises, green '+' glyphs and a '+N' number are drawn over it, heal-green pixels show near it, and the heal chime plays (`fountain.e2e.mjs`)

#### Scenario: Minimap and card

- GIVEN a match
- WHEN the minimap is drawn
- THEN both fountains are drawn as a plus icon, not as tower squares
- WHEN the pointer is over the fountain (desktop) or the player taps it (touch)
- THEN its card says "Fountain of health" and what it does (`fountain.e2e.mjs`)

#### Scenario: Low health says where to heal, once

- GIVEN the player's hero away from its fountain, under 30% HP
- WHEN an enemy hero stands within 9 tiles, or the hero lost HP in the last 3 s
- THEN no hint shows
- WHEN the hero is out of the fight for 3 s
- THEN one hint says "Low health: go to the fountain or press B to recall" (the live recall key; "tap RECALL" on touch) inside the safe area, at least 44 css px tall on touch, with a gold arrow at the screen edge toward the fountain while it is off screen
- AND after the hero heals and drops low again in the same match, the hint does not show again (`fountain.e2e.mjs`)
- AND the edge arrow keeps off the HUD blocks, the item hint, the low-health hint and the card at 1280x720, 390x844 and 844x390 (`fountain.e2e.mjs`)

#### Scenario: The fountain can not be attacked

- GIVEN the player's hero near the enemy fountain
- WHEN the player right-clicks it (desktop) or taps it (touch)
- THEN the hero gets a move order, not an attack order
- AND an attack order on the fountain sent straight to the sim is dropped, and the fountain stays alive at full HP: it is untargetable and invulnerable (`fountain.e2e.mjs`)

### Requirement: Players can see where the shop is (playtest follow-up 2026-12-14)

Each team's shop building SHALL be drawn at its base with no health bar. The minimap SHALL mark each shop with a coin icon. Near the own shop, with gold for the next pick, a small sign SHALL float over it, off the hero, the names and the HUD. A left click or a tap on the own shop SHALL open the shop and give no order. A unit in front of the shop SHALL still be the one clicked. The enemy shop SHALL be no attack target.

#### Scenario: Both shops are drawn

- GIVEN a match (seed 4, Brannoc, Emberhold) at 1280x720, 390x844 or 844x390
- WHEN the hero stands near its shop
- THEN both shops are in the view world as structures with their shop models at the rules' shop spots, the scene lists both shop models as having no bar, and hiding the own shop for one frame changes at least 40 low-res pixels round its spot (`shop-world.e2e.mjs`)

#### Scenario: Minimap and sign

- GIVEN a match
- WHEN the minimap is drawn
- THEN both shops are listed as kind 'shop' and drawn as a coin icon, beside its fountain's plus and inside the map square at every layout (390x844 included)
- WHEN the hero stands near its shop with 3000 gold
- THEN the shop sign shows inside the safe area and off every HUD block
- AND with 0 gold, or far from the shop, the sign does not show (`shop-world.e2e.mjs`)

#### Scenario: Clicking or tapping the shop opens it

- GIVEN the hero near its shop
- WHEN the player left-clicks the wagon (desktop) or taps it (touch)
- THEN the shop opens and the hero gets no move or attack order
- AND on desktop a click on the sign opens the shop, and hovering the wagon shows the card "Shop" with what it does
- WHEN the player right-clicks (desktop) or taps (touch) the enemy shop
- THEN the hero gets no attack order and the shop does not open (`shop-world.e2e.mjs`)

### Requirement: Arcade release continuity

Hollow Crown SHALL keep the player's match and rebuild its graphics after the browser restores WebGL. Input and shopping SHALL work in both desktop and phone layouts.

#### Scenario: Recover the battlefield
- **GIVEN** the title or a live battlefield
- **WHEN** the browser loses and restores the WebGL context
- **THEN** the same scene returns without stale WebGL handles, missing UI or a restart

#### Scenario: Use the entire bag
- **GIVEN** a six-item bag and an open shop on a portrait phone
- **WHEN** the player selects the last slot and sells the item
- **THEN** the shop removes that item once and credits the player

#### Scenario: Read the battlefield
- **GIVEN** the player can see a marsh beside a lane
- **WHEN** their team loses sight of it
- **THEN** the explored water keeps its shape under the fog and reveals no current enemy activity


#### Scenario: Playing for the late lead
- **GIVEN** a wave at or after 8:30
- **WHEN** the rules compare team net worth plus 600 per hero kill, using buildings to break a tie
- **THEN** the leading team gets the surge and can attack the opposing Crownstone
- **AND** tower and creep kills never inflate a team's hero kill counter

### Requirement: The artwork and controls adapt to the screen
The game SHALL present the same roster and match rules on desktop, portrait and landscape, with distinct hero portraits, illustrated scenery and touch controls on touch devices.

#### Scenario: Pick a hero on a phone
- **GIVEN** a title screen in a 320 by 640 or 844 by 390 viewport
- **WHEN** the player taps Play, chooses a faction and inspects the draft
- **THEN** the menu targets measure at least 44 CSS pixels on each axis and the draft identifies the selected fighter by name and portrait

#### Scenario: Enter the field on touch
- **GIVEN** a touch player who has confirmed the draft
- **WHEN** the match begins
- **THEN** the field, movement hint on first play, and learn controls are visible
- **AND** tapping the gold coin opens the shop and closing it returns to play

#### Scenario: Change orientation
- **GIVEN** a touch match with the shop closed
- **WHEN** the player rotates the viewport
- **THEN** movement and attack remain usable without a restart and the camera keeps the player in view

#### Scenario: Cancel an action
- **GIVEN** a player pressing a menu button
- **WHEN** the system cancels the gesture before release
- **THEN** the selection does not activate

#### Scenario: Return to the river
- **GIVEN** a match near the bridge
- **WHEN** the player pans across the river and trees
- **THEN** the banks, treetops and lane remain visually distinct and the ground pattern stays anchored to the map

### Requirement: Battlefield depth in play

The game SHALL distinguish the fighters, crowns of trees, lit paving and river at play scale through the lighting cycle without changing which enemies the player can see.

#### Scenario: Fight at the Crown
- **WHEN** the player crosses the central lane in daylight or under the lamps
- **THEN** the opening of the stone ring, the river current and the road across the water are distinct
- **AND** health bars, team colours and the player's ring remain visible over the terrain

#### Scenario: Pan toward the edge of vision
- **WHEN** the camera moves across a fixed battlefield on desktop or a touch viewport
- **THEN** material details stay registered to the ground and the edge of vision conceals unseen enemies

#### Scenario: Identify a fighter at the crossing
- **WHEN** a player watches the two waves meet in the river lane
- **THEN** the Kilnguard's furnace and the Barkling's leaf crown and shield distinguish the two sides
- **AND** a hero obscured by the arch retains a narrow team outline
- **AND** an active lantern well can be distinguished from an unlit well on desktop and portrait screens

### Requirement: Player intent and lane combat

A hero SHALL follow manual orders before automatic attacks, and the player SHALL be able to identify an opportunity to finish a visible lane creep with an ordinary attack.

#### Scenario: Dragging from anywhere on the battlefield
- **GIVEN** a phone or tablet in portrait or landscape
- **WHEN** the player touches any uncovered part of the battlefield and drags past the movement threshold
- **THEN** a movement stick appears at the starting point and the hero follows the drag direction until release or cancellation
- **AND** a second finger can aim or attack without stealing movement
- **AND** short taps, stationary ping holds, the minimap and HUD controls keep their own actions

#### Scenario: A command at the moment of acquisition
- **GIVEN** automatic attacks are enabled and an enemy enters reach
- **WHEN** the player moves or starts a channel on the same tick
- **THEN** automatic acquisition does not replace that order

#### Scenario: Pressing a confirmed spell just before recharge
- **GIVEN** a learned spell will finish recharging in at most six simulation ticks
- **WHEN** the player confirms a cast without Shift
- **THEN** the game keeps one press, checks the target, status and cost when the cooldown ends, and casts at most once
- **AND** holding the same touch or gamepad stick direction preserves the spell
- **AND** changing direction, issuing a replacement order, cancelling or dying discards it

#### Scenario: Choosing a last hit
- **GIVEN** a healthy enemy creep and another that an ordinary attack can finish are within safe reach
- **WHEN** the hero is idle without an attacking enemy hero to defend against
- **THEN** the vulnerable creep has a distinct health bar cue and receives priority for a new automatic attack
- **AND** an explicit attack still follows the player's chosen target

#### Scenario: One channel at a time
- **GIVEN** a hero is by a friendly Watch
- **WHEN** the player switches between Recall and the Waystone
- **THEN** only the latest valid channel may complete

### Requirement: Consistent combat and teammates

Combat SHALL apply modifiers to the effect before reporting the amount received. Allied bots SHALL respect team sight and immediate danger.

#### Scenario: Healing a wounded ally
- **WHEN** a heal affected by Ashen exceeds the remaining wound after the reduction
- **THEN** the ally reaches full health and the healing total increases by the actual health restored

#### Scenario: Responding to a player's lane choice
- **WHEN** the player takes a lane during the opening of a five-a-side match
- **THEN** allied laners cover the other routes and the jungler retains its role

#### Scenario: Defending against a threat on the way to a well
- **WHEN** a bot evades danger on the way to an objective
- **THEN** its retreat takes priority over the trip and the team does not signal concealed targets

#### Scenario: Getting back into the fight
- **WHEN** a hero revives at the fountain or through Second Wick
- **THEN** the displayed timer counts down to that revival
- **AND** the hero has its trait, learned passives, equipped items and any remaining team Ember time
- **AND** a revival cannot refresh item cooldowns

#### Scenario: Passive interactions
- **WHEN** Gorrum becomes immune to slows
- **THEN** positive speed effects continue to work
- **WHEN** an enemy unit attacks Hollin from melee or range
- **THEN** Thick Bark returns 16 damage once per hit without reflecting spell or retaliation damage

#### Scenario: Comeback rewards when a teammate stays at spawn
- **GIVEN** a hero has yet to leave base after the opening 30 seconds
- **WHEN** its teammates are ahead of their share of the opposing team's worth
- **THEN** they receive no extra gold, Ember Tithe or faster revival for that hero's missing income
- **AND** the correction cannot reward the team ahead, alter the scoreboard or penalise a hero who has returned to base

### Requirement: Fair difficulty and lane pressure
The game SHALL differentiate bot difficulty through decisions without granting Hard extra damage, gold or vision. The existing Easy and practice income reductions SHALL apply only to passive gold paid to those bots.

#### Scenario: A lane comes under threat
- **WHEN** a visible attack threatens a friendly tower
- **THEN** Hard can react more deliberately than Easy using the same defensive tools
- **AND** a hidden attacker alone cannot reveal the attack to the bots

#### Scenario: Passive gold at reduced difficulty
- **WHEN** an Easy bot earns passive income
- **THEN** it receives 80% of the normal amount and the recap counts the actual amount
- **AND** a dead bot neither gains nor loses passive gold and its human teammate earns the normal rate

#### Scenario: Playing for the objective
- **WHEN** teams compete on either side in three or five player squads
- **THEN** active play and coordinated sieges can establish a lead while comeback rewards leave room to recover
- **AND** matches end by ten minutes with identical victory rules for both teams

### Requirement: Passable gate and ramp surfaces
The battlefield SHALL show an uninterrupted lane under the gate and continuous walkable slopes on both sides of the map.

#### Scenario: Approaching the middle gate
- **WHEN** a player steers past the Veilwood gate in portrait, landscape or desktop play
- **THEN** the painted road remains visible under the arch, nearby ruins read as broken stone and walkable slopes have no staircase of cliff outlines
- **AND** actual cliff faces, fog and the playable routes remain intact

### Requirement: The team benefits from its player taking the field
Both teams SHALL earn the same lane benefits for the same actions. Easy SHALL offer a learning opportunity while still challenging a team that leaves a lane unattended.

#### Scenario: The player stays in the fountain
- **WHEN** one team's player stays at spawn from the start and the other team's heroes take the field
- **THEN** the participating team can build stronger waves through play
- **AND** a player joining late can restore their contribution to later waves without a permanent penalty

#### Scenario: A player returns to shop or respawns
- **WHEN** a player who has joined a lane recalls, shops or revives and returns to battle
- **THEN** their contribution survives an ordinary trip home
- **AND** the same objective and victory rules continue to apply to both teams

### Requirement: Terrain joins and combat cues
The game SHALL keep ground transitions consistent and make important events audible without obscuring other combat.

#### Scenario: Moving along the river, ruins and forest
- **WHEN** the camera follows a player across these surfaces in portrait, landscape or desktop play
- **THEN** the player sees smooth transitions at shallow joins, retains real cliffs and cannot see through terrain or fog

#### Scenario: Recognising an important moment by ear
- **WHEN** the player lands a last hit, a visible hostile tower targets them, or the match reaches its final stages
- **THEN** distinct sounds call out the reward, danger or climax
- **AND** ordinary attacks remain quieter, repeated cues are limited and the existing mute and pause controls apply

#### Scenario: A visible paid last hit
- **WHEN** a player earns gold for the last hit on a visible creep or camp
- **THEN** a rising number shows their actual whole-gold gain including catch-up pay
- **AND** the number respects the existing damage numbers setting and never reveals unseen deaths

### Requirement: Sustained streaks and rematches

The game SHALL recognise a hero staying alive through multiple kills and a player facing the opponent who defeated them, without changing orders or revealing hidden opponents.

#### Scenario: An uninterrupted run
- **WHEN** a hero reaches 3, 5 or 7 kills without dying, even across several fights
- **THEN** each milestone has a named announcement and a distinct audible cue subject to the audio settings
- **AND** a death resets the streak while the usual shutdown and rapid kill rules still apply

#### Scenario: Facing a rival
- **WHEN** the player returns after being defeated by an enemy hero and meets them nearby in team sight
- **THEN** the game marks that hero and announces the rematch once
- **AND** killing them personally earns a revenge callout and clears the mark
- **AND** a new match clears all prior rivals and streaks

### Requirement: Contested river objectives

The game SHALL highlight one Lantern Well for both teams at each opening, encourage viable bot contests and preserve the normal capture rules.

#### Scenario: The river comes to life
- **WHEN** 2:00, 4:00, 6:00 or 8:00 approaches
- **THEN** both teams can see which well to meet at with ten seconds of notice
- **AND** nearby eligible bots can converge without abandoning existing fights, sieges or emergency defence
- **AND** the well remains claimable under the usual rules after its highlight ends

#### Scenario: Crossing the ring under pressure
- **WHEN** a healthy Normal or Hard bot already on its way to an early highlighted well spots a new target close to the ring
- **THEN** it can finish the approach for up to four seconds, including at most two seconds inside the ring, before fighting
- **AND** retreats, dodges, player signals and casts take precedence
- **AND** Easy and all bots after five minutes keep their usual combat decisions

#### Scenario: A team blocks a capture
- **WHEN** both teams stand in the lit well's capture circle
- **THEN** capture stalls and the game signals the contest without repeating a sound on every tick
- **AND** the winning side can complete the hold when the enemy leaves

#### Scenario: A phone in a crowded fight
- **WHEN** a rematch, streak or river fight happens on desktop, portrait or landscape
- **THEN** notices fit the existing HUD, respect motion and sound settings and leave movement, aiming and minimap input available

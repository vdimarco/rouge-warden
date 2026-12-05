# Tasks

First version (shipped in pull request 836, then replaced):
- [x] Four PINOC worlds, the wisp walk, its packer, its tests and its cabinet.

The hall of floating portals (replaced after the user saw it):
- [x] A draft world and a full world with the World Labs API, a ring of portals, tests and cabinet.

The den of machines whose screens are portals:
- [x] Make a darker, denser world with cabinets in a circle and white screens; record the prompts, ids and costs in `worlds/sources.json`.
- [x] Find the screens in the panorama (`find-screens.py`) and place them in the world (`place-screens.mjs`); write `worlds/screens.json`.
- [x] Write the rules (`hall.js`): seats for games, pages, pick, facing, neighbour, walk. Node test with the check against the homepage rows.
- [x] Write the page: a portal with a live edge on each screen, names over the screens, collection buttons, More, the name card, the launch, the list of links.
- [x] Pass `qa/lab/riftwalk.test.mjs` (5 checks) and `qa/lab/riftwalk.e2e.mjs` (8 checks) in software WebGL.
- [x] Look at the real world with the portals on a captured frame (150,000 splats, `shots/hall-machines.jpg`). The portals sit on the machine screens. The frame is the cabinet art.
- [x] Update the cabinet art, the switcher line, the Corridor piece, the Lab card and the date.
- [x] Pass the static part of `qa/arcade/machines.mjs` for the cabinet.

The bigger hall with zones:
- [x] Make three more worlds for the zones (amber, green, violet); record prompts, ids and costs.
- [x] Find and place the screens of each zone; `face-screens.py` for the Cottage world; `door-art.py` for the door pictures.
- [x] Rules: `ZONES`, `zoneGames`, `doors`. Page: zone worlds that load on the way, rift doors, zone buttons and keys.
- [x] Pass `qa/lab/riftwalk.test.mjs` (20 checks) and `qa/lab/riftwalk.e2e.mjs` (9 checks, with two real 150,000-splat zones).
- [x] Look at each zone and a door in a captured frame of the real worlds (150,000 splats, `shots/zones.jpg`).

One zone for each category, and higher fidelity:
- [x] Six zones in the homepage order; Strategy and GTA from the two earlier worlds; door rule for an open wall.
- [x] Full-resolution file for every zone; neighbour zones loaded ahead; three worlds kept in memory; art colours and filtering.
- [x] Pass `qa/lab/riftwalk.test.mjs` (28 checks) and `qa/lab/riftwalk.e2e.mjs` (9 checks).
- [x] Look at the Strategy and GTA zones in captured frames of the real worlds (`shots/zones.jpg`).

A cleaner look:
- [x] Tube look for screens, names only for the machine in view, idle machines in the zone's colour, arch doors, the GTA world's own arches, a look for each zone, the zone banner.
- [x] Pass both tests again; look at three zones in captured frames (`shots/look.jpg`).

Magic:
- [x] Motes in the air, sparks and stars at the doors, a glint on the screen in view, a blooming light on the way through.
- [x] Pass both tests; look at the motes over two real worlds (`shots/magic.jpg`).

Clusters (the user's note on the machine spacing):
- [x] Set the rift doors back behind the machines in the ring worlds (`shots/door-behind.jpg`).
- [x] Replaced by the one-hall plan below, at the user's word.

One hall with Atlas:
- [x] Make the hall with Atlas: image, pose, 14 views, splats (2,000,000 splats).
- [x] Find the 41 screens in 3D from the posed views; write `worlds/hall/screens.json` with zones, stations and rings.
- [x] Rules and page for one hall: zones as clusters, stations, rift rings, a glide between zones, walking the open floor.
- [x] Pass `qa/lab/riftwalk.test.mjs` (6 checks) and `qa/lab/riftwalk.e2e.mjs` (9 checks, with the real world file loaded).
- [x] Check the screens' places: the measured screens drawn over the Atlas views sit on the white screens (`shots/hall-screens-check.jpg`), and the world file's splat coordinates match the cameras' world (floor at 0, 8 m by 16 m).
- [x] The user saw the pictures off the screens. Measure each screen again from its most direct view, with one size for each cluster, and see the pictures on the screens in a drawn frame of a full-detail cut of the world (`shots/hall-cluster-real.jpg`).
- [x] The picture under the mouse pointer flows.
- [x] Put each rift ring inside a neon ring of the hall (nine rings found in the views).
- [x] Each ring opens its zone's own room: the six earlier Marble worlds come back as rooms, with a ring back to the hall. Tests: 7 rule checks and 9 browser checks pass; a real room and the rings are seen in `shots/rings-and-room.jpg`.
- [x] Games in the homepage order along each cluster; as many hall machines as games in each zone; rooms for the three large zones only, matched by size.
- [x] Scenery rooms: `frameRing()` and floating portal frames for a room with no machines; GTA is the first, in the brick hall world. Tests: 7 rule checks and 9 browser checks pass; a frame over the real world is in `shots/frame-room.jpg`.

The alley of storefront portals (the user's six Marble worlds):
- [x] `scenery-room.py`: read a Marble app export, write the three world files, the door picture and the world's numbers.
- [x] Five worlds behind the doors: meadow (Cottage), temple (Action), Great Wall (Strategy), diner (GTA), space station (Lab). The brick hall moves to ASCII Scenes.
- [x] The Neon Alley as the main world: scale from its floor, two crossing streets to walk, six storefront doors measured from the splats.
- [x] Page: box doors, room loading for both kinds of file, arrows from door to door, no stop at a door seen from behind, 8 frames a page.
- [x] Rewrite `qa/lab/riftwalk.test.mjs` (6 checks) and `qa/lab/riftwalk.e2e.mjs` (10 checks, with the real alley file loaded). Both pass.
- [x] See the alley with its doors (`shots/alley.jpg`, a 600,000-splat copy) and the meadow world with its frames (`shots/worlds.jpg`, 500,000 splats) drawn by the page.
- [x] New cabinet art and wording in the homepage, the switcher, the Corridor and the Lab page.
- [x] Oval doors with riptide rims, at the user's word; both tests pass and the doors are seen in `shots/alley.jpg` (a 250,000-splat copy).

Resolution (after the merge of pull request 838):
- [x] Draw at 2 device pixels for each CSS pixel on a desktop, with a step down on slow frames; multisampling off; Spark `focalAdjustment` 2.
- [x] Compare `focalAdjustment` 1 and 2 on a full-density piece of the alley in software WebGL.
- [x] Door pictures drawn by the page at 1024 px (`door-shots.mjs`, `shots/doors.jpg`).
- [x] Camera range from 300 m to 30 km: the meadow's sky had a dark hole.
- [x] Soft, misty edges on the doors and the way back, and a neon shop sign with the zone's name over each door (`shots/soft-doors.jpg`); both tests pass.
- [x] The rim of a door gives way under the mouse pointer, and on a touch screen the door in view opens by itself; a browser check for the pointer.
- [x] Door pictures from the full world files at 1280 by 1664.
- [x] Phones: a 1,000,000-splat alley file for touch devices, and a "Go in" button that fits a 390 px screen.
- [x] The GTA door moved 0.85 m onto the shop's shutter.
- [x] Point and click: a click on the street walks the visitor there; a browser check (12 checks pass).

The loading screen and the seven improvements:
- [x] Loading screen with a progress bar (`shots/loading.jpg`); the top bar works over it.
- [x] Fast first frame: a 3 MB first file, then the whole alley takes its place.
- [x] Weighted thinning for the small files; all of them made again; old and new compared on the space station.
- [x] Walk through a portal, both ways; a browser check.
- [x] Sound with Web Audio and a Sound button; `qa/arcade/quiet.mjs --only=riftwalk` passes (35 checks).
- [x] Live windows on a desktop, seen in a drawn frame (`shots/live-window.jpg`).
- [x] Game previews for the five games that have a clip; a browser check.
- [x] Door tool at `?edit`, tried in the browser.
- [x] `qa/lab/riftwalk.e2e.mjs`: 13 checks pass. `qa/lab/riftwalk.test.mjs`: 6 pass. `qa/arcade/default-view.e2e.mjs`: all pass.
- [ ] Hear the sound, and see the frame rate of live windows, on real hardware (not possible in this session).
- [x] Top-left link: ◀ Alley inside a world leads back to the alley; ◀ Lab in the alley (`qa/lab/riftwalk.e2e.mjs`).
- [ ] Measure the frame rate at the new pixel ratio on a real graphics card (not possible in this session).
- [ ] See the alley at its full 2,000,000 splats. Software WebGL is too slow for it.
- [ ] Play on a real phone and a real graphics card (not possible in this session).

Games on the real screens, the Lab console, frames that fit one view, and the PS1 look (the user: "put the games on the screens", "go to the computer on the left and cycle through the games", the Cottage games "should be surrounding me … within a single screen", ASCII machines show nothing, "make PS1 the default filter"):
- [x] Measure the screens of the ASCII and Lab worlds by raycasting the splats (`window.__riftwalk.hit`); write `worlds/rooms/ascii/screens.json` (13 cabinets, the arch way out) and `worlds/rooms/lab/screens.json` (9 screens, the desk console, the start spot).
- [x] Rules: `roomSeats` honours `seat`; `frameGrid` lays frames in a grid that fits the view (8 wide, 6 tall). Page: rolling games on machines, the console, ◀ ▶ picking in a frame grid, empty frames hidden.
- [x] The PS1 look: a duplicate of the retro looks that reached main first (`add-riftwalk-retro-look`, PS1 by default) was dropped in the merge; the machines, the console and the frame grid draw in those looks.
- [x] SVG key art with no size (Battle Tanks, Table Tennis) drawn on a canvas, so it is not black.
- [x] Neon Stack added to `hall.js` GROUPS (the node test was failing on this branch before this work).
- [x] Visual QA in GPU Chrome on the real 150,000-splat worlds at 1280×720, 1280×800, 390×844 and 320×640: every world, the console stepping, Cottage paging, the arch exit.
- [x] `qa/lab/riftwalk.test.mjs`: 7 pass (frame grid checked at four screen shapes). `qa/lab/riftwalk.e2e.mjs`: 14 pass (the console steps through all 22 Lab games; a phone shows 6 frames a page). The open house was not checked: RIFTWALK_PASSWORD was not set.
- [ ] See the Lab console with the full-resolution Lab world. The sharp file did not swap in within three minutes in headless Chrome.

Exact screens and readable names (the user: "make the labels readable in the PS1 look and also fix the placements, they need to be exact", "there's no titles"):
- [x] Every machine screen shows its game's name, not only the one in view.
- [x] Names draw in a pass of their own (camera layer 1) at full resolution over the retro look's small picture, so the PS1 and N64 looks never blur them.
- [x] `qa/lab/riftwalk-measure.mjs`: finds each glass (flood fill and fitted edge lines, or corners read by hand from its face-on view for the Lab's busy monitors, `qa/lab/riftwalk-lab-corners.json`), takes the rectangle's directions from the picture's vanishing directions and only the depth from the splats, and writes centre, right, up (with the real tilt), normal, width and height.
- [x] ASCII Scenes: 13 screens measured; the new portals' corners land within 1 to 6 px of the glass at 1600×900. The middle cabinet of the back wall was 10 cm off before.
- [x] Lab: 9 screens measured (2 found, 7 read by hand), checked by eye on each screen's picture.
- [x] `qa/lab/riftwalk.test.mjs`: screens may tilt back (up to 30°) with a square frame.
- [x] The Lab's other monitors (the user: "add games to the other lab screens too"): six more screens measured the same way (wall-left, desk-wide, panel-grey, panel-dark, panel-red, side-white), 15 in all. Three tiny ones (a 5 cm desk readout, a 4 cm blue strip, a 9 cm gadget screen) are left out: a game cannot be read on them. A machine's name is sized to its screen (1.4 times its width, at least 28 cm), so the small panel screens keep their names apart.

Cottage cabinets (the user: "add games to the cottage screens too"; the meadow has no screens, and the user chose cabinets over signboards):
- [x] `hall.js` `cabinetArc`: one wooden cabinet for each game in a curve before the visitor, apart from its neighbours, at the smallest radius (3.2 to 4.2 m) at which the row fits a wide screen. Each screen leans back 0.2 rad.
- [x] The page builds each cabinet from boxes (body, leaning screen housing and bezel, control deck with a stick and a button, lit marquee in the game's colour, side trims, kick plate, coin door with two glowing slots), lit by two lights, and stands it on the meadow by a ray down into the splats.
- [x] The first cabinet is named on arrival; ◀ ▶ pick along the row, and on a tall or 4:3 screen the view turns to the cabinet picked.
- [x] `qa/lab/riftwalk.test.mjs` checks the cabinets at four screen shapes; `qa/lab/riftwalk.e2e.mjs` 15 pass. Seen in GPU Chrome at 1280×720 (PS1 and Normal) and 390×844.
- [x] Strategy and GTA (the user: "add games to the strategy and gta worlds too"; neither has screens: the Great Wall walkway and a diner): built cabinets there too, three on the wall walkway before the gatehouse and one in the diner's aisle. The nearest radius is 3.2 m, so a short row sits in the scene and does not hide it.
- [x] Action (the user: "add cabinets to the action world too", then "make maximal improvements"): built cabinets in the temple, eight to a page with More; a short last page uses the middle cabinets, and More picks the first game of the new page.
- [x] Cabinets in each world's own style (meadow wood, temple bronze, Great Wall red lacquer and gold, a cream and chrome diner), with a stick and two buttons, side stripes and a pool of light on the floor in the game's colour; the colours follow the game when the page changes, and the picked cabinet's marquee and pool brighten. A cabinet with no game on the last page is gone.
- [ ] On a phone the Action row's first cabinet stands partly behind a temple pillar: readable and clickable, not moved.

Review pass (the user: "make maximal improvements"; five reviewers over the live site, each finding challenged by a skeptic, 16 confirmed, then every fix checked again by its own checker and two regression hunters):
- [x] Keys: Enter or Space on a link reached by keyboard follows the link; a button keeps its own Enter; modifiers and text fields pass through. The list of links shows while it holds the focus.
- [x] Phones: each top-bar control takes taps over a 44 px tall area.
- [x] More: a short page is centred in view; on a tall screen the picked cabinet is brought into view. A resize lays frames and cabinets out again (after 150 ms) and re-aims a row only when the screen turns tall or wide. A page change ends a playing preview first.
- [x] Ground: a room mesh has its world matrix before rays go into it, and a world's cabinets stand at one ground height (the median of the rays), found once, so a re-layout cannot lift them.
- [x] Colour: the portal shader encodes sRGB art back to display colour (videos excluded: they are uploaded without the decode), so dark-looking Lab art shows its real colours.
- [x] Small screens keep a clean rounded rim (corner and waver capped by size). Machine titles stand upright, and the title in view grows until its letters are 16 px high.
- [x] Cabinets: per-world layout in screens.json (Action six a page, GTA centred in the aisle), the row fits 4:3 (up to 4.8 m) and stands close on a phone (2.5 m), titles on the marquee face, the picked cabinet lights up, GTA red and chrome.
- [x] Lab: the missed rack CRT has a game (16 screens). The sharpen step falls back to 500k when a room has no full file (GTA). Alley mote anchors are removed on leaving. Stacko added to hall.js GROUPS.
- [x] `riftwalk.test.mjs` 8 pass (cabinets fit 16:9 and 4:3, or stand close); `riftwalk.e2e.mjs` 15 pass.
- [ ] GTA has no full.spz; it now uses its 500k file on desktop.

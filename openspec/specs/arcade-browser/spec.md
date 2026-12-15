# arcade-browser Specification

## Purpose

The Cottage Arcade homepage lets visitors browse illustrated covers, search for games and launch them directly on desktop or mobile. It also preserves access to the older arcade views.

## Requirements

### Requirement: Illustrated game browser at the root

The bare homepage SHALL show the game browser with a late-1990s console presentation and a playable featured game regardless of older view preferences or graphics support.

#### Scenario: Opening a cover

- **WHEN** a visitor opens the root on a desktop or phone
- **THEN** the Reel It In cover, a description, play action, index, shuffle and neighboring titles are available without a start screen

#### Scenario: Choosing a different game

- **WHEN** someone selects a thumbnail, swipes the cover, shuffles or uses arrow keys
- **THEN** the artwork, heading, selection and destination reflect the active game without launching it

### Requirement: Search and play

The index SHALL offer the regular catalog and searches across the complete catalog, including Lab-only games. Selection SHALL retain a direct launch action for the matching existing game route.

#### Scenario: Find a Lab game

- **WHEN** a player searches for Lighthouse Keeper and selects that result
- **THEN** its cover opens and the Play action links to the existing game

#### Scenario: Landscape and portrait

- **WHEN** a player browses at 320 by 568, 390 by 844, 844 by 390, 768 by 1024 and 1672 by 941
- **THEN** every title, caption and play control is visible with no horizontal page overflow

### Requirement: Alternate views

The browser SHALL preserve explicit classic, board, machine, hall collection, Alley and Corridor links.

#### Scenario: Existing bookmarks

- **WHEN** a visitor follows an existing group bookmark or an explicit view link
- **THEN** the requested view opens without replacing it with the game browser

### Requirement: Scroll through the arcade

The browser SHALL give each game a full-screen stop with a narrative hook, a play action, its position and a preview of the following destination. Players SHALL be able to navigate vertically by touch, wheel, buttons or keyboard without opening a game. The cover strip SHALL be available from the position control.

#### Scenario: A summer afternoon at the lake

- **WHEN** a player arrives at the first stop on a phone or desktop
- **THEN** Reel It In shows blue water, green pines, a sunny afternoon and a matching cover in the game index

#### Scenario: Advancing through scenes

- **WHEN** a player scrolls down from the lake and then up from Shore of the Ancients
- **THEN** the journey advances one stop and returns, updating the artwork, position, next destination and play link without launching a game

#### Scenario: Jump to a cover

- **WHEN** a player chooses a cover or a search result
- **THEN** the selected game becomes the current stop and the next vertical gesture proceeds from that game

#### Scenario: Reduced motion

- **WHEN** reduced motion is enabled
- **THEN** the browser skips the animated transition and ambient motion while all navigation remains available

### Requirement: Travel between islands
The illustrated game browser SHALL generate a distinct animated journey for each neighboring pair in a collection, with a fresh itinerary on a new visit. Each journey SHALL follow scroll progress reversibly and keep the next cover playable without an intervening click.

#### Scenario: Flying to the next game
- **WHEN** a player scrolls from the lake with normal motion enabled
- **THEN** the camera follows a journey inspired by the water and arrives at the next game

#### Scenario: A different route
- **WHEN** a visitor browses a collection in order
- **THEN** successive crossings have distinct settings and movement, and no two crossings in that collection use the same combination of setting, traveler, camera and reveal

#### Scenario: Turn back
- **WHEN** a visitor reverses a gesture or returns along the same route
- **THEN** the journey retraces the same scenery without regenerating partway

#### Scenario: New visit
- **WHEN** a visitor reloads the arcade
- **THEN** the browser uses fresh randomness to generate a new itinerary without changing the games

#### Scenario: Interrupt or skip
- **WHEN** the player changes direction, opens the directory, or chooses another game from the index
- **THEN** the old trip cannot override the new selection

#### Scenario: Alternate graphics support
- **WHEN** 3D graphics are unavailable or the player requests reduced motion
- **THEN** navigation still works with varied lightweight transitions or an immediate change respectively

### Requirement: Connect the two games on a journey
Every generated crossing SHALL start in a setting associated with the first game and lead into one associated with the next game. The player SHALL see a recognizable object from each game in order.

#### Scenario: Leave the fishing dock
- **WHEN** a player scrolls from Reel It In to Shore of the Ancients
- **THEN** the fishing lake and a bobber give way to ancient coastal ruins and a relic before the next cover appears

#### Scenario: Change course
- **WHEN** a player scrolls backwards between neighboring games
- **THEN** the same objects and settings pass in reverse order

#### Scenario: Set out again immediately
- **WHEN** the scroll position rounds to the starting cover and the player immediately moves forward
- **THEN** the next crossing begins on that first input

#### Scenario: Another visit or collection
- **WHEN** a player returns or browses a filtered collection including Lab games
- **THEN** the two games determine the scenery and collectibles while the generator can vary the trip

#### Scenario: Fallback and reduced motion
- **WHEN** a desktop or portrait phone cannot use WebGL
- **THEN** the lightweight transition still shows both game identities and reduced motion still skips the ride

### Requirement: Pace the crossing
A full automatic trip SHALL take about 2.5 seconds with gentle acceleration and deceleration. The two covers and the changing landscape SHALL enter and leave gradually.

#### Scenario: Ride from one cover to the next
- **WHEN** a visitor scrolls one step with the wheel, navigation button or keyboard
- **THEN** the ride eases out of the first cover, gives both games time on screen and settles at the next cover in about 2.5 seconds

#### Scenario: Drag part of the way
- **WHEN** a phone user drags, pauses and lets go
- **THEN** the scenery follows the finger and the remaining animation is proportional to the distance left

#### Scenario: Reduce motion
- **WHEN** reduced motion is on
- **THEN** the next cover is still available immediately

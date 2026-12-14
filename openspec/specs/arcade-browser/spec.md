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

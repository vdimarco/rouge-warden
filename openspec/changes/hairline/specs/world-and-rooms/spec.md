## ADDED Requirements

### Requirement: Hub
The game SHALL have a hub, the Scribe Lane: the strip of scribe lane left at the edge of the sample die, beside the seal ring. It SHALL have a metrology table, carrier printer, probe rack, yield board and wafer map.

#### Scenario: Start of a run
- **WHEN** the player picks a sample die on the wafer map (slot 1 to 25, one per wafer of the lot)
- **THEN** the run starts in biome 1 with the seed `hash(lotId, slot)`

### Requirement: Three connected biomes
The slice SHALL have biome 1 (package and upper metal, side), biome 2 (die floor plan, top down) and biome 3 (FinFET cell, 3D). They SHALL connect through print ports and be reachable in both directions.

#### Scenario: Go down
- **WHEN** the player with `shrink_1` uses port P1 in biome 1
- **THEN** the descent zoom plays, the view changes to the plan view of biome 2, and the player arrives at the pad ring entry

#### Scenario: Go back up
- **WHEN** the player uses a port already used once
- **THEN** the player can de-print to the biome above without a fight

### Requirement: Stubs
Later biomes SHALL be listed in data as stubs with their tier and view, and SHALL NOT be reachable in the slice.

#### Scenario: Stub door
- **WHEN** the player reaches the boss arena exit
- **THEN** a sealed door shows "NEXT LOT" and a codex hint, and no later biome loads

### Requirement: Room data
Rooms SHALL be JSON (`hairline.room/1`) with tiles, entities, lights, doors with `requires`, variation slots and a traversal graph.

#### Scenario: Load a room
- **WHEN** a valid room file is loaded
- **THEN** the room shows with its lights and enemies, and doors that need an ability are marked

### Requirement: Assembly by graph
Each biome SHALL be assembled from room chunks by a concept graph and a seed. The main path SHALL be solvable by construction.

#### Scenario: Same seed
- **WHEN** a lot id and slot are used twice
- **THEN** both runs have the same layout

#### Scenario: New sample
- **WHEN** the player starts slot 2 after slot 1
- **THEN** the room order and variations differ

### Requirement: Process variation
Each room SHALL roll a yield check, P(clean) = exp(-A x D0). A failed roll SHALL add a defect.

#### Scenario: Defect
- **WHEN** a room fails its yield roll
- **THEN** it shows one defect (cracked wall, trapped particle, void or dud cell), and the room is still completable

### Requirement: Gates
Doors with `requires` SHALL stay closed until the player holds the ability. Each ability SHALL open at least two blocked doors seen earlier.

#### Scenario: Seen early, opened late
- **WHEN** the player sees a via pocket in biome 1 and later gets `shrink_1`
- **THEN** the pocket opens into a top down room with a reward

#### Scenario: Cling shaft
- **WHEN** the player without `cling` reaches the via shaft
- **THEN** the walls are too slick to climb and the shaft shows a cling icon

### Requirement: Slice size
The slice SHALL have 8 to 12 rooms in biome 1, 8 to 12 in biome 2, and 6 rooms plus the arena in biome 3.

#### Scenario: Length
- **WHEN** a skilled player plays one sample die
- **THEN** it takes 25 to 45 minutes (to be tuned with the bot)

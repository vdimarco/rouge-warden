## ADDED Requirements

### Requirement: Heat levels
The game SHALL open a harder heat with each win at the highest open heat, up to heat 5, and a run at heat n SHALL play with the first n heat rules.

#### Scenario: A win opens the next heat
- **WHEN** the Foreman falls in a run at the highest open heat, below heat 5
- **THEN** the next heat opens, it is picked for the next run, and the win screen reads THE FOREMAN IS DOWN AT HEAT n. HEAT n+1 IS OPEN.

#### Scenario: Picking a heat
- **WHEN** at least one heat is open and START RUN is selected on the title
- **THEN** LEFT and RIGHT (or a click on < or >) change the heat between 0 and the highest open, and the choice is saved

#### Scenario: The rules add up
- **WHEN** a run starts at heat n
- **THEN** it plays with rules 1 to n: enemies hit 25% harder; enemies have 30% more health; bosses wind up and walk 15% faster; no medkits at the start; 25% less maximum health
- **AND** no boss wind-up is shorter than 0.3 s at any heat

#### Scenario: A saved run keeps its heat
- **WHEN** a run is saved and continued
- **THEN** it continues at the heat it started at

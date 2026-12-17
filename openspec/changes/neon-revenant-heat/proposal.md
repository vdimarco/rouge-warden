## Why

The jam judges depth. A win ends the game today, with nothing to come back for. Heat levels give each win a harder next run.

## What changes

- Each win at the highest open heat opens the next one, up to heat 5. The new heat is picked for the next run.
- A run at heat n plays with the first n rules: enemies hit 25% harder; enemies have 30% more health; bosses wind up and walk 15% faster; the run starts with no medkits; 25% less maximum health.
- The title shows the heat under START RUN. LEFT / RIGHT, or a click on < or >, change it.
- The win screen says the heat won at and the heat it opened. The end screens show HEAT in place of SEED.

## Impact

- New pure module game/heat.js. game/meta.js keeps heatMax, heat and bestHeat. game/run.js keeps the run's heat in its save.
- main.js applies the rules (hero damage taken, enemy health, boss def, medkits). ui/menus.js shows and changes the heat.
- Tests: qa/neon-revenant/heat.test.mjs.

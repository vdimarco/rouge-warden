## Design

- Pure state in game/frozenrain.js: no DOM, no RNG. main.js tells it when a parry and a swing happen, and gives it an aim function and a hit function.
- Ice ledges are ONEWAY cells written only into the hero's walk grid, and only where both the walk grid and the room grid are empty. The room grid that enemies use is never changed, so the AI and pathing do not see the ice. Each cell's old value is kept and put back on melt or room swap.
- The drops hang above head height, so a flat throw passes over enemies. Each thrown drop aims at the nearest enemy middle in front within 200 px, else at chest height 100 px ahead, and never flies backwards.
- The rain is a stateless shader driven by a clock. During a freeze main.js holds the clock, so the rain stops where it is, and passes the fade so the tint eases out over the last 12 ticks.

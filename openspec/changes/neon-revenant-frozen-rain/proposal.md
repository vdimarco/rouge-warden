## Why

The jam judges creativity first. Neon Revenant's rain is only a backdrop. Frozen rain turns a good parry into a short window where the rain stops in the air, so a parry is worth more than blocking one hit, and the move is unlike any other game in the jam.

## What changes

- A parry stops the rain for about 1.4 s. The rain holds still and turns icy blue.
- Up to four ice drops freeze in the air near the hero, as small ledges the hero can stand on.
- A swing sends the drops in reach flying at the nearest enemy in front, for 14 damage each.
- The ice melts when the freeze ends, and a 1.5 s cooldown follows. The banner FROZEN RAIN shows once a run.

## Impact

- New pure module game/frozenrain.js, wired in main.js (parry hook, swing, damage, drawing).
- render/fxdraw.js: the rain shader takes a held clock and an ice tint.
- Tests: qa/neon-revenant/frozenrain.test.mjs.

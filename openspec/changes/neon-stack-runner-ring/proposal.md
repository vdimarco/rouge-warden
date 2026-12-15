# Runner ring

The stacked runner on the scene-check path draws a partial sign-coloured halo within two tiles of a lit sign. Crouch, hack and spotted stay on main's flat cards. The hack pop is parked for a separate change.

## Scope

- The runner outline in `public/neon-stack/render.mjs`. The flat-card function in `public/neon-stack/game.mjs` stays as it is on main; only the old outline card is removed.
- The heading and sign checks in `qa/neon/stack.e2e.mjs`.

## Out of scope

- Buildings, the arcade machine, and the level.
- The heist billboard's size (boost 0.85 stays).

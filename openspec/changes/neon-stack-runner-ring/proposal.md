# Runner ring and card height

The stacked runner on the scene-check path draws a partial sign-coloured halo within two tiles of a lit sign, and the flat crouch, hack and spotted cards do not share the stack's screen height at yaw 90.

## Scope

- The runner outline in `public/neon-stack/render.mjs` and the flat-card placement in `public/neon-stack/game.mjs`.
- The heading and sign checks in `qa/neon/stack.e2e.mjs`.

## Out of scope

- Buildings, the arcade machine, and the level.
- The heist billboard's size (boost 0.85 stays).

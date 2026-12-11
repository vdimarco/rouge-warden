# P3C shots: made with the pending main.js wiring

These five pictures were made with `qa/hollow-crown/p3c-wiring.patch` applied to
`public/hollow-crown/game/main.js` (served from a scratch copy). The committed
main.js does not have that wiring yet. P3A owns main.js this round.

- `hud-refused.png`, `aim-cone.png`, `aim-circle.png` and `alt-rings.png` show
  behavior that the shipped game does not have until the patch lands.
- `hud-locked.png` (padlock on rank-0 slots) and the cooldown digits work
  without the patch.

After the patch lands, take them again:
`SITE_URL=http://127.0.0.1:<port> NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/hud-feedback.e2e.mjs`
(expect 10/10), then delete this note.

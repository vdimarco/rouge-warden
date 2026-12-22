# Neon Revenant: OpenGame Jam build

## Why
Neon Revenant is V's entry in the OpenGame Jam (closes Fri Dec 18, 11:59 PM PT). The jam takes a static ZIP with `index.html` at its root, played in a desktop browser, and it bans tracking. The arcade page loads the arcade's game switcher, its analytics and the play-test recorder, all from absolute paths.

## What changes
- `tools/neon-revenant-jam/build.mjs` builds `dist/neon-revenant-jam/` and `dist/neon-revenant-jam.zip` from `public/neon-revenant/`. The jam page has no GAMES button, no switcher, no analytics and no play-test recorder, and loads everything by relative paths. The arcade's quiet script ships beside it, so the game still goes silent in a hidden tab.
- `tools/neon-revenant-jam/check.mjs` checks the build: the ZIP's root, relative paths, no tracking or network calls, every module and data file present, and a size budget.
- The arcade page and the game itself do not change.

## Later in the jam plan
Your last body, frozen rain, the Foreman's arena, heat levels, the first-minute pass, the boss pass and area music get their own changes.

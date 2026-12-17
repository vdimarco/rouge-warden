# Design: jam build

- **Build from the arcade page, do not fork it.** `build.mjs` cuts named pieces out of `public/neon-revenant/index.html`, and stops with an error if a piece is no longer there, so the jam page cannot drift from the arcade page or ship half cleaned.
- **Relative paths.** The game already loads its data with `new URL(rel, import.meta.url)`, so only the page's two script tags needed changing. `/neon-revenant/src/main.js` becomes `./src/main.js`.
- **Keep quiet.js.** It has no network calls and makes the game silent in a hidden tab, which the jam's players will expect. Copied in as `./quiet.js`.
- **Saves stay.** `localStorage` saves stay on the player's machine, so they are not tracking.
- **Checks without a browser.** `check.mjs` follows every import and worker from `main.js`, and the data lists that boot reads (`ITEM_FILES`, `HERO_CLIPS`, palettes, sound banks), so a missing file fails the check before upload. A boot test in a real browser is still a task.
- **Output in `dist/`,** which is ignored by git. The ZIP is built when it is needed, never committed.
- Sources: none needed. This is file copying and HTML editing.

## Decisions

- The folder holds the runtime files only: `index.html` and `src/`. There is no build step. The game's design notes, reference pictures and test tools stay out of this repository.
- The page differs from the game's own `index.html` in these ways: `/arcade/quiet.js` loads first, the module script has an absolute path, an address with no trailing slash gets one, and the page loads the game switcher and the arcade analytics. No file under `src/` is changed.
- The `GAMES` button sits at the top centre. The game's HUD owns the four corners, and its banners start lower. The button never takes focus. During a run it pauses the game before the list opens, by sending the game its own pause key. It reads the open menu from `window.__pv.run().screen`; without that hook the list still opens and the run is not paused.
- The cabinet and Corridor screens are crops of a real frame of a fight in Scaffold Row, with the HUD off. Colours are the title screen's cyan and orange.
- No new rendering technique is built in this change.

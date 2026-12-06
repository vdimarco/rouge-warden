# Flipside Duel, a daily falling-block duel in the Lab

Flipside Duel is a new Lab game: a daily falling-block duel. You build the floor, your rival's recorded run builds the ceiling, and every piece drops into the gap between. Clear a row, then SPILL the blocks left hanging onto their ceiling to close the gap on their turn. When a piece can't fit, that player is squeezed out. With no squeeze, the most points after 50 pieces wins.

The game is a Reddit app (Devvit Web) built in its own project (`~/Projects/opengame-jam/devvit/flipside-duel`). Its static build, `bun tools/preview/build.ts <public/flipside-duel> --arcade`, writes one page that runs the real client and the real server handlers over an in-page store, saved to this device's localStorage under `arcade.flipside-duel.*`. No Reddit account is needed. A banner on the cards says it is the arcade version, switches between two local players (u/you and a second Redditor, so a player can duel their own run), resets the save, and opens the game switcher. `public/flipside-duel/` is that built copy.

This change adds the copy and gives the game a machine in every view: the Corridor, the New and Updated orders, All Games, the homepage Lab row, the Lab page and the Riftwalk Lab monitors.

Sound and music are synthesised in the page.

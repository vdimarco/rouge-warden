## Context

The illustrated shelf preview has a large game cover, descriptions, a primary action and a strip of covers. The existing site has a game switcher, a ranked board and three alternate views. Earlier changes used the Alley as the default. The new route supersedes that landing behavior.

## Decisions

Keep the published collection table, use GameSwitch.GAMES for identities and targets, and use the existing featured ranking. A regular link launches each game. A game hash uses #game= to distinguish GTA and Lab covers from hall group links. Only explicit legacy routes run the old hall controls. Return visits to the bare root always open the browser.

The Loon Lake scene is an original low-poly illustration based on the approved fishing cover. CSS and SVG provide the late-1990s metallic title, highlights and beveled buttons. The finish adapts [MDN's text clipping example](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/background-clip) and [layered text shadows](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-shadow). No 3D engine is required to choose a game.

Use small images on the strip. Load larger art only for the active selection. Use normal dialog scrolling inside the index, and one choice per swipe on the cover.

## Rollback

Restore the prior home entry point and its default-view test together. Existing saves and game routes require no migration.

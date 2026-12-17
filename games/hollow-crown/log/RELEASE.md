# Hollow Crown · Cottage Arcade release

17 December 2026 · [Play](https://arcade.uptick.systems/hollow-crown/) · [Claude draft #900](https://github.com/vdimarco/rouge-warden/pull/900)

The game pits the player and AI teammates against bots. Practice teaches the controls. Play opens a draft with 16 heroes and optional bans in 3v3. 3v3 is the default, 5v5 is available and Drawn Lots assigns unique heroes. A broken Crownstone wins. At ten minutes the tiebreakers are buildings standing, remaining building health and hero kills.

## Release changes

- Allies cover the player's vacant lanes, react to pings and count a human at the Cindermaw pit. Escorting a wave makes a push more effective. The 8:30 surge weighs net worth and hero kills. Only heroes score kills. Deaths to towers and creeps still count as deaths.
- Entering a match changes the controller out of menu mode. The shop takes focus while open. Holding Space follows the hero without activating a previous HUD choice. Targeted items support aim previews. All six slots can hold active items. Changing inventory keeps cooldowns on retained items.
- The portrait shop exposes all six sale targets. A full build with no upgrade stops purchase reminders. The guide, boss tips and compact loading layouts follow the game data.
- Shorter terrain marks, cooler shadows and directional highlights separate fighters from terrain. Explored pools retain a subdued silhouette. Unknown pools, hidden reflections and foam stay concealed. Water detail is anchored to the map. The fighter colour sampler keeps its shape during a pan. Hollin and Ossery now hold a readable flinch.
- After a lost WebGL context, the renderer rebuilds GPU queries in place for every lighting and fog consumer. Recovery of the title and night scene returned identical frames without GL errors. The patrols in the performance scene steer back toward home so they stay in frame for long runs.
- Strategy, the shelf and its travel collectible, All Games, the Corridor, the Alley and both date orders include Hollow Crown. The pre-existing machines are retained.

## Evidence

- 20 seeded Normal 3v3 games all finished between 8:58 and 10:00. Sixteen ended with a broken Crownstone and four reached the clock. Emberhold won eight. Among the 15 with unequal hero kills, the kill leader won 12. Mean final level was 11.9.
- Across eight mirrored pairs, heroes contributed 14.3% of building damage, up from about 1%. This small sample describes the benchmark and is not a population estimate.
- In nine matched Medium graphics frames at High pixel detail, mean unit-to-ground lightness contrast increased from 0.158 to 0.217. Eight improved and the hero at dusk declined from 0.153 to 0.147. Isolated pixels dropped from 3.77% to 3.16%. To reproduce, run `look.mjs --pixels high --quality medium --spots hero,crossing:64:66,crownscar-mid:40:88` with seed 3 at 1280×720.
- The Node suites, 146 motion samples, Chromium title and practice, full 3v3 and 5v5, result and replay, touch play, inventory, HUD, colour cues, lighting, fog, audio, recovery, camera and cabinet checks were exercised. The hidden-page sound suite passed all 35 checks. See the individual scripts under `qa/hollow-crown`. Set `SITE_URL` to the served public directory. Run `SIZE=5 SEED=3 node qa/hollow-crown/match.e2e.mjs` for the larger match.
- The browser performance run uses a desktop RTX 4090. Mobile viewport and controller tests use emulation. No physical phone, laptop GPU, physical pad or human listening test was available.

## Illustrated Ardenmere and touch update

The new opening and arcade cover show a knight above the waterfalls. The draft, roster and shop use portraits for all 16 heroes, 64 spell icons and 25 item icons. Five original WebP illustrations in `public/hollow-crown/game/art` come from OpenAI image generation. The title lettering, moving sparks, controls and 3D battlefield are rendered by the game. The final five art files total 264,438 bytes and load from the game origin.

The river now carries turquoise reflections past gold and jade groves. Carved lanes lead from each faction's circular crest. Warmer lanterns replace the blue cast around Mossvault. Across a separate set of 12 captures, reduced glare lowered mean actor contrast from 0.204 to 0.189. Check the night samples and real names in motion alongside this measure.

On phones and tablets a match begins on the field. Tap a new spell to learn it, use + to upgrade, and tap the coin or wagon to shop. Desktop still opens the shop at the start. The new title, draft, shop and controls support both orientations. The first movement tip clears a second after a move on touch.

- `qa/hollow-crown/phone-art.e2e.mjs` follows the title through team selection, draft, shop and attacks with cancellation, screen cutouts and six changes of viewport.
- `draft-shop.test.mjs` covers 14 layouts. `mobile.e2e.mjs` passed all 147 checks at pixel ratios 1, 2 and 3. The 3v3 and 5v5 browser simulations reached their result screens.
- Desktop Chromium provided hardware WebGL and touch emulation. Physical phone heat, sustained frame rate and browser chrome still need a device pass.

## Remaining work

An idle player's team won 11/30 matches against the 25% target. The experimental change to catch-up gold could reward the richer team, so it was left out. Normal last hits averaged 11 against an older 18–24 goal. The 16-hero statistical win bands still require a larger sweep. The place suite flagged the historic palette reference comparisons and long areas of a single ground shade at dusk. The current look retains the quieter ground and stronger average fighter contrast. On a small phone a banner can briefly cover bodies while their names remain visible.

Earlier development records include superseded art experiments and measurements. Keep this change active for the open balance and real-device work. The old development captures and toolkits remain accessible in the draft.

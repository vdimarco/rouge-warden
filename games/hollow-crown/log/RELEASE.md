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

## Evidence before the gameplay audit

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

## Battlefield graphics

The crossing has a broken stone arch with a gold crown and amethyst, flowing water and reflections below the waterline. The wells have a raised stone rim. The road, groves and banks keep separate textures in sunlight and in the lantern pools. Sela, Lisle, Kilnguards and Barklings have revised models. Dark trim, short foot shadows and a broken line through foreground masonry help track a fight.

- To reproduce the camera comparison, serve `public/`, set `SITE_URL` to the server root and run `node qa/hollow-crown/look.mjs --no-title --quality medium --pixels high --spots hero,crossing:64:66,crownscar-mid:40:88,fen:100:50 --moods day,dusk,night --shots /tmp/crown-shots`. The seed is 3.
- Chromium passed `render` (16), `shimmer` (8), `dusk` (9), `objectives-world` (7) and the touch flow in `phone-art`. The palette tool now reports the 48 displayed pigments for each region. The 100-camera sweep peaked at 75 draws and 367,502 triangles.
- In two alternating runs per build, the Low fight pan in SwiftShader took 40.0–40.5 ms per frame at the median, up from 36.4–36.5 ms. The High pan on a desktop RTX 4090 measured 1.3–1.8 ms, compared with 1.4–2.2 ms originally. These are synchronized render timings. Physical phone heat and frame pacing remain untested.
- The `places` suite passed 7 of 10 checks, up from 6. The historic palette match, long single-colour ground runs and lamp shade count remain outside their targets. On the 13-place tour, 38% of sampled lamp rays showed three or four shades against a 45% target. Both builds also fell short of the two unobstructed fighters required for the crowded size check.

## Gameplay audit

The [gameplay audit](GAMEPLAY-AUDIT.md) covers the 16 heroes, matched seeds, input tests, economy and remaining gaps. Reviving restores gear and passives, the HUD shows the actual Second Wick timer, and Ashen healing respects the HP cap. On mobile, tap to walk or drag anywhere on the battlefield to steer. A gold spark marks creeps in last-hit range. A confirmed spell can wait up to 200 ms for recharge. Direct movement and channels take priority over auto attacks. Allied bots cover open lanes in 5v5, respect concealment and finish dodging before heading to objectives.

## Difficulty and Veilwood

The [difficulty report](DIFFICULTY.md) compares matched games with the previous audit. Easy takes more risks in lane. Hard can shield a solo siege, sends fewer defenders to small waves and covers towers longer. All tiers respect hidden attackers. The Veilwood gate shows the lane beneath it, ruins have broken stone caps and both bases have continuous ramps.

## Active lanes and combat feedback

The [paired tests and reproduction steps](ACTIVE-LANES.md) cover the new wave growth rule, earlier Easy pushes, terrain repairs and combat cues. Idle teams with Normal allies won 14 of 90 games against Easy, down from 34, and 7 of 90 against Normal, down from 12. Easy beat Normal in 12 of 64 fully staffed games. The 26 sampled active Normal games kept their outcomes.

## Rivals and Lantern Wells

The [match guide and paired results](RIVALS.md) cover streak calls, personal rematches and alternating Lantern Well alerts. Both teams occupied the highlighted capture circle in 22 of 200 openings, up from 7. Nine of 50 matches reached the clock in each build. Idle teams won 12/90 against Easy and 10/90 against Normal in 3v3, and 11/60 against Easy in 5v5.

## Remaining work

The separate idle combat probe still misses the six-kill target in three of five games. More unattended 3v3 games ran to the clock. The previous Hard series was 28/44 against Normal. In 200 mirrored games the kill leader won 114/163 untied games, but Emberhold won 44% overall. With slot 1 idle, Normal teams now won 11/120, down from 34/120. Normal last hits averaged 9.1 in the first 20 games. Keep measuring sides, idle play and last hits. On a small phone a banner can briefly cover bodies while their names remain visible.

Earlier development records include superseded art experiments and measurements. Keep this change active for the open balance and real-device work. The old development captures and toolkits remain accessible in the draft.

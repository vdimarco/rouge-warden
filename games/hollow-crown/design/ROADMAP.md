# Hollow Crown roadmap: from audit to a top-tier MOBA (original)

## How to read this

- Five lenses found 49 issues. After merging duplicates, 37 work items remain. They are grouped into 4 build rounds (R3 to R6).
- Each round has 6 packages that can run in parallel. Owned files do not overlap inside a round.
- **The single-owner rule for shared files.** In each round exactly one package owns `public/hollow-crown/game/main.js`, `engine/input/actions.js` and `qa/hollow-crown/bot.mjs`. Other packages ship a new module with a stated interface. The owner adds the one-line call. If an interface is late, the owner leaves a stub and the dependent check moves to the next round.
- **Hands off:** `engine/render/shaders/gbuffer.glsl.js` and ground grain (GFX-10). Another agent is already changing them.
- Every package is an OpenSpec change under `openspec/changes/hc-<id>/`, as AGENTS.md asks. Packages that add rendering technique must name their reference source in `design.md`.

## Merged findings (duplicates folded)

| Merged id | Covers | One line |
|---|---|---|
| M-SOFTLOCK | COMP-1 | Surrender freezes the match |
| M-CANCEL | PLAY-1 | Cancel opens the pause menu |
| M-LEVELKEYS | PLAY-2 | Ctrl/Cmd+Q/W/E/R can close the browser |
| M-AIM | PLAY-3, PLAY-4, PLAY-15 | No aim preview, ability-icon clicks cast on the hero's own feet, Alt range ring dead |
| M-REFUSED | PLAY-5, PLAY-14 | Silent refused casts, cooldowns too small to read |
| M-SETTINGS | PLAY-8 | 4 settings do nothing |
| M-QUEUE | PLAY-9 | No shift-queue |
| M-MINIMAP | PLAY-12 (move part) | Minimap cannot move the hero |
| M-HITFEEL | FUN-4, GFX-2 | No damage numbers, hit flash, hit-stop or creep hurt reaction |
| M-STUCK | PLAY-13, CHAL-6, COMP-9 | Units frozen for 15 to 76 s at fixed spots |
| M-BOSS | FUN-2, CHAL-3, COMP-2 (boss part) | Cindermaw killed 0 times in about 50 bot matches |
| M-SIDE | CHAL-9, COMP-2 (side and tie part) | Veilwood wins about 70%; an exact tie silently goes to team 0 |
| M-GOLDSTAT | COMP-3 | Result screen shows gold in hand, not gold earned |
| M-RECALL | FUN-10 | No way home (engine and FX exist, no rules hook) |
| M-XP | FUN-6, CHAL-7 (XP part) | Ultimate at about 8 min, level 12 almost never reached |
| M-DUSK | GFX-4 | Dusk darker than night, black shadow blocks with a dot grid |
| M-PERF | GFX-11, PLAY-17 | Perf gate fails, no real GPU or phone measured |
| M-SIZE | GFX-1, PLAY-11, PLAY-10 | Heroes 10 to 16 px, bars cover heads, heroes hidden behind props, clicks miss heroes in a wave |
| M-SPELLREAD | GFX-3 | Spell decals faint, in the hero's colour, start at cast not windup |
| M-INFO | PLAY-6 | No hover, inspect, status strip or tooltips |
| M-MOMENTS | FUN-9 | No multi-kill, shutdown or team-wipe moments |
| M-VOID | PLAY-16, GFX-9, COMP-7 | 18 to 52% of the screen is navy void at the edges |
| M-SURFACES | GFX-6 | Plank roads and bridge draw as one flat colour |
| M-LAMPS | GFX-7 | 205 identical lamp discs with green halos |
| M-TREES | GFX-8 | 1512 copies of one pine mesh |
| M-BOTS-DIFF | CHAL-1, CHAL-10, FUN-8 (difficulty part) | Tiers do not feel different; Hard gets free gold; allies fixed at Normal |
| M-LANE | CHAL-2, FUN-3 (last-hit part) | Last hits a hero by 10:00 (R5 targets): Easy 10 to 15, Normal 18 to 24, Hard 26 to 34 |
| M-MICRO | CHAL-4 | Bots never dodge or kite |
| M-TEAMPLAY | CHAL-5 | No focus target, no initiation order, random wards |
| M-COMEBACK | FUN-3, CHAL-7 (comeback part) | No team-gap comeback rule |
| M-OBJECTIVES | FUN-7 | Few objectives outside lanes |
| M-ROSTER | FUN-1, COMP-6, CHAL-8 | 6 heroes, 4 mirrored every 5v5, no draft |
| M-ITEMS | FUN-5, CHAL-8 (builds), COMP-5 | 12 items, one fixed build, fountain-only shop, no 0:00 auto-open |
| M-PINGS | COMP-4, PLAY-12 (ping part) | No pings; bots cannot be directed |
| M-ANIM | GFX-5, GFX-2 (creep hurt clips), COMP-8 | Provisional animation, no creep hurt clips, anim test red |
| M-ONBOARD | PLAY-7 | Wrong and incomplete teaching, no practice match |
| M-META | FUN-8, COMP-10, COMP-11 | Nothing persists; result rows have no names; no colorblind cue |

---

## Round R3: stop the bleeding and make hits land

Goal: nothing ends a session, every input gets feedback, and fights feel physical. Biggest gains for the least effort.

### P3A: Input and match flow (owns main.js this round)
- **Player goal:** Escape and right-click never pause the game. Level-ups never close the tab. Surrender ends the match. Clicking an ability icon aims it. Shift chains orders. The minimap moves the hero.
- **Covers:** M-SOFTLOCK, M-CANCEL, M-LEVELKEYS, M-SETTINGS, M-QUEUE, M-MINIMAP, PLAY-4 (icon click arms the aim). Also wires calls for P3B, P3C and P3F modules, and the recall key.
- **Owns:** `public/hollow-crown/game/main.js`, `engine/input/actions.js`, `engine/input/raw.js`, `engine/input/pick.js`, `game/ui/settings.js`, `game/ui/minimap.js`, `game/ui/text.js`, `qa/hollow-crown/input.test.mjs`, `qa/hollow-crown/contracts.test.mjs`
- **Done when:**
  - input.test: A then Escape gives `did:'cancelled'` and the flow stays 'match'. A second Escape pauses.
  - A then right-click gives a move order and no pause.
  - No default binding uses Ctrl or Meta (unit test over DEFAULT_KEYMAP). Learn mode is U then Q/W/E/R, and the HOWTO text is generated from the keymap.
  - Surrender at 9:00 reaches the result screen within 3 s of sim time. Play again starts a new match (new node check plus a manual playwright script).
  - contracts.test: every SETTINGS key has an onChange handler and is applied at boot.
  - Shift+right-click ×3 leaves 3 queued orders in the sim.
  - Right-click on the minimap moves the hero more than 1 tile in 1 s.
  - Recall key (B) sends `ORDER.recall`.
  - pick.js gives heroes a 0.6 distance weight: a click between a creep and a hero within 4 px picks the hero.
- **Risk:** medium. It is the busiest file. Keep diffs per finding in separate commits.

### P3B: Hit feel
- **Player goal:** every hit shows a number and a flash, big hits freeze for a beat, and ultimates shake the screen.
- **Covers:** M-HITFEEL (numbers, flash, hit-stop, shake). Creep hurt clips move to R5 P5E.
- **Owns:** `game/view/scene.js`, `game/view/mirror.js`, `engine/render/worldui.js`, `game/fx/index.js`, `game/view/camera.js` (shake only this round)
- **Interface:** exports `scene.feedEvents(events)`. P3A adds one call per frame and passes `settings.damageNumbers`.
- **Done when:**
  - In a fight, `__hc.report().numbers` > 0 within 1 s of an `attack` or `damaged` event. It is 0 when the setting is off.
  - The flash is non-zero on the damaged unit for 2 to 3 frames, visible units only.
  - Hit-stop of 50 to 80 ms (view only; the sim keeps running) on crits, kills and ultimate hits.
  - Screenshot rule: at 1280x720 during a fight, at least one readable number above a bar, with no more than 6 numbers on screen.
  - render.test stays green, with no new garbage collection in 20000 frames.
- **Risk:** low. The engine paths already exist.

### P3C: HUD feedback and readability
- **Player goal:** a refused cast says why. Cooldowns read at a glance. Unlearned skills look locked. You see your range and where a spell will land. The result screen shows real gold.
- **Covers:** M-REFUSED, M-AIM (preview, cursor and Alt-ring parts), M-GOLDSTAT
- **Owns:** `game/ui/hud.js`, `game/ui/widgets.js`, `game/view/select.js`, `game/view/hud-model.js`, `game/ui/scoreboard.js`, `game/ui/screens/result.js`, `game/audio/events.js`, `game/audio/sfx.js`, `public/hollow-crown/index.html` (cursor CSS), new `game/view/aim.js`
- **Interface:** `aim.update(actionsState, hero, abilityDefs)` drives `selection.setPreview`. P3A calls it each frame.
- **Done when:**
  - Q on cooldown shows "Recharging Ns" within 1 frame, plays the 'clink' sound, and the line is rate-limited to once every 0.6 s.
  - A rank-0 key shows "Learn it first".
  - The cooldown number is at least 18 css px tall at 1280x720, centred over a radial sweep.
  - Alt with nothing selected draws the hero's attack ring plus dotted ability rings (pixel diff over 2000 px against no Alt).
  - Holding a key or arming an aim shows the cone, line or circle preview, and the cursor changes in attack-move.
  - The result GOLD column equals `match.goldEarned(id)` (node check with a fake match).
- **Risk:** low.

### P3D: Pathing that never freezes
- **Player goal:** allies, enemies and creeps never stand frozen.
- **Covers:** M-STUCK
- **Owns:** `engine/sim/move.js`, `engine/nav/` (all), `public/hollow-crown/game/content/map/ardenmere.json` (collision cells only this round), `qa/hollow-crown/nav.test.mjs`
- **Done when:**
  - The existing bot.mjs gate "no unit stuck over 5 s" passes on `10 easy 1`, `10 normal 1`, `10 hard 21` and `10 series 41`.
  - No hero stands still for more than 5 s while it has a move order. The hotspots (13,95), (44.5,13.5), (58,76.5), (81,46), (83.5,113.5) and (100.5,11.9) no longer appear.
  - nav.test stays at 14/14.
- **Risk:** medium. Soft ally overlap can change lane timing. Rerun the bot match length (mean stays within ±1 min).

### P3E: Light, dusk and frame budget (foundation for R4 graphics)
- **Player goal:** dusk looks moody, not murky. Frames are steady enough that clicks feel instant.
- **Covers:** M-DUSK, M-PERF (composite fold on Low, shadow cache, unit LOD hook), lamp pool falloff from M-LAMPS (shader side only)
- **Owns:** `engine/light/moods.js`, `engine/light/lightpass.js`, `engine/light/index.js`, `game/content/moods.js`, `engine/render/index.js`, `engine/render/shaders/composite.glsl.js`
- **Done when:**
  - Mood frames at the same spot, mean luma over y 70 to 600: dusk ≥ night + 5. Near-black share (<40) at dusk ≤ 45%. The dot grid is gone (no periodic 13 px spike in a 64 px FFT of the shadow crop).
  - Lamp pool rays with at least 3 shades ≥ 80% (R2 style critic metric). No green halo ring (hue check on the pool edge).
  - perf.e2e worst median ≤ 33 ms in software, or the reason is documented. A unit LOD API exists (`renderer.setUnitLod`).
  - A real-device number is recorded only if the user runs it (see decisions).
- **Risk:** medium. Check first whether the ground-noise agent also edits lightpass.js.

### P3F: The boss dies, the way home, faster levels
- **Player goal:** Cindermaw is a real fight that teams win. You can recall to shop. Your ultimate arrives early.
- **Covers:** M-BOSS, M-RECALL, M-XP, M-SIDE (measure only, plus an explicit draw on an exact tie)
- **Owns:** `game/bots/brain.js`, `game/bots/index.js`, `game/rules/index.js`, `game/rules/hooks.js`, `game/content/economy.js`, `game/content/units.js`, `qa/hollow-crown/bot.mjs`, new `game/bots/threat.js`
- **Done when:**
  - First measure boss time-to-kill with telegraph damage off, then tune. bot.mjs 10 normal 1: boss killed in at least 4 of 10, and the check is changed from "fought" to "killed".
  - Bots step out of telegraph circles (threat.js), reacting 50/80/100% at Easy/Normal/Hard.
  - Recall is a 4 s channel that damage breaks and that fires recallStart, recallCancel and recalled. Bots use it: at least 1 recall per hero a match on average.
  - Mean team level is at least 5 by 6:00 and at least 8 by 10:00. Mean final level is at least 10.5. bot.mjs checks both.
  - bot.mjs gets a `swap` mode (picks swapped between sides). It reports the side win rate over 40 seeds.
  - An exact tie at hardStop shows DRAW.
- **Risk:** medium. A faster XP curve shortens matches. Keep the mean length in the design band.

**R3 integration test:** a 3-minute manual playwright run on desktop and at 844x390, plus all node tests and bot.mjs at three tiers.

---

## Carry-over from the R3 playtest (2026-12-11)

R3 playtest scores: Playability 5.5, Fun and depth 3, Challenge 3.5, Graphics 4, Completeness 5.5. Each R4 package also does the items assigned to it here, as extra done-when checks.

- **P4D (economy.js, rules):** Cut passive gold to about 3 to 4 a second and stop it while dead. Move XP weight to last hits and kills, and spread the level curve so level 12 lands near 9:00 (not 7:00). Add a sudden-death push from about 8:30 (stronger waves or more Crownstone damage for the leader), so a stomp ends on a Crownstone before 10:00. Done when: a hero that only feeds ends at least 30% below the median gold, and at most 2 of 10 Normal matches end on the time limit.
- **P4C (bots, pick.js):** Make tiers ordered: last hits a hero Easy < Normal < Hard, Easy attempts Cindermaw in at least 2 of 6 matches and ends on a Crownstone in at least 3 of 6. Apply D2 now: no hero on both teams (disjoint picks); make 3v3 the default until there are 10 heroes. The stuck gate must pass on seeds 1, 101, 201 and 301 on every tier (Sela at 25.4,98.5 and Oriel at 31.1,43.0 stood 15 to 22 s).
- **P4F (map, nav geometry):** Fix the pockets at (83.5,114.5), (44.3,13.5), (25.4,98.5) and (31.1,43.0) so no unit waits there.
- **P4A (render):** Lift night and fog so no frame is mostly near-black outside a pool. Remove the lime and cyan banding in lamp pools, grass and water (dither or more steps). Scale units up on the phone layout (D4).
- **P4E (main.js, HUD):** Shop items show their name and effect without hover on touch. Remove duplicate items in the RECOMMENDED rows. Recall gets a channel animation cue and a sound. The Lights setting changes the number of lights drawn. The result screen title clears the top edge, its column headers do not run together at 1280x720, and the top-bar score matches the K column (or says what it counts). A HUD click never fires an armed cast. Phone HUD uses at most 30% of the height.

## Round R4: readable fights, real opponents, a living map

Goal: you can read a 5v5 fight at a glance. Bots play like a team. The map has reasons to rotate.

### P4A: Readable fighters
- **Player goal:** you can find your hero and tell enemies apart in any fight, on desktop and phone.
- **Covers:** M-SIZE (character scale, bars above heads, team rims, occlusion outline, smaller self ring)
- **Owns:** `game/content/scale.js`, `engine/core/config.js` (character scale only; the zoom default stays), `engine/render/shaders/composite.glsl.js`, `engine/render/index.js`, `engine/render/draw.js`
- **Done when:**
  - At default zoom, 1280x720: heroes are at least 21 low-res px tall and creeps 16 to 18 px. Bars are 2 px, no wider than the unit, and above the head (pixel test on the cast-1 scene).
  - A hero behind a building shows a 1 px outline (screenshot at the base, spot 34,97).
  - At 390x844 a hero is at least 14 css px tall.
  - perf stays within P3E's budget, using LOD on Low.
- **Risk:** high on art. Bigger characters change proportions against the world (user decision D4).

### P4B: Readable spells
- **Player goal:** you see where an enemy spell will land before it lands, and what yours did.
- **Covers:** M-SPELLREAD
- **Owns:** `game/fx/abilities/*.js`, `game/fx/common.js`, `game/fx/draw.js`, `game/fx/player.js`, `game/fx/specs.js`
- **Done when:**
  - Hero ground decals start at `castStart` (windup) and use viewer-relative colours: ally teal, enemy red-orange. Alpha at least 0.45, with a dotted rim.
  - Every ultimate has a shake. All 6 heroes have at least 1 shake call.
  - Screenshot rule: in each of 8 teamfight frames that contain a castStart, a judge can name the spell shape (circle, cone or line) and its team.
- **Risk:** low.

### P4C: Bots that feel like tiers and play as a team (owns bot.mjs)
- **Player goal:** Easy is easy and Hard punishes mistakes. Enemies dodge, kite, focus one target and gank. Allies follow up.
- **Covers:** M-BOTS-DIFF, M-LANE, M-MICRO, M-TEAMPLAY, and the allies setting
- **Owns:** `game/bots/brain.js`, `game/bots/index.js`, `game/bots/knobs.js`, `game/bots/kits.js`, `game/bots/threat.js`, `game/view/match.js`, `game/ui/screens/pick.js` (allies option only this round), `qa/hollow-crown/bot.mjs`
- **Done when:**
  - Last hits by 10:00 are ordered Easy < Normal < Hard, at about 15/30/45 (±20%).
  - Series of 30 or more matches per pair: Easy wins ≤ 20% against Normal, Hard wins ≥ 65% against Normal.
  - A team with one idle hero beats Normal ≤ 25% over 30 seeds.
  - Hard has no gold bonus. Reaction times are 450/300/220 ms.
  - The allies setting reaches match.js.
  - bot.mjs logs focus-fire share (share of hero damage on the team's focus target ≥ 50% in fights) and ward placement on authored spots ≥ 70%.
- **Risk:** high. Bot tuning is open-ended. Time-box it and accept the series bounds as the stop rule.

### P4D: Comeback and objectives
- **Player goal:** a losing team has a way back. The river and jungle have timed prizes worth fighting over.
- **Covers:** M-COMEBACK, M-OBJECTIVES
- **Owns:** `game/content/economy.js`, `game/content/units.js`, `game/rules/index.js`, `game/content/abilities.js` (buff defs only), new `game/content/objectives.js` (positions as data, not in ardenmere.json), new `game/bots/objectives.js` (goal scores, imported by P4C)
- **Done when:**
  - Comeback bounty "Ember Tithe": a kill on a hero whose team leads in net worth pays the losing team extra gold, scaled by the gap.
  - 2 lantern wells (timed river buff, 2:00 then every 2:00) and 2 beacon stones (capture for vision), each contested by bots in at least 60% of matches.
  - bot.mjs (via P4C) shows the mean kill gap at 10:00 shrinking by at least 20% against R3, while the leader still wins at least 65%.
- **Risk:** medium. Coordinate the objectives.js interface with P4C on day 1.

### P4E: Battlefield info and kill moments (owns main.js and actions.js)
- **Player goal:** hover any unit to see its HP, mana, items and statuses. Ability tooltips show numbers. Double kills and shutdowns feel big.
- **Covers:** M-INFO, M-MOMENTS
- **Owns:** `game/main.js`, `engine/input/actions.js`, `game/view/select.js`, `game/view/hud-model.js`, `game/ui/hud.js`, `game/ui/widgets.js`, `game/ui/scoreboard.js`, `game/ui/text.js`, `game/ui/banners.js`, `game/ui/feed.js`, `game/audio/index.js`
- **Done when:**
  - Hover shows the unit card within 1 frame. A modifier-click pins it. Left click still attacks (user decision kept).
  - A status strip shows stun, slow and buffs with timers.
  - Ability and item tooltips come from `imgui.tooltip` and show cooldown, mana, range and damage.
  - The scoreboard shows net worth and damage.
  - Banners: original callouts for double, triple, shutdown and team wipe, with sound. The feed heads are 12 px.
- **Risk:** low.

### P4F: The world (void, roads, lamps, trees)
- **Player goal:** the edge of the map looks like a world, roads look built, and forests are varied places you can navigate by memory.
- **Covers:** M-VOID, M-SURFACES, M-LAMPS (placement and cores), M-TREES
- **Owns:** `game/view/camera.js`, `game/content/map/scene.js`, `game/view/map-scenes.js`, `game/content/models/props/*.js`, `engine/mesh/*`, `engine/level/*`, `games/hollow-crown/tools/` (map generator), `public/hollow-crown/game/content/map/ardenmere.json`
- **Done when:**
  - First find out why the camera clamp fails. Then add the apron skirt. Void share (pixels ≥ 90% #0b0e24) ≤ 3% at spawn and at the side lanes, at 1280x720 and 844x390. The centred-camera rule stays.
  - Plank road crop: at least 4 colours and no colour above 60%.
  - Lamps cut from 205 to at most 85, placed at landmarks, each with a 1 to 2 px core.
  - 4 to 6 seeded pine variants. Draw calls stay within +10%.
- **Risk:** medium. Mesh memory goes up. Check it against P3E's budget.

---

## Carry-over from the R4 playtest (2026-12-12)

R4 playtest scores: Playability 6.5, Fun and depth 3.5, Challenge 4, Graphics 5.5, Completeness 6. Only Completeness met its after-R4 target. Each R5 package also does the items assigned to it here, as extra done-when checks. They come first: more heroes and items on top of matches with about 5 kills will not raise Fun.

The 10-minute rule (D3) stays. Every bot run below must still end each match between 7:00 and 10:00, with at most 2 of 10 Normal matches on the time limit. D3 also settles the level target: level 12 by about 8:00 replaces the R3 carry-over's 9:00.

Some files had no R5 owner. This carry-over adds them to one package each, so owned files still do not overlap:
- P5A also owns `game/fx/abilities/*.js` (all), `game/fx/common.js`, `game/fx/draw.js`, `game/fx/player.js`, `game/fx/specs.js`, `qa/hollow-crown/spellread.e2e.mjs`.
- P5B also owns `game/content/economy.js`, `game/content/units.js`, `game/rules/index.js`, `game/content/objectives.js`.
- P5C also owns `game/content/map/scene.js`, `game/view/map-scenes.js`, `public/hollow-crown/game/content/map/ardenmere.json`, `engine/light/*`, `game/content/moods.js`, `engine/render/shaders/composite.glsl.js`, `qa/hollow-crown/dusk.e2e.mjs`, `qa/hollow-crown/match.e2e.mjs`.
- P5D also owns `game/bots/brain.js` (all of it), `game/bots/index.js`, `game/bots/threat.js`, `game/bots/objectives.js`, `game/bots/knobs.js` (tiers), `qa/hollow-crown/bot.mjs`, `qa/hollow-crown/objectives.mjs`, `qa/hollow-crown/bots.test.mjs`. So P5D owns main.js, actions.js and bot.mjs this round, as the single-owner rule asks. P5F ships the practice tier in `practice.js` and P5D adds the one-line import to knobs.js.
- P5E also owns `game/view/scene.js`, `engine/render/index.js`, `engine/render/draw.js`, `engine/render/worldui.js`, `qa/hollow-crown/perf.e2e.mjs`, `qa/hollow-crown/hitfeel.e2e.mjs`, `qa/hollow-crown/fighters.e2e.mjs`.

Assignments:

- **P5D (bots, bot.mjs, main.js, hud-model.js): fights, tiers, sides, objective bots.**
  - Kill rate: add gank and contest goals. Done when: `bot.mjs 20 normal` at 3v3 averages at least 12 kills a match, no match ends with fewer than 4 kills, and `bot.mjs 6 tiers` averages at least 10. A match with the player idle (probe) has at least 6 kills.
  - Side balance first, before any win-rate tuning: run `bot.mjs 20 swap`. Done when: each side wins 40 to 60% over 20 swap matches on Normal and on Hard. If a lane-role fix in `bots/index.js` is not enough, ask P5C for the map change in ardenmere.json.
  - Tiers decide who wins: over a 30-match series per pair, Easy wins at most 20% against Normal and Hard wins at least 65%. Bot last hits are ordered Easy < Normal < Hard in 3 seed ranges (1, 401, 601), with at least 25% between Easy and Hard. Hard kills Cindermaw in at least 4 of 10. A team with one idle hero beats Normal at most 25% over 30 seeds, in 2 runs.
  - Objective bots: pass `objectives: true` from the real match and from bot.mjs. bot.mjs logs contests and tithe. Done when: each well and stone is contested by both teams in at least 60% of 40 matches (24 of 40), at 3v3 and at 5v5. The ford well (18 of 40 in R4) gets a higher goal score in `bots/objectives.js` first; ask P5B to move it only if that fails. The team ahead at 6:00 still wins at least 65%, at 3v3 and at 5v5.
  - Fix bots.test to expect goldPct `[-20,0,0]` (D7). bots.test 9/9.
  - Toasts in hud-model.js: "Learn it first" also says how to learn (press U, or tap the + badge on phone). In a 10-minute scripted run, castFailed is at most 1.5 times castStart (R4: 2.6 at 1280, 8.9 at 390). On the phone the cooldown toast shows for at most 1.5 s per press, not for the whole cooldown.
- **P5B (items, shop, economy, rules, objectives data): a reason to spend, objectives in the world rules.**
  - Last hits: keep the 10-minute match and lower the targets to what a 10-minute lane gives. New targets per hero by 10:00: Easy 10 to 15, Normal 18 to 24, Hard 26 to 34. If the waves give too little, add creep gold or a fourth creep per wave until Normal reaches 18. Record the new targets in this file and in bot.mjs.
  - Gold spending: on desktop, shop tiles show the item name under the icon, and the two RECOMMENDED rows have labels (for example "Core" and "Next"). Add an unspent-gold reminder: the shop button glows when the hero can buy the next build item. Done when: in `bot.mjs 10 normal` and in a scripted player run, the median hero ends the match with at most 1500 gold unspent (R4: 7166 for the scripted player).
  - Level 12 at about 8:00 (D3): median level-12 time 7:30 to 8:30, and at least 75% of heroes reach level 12 by 10:00.
  - Towers at level 1: a tower shot does at most 15% of a level-1 hero's HP (R4: 128 of 520, 25%). A scripted level-1 hero that walks into tower range lives at least 4 s.
  - Objectives on: turn the objective layer on by default once the build check above holds. The comeback check still holds: mean kill gap at 10:00 at least 20% below R3.
- **P5C (draft, pick.js, match.js, plus the world and the light this round): the map and night you can read.**
  - Draw the 2 lantern wells and 2 beacon stones in the world, at the same spots the minimap marks. Each reads at default zoom at 1280x720 and 390x844: at least 12 low-res px across, with a lit or captured state that differs in colour.
  - Night and fog: no frame is mostly near-black. Done when: in night frames at 390x844 and 1280x720, no horizontal band of 25% of the height is more than 70% near-black (R4: the top 35% at 390). Lamp pools read as light, not stains: at most 4 flat orange discs per view at 1280, with a soft falloff. Rain streaks cover at most 10% of a frame's pixels.
  - dusk.e2e 9/9 on the current tree: night green halo at most 5% (R4: 5.5%, raised by P4A's night toe lift) and dot grid under 0.3 (R4: 0.51). Pin `size: 5` or re-baseline for 3v3, but do not raise the gates.
  - Pick screen at 1280x720: the "Enemy bots" label is not clipped, and the info panel shows each ability's cooldown, mana, range and damage (already in P5C), so it is not 75% empty.
  - match.e2e 5/5 with the 3v3 default: 6 heroes, 3 a team, 6 result rows.
- **P5A (heroes, and spell art for all heroes): fights you can read.**
  - Spell marks: make the windup mark readable over units and over the caster's own art. Dim or recolour faction ground art for enemy casts. sela.e draws a mark. Done when: spellread.e2e passes 3/3 on the current tree with the real setViewer wiring, without lowering its thresholds, and a judge names shape and team in all 8 teamfight frames at 1280x720 and in 6 of 8 at 390x844.
  - The new heroes' spells meet the same check.
- **P5E (animation, scene.js, render): teamfights, recall and the frame budget.**
  - Recall: scene.js plays the hero recall clip from `recallStart` until `recalled` or `recallCancel`. Done when: `anim` is the recall clip on every tick of the channel in a scripted run.
  - Teamfights: when 6 or more units overlap, bars and team marks of units that are not the player or the target dim to at most 50% alpha. Done when: in 4 teamfight frames at 1280x720 and 4 at 390x844, the player's hero is found by a judge in every frame, and teal and orange marks stay separate (no mark pixels mixing both colours).
  - Perf: wire LOD on Low (call setUnitLod, with Low meshes from the mesh owners in P5A). Make the second heroes G-buffer draw and the marks pass cheaper, or run them only on Medium and High. Done when: perf.e2e worst median is at most 52 ms in software (R4: 58 to 62 ms; 51 to 52 ms with P4A reverted) and Low is at least 20% faster than High. The 33 ms budget waits for the real-device pass (D10).
  - fighters.e2e reports per-unit pass rates, and at least 90% of single heroes and creeps are in the size band. The bar test runs on the cast-1 scene.
  - hitfeel.e2e 8/8: pass `size: 5` to `__hc.start` or re-baseline for 3v3.
- **P5F (result, onboarding): screens that look finished.**
  - Result rows show hero names and team headers (already in P5F) on both layouts. Done when: at 1280x720 and 390x844 every row has a hero name of at least 8 css px and no row clips.
  - The practice match teaches tower range before the first tower: no scripted new player dies to a tower before 1:00.
  - OpenSpec: try the CLI setup in AGENTS.md on day 1. If it cannot install, each R5 package says in its report that spec validation did not run.

---

## Round R5: depth (roster, items, draft, signals, animation, onboarding)

Goal: matches differ, builds answer the enemy, and new players learn without dying at 0:44.

### P5A: Heroes wave 1 (6 to 10)
- **Player goal:** 4 new original heroes with kits that combo with the existing ones.
- **Covers:** M-ROSTER (roster part)
- **Owns:** `game/content/heroes.js` (not pickTeams), `game/content/abilities.js` (hero part), `game/content/models/heroes/`, new `game/content/anim/heroes-3.json`, new `game/fx/abilities/<new>.js`, `game/bots/kits.js`, `games/hollow-crown/design/BIBLE.md`
- **Done when:**
  - 10 heroes, 2 new per faction, filling missing roles: a support saver, a mobile assassin, a ranged siege, a zone controller.
  - ability.test and kits.test are green, with bot use of every ability ≥ 1 cast a match.
  - Each new hero's win rate is 40 to 60% over 100 swap-draft matches (P4C harness).
- **Risk:** high. Art and animation cost (see D1).

### P5B: Items, builds and shop access
- **Player goal:** about 24 items, with real counters (anti-heal, dispel or save, armor-break, detection, mobility). The shop opens at 0:00 with picks. You can buy away from the fountain.
- **Covers:** M-ITEMS
- **Owns:** `game/content/items.js`, new `game/content/item-actives.js` (P5A adds one import line in abilities.js), `game/ui/shop.js`, `game/bots/shop.js`, `game/ui/art.js`
- **Done when:**
  - At least 22 items and at least 6 actives. 2 to 3 build lines per hero, chosen by enemy damage type. The duplicate entries in Sela's and Wren's builds are gone.
  - Bots finish at least 4 of 5 build items.
  - Original shop access (waystone buying at outer towers with a 3 s channel, if approved, D6).
  - The shop opens at 0:00 with highlighted picks.
- **Risk:** medium. Balance.

### P5C: Draft
- **Player goal:** choose your hero. See both lineups. With 10 heroes, teams do not mirror.
- **Covers:** M-ROSTER (pick part)
- **Owns:** new `game/content/draft.js` (replaces pickTeams), `game/ui/screens/pick.js`, `game/ui/screens/loading.js`, `game/view/match.js`
- **Done when:**
  - 5v5 teams share 0 heroes (test over 1000 seeds).
  - The player picks their hero, with an optional ban phase. The loading card shows both lineups.
  - The pick screen shows cooldown, mana, range and damage per ability.
- **Risk:** low. It depends on P5A reaching 10 heroes. Fallback: disjoint 3v3 only.

### P5D: Signals (owns main.js and actions.js)
- **Player goal:** ping the map and your bot allies respond.
- **Covers:** M-PINGS
- **Owns:** `game/main.js`, `engine/input/actions.js`, `game/ui/minimap.js`, `game/view/hud-model.js`, `game/audio/events.js`, new `game/bots/signals.js`, `game/bots/brain.js` (signal weighting only)
- **Done when:**
  - Alt+click and a touch hold drop an original lantern flare with 3 types (gather, danger, on my way).
  - Allied bots within 40 tiles move toward a gather ping in ≥ 70% of trials (node test) and retreat from a danger ping.
  - Bots send danger pings.
- **Risk:** low.

### P5E: Animation pass
- **Player goal:** attacks have a clear wind-up, contact and recovery. Creeps flinch when hit.
- **Covers:** M-ANIM
- **Owns:** `game/content/anim/heroes-1.json`, `heroes-2.json`, `units.json`, `units-2.json`, `engine/anim/animator.js`, `games/hollow-crown/tools/anim/`, `qa/hollow-crown/anim.test.mjs`
- **Done when:**
  - anim.test 37/37, including the kilnguard interval.
  - Every creep has a hurt clip.
  - Attack clips have 2 anticipation poses, a 1-frame smear and 2 to 3 recovery frames.
  - The motion critic re-scores at least 7/10.
- **Risk:** high. No paid motion source (D5).

### P5F: Onboarding and meta
- **Player goal:** a guided one-lane practice. Tips at the right moment. A profile with match history and hero records. A colorblind team cue. Result rows show names.
- **Covers:** M-ONBOARD, M-META
- **Owns:** `game/ui/screens/title.js`, `game/ui/screens/howto.js`, `game/ui/screens/result.js`, `game/ui/screens/settings.js`, `game/ui/settings.js`, new `game/ui/screens/practice.js`, new `game/meta/profile.js`, `game/bots/knobs.js` (practice tier only)
- **Done when:**
  - A practice match teaches move, last hit, learn, cast, shop and recall. A scripted bot completes it.
  - Profile data in localStorage survives a reload. Result rows show hero names and team headers.
  - The colorblind setting adds a shape cue (ring notch) to team markers.
- **Risk:** low. The practice mode needs a hook in main.js, so add the stub in P5D.

---

## Round R6: breadth and proof

- **P6A Heroes wave 2 (10 to 16):** same files as P5A, with new anim and FX files. Done when: 16 heroes, all within 42 to 58% win rate over 200 drafted bot matches.
- **P6B Balance harness:** `qa/hollow-crown/bot.mjs` and new `qa/hollow-crown/balance.mjs`. Done when: per-hero win-rate CIs, a side balance of 45 to 55% over 100 swap matches, and the map or lane roles fixed if not (`ardenmere.json`, `bots/index.js`).
- **P6C Late game:** `economy.js`, `rules/index.js`. Done when: the mean final level is at least 11, the level-12 ultimate is reached in at least 50% of matches, and the length stays in the band chosen in D3.
- **P6D Real-device pass:** perf on one laptop GPU and one mid-range phone, with the F1 HUD. Done when: 60 fps on the laptop and at least 30 fps on the phone at default settings, or a Performance preset that reaches it.
- **P6E Second mode:** an original 3v3 short map or an all-random mode. Done when: playable with bots and passing a stuck gate.
- **P6F Polish critics:** style, motion and game critics re-scored. Fix items until each is at least 7.

---

## Decisions only the user can make

**2026-12-11: the user accepted every recommended answer (D1 to D10) and asked for all rounds R3 to R6.** **D3 changed by the user (2026-12-11): a match takes 10 minutes at most.** Target band for Normal bots: 7:00 to 10:00, hard cap 10:00 (the Crownstone falls or the match ends by a sudden-death rule by then). Retune gold, XP, respawn and the Spire stage end (start it near 6:00) so heroes reach the ultimate by about 2:30, a full core build and level 12 by about 8:00. No separate Quick match mode. This replaces D3 everywhere below, including P3F and P6C. D5: no motion source was given yet, so P5E works from the existing pose tables and procedural animation. D10: real-device checks wait for the user.

| # | Decision | Recommended answer |
|---|---|---|
| D1 | Roster target | 10 heroes by R5, 16 by R6. A 100+ hero pool is out of scope. Depth per hero matters more than count. |
| D2 | Pick rule | Drop the 3 own-faction + 2 other-faction rule for disjoint teams once there are 10 heroes. Keep factions as flavour. Until then, disjoint 3v3 only. |
| D3 | Match length | Raise the Normal band from 11 to 16 min to 15 to 22 min, so heroes reach full builds. Keep the Spire stage end, and start it at 16:00 instead of 13:00. Keep a "Quick match" option at today's pace. |
| D4 | Character scale against the zoomed-out default | Keep the zoom (your 2026-12-11 decision). Scale characters ×1.3 to 1.4 and accept chunkier proportions against props. |
| D5 | Motion source | Allow home-recorded reference video, or top up a paid motion tool. Without one of them, P5E stays at about 5/10. |
| D6 | Item shop access and death-gold choice | Approve original waystone buying (outer towers, 3 s channel). Reject courier and buyback clones. Hearth Ember (pay to shorten respawn and be revealed) is optional; recommend yes. |
| D7 | Hard tier cheats | Remove the gold bonus from Hard. Offer an optional "Merciless" tier labelled as having a gold edge. |
| D8 | Cast mode default | Keep quick cast as the default, with the range ring and area flashed on key-down. Add "Show aim while held" and "Click to confirm" options. |
| D9 | Level-up key | U then Q/W/E/R, plus clickable + badges. No Ctrl or Cmd defaults. |
| D10 | Real-device testing | You run one laptop GPU and one phone pass in R6 (agents cannot). Until then, perf claims are software-only. |

---

## Scores (1 to 10 against a top-tier MOBA)

| Lens | Now | After R3 | After R4 | After R5 | After R6 |
|---|---|---|---|---|---|
| Playability | 4 | 6 | 7 | 8 | 8 |
| Fun and depth | 3 | 4 | 5 | 7 | 8 |
| Challenge and AI | 3 | 4 | 6 | 7 | 7 |
| Graphics | 3 | 4 | 6 | 7 | 8 |
| Completeness and stability | 4 | 6 | 6 | 8 | 8 |

- **Why R3 lifts Playability and Completeness most:** it removes the soft-lock, the pause on cancel and the tab-closing keys, and adds feedback on every input.
- **Why R4 lifts Challenge and Graphics:** distinct bot tiers and teamwork, plus readable units and spells.
- **Why R5 lifts Fun:** a roster without mirrors, item answers and a draft give replay value.
- **Ceiling note:** 8 is the honest ceiling for a small single-player-against-bots game. A top-tier MOBA's last points come from online play, a large roster and years of balance data.

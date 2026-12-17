# G4 unblock: stuck monsters and long matches

Researcher note, 2026-12-06. Scope: the two failing G4 checks in `node qa/hollow-crown/bot.mjs 10 normal 1`.
- No unit stuck over 5 s. The worst was a Thornback at 102 s.
- 8 of 10 matches end between 11:00 and 16:00. Only 1 of 10 did, and the mean was 17:52.

No code was changed. Each step names the package that owns the file.

## 1. Why units get stuck (read from the code)

- `engine/sim/orders.js engage()` sets `MOVE.chase` with the goal on the target and no path.
- In `engine/sim/move.js`, `trackStuck` and `progress` ask for a new path only when the mode is `MOVE.point`. A chase into a wall emits `stuck` every second and never recovers.
- `game/rules/index.js leash()` checks only `dist2(i, home) > range^2`. A monster held by a wall 3 tiles from home is never "far", so it keeps its attack order on a hero 20 tiles away. That is the 102 s Thornback.
- Lane creeps use `engine/ai/lane.js` acquire with reach 8. They also chase in a straight line, so a creep that acquires a hero behind a cliff edge stalls in the same way.

## 2. How others solve it

- **Monster patience (League of Legends, preseason 2023).** A monster loses "patience" while it cannot reach its target or is outside its leash. It drains faster the further outside the leash it is and the less it is hit. At zero it soft-resets: it walks home and ignores attackers outside the leash. If that runs out, it hard-resets: it ignores everyone, heals fast and returns. Being hit from inside the leash restores some patience. Source: League of Legends wiki, "Monsters" (https://wiki.leagueoflegends.com/en-us/Monsters).
- **Leash on the target, not only on the monster.** The same wiki page and Dota 2 neutral camps both drop a target that leaves the camp area. The monster's own distance is a second, separate test.
- **Chase with a path corridor.** Recast/Detour `dtPathCorridor`: plan a path once with `setCorridor`, then call `moveTargetPosition` each tick as the target moves. The corridor is patched by a small local search. Re-plan fully only when the target leaves the corridor or moves far from the path end. Source: Recast Navigation, DetourPathCorridor.h (https://recastnav.com/DetourPathCorridor_8h_source.html); Unreal docs for `dtPathCorridor::moveTargetPosition` (https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Navmesh/dtPathCorridor/moveTargetPosition).
- **Line of sight first, path second.** The common cheap rule is: if a straight line to the target is clear for the unit's radius, steer straight; else follow a path. Re-plan on a timer and when the target has moved more than a set distance from the path's end. Source: Amit Patel, Red Blob Games, "Pathfinding for tower defense" and "Introduction to A*" (https://www.redblobgames.com/pathfinding/a-star/introduction.html). The engine already has `nav/smooth.js losXZ` for this.
- **Backdoor regen heals only damage taken while protected.** In Dota 2 a protected building regains only the damage it took while backdoor protection was on, and the protection turns off when enemy lane creeps are near. So a team that brings a creep wave sieges at full damage. Sources: Steam discussion on backdoor protection (https://steamcommunity.com/app/570/discussions/0/558752450437499414); Liquipedia, Ancients (https://liquipedia.net/dota2/Ancients). Our BIBLE copies the 70% cut and 30 HP/s but heals any missing HP.
- **Bots push with a wave.** Valve's Dota bot API scores lane pushing from the state of the creep wave and team strength, and Roshan from team power ("desire" values). Source: Valve Developer Community, "Dota Bot Scripting" (https://developer.valvesoftware.com/wiki/Dota_Bot_Scripting).

## 3. Concrete steps

### E7 (sim): chase that does not stall
1. In `engage()`, when the target is out of reach, test `losXZ(grid, x_i, z_i, x_j, z_j, radius_i)` at most every 10 ticks (stagger by unit index).
   - Clear: keep `MOVE.chase` as today.
   - Blocked: switch to a pathed chase. Call `requestPath(i, x_j, z_j)` and follow the waypoints the same way `MOVE.point` does, but keep the order as an attack.
2. Re-plan only when the target has moved more than 2 tiles from the path's last point, or every 1 s, whichever comes later. This is the corridor idea without a navmesh.
3. In `progress()`, also ask for a path when the mode is `MOVE.chase`, not only `MOVE.point`.
4. Emit `chaseFail` (unit, target) when no path is found or the path is longer than 2x the straight distance plus 6 tiles. Rules use it as the "cannot reach" signal below.
5. Cost: path requests already go through the budgeted E6 pathfinder (`STEP_BUDGET`). With staggering, at most a few chase paths start per tick.

### G3 (rules): patience leash for camps, Mirefin and Cindermaw
1. In `leash()`, drop the target when the target is outside `range` from home, not only when the monster is. Keep the current test too.
2. Add a patience counter per neutral (start 3 s). Drain it 1 s per s while the monster is outside its leash, or its target is outside the leash, or it has not hit its target for 1.5 s, or E7 sent `chaseFail`. Refill it when the monster lands a hit or is hit from inside the leash.
3. At zero: set `returning`, walk home and ignore attackers outside the leash (soft reset). On arrival: full heal as today.
4. Result: a wall-held monster gives up after about 3 s, under the 5 s stuck limit.
5. Lane creeps: the same rule with no home. Drop a hero target after 2 s without a hit or on `chaseFail`, then go back to the lane flow. This matches gameplay.md 4.12 "leash 8 tiles from the lane".

### G3 (rules): match length
1. Backdoor regen: keep a per-structure "damage while protected" pool. Regen heals at most that pool, at 30 HP/s. Damage taken while enemy creeps are near is not healed. This is the Dota rule and it stops five defenders from undoing a real siege.
2. Optional, if the bot runs are still long: after both Gates of a base fall, the Spires lose the 70% cut (only the regen stays). This is a comeback limit, so test it in bot runs before keeping it.
3. Cindermaw: set its numbers from a time-to-kill budget, not by feel. G4 can log the summed DPS of the five heroes on the boss at 6:00 to 11:00. Then pick HP so the kill takes about 40 s, under the 60 s enrage. Today 4500 HP at armor 12 plus 2% heal (90 HP/s) when no hero is inside is too much for level 6 to 7.

### G4 (bots): what G4 can do in its own files now
1. Push goal: siege a Spire only when an allied creep wave is within 10 tiles of it, or will be within the next 10 s. Otherwise clear the wave, step back and wait for the next one. This turns off backdoor protection with today's rules and is how Dota bots push.
2. Boss goal: estimate the team's time to kill (sum of hero DPS after armor against HP plus 90 HP/s heal while out). Go only when it is under 45 s, instead of the fixed 60 s quit and 4 min retry.
3. Bot chases are already pathed after a stall (brain.js). Keep that until E7 ships, then remove it.
4. In `bot.mjs`, also print the worst stuck time per kind (hero, creep, neutral). Keep the 5 s check as written, so the result stays honest.

## 4. Order of work

1. G3 patience leash and target-from-home test. This fixes the worst stuck cases alone.
2. E7 pathed chase. This fixes creeps and the rest.
3. G4 wave-escorted push and the boss desire, then re-run `bot.mjs 10 normal 1`.
4. G3 regen pool and boss numbers, only if matches are still over 16:00.

# Design: your last body

- **Data, not a new AI.** The body is an ordinary enemy type made at run time (`game/lastbody.js` `bodyEnemyJson`), run by `game/ai.js` like the others. Only its numbers and its art are new.
- **The hero's rig and clips.** Idle, walk, hurt and death are the hero's own clips. The wind-up and attack are cut from the hero's first sword swing or the shot: the wind-up eases into the swing's ready pose and holds, and the attack starts there, so the hit lands on its first tick as the AI expects.
- **Ghost tint.** `look.ghost` in an enemy type swaps every part to one ramp (neon_magenta) and adds a slow emissive pulse. The wind-up's danger red and the hit flash still take over, so the body reads like any other enemy when it attacks.
- **Side rooms make it a choice.** Treasure, terminal and rune rooms sit off the main path, so the player decides whether the weapon is worth the health. The plan's "chase it or skip it" choice needs nothing else.
- **Kept in meta.** The record is small (biome, depth, run, three item ids) and is checked on load. `run.js` gets one hook, `hooks.extraEnemies(room, roomIndex)`, so enemies outside `room.spawns` can hold a room until killed.
- **The reward** is the first item the run did not start with, so beating the body means something even when it carried a starter, it drops the melee weapon.
- Sources: no outside technique. The tint uses the rig drawer's existing ramp swap.

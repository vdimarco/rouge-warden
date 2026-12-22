# Neon Revenant: your last body

## Why
The OpenGame Jam scores creativity, and Neon Revenant's story already counts the hero's bodies ("THIRD BODY"). V approved "your last body" as the entry's signature twist (build plan, Dec 12).

## What changes
- When the hero dies, the body is remembered in meta: the biome, the depth and what it carried.
- In the next run, the body waits in a side room of that biome (treasure, terminal or rune room), so fighting it is a detour the player chooses. With no side room it waits in the main-path combat room nearest the depth where it fell. A death in the Foreman's arena waits in the Foundry.
- It is drawn with the hero's own rig and clips in a magenta ghost tint, and fights with what it carried: a blade (slash, and a heavy lunge from further out) or, when its prize is a ranged weapon, a gun (keeps its distance, fires 3 bolts).
- Beating it drops one item: the first of its melee, ranged or skill item that the run did not start with. Then it is gone for good. Dying again replaces it with the newer body.
- Nona says a line when you enter its biome, when you meet it and when you beat it (`BODYNEAR.`, `BODY.`, `BODYWIN.` in the script). The banner reads YOUR LAST BODY, then YOU TOOK IT BACK.
- `__pv.lastBody()` and `__pv.setLastBody(rec)` for tests.

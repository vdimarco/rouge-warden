# Neon Stack: a clear, fun heist

## Why

A player said: "I can't see anything because of the buildings, I don't even know what the purpose is. Fix them all and make it actually fun." The block's lots stood 3 to 7 storeys tall around a two-tile street, so at a 55 degree camera the runner, the terminal and the light spent most of a run behind walls. The goal lived in one line of text. A light caught on first touch, with a dithered edge that did not match its reach, so a catch felt random. There was one map and one run, so nothing pulled the player back.

## What changes

- **See everything.** The block's lots are 1 storey at the front, 2 at the back, and the tower 4. The camera starts at 62 degrees (35 to 87) and frames the whole block. A wall in front of the runner, the goal, a shard or a light is cut to one storey with a lid. The runner stands in a cyan ring.
- **Know the goal.** The title card says it in one line, with a legend: you, terminal, exit, shards, searchlight. The HUD shows the job, the clock against par and three steps. A dotted guide path runs from the runner to the next goal, in the goal's colour (amber for the terminal, green for the exit). Short messages mark each event.
- **Fair lights.** A light's solid ring is exactly its reach, with a sparse near-miss halo outside. Its track is dotted on the ground. Standing in it fills a meter over 0.4 s (an "!" over the runner turns red, a tick climbs); out of it the meter drains in 0.8 s. A catch sends the runner to a checkpoint: the start, or the terminal once it is hacked.
- **Make it fun.** Five short jobs, each adding one idea (one swinging light; two out of step plus an alarm light; a patrol loop; a light down the whole street; everything at once). Each has three stars: escape, all three shards, under par. Escaping a job opens the next; stars are saved. A dash (Shift, Space, pad B, or the touch button) gives a 0.18 s burst with a 0.9 s cooldown, during which a light fills half as fast.
- The corridor machine moves to the south curb, so both alleys are open end to end. The terminal is a street-level kiosk that each job places.
- The rules move to `heist.mjs` with no DOM, so `qa/neon/heist.test.mjs` plays every job with a bot in node.

## Out of scope

New art in the atlas, music, and online leaderboards.

# Neon Stack: a heist run

## Why

Neon Stack was a block to walk around with no goal, very dark, and silent. The atlas already had the heist frames (terminal off and on, exit locked and open, the hack and spotted poses) and `world.goals` named a terminal and an exit, but nothing used them. The studio rules in `.cursor/skills/make-games-with-ai/SKILL.md` ask for a game that is bright enough at night, effects with a wind-up, a freeze and a recovery, a title card, sound, controller support, and a self-test that plays whole runs.

## What changes

- One run is a heist: grab up to three data shards, hack the terminal, and reach the exit against the clock. Each shard takes 2 s off the final time. Gold needs all three shards and a final under 7.5 s, silver a final under 11 s, bronze any finish. The best run is kept on the device.
- A searchlight sweeps the street. After the hack the alarm sounds, the street light runs 1.4 times faster, and a gate light crosses the alley to the exit every 3.6 s. A catch freezes the world for a beat, flashes the screen, and sends the runner back to the start; the terminal stays hacked.
- An amber ring and beam mark the goal. A line of text gives the shards, the clock and the goal. A title card names the game, the gold rule and how to drop in.
- Night becomes a colour shift: dark materials lift toward indigo while neon, the runner and lit windows keep their colours. The filler ring's roofs sit darker than the block's, with rooftop clutter in silhouette.
- Sound, made with Web Audio: rain, steps, hack ticks, the hack chime, the siren, a catch, shards, near misses and the finish. A button and M mute it.
- A gamepad walks with the left stick, turns with LB and RB, and drops in or runs again with A or Start.
- An autopilot (`?autopilot=1`, `__test.heistAuto`) plays whole runs; `qa/neon/heist.e2e.mjs` uses it to check that runs finish with a medal on several seeds.

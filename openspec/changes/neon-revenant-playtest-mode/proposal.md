# Neon Revenant: play-test mode

## Why
The game is played on the arcade, and play-test runs there should be reviewable.

## What changes
- With `?playtest` in the address, the game page shows a small recorder: a mark button, a note field and, where the browser can, a talk button.
- It sends run events, move counts, key press counts, weapons carried, notes and recognised speech to the arcade's analytics as `neon_playtest` events. No pictures and no audio.
- Without `?playtest` no recorder shows and nothing extra is sent.
- On desktop the GAMES button moves to the bottom edge during a run, because it covered story lines at the top.

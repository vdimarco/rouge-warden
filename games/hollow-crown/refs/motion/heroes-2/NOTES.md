# Motion references: Veilwood heroes (heroes-2)

State 2026-12-06: blocked. fal returns 403 "Exhausted balance", so no base edit and no video was made.
No contact sheets or webm files exist yet. The pipeline is ready and tested on a synthetic clip.

## Ready
- `base/mirrow.webp`, `base/gorrum.webp`, `base/wren.webp`: first frames cut from the sheets with `tools/motion/base.py`
  (flat slate background `#1e2132`, light pools removed, 768x768).
  Mirrow: three-quarter view from the locked `mirrow-turnaround`. Gorrum: side view on all fours from the locked `gorrum-turnaround`.
  Wren: front view from the unlocked `heroes-2/wren-turnaround` (feet show and the staff has a gem; BIBLE wants a bell robe to the floor).
  Use these only if nano-banana/edit cannot make clean bases.
- `tools/motion/heroes-2.json`: base prompts and 15 video prompts (idle, run, attack, cast, hit-death for each hero).
- `tools/motion/run.mjs`: runs everything and skips steps that are done.
- `tools/motion/process.py`: 12 fps frames, cycle pick, numbered sheet (webp), 360 px webm under 600 KB.

## How to run once fal works
1. `node games/hollow-crown/tools/motion/run.mjs games/hollow-crown/tools/motion/heroes-2.json`
   makes 2 base candidates per hero in `refs/_raw/motion/heroes-2/`. Look at them. Copy the best to
   `refs/_raw/motion/heroes-2/<unit>-base.png`. (Or pass `--fallback-base` to use `base/*.webp`.)
2. Run the same command again: 15 Kling clips (5 s each), then sheets and webm in this folder.
   The cycle range of each clip goes to `cycles.json`.
3. Look at every sheet. If the picked range is wrong, add `"range": "a-b"` to that action in the jobs file
   and run with `--no-gen` to rebuild the sheet.

## Cycle pick
- loop (idle, run): period by autocorrelation of 64x64 grey frames over lags 6 to 36; the shortest lag within 15%
  of the best wins (stops double cycles); the start is the frame that matches frame start+period best. Synthetic
  test: a 10-frame bob was found as frames 11-20.
- once (attack, cast, hit-death): from one frame before the first motion to two frames after the last motion
  (threshold 12% of the peak frame change).

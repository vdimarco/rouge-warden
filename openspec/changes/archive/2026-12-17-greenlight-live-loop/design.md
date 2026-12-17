## Context

The old loop wrote taps into the start of the current beat. Playing just ahead of the downbeat moved notes nearly half a second early on replay.

## Decisions

Use Web Audio time for playback and a small scheduling lead. Keep the 120 BPM, four-bar score shared with the editor. Display all four tracks with the chords and upcoming step. Accept slightly late attacks and align early ones to the upcoming beat. Use pointer capture for held notes and independent fingers. Keep the music in the foreground by reducing traffic sounds. Traffic lights give immediate manual control. Keep the original 90 second run and request targets.

Reuse the existing arcade capture script on each affected page after the quiet script. Do not reset scores or alter the analytics schema.

## Risks and verification

Check late and early taps, wrap, pause, editor, quiet mode, simultaneous presses, direct traffic changes, Rush and Easy. Check that the display misses all traffic targets and buttons fit on portrait and landscape phones. Meter a capture from the game's master output.

The last bar previews the next request. A take uses only the master output, pauses during editing, and is discarded on leaving the results. Browsers without MediaRecorder still have the loop editor and remix. The analytics repair covers Rootfall, Hairline, Neon Stack, Stacko, Misdeal and Flipside Duel.

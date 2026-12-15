## Timing
Keep the established scroll clock, shaders and Canvas drawing. Use the existing smoothstep curve for opacity, scenery and vehicle changes. Ramp cruising speed up and down smoothly at either end. Leave direct touch input, short return trips and instant navigation available. No new rendering technique is needed.

## Checks
Measure the animated journey and both fades at fixed frame times in desktop and phone layouts. Check touch dragging, the Canvas fallback, reversing, search, reduced motion and game links.

## Results
At 60 Hz the browser reached a settled cover at 2.40 seconds, up from 1.92 seconds. The entry fade went from five to thirteen frames, and the exit fade from four to eleven or twelve. The difference between the 2.50 second timeline and the observed landing is the existing snap tolerance at the end of the deceleration. Desktop WebGL, emulated phone WebGL and emulated phone Canvas passed navigation, reversal, search and reduced motion checks. All 55 covers and links passed across six sizes. Physical phones were unavailable.

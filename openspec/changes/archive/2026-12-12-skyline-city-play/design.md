## Design
Use the mission simulation, target picker, collision and climbing as the source of truth. Add one-thumb steering and upward release to a dedicated swing pad, preserving the left stick, target taps and free look. Use the real tether angle for a gold launch window. Share the new hero and make its dive follow world yaw, with rotation separate from the landing timer. Keep automatic travel available as a ride.

Use the Skyline atmospheric treatment on the original geometry with height and sun-dependent extinction inspired by [GPU Gems 2 chapter 16](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-16-accurate-atmospheric-scattering) and [The Book of Shaders chapter 13](https://thebookofshaders.com/13/). Keep the existing depth and contour pass for the mission camera, replacing strong edge streaks in travel with the Skyline radial sampling. Prior art for the camera and skinned posing is recorded in the earlier skyline-motion and skyline-rush changes.

## How the controls fit together

The Swing pad casts on contact. It chooses a high point and reels in on takeoff to avoid scraping the launch roof. A short tap uses the automatic release. A hold follows the real tether and keeps the player in charge of release timing. On the pad, horizontal drags rotate the flight direction. The left stick takes steering priority whenever it is active. Outside the pad, a right-side tap targets the city and a drag turns the camera. Motion aiming starts from the Motion button.

Both modes use the same arc display. Its gold band maps to the mission tether's rising release window. Releasing inside the band adds lift and forward speed. Upward swipes flip, side drags corkscrew, and neutral releases extend the body. A new cast eases the rider out of an unfinished turn. The timing record is stored independently of mission progress.

## Verification

- In Chromium mobile emulation, the opening mission launches from the starting roof. A scripted touch sequence in `qa/vr/city-flight.e2e.mjs` exercises the timing window, boost and flip, then changes heading at speed and releases into a corkscrew. The captured portrait run also includes a wall grab and another launch.
- The gameplay checks cover the phone stick and hold, original tap chaining, mouse and keyboard chase camera, camera collisions, mission markers, targeting, physics, web line and the assisted route. The viewport checks include 390 by 844 and 844 by 390.
- The installable web app caches its new assets. The portable build loads the skinned character, mission, map and both game modes with networking disabled.
- These checks used browser emulation. Physical phone sensors, speaker output and headset performance were outside the available hardware.

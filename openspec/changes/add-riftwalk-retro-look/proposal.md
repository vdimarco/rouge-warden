# Riftwalk: PS1 and N64 looks

## Why
The user asked to turn the Home house splat into a PS1- or N64-style environment. They chose a render filter over a
low-poly rebuild, and both consoles as a toggle.

## What changes
- A Look control in Riftwalk's top bar, and the L key, go round three looks: Normal, PS1 and N64. `?look=` picks one for
  the visit. A choice is kept for the next visit.
- Until the visitor chooses, every place opens in PS1: the alley and every world. (First only Home did; the user then
  asked for the other worlds too.)
- The looks apply to the whole page: the splat world, the portals and the motes.
- The narrowest phones (under 360 px) give the top bar's five controls less padding, so all fit.

## Scope
No change to the worlds' files. No low-poly mesh. The looks are a picture filter; they do not wobble geometry or add
distance fog, because a splat world has no polygons and Spark gives no depth to fog with.

# Design

## Sources adapted
- PS1: the GPU's ordered dither, a fixed 4x4 table of offsets from -4 to +3 added to the 8-bit colour before it is cut
  to 15 bits (5 bits a channel), and no texture filtering when the picture is scaled up. From psx-spx, "GPU Dithering",
  and the community shader notes that cite it (for example ompuco's PSX dither gist and the bitmapped PS1 preset).
- N64: 16-bit colour with dither in the RDP, then the video interface (VI): its dither filter removes the dither again,
  and its resample and anti-aliasing soften the picture sideways. From the n64brew wiki, "Video Interface", and the
  libretro ParaLLEl-RDP notes and the Godot "N64 RDP Dither + VI Post-Process" shader, which split it the same way:
  5:5:5 quantisation, dither, anti-dither, horizontal blur.

## How it draws (retro.js, looks.js)
1. The scene draws into a small picture: 240 pixels on the short side, the view's shape (320x240 for a 4:3 view).
2. Pass 1 at the small size: the dither and the 15-bit cut. PS1 uses the psx-spx table. N64 uses a 4x4 Bayer table
   (0 to 7) and then the dither filter: each pixel takes the mean of its 3x3 neighbours that are within two 5-bit
   steps of it, so the dither goes and edges stay.
3. Pass 2 at the screen's size: PS1 takes the nearest small pixel (sharp blocks). N64 scales up smoothly and adds a
   3-tap sideways blur.

## Colour
On the screen, Spark and three's materials write display (sRGB) colour, and Spark blends splats in it. Into an ordinary
render target they write linear light, which blends lighter (measured: mean brightness 44 against 39). Both decide by
one flag: a target marked `isXRRenderTarget` with an sRGB texture gets display colour. The small picture is marked so,
with plain `RGBA8` storage so the GPU does not encode a second time. The retro picture then matches the normal one
(mean 36 against 39; the 15-bit cut rounds down half a step on average).

## How to check
- `node qa/lab/riftwalk.test.mjs`: the small picture's size, the psx-spx table, and that a PS1 channel is one of 32
  levels near its source colour.
- `node qa/lab/riftwalk.e2e.mjs`: the Look control, the L key, `?look=`, the kept choice; the PS1 canvas has every
  channel on the 5-bit grid and no colour change inside a block; the N64 canvas is off the grid and smooth inside the
  blocks; Home opens in PS1 (with `RIFTWALK_PASSWORD`).
- Captures of the alley and the house in the three looks (software WebGL).

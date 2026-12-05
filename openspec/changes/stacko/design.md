# Design

- **Scoring.** 10 chips a cleared cell, a mult for the size of the clear (1, 3, 6, 10, 15), plus 1 mult per step of a streak. Abilities then fire in the order they were bought. Each has five levels; buying one you hold levels it up.
- **Powers.** Five abilities the player fires with keys 1 and 2, or two buttons on a phone. Level sets uses per round.
- **Balance.** The targets were set with the bot in the page (`SW.sim`), 250 runs a play style: a focused build wins about 4 runs in 10, an unfocused one about 1 in 8. The bot never mis-drops and uses two of the five powers, so these are a starting point.
- **Effects.** pixelfx was adapted, not rebuilt: twelve of its effects are cast onto a fat-pixel layer over the well. The ground is a dithered plasma drawn in the page with a fal picture screened over it.
- **Sound.** One Web Audio context, made on the first tap. `/arcade/quiet.js` loads first, so a hidden page goes silent.
- **Motion.** The Effects button switches to a calm mode, and the game starts calm when reduced motion is set.
- **Corridor light slots.** Fifty cabinets take 200 of the hall shader's uniform vectors, 214 with the rest. WebGL2 guarantees 224, so the hall has room for five more cabinets before those arrays need a uniform block.

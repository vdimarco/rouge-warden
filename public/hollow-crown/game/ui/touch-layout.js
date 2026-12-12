// Touch layouts for the three sizes (ARCHITECTURE 7.2), package G5.
//   touchLayoutFor(L) -> the css px layout for engine/input createTouchControls (attack, abilities,
//   items, buttons, minimap, cancel, stickZone, aimRadius, stickRadius), placed together with the
//   HUD in hud-layout.js so no control covers a HUD element.
//   drawTouchControls(ui, L, tl, m, touchControls) draws them with icons, cooldowns and rank pips
//   (use it in place of the plain stand-in look of engine/input touch.js draw()).
// Every control is at least 44 css px on its shorter side (attack 72, abilities 56, items and
// buttons 44, cancel 96 x 48).
export { touchLayoutFor, hudLayout, toUiRect, toCssRect } from './hud-layout.js';
export { drawTouchControls } from './hud.js';

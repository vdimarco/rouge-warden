// The one door into game/ui for main.js (package G5). R1 interfaces (ARCHITECTURE 8.1) first, then
// the helpers GI needs to wire the screens and the HUD.
export { drawHud } from './hud.js';
export { drawMinimap } from './minimap.js';
export { drawShop } from './shop.js';
export { drawScoreboard } from './scoreboard.js';
export { createBanners } from './banners.js';
export { createFeed } from './feed.js';
export { SCREENS } from './screens/index.js';
export { touchLayoutFor } from './touch-layout.js';
// Helpers: icon atlas set-up (call once after createUI), the screen runner, settings, the HUD layout.
export { setupUi } from './widgets.js';
export { createFlow } from './screens/flow.js';
export { createSettings, SETTINGS_DEFAULTS, SETTINGS_STORAGE } from './settings.js';
export { hudLayout, toUiRect, toCssRect } from './hud-layout.js';
export { drawTouchControls, factionOf } from './hud.js';
export { fakeMatch } from './fake-match.js';

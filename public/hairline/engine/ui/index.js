// UI entry: the HUD, the screens, touch controls, gamepad and bindings, the codex and the save.
// See API.md, "Round 5: UI and input".
export { createUI, MODES } from './screens.js';
export { createHud, hudLayout, hudStateFrom, sizeLabel, TIER_INFO, TIER_OF_VIEW, FLASH, FLASH_THIN, GAIN_HOT, BANNER_TICKS } from './hud.js';
export { createPen, C as UI_COLORS, UI_Z } from './draw.js';
export { textWidth, intWidth, caps, wrapText, glyphOf, hasGlyph, GLYPH_H } from './font.js';
export { CODEX, entryStatus, isUnverified, mergeCodex, checkCodex, layoutEntry, TAG_NAME } from './codex.js';
export {
  BIND_ACTIONS, ACTION_LABEL, DEFAULT_PAD, SLOTS, FIXED_KEY, defaultBindings, cleanBindings, rebindKey, rebindPad, keymapOf, keyLabel, padLabel,
  bindLabel, withKey, INPUT_DEVICES,
  createGamepad, createInputFeed, readInput,
} from './input.js';
export { createTouchControls, touchLayout, isTouchDevice, MIN_TARGET, TOUCH_BUTTONS, TOUCH_EXTRA } from './touch.js';
export {
  createSave, cleanSave, cleanSettings, emptySave, defaultSettings, recordRun, SAVE_VERSION, SAVE_KEY, OLD_SAVE_KEY,
  QUALITY_CHOICES, TOUCH_CHOICES, HUD_SCALE_CHOICES,
} from './save.js';

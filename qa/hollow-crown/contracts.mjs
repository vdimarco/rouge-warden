// The R1 game-module contract (ARCHITECTURE 8 and "R1 interfaces"), package GI.
// Each entry: file under public/hollow-crown/game/ -> exports it must have, with their type.
// 'f' function, 'o' object (or array), 's' string list. Owners may add exports; these must stay.
export const CONTRACT = {
  'content/index.js': { simContent: 'f', HERO_IDS: 's', HEROES: 'o', ABILITIES: 'o', STATUSES: 'o', abilityInfo: 'f', ITEM_IDS: 's', ITEMS: 'o',
    BUILDS: 'o', START_ITEMS: 'o', UNIT_IDS: 's', UNITS: 'o', STRUCTURE_IDS: 's', STRUCTURES: 'o', ECONOMY: 'o', DISPLAY_HEIGHT: 'o',
    displayHeight: 'f', PLACE_IDS: 's', PLACES: 'o', MOODS: 'o', WEATHER: 'o', LIFE: 'o', pickWeather: 'f', PALETTES: 'o' },
  'content/heroes.js': { HERO_IDS: 's', HEROES: 'o' },
  'content/abilities.js': { ABILITIES: 'o', STATUSES: 'o', abilityInfo: 'f' },
  'content/items.js': { ITEM_IDS: 's', ITEMS: 'o', BUILDS: 'o', START_ITEMS: 'o' },
  'content/units.js': { UNIT_IDS: 's', UNITS: 'o' },
  'content/structures.js': { STRUCTURE_IDS: 's', STRUCTURES: 'o' },
  'content/economy.js': { ECONOMY: 'o' },
  'content/scale.js': { DISPLAY_HEIGHT: 'o', displayHeight: 'f' },
  'content/places.js': { PLACE_IDS: 's', PLACES: 'o' },
  'content/moods.js': { MOODS: 'o' },
  'content/weather.js': { WEATHER: 'o', LIFE: 'o', pickWeather: 'f' },
  'content/palettes.js': { PALETTES: 'o' },
  'content/models/heroes/index.js': { IDS: 's', RECIPES: 'o' },
  'content/models/units/index.js': { IDS: 's', RECIPES: 'o' },
  'content/models/structures/index.js': { IDS: 's', RECIPES: 'o' },
  'content/models/props/index.js': { IDS: 's', RECIPES: 'o' },
  'rules/index.js': { createRules: 'f' },
  'rules/hooks.js': { HOOK_NAMES: 's', installHooks: 'f' },
  'bots/index.js': { DIFFICULTIES: 's', createBots: 'f' },
  'ui/index.js': { drawHud: 'f', drawMinimap: 'f', drawShop: 'f', drawScoreboard: 'f', createBanners: 'f', createFeed: 'f', SCREENS: 'o', touchLayoutFor: 'f' },
  'ui/hud.js': { drawHud: 'f' },
  'ui/minimap.js': { drawMinimap: 'f' },
  'ui/shop.js': { drawShop: 'f' },
  'ui/scoreboard.js': { drawScoreboard: 'f' },
  'ui/banners.js': { createBanners: 'f' },
  'ui/feed.js': { createFeed: 'f' },
  'ui/touch-layout.js': { touchLayoutFor: 'f' },
  'ui/screens/index.js': { SCREENS: 'o' },
  ...Object.fromEntries(['title', 'side', 'pick', 'loading', 'pause', 'settings', 'howto', 'result'].map((s) => [`ui/screens/${s}.js`, { screen: 'o' }])),
  'fx/index.js': { FX: 'o', createFx: 'f', createWeather: 'f', createLife: 'f' },
  'fx/abilities/index.js': { ABILITY_FX: 'o' },
  'fx/common.js': { COMMON_FX: 'o' },
  'fx/deaths.js': { DEATH_FX: 'o' },
  'fx/weather.js': { createWeather: 'f' },
  'fx/life.js': { createLife: 'f' },
  'audio/index.js': { createGameAudio: 'f', PATCHES: 'o', SONGS: 'o', BEDS: 'o' },
  'audio/sfx.js': { PATCHES: 'o' },
  'audio/songs.js': { SONGS: 'o' },
  'audio/beds.js': { BEDS: 'o' },
  'audio/events.js': { SIM_SOUNDS: 'o', ANIM_SOUNDS: 'o', soundFor: 'f' },
};
export const SCREEN_IDS = ['title', 'side', 'pick', 'loading', 'pause', 'settings', 'howto', 'result'];
export const MAP_FILE = 'content/map/ardenmere.json';

// Returns a list of problems for one module's namespace object.
export function checkExports(file, mod) {
  const out = [];
  for (const [name, type] of Object.entries(CONTRACT[file])) {
    const v = mod[name];
    if (v === undefined) { out.push(`${file}: missing export ${name}`); continue; }
    if (type === 'f' && typeof v !== 'function') out.push(`${file}: ${name} is not a function`);
    if (type === 'o' && (typeof v !== 'object' || v === null)) out.push(`${file}: ${name} is not an object`);
    if (type === 's' && !(Array.isArray(v) && v.every((x) => typeof x === 'string'))) out.push(`${file}: ${name} is not a list of strings`);
  }
  return out;
}

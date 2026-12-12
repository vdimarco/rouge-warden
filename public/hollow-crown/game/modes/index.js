// Ways to play beside the normal match (R6 P6E). One so far: Drawn Lots (modes/lots.js).
// installModes({ screens, menu }) adds each mode's menu screen to the screen list (ui/screens/list.js
// SCREENS) and a row to the title menu (ui/screens/title.js MENU), once. main.js calls it at boot.
// The title returns { go: <mode id> } for the row, so the flow opens the mode's screen.
// MODES[id] = { id, name, line, screen }. isMode(params) -> the mode id of start params, or null.
import { screen as lotsScreen } from './lots-screen.js';
import { MODE_ID, MODE_NAME, MODE_LINE } from './lots.js';

export const MODES = { [MODE_ID]: { id: MODE_ID, name: MODE_NAME, line: MODE_LINE, screen: lotsScreen } };

export function installModes({ screens, menu } = {}) {
  const added = [];
  for (const m of Object.values(MODES)) {
    if (screens && !screens[m.id]) { screens[m.id] = m.screen; added.push('screen:' + m.id); }
    if (menu && !menu.some((row) => row[0] === m.id)) { menu.push([m.id, m.name]); added.push('menu:' + m.id); }
  }
  return added;
}

export const isMode = (params) => (params && MODES[params.mode] ? params.mode : null);

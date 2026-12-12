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

// The flow hook for main.js (R6 P6E fix). The single-owner rule gives main.js to P6B this round, so the
// mode keeps its own logic here and main.js needs one call in its flow onAction, before the leave check:
//   if (modeAction(a, fl, { params: st.matchParams, leave: () => { endMatchView(); showMenuWorld(); }, after: afterFlow })) return true;
// After a match of a mode, Play again ({ start }) and Change hero ({ go: 'pick' }) on the result screen
// open the title, then the mode's screen with the same bot tier and size: a fresh draw, not the pick screen.
// Returns true when it took the action, else false (main.js goes on as before).
export function modeAction(a, fl, { params, leave, after } = {}) {
  const mode = isMode(params);
  if (!a || !fl || !mode || fl.screen !== 'result' || !(a.start || a.go === 'pick')) return false;
  const q = a.start || a.params || {};
  if (leave) leave();
  fl.go('title'); fl.go(mode, { difficulty: q.difficulty, size: q.size });
  if (after) after();
  return true;
}

// The match params with the mode kept (main.js: st.matchParams = withMode({ ... }, p)), so the result
// screen and the 'match' event can carry it.
export const withMode = (matchParams, startParams) => ({ ...matchParams, mode: isMode(startParams) });

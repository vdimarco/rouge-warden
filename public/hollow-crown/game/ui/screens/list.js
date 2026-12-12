// SCREENS[id] for the screen runner (R1 interfaces), package G5. A screen is
// { id, draw(ui, layout, s) -> action | null } with s = { app, params, t }.
// Its own module, so flow.js and index.js both import it without a cycle (CR-code R1 16).
import { screen as title } from './title.js';
import { screen as side } from './side.js';
import { screen as pick } from './pick.js';
import { screen as loading } from './loading.js';
import { screen as pause } from './pause.js';
import { screen as settings } from './settings.js';
import { screen as howto } from './howto.js';
import { screen as result } from './result.js';
export const SCREENS = { title, side, pick, loading, pause, settings, howto, result };
export const SCREEN_IDS = Object.keys(SCREENS);

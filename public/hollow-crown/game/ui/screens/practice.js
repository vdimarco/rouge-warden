// The guided practice match (R5 P5F, M-ONBOARD). A 3v3 match against the calm practice tier
// (bots/practice-tier.js) in which a guide walks a new player through eight steps in the middle lane:
// move, tower range, last hit, learn, cast, shop (a Mending Draught), use the draught (ITEMS, R7), recall. Each step says what to do with the live keys
// (or the touch controls) and moves on when the match shows it was done. Tips come up at the right
// moment (low health, a skill point ready, too close to an enemy tower, a death). The enemy tower's reach
// is a red ring and the next place to go a gold ring, drawn over the world.
//
// Tower range comes before the first tower (R4 carry-over): step 2 shows the enemy tower ring as soon as
// the hero reaches its own tower, and from then on a hero that walks near the ring without its creeps in
// front is told to back off before the tower can shoot.
//
// Contract with main.js (R5 P5D stub): startPractice(app, params) -> run { guide, update(dt), draw(ui, L),
// end() }. It starts its own match with app.startMatch. main.js calls run.update each rendered match
// frame, run.draw after the match HUD and run.end when the match view closes.
// params: { side, hero, seed } (all optional; the default hero is the first of the side, a sturdy one).
//
// createPracticeGuide(match, opts) is the guide without drawing; node checks drive it with a scripted
// player (qa/hollow-crown/practice.test.mjs). It reads only the match (rules, world, events).
import { text, fit } from '../widgets.js';
import { hudLayout } from '../hud-layout.js';
import { HEROES } from '../../content/heroes.js';
import { keyName } from '../text.js';
import { textButton, textButtonW, btnH, isTouch, wrap } from './common.js';
import { profile } from '../../meta/profile.js';
export { PRACTICE_KNOBS } from '../../bots/practice-tier.js';

const MASK_HERO = 4, MASK_CREEP = 8;
const MID = 1; // lane index of the Crownscar (middle) lane

// The steps. {k:action} in a line is the live key of that action (keyName); touch lines say what to tap.
export const PRACTICE_STEPS = Object.freeze([
  { id: 'move', title: 'Move', desk: ['Left click the ground to walk.', 'Go to the gold ring by your tower.'],
    touch: ['Tap the ground to walk.', 'Go to the gold ring by your tower.'] },
  { id: 'tower', title: 'Tower range', desk: ['Enemy towers shoot heroes in the red ring.', 'Stay out of it.', 'Go in only behind your own creeps.'],
    touch: ['Enemy towers shoot heroes in the red ring.', 'Stay out of it.', 'Go in only behind your own creeps.'] },
  { id: 'lasthit', title: 'Last hit', desk: ['Right click an enemy creep when its bar is low.', 'The last hit pays gold. Get 2.'],
    touch: ['Tap an enemy creep when its bar is low.', 'The last hit pays gold. Get 2.'] },
  { id: 'learn', title: 'Learn a skill', desk: ['Press {learn}, then {Q}.', 'Or click the + on a skill.'],
    touch: ['Tap the + on a skill.'] },
  { id: 'cast', title: 'Cast', desk: ['Press {Q}, then click where it goes:', 'a foe, or a friend for a helping spell.'], touch: ['Tap the skill to aim it at a foe.', 'Drag it to aim by hand.'] },
  { id: 'shop', title: 'Shop', desk: ['Press {shop} and buy a Mending Draught.', 'By your tower, press WAYSTONE first.'],
    touch: ['Tap the shop, buy a Mending Draught.', 'By your tower, tap WAYSTONE first.'] },
  // ITEMS (R7): using an item. {draught} is the key of the draught's slot (1 to 6).
  { id: 'item', title: 'Use an item', desk: ['Items sit in slots 1 to 6.', 'Gold corner: press its key to use it.', 'Press {draught} to drink the draught.'],
    touch: ['Items sit in the row of slots.', 'Gold corner: tap it to use it.', 'Tap the draught to drink it.'] },
  // The fountain (playtest "make the fountain of health more obvious"): said once, here, where the hero lands.
  { id: 'recall', title: 'Recall', desk: ['Press {recall} to go home.', 'Stand still while it glows.', 'Your fountain\'s glowing pool heals you.'],
    touch: ['Tap RECALL to go home.', 'Stand still while it glows.', 'Your fountain\'s glowing pool heals you.'] },
]);
export const PRACTICE_STEP_IDS = Object.freeze(PRACTICE_STEPS.map((s) => s.id));
export const LAST_HITS_NEEDED = 2;
const TOWER_READ = 5; // seconds the tower step stays up (with the hero out of the ring)
const NEAR_RING = 3; // tiles outside the tower ring where the warning starts
const TIP_TIME = 5;

// Tips: each shows at most every TIP_GAP s, for TIP_TIME s.
export const PRACTICE_TIPS = Object.freeze({
  tower: ['Back off! The tower is aiming at you.', 'Let your creeps walk in first.'],
  towerNear: ['The red ring is tower range.', 'Wait for your creeps.'],
  lowhp: ['Low health. Step back,', 'or press {recall} to go home.'],
  lowhpTouch: ['Low health. Step back,', 'or tap RECALL to go home.'],
  point: ['A skill point is ready.', 'Press {learn}, then a skill key.'],
  pointTouch: ['A skill point is ready.', 'Tap the + on a skill.'],
  dead: ['You fell. You come back at home.', 'Walk back to the lane.'],
});
const TIP_GAP = { tower: 0, towerNear: 6, lowhp: 20, lowhpTouch: 20, point: 25, pointTouch: 25, dead: 0 };

const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// The guide. match: view/match.js createMatch (or anything with ctx, rules, player). opts: { touch }.
// -> { step (index), stepId, done, doneAt, stepAt: [seconds each step ended], warn ('' | 'near' | 'in'),
//      tip: { id, left } | null, spot: [x, z] | null, enemyTower: { x, z, r } | null,
//      own: { x, z }, towerHits: tower shots on the hero, towerDeaths, towerDeathAt, deaths, lastHits,
//      update(dt), ack(), dispose() }
export function createPracticeGuide(m, opts = {}) {
  const { ctx, rules } = m;
  const w = ctx.world, f = w.f;
  const me = m.player.id, team = m.player.team;
  const towers = rules.structures.filter((s) => s.type === 'watch' && s.lane === MID);
  const own = towers.find((s) => s.team === team) || rules.structures.find((s) => s.team === team && s.type === 'watch');
  const foe = towers.find((s) => s.team !== team) || rules.structures.find((s) => s.team !== team && s.type === 'watch');
  // The move spot: the first open ground 4.5 tiles or more in front of the own middle tower, toward the
  // enemy one (a spot by the tower's foot is inside its footprint and cannot be reached).
  const ux = foe.x - own.x, uz = foe.z - own.z, ul = Math.hypot(ux, uz) || 1;
  const spot = [own.x + (ux / ul) * 4.5, own.z + (uz / ul) * 4.5];
  const grid = m.grid;
  if (grid && grid.walkable) {
    for (let d = 4.5; d < 12; d += 0.5) {
      const x = own.x + (ux / ul) * d, z = own.z + (uz / ul) * d, c = grid.toCell(x, z);
      if (grid.walkable(c[0], c[1], 0.6)) { spot[0] = x; spot[1] = z; break; }
    }
  }
  // Enemy buildings that shoot, with their reach (the sim's hold aggro: range + radius + 1).
  const shooters = rules.structures.filter((s) => s.team !== team && f.range[s.idx] > 0);
  const reach = (s) => f.range[s.idx] + f.radius[s.idx] + 1;
  const info = {};
  const g = {
    step: 0, lh0: 0, done: false, doneAt: -1, stepAt: [], stepT: 0, warn: '', warnTower: null, tip: null,
    spot, own: { x: own.x, z: own.z }, enemyTower: { x: foe.x, z: foe.z, r: reach(foe) },
    towerHits: 0, towerDeaths: 0, towerDeathAt: -1, deaths: 0, lastHits: 0, firstTowerHitAt: -1,
    touch: !!opts.touch,
    get stepId() { return g.done ? 'done' : PRACTICE_STEP_IDS[g.step]; },
    get time() { return rules.time(); },
    ack() { if (!g.done && g.stepId === 'tower') g.acked = true; },
  };
  let lh0 = 0, cast = false, bought = false, drank = false, recalled = false, lastTowerHit = -99;
  const tipAt = {};
  const isShooter = new Set(shooters.map((s) => s.id));
  const offs = [
    ctx.events.on('castStart', (e) => { if (e.unit === me) cast = true; }),
    ctx.events.on('itemBought', (e) => { if (e.unit === me && e.item === 'mending-draught') bought = true; }),
    ctx.events.on('cast', (e) => { if (e.unit === me && e.ability === 'mending-draught.use') drank = true; }),
    ctx.events.on('recalled', (e) => { if (e.unit === me) recalled = true; }),
    ctx.events.on('damaged', (e) => { if (e.target === me && isShooter.has(e.source)) { g.towerHits++; lastTowerHit = rules.time(); if (g.firstTowerHitAt < 0) g.firstTowerHitAt = rules.time(); } }),
    ctx.events.on('heroKilled', (e) => {
      if (e.unit !== me) return;
      g.deaths++;
      if (isShooter.has(e.killer)) { g.towerDeaths++; if (g.towerDeathAt < 0) g.towerDeathAt = rules.time(); }
      tip('dead', true);
    }),
  ];
  function tip(id, force) {
    const t = rules.time();
    if (!force && tipAt[id] !== undefined && t - tipAt[id] < TIP_GAP[id] + TIP_TIME) return;
    if (!force && g.tip && g.tip.left > 0 && (g.tip.id === 'tower' || g.tip.id === 'dead')) return; // keep the urgent one up
    tipAt[id] = t;
    g.tip = { id, left: TIP_TIME };
  }
  // Allied creeps between the hero and a tower: inside its ring and nearer the tower than the hero.
  function creepsCover(s, hd) {
    let n = 0;
    w.each(MASK_CREEP, (i) => { if (f.team[i] === team && dist(f.x[i], f.z[i], s.x, s.z) < Math.min(reach(s), hd)) n++; });
    return n > 0;
  }
  function next() {
    g.stepAt.push(rules.time());
    g.step++; g.stepT = 0;
    if (g.step >= PRACTICE_STEPS.length) { g.done = true; g.doneAt = rules.time(); }
    const id = g.stepId;
    if (id === 'lasthit') g.lh0 = lh0 = info.lastHits | 0;
    if (id === 'cast') cast = false;
    if (id === 'shop') bought = false;
    if (id === 'item') drank = false;
    if (id === 'recall') recalled = false;
  }
  g.update = (dt) => {
    const i = me & 4095;
    if (!w.alive(me)) return g;
    rules.heroInfoInto ? rules.heroInfoInto(me, info) : Object.assign(info, rules.heroInfo(me));
    g.lastHits = info.lastHits | 0;
    g.draughtSlot = (info.items || []).findIndex((x) => x && x.id === 'mending-draught') + 1; // 0: none held
    g.stepT += dt;
    if (g.tip) { g.tip.left -= dt; if (g.tip.left <= 0) g.tip = null; }
    const alive = !f.dead[i];
    const x = f.x[i], z = f.z[i];
    // Tower warning, from the tower step on (and at once if the hero walks there before).
    g.warn = ''; g.warnTower = null;
    if (alive) {
      for (const s of shooters) {
        if (!s.alive || !w.alive(s.id)) continue;
        const d = dist(x, z, s.x, s.z), r = reach(s);
        if (d > r + NEAR_RING) continue;
        const hit = rules.time() - lastTowerHit < 2;
        if (d <= r && (hit || !creepsCover(s, d))) { g.warn = 'in'; g.warnTower = s; break; }
        if (d > r && !creepsCover(s, d + 1) && !g.warn) { g.warn = 'near'; g.warnTower = s; }
      }
      if (g.warn === 'in') tip('tower');
      else if (g.warn === 'near') tip('towerNear');
      if (f.hp[i] < f.hpMax[i] * 0.35 && !(info.recall > 0)) tip(g.touch ? 'lowhpTouch' : 'lowhp');
      if (g.step > 3 && info.points > 0 && !g.done) tip(g.touch ? 'pointTouch' : 'point');
    }
    if (g.done) return g;
    switch (g.stepId) {
      case 'move': if (alive && dist(x, z, spot[0], spot[1]) <= 2) next(); break;
      case 'tower': if ((g.stepT >= TOWER_READ || g.acked) && g.warn !== 'in') next(); break;
      case 'lasthit': if ((info.lastHits | 0) - lh0 >= LAST_HITS_NEEDED) next(); break;
      case 'learn': if (info.level - info.points >= 1) next(); break;
      case 'cast': if (cast) next(); break;
      case 'shop': if (bought) next(); break;
      case 'item': if (drank) next(); break;
      case 'recall': if (recalled) next(); break;
    }
    return g;
  };
  g.dispose = () => { for (const off of offs) off(); offs.length = 0; };
  return g;
}

// ---------- the page part ----------

// The default practice hero: the first of the side (Brannoc for Emberhold, a sturdy melee hero).
const defaultHero = (side) => Object.keys(HEROES).find((id) => HEROES[id].faction === side) || Object.keys(HEROES)[0];

// A line with {action} filled in from the live key map.
function keysIn(line, keymap, guide) {
  if (guide && line.includes('{draught}')) line = line.replace('{draught}', '{item' + (guide.draughtSlot || 1) + '}');
  return line.replace(/\{(\w+)\}/g, (_, a) => keyName(((keymap && keymap[a]) || [])[0]) || a.toUpperCase());
}

// World point -> UI px (the same math as test.js toCss, then L.toUi). null when off the canvas.
function worldToUi(app, L, x, z, out) {
  const r = app.renderer, sz = r && r.size, cam = app.camera && app.camera.pixel;
  if (!sz || !cam || !cam.worldToScreen) return null;
  const y = app.map && app.map.heightAt ? app.map.heightAt(x, z) : 0;
  const s = cam.worldToScreen(x, y, z), mg = (sz.low[0] - sz.view[0]) / 2;
  const k = sz.device[0] / Math.max(1, sz.css[0]);
  const dx = (s[0] + mg - 1) * sz.scale, dy = (s[1] + mg - 1 - sz.view[1]) * sz.scale + sz.device[1];
  const u = L.toUi(dx / k, dy / k);
  out[0] = u[0]; out[1] = u[1];
  return out;
}
// A ring on the ground as UI dashes (2 x 2 UI px; every other one ink so it reads on any ground).
const P = [0, 0];
function groundRing(ui, app, L, x, z, r, color, phase = 0) {
  const n = Math.max(24, Math.round(r * 7));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + phase;
    if (!worldToUi(app, L, x + Math.cos(a) * r, z + Math.sin(a) * r, P)) return;
    const px = Math.round(P[0]), py = Math.round(P[1]);
    if (px < 0 || py < 0 || px > L.uiW || py > L.uiH) continue;
    ui.rect(px - 1, py - 1, 3, 3, '#0b0e24');
    if (k % 2 === 0) ui.rect(px, py, 2, 2, color);
  }
}

// An arrow at the screen edge toward a world point that is off screen, with a word beside it.
// -> true when the point is off screen (the arrow was drawn)
function edgePointer(ui, app, L, x, z, color, word, id) {
  if (!worldToUi(app, L, x, z, P)) return false;
  const S = L.safe, m = 18;
  const x0 = S.x + m, y0 = S.y + m + 30, x1 = S.x + S.w - m, y1 = S.y + S.h - m - 30;
  if (P[0] >= x0 && P[0] <= x1 && P[1] >= y0 && P[1] <= y1) return false;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let dx = P[0] - cx, dy = P[1] - cy;
  const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
  const t = Math.min(Math.abs(dx) > 1e-6 ? (dx > 0 ? x1 - cx : x0 - cx) / dx : 1e9, Math.abs(dy) > 1e-6 ? (dy > 0 ? y1 - cy : y0 - cy) / dy : 1e9);
  const ax = cx + dx * t, ay = cy + dy * t;
  // the head: rows across the direction, wider toward the back, ink under the colour
  // (2 x 2 UI px cells, so it reads at a glance)
  const cells = [];
  for (let k = 0; k < 6; k++) { const half = Math.floor(k * 0.8); for (let j = -half; j <= half; j++) cells.push([Math.round(ax - dx * k * 2 - dy * j * 2), Math.round(ay - dy * k * 2 + dx * j * 2)]); }
  for (const c of cells) ui.rect(c[0] - 2, c[1] - 2, 4, 4, '#0b0e24');
  for (const c of cells) ui.rect(c[0] - 1, c[1] - 1, 2, 2, color);
  const lx = Math.round(ax - dx * 18), ly = Math.round(ay - dy * 18) - 3;
  text(ui, word, Math.max(S.x + 2, Math.min(S.x + S.w - 2, lx)), ly, { align: dx > 0.3 ? 'right' : dx < -0.3 ? 'left' : 'center', outline: true, color, id });
  return true;
}

export function startPractice(app, params = {}) {
  const side = params.side === 'veilwood' ? 'veilwood' : 'emberhold';
  const hero = HEROES[params.hero] ? params.hero : defaultHero(side);
  const m = app.startMatch({ side, hero, seed: params.seed, difficulty: 'practice', allies: 'practice', size: 3, lock: false });
  const touch = !!(app.st && app.st.touch);
  const guide = createPracticeGuide(m, { touch });
  let t = 0, hidden = false;
  if (app.events && app.events.push) app.events.push({ tick: app.st ? app.st.tick : 0, type: 'practice', hero, side });
  let lastStep = -1;
  const run = {
    guide, match: m, practice: true,
    update(dt) {
      if (app.match !== m) return;
      t += dt;
      guide.update(dt);
      if (guide.step !== lastStep) {
        lastStep = guide.step;
        if (guide.done) try { profile().setPracticeDone(); } catch { /* storage blocked */ }
        if (app.events && app.events.push) app.events.push({ tick: app.st ? app.st.tick : 0, type: 'practiceStep', step: guide.stepId, time: guide.time });
      }
    },
    draw(ui, L) {
      if (app.match !== m) return;
      const tch = isTouch(L) || touch;
      guide.touch = tch;
      const keymap = app.actions && app.actions.keymap;
      // world rings: the move spot (gold) and, from the tower step on or when near, the enemy tower reach (red)
      const T = guide.enemyTower, sid = guide.stepId;
      if (sid === 'move') { groundRing(ui, app, L, guide.spot[0], guide.spot[1], 1.6, '#ffd27a', t * 0.8); edgePointer(ui, app, L, guide.spot[0], guide.spot[1], '#ffd27a', 'Go', 'practice:arrow:spot'); }
      if (sid !== 'move' || guide.warn) groundRing(ui, app, L, T.x, T.z, T.r, '#ff4b4b');
      if (sid === 'tower') edgePointer(ui, app, L, T.x, T.z, '#ff4b4b', 'Enemy tower', 'practice:arrow:tower');
      if (guide.warnTower && guide.warnTower.x !== T.x) groundRing(ui, app, L, guide.warnTower.x, guide.warnTower.z, T.r, '#ff4b4b');
      if (hidden && !guide.done) { drawTip(ui, L, keymap, tch); return; }
      drawPanel(ui, L, keymap, tch);
      drawTip(ui, L, keymap, tch);
    },
    end() { guide.dispose(); },
  };
  // The step panel: top middle, under the top bar.
  let panelBottom = 0;
  function drawPanel(ui, L, keymap, tch) {
    panelBottom = 0;
    const S = L.safe;
    // desktop: on the left under the ally heads (the first-match hint and the clock sit in the middle);
    // phones: across the top under the top bar
    // R6 P6F (problem 7): the panel sits where the first-match hint would (the two never show
    // together), clear of the score, the heads and the toast row. Desktop: centred under the banner
    // row (the unit card has the left side under the ally heads). Phones: the top of the clear world.
    const desk = !tch;
    const H = hudLayout(L, { touch: tch, allies: 2, enemies: 3 });
    const pw = Math.min(S.w - 8, desk ? 168 : 176);
    let px, py;
    if (desk || !H.clear) {
      const b = H.ui.banner;
      px = S.x + Math.floor((S.w - pw) / 2);
      py = b ? b.y + b.h + 4 : S.y + 62;
    } else {
      const c = H.clear;
      px = c.x + Math.max(0, Math.floor((c.w - pw) / 2));
      py = c.y + 2;
    }
    if (guide.done) {
      const bh = btnH(L);
      const lines = wrap(ui, 'Practice done. You know the basics: move, last hit, learn, cast, shop, items and recall.', pw - 12);
      const ph = 16 + lines.length * 9 + bh + 6;
      ui.panel(px, py, pw, ph, { id: 'practice:panel' });
      panelBottom = py + ph;
      text(ui, 'Well done', px + Math.floor(pw / 2), py + 5, { align: 'center', color: 'gold', id: 'practice:title' });
      lines.forEach((l, k) => text(ui, l, px + 6, py + 16 + k * 9, { id: 'practice:line:' + k }));
      const by = py + ph - bh - 3;
      const w1 = textButtonW(ui, L, 'Keep playing'), w2 = textButtonW(ui, L, 'Title');
      if (w1 + w2 + 4 <= pw - 6) {
        if (textButton(ui, L, 'practice:keep', px + 3, by, 'Keep playing')) hidden = true;
        if (textButton(ui, L, 'practice:title', px + pw - 3 - w2, by, 'Title') && app.flow) app.flow.apply({ quit: true });
      } else if (textButton(ui, L, 'practice:keep', px + 3, by, 'Keep playing', { w: pw - 6 })) hidden = true;
      if (hidden) guide.doneSeen = true;
      return;
    }
    const st = PRACTICE_STEPS[guide.step];
    const lines = [];
    for (const l of (tch ? st.touch : st.desk)) for (const x of wrap(ui, keysIn(l, keymap, guide), pw - 12)) lines.push(x);
    if (st.id === 'lasthit') lines.push(`Last hits ${Math.max(0, guide.lastHits - (guide.lh0 | 0))} of ${LAST_HITS_NEEDED}`);
    const ph = 16 + lines.length * 9 + 2;
    ui.panel(px, py, pw, ph, { id: 'practice:panel' });
    panelBottom = py + ph;
    text(ui, `${guide.step + 1}/${PRACTICE_STEPS.length} ${st.title}`, px + 6, py + 5, { color: 'gold', id: 'practice:title' });
    lines.forEach((l, k) => text(ui, fit(ui, l, pw - 12), px + 6, py + 16 + k * 9, { id: 'practice:line:' + k }));
  }
  // A tip in red (tower) or plain, just over the middle of the screen.
  function drawTip(ui, L, keymap, tch) {
    const tp = guide.tip;
    if (!tp) return;
    const lines = (PRACTICE_TIPS[tp.id] || []).map((l) => keysIn(l, keymap));
    const S = L.safe, cx = S.x + Math.floor(S.w / 2), y0 = Math.max(S.y + Math.floor(S.h * 0.38), panelBottom + 4);
    lines.forEach((l, k) => text(ui, fit(ui, l, S.w - 8), cx, y0 + k * 10, { align: 'center', outline: true, color: tp.id === 'tower' ? 'enemy' : tp.id === 'dead' ? 'dim' : 'gold', id: 'practice:tip:' + k }));
  }
  return run;
}

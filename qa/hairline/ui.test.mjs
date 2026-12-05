// UI tests (node, no libraries). Run: node qa/hairline/ui.test.mjs
// Covers engine/ui: font, pen, HUD, screens, codex data against SCALE.md and BIBLE.md, save, bindings, gamepad,
// input feed and the touch layout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PALETTES } from '../../public/hairline/engine/core/config.js';
import { createInput, DEFAULT_KEYS } from '../../public/hairline/engine/core/input.js';
import * as UI from '../../public/hairline/engine/ui/index.js';

const {
  createUI, MODES, createHud, hudLayout, hudStateFrom, sizeLabel, TIER_INFO, createPen, UI_COLORS, UI_Z, textWidth, intWidth, caps, wrapText, hasGlyph,
  CODEX, entryStatus, mergeCodex, checkCodex, layoutEntry, BIND_ACTIONS, ACTION_LABEL, defaultBindings, cleanBindings, rebindKey, rebindPad, keymapOf,
  keyLabel, padLabel, createGamepad, createInputFeed, readInput, touchLayout, isTouchDevice, MIN_TARGET, createSave, cleanSave, emptySave, recordRun,
  SAVE_VERSION, SAVE_KEY, OLD_SAVE_KEY, FIXED_KEY, FLASH, FLASH_THIN, GAIN_HOT,
} = UI;

const root = new URL('../../', import.meta.url);
const SCALE_MD = readFileSync(new URL('games/hairline/docs/SCALE.md', root), 'utf8');
const BIBLE_MD = readFileSync(new URL('games/hairline/docs/BIBLE.md', root), 'utf8');
const SHARED = new Set(PALETTES.SHARED);

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const memStorage = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
const HUD_STATE = () => ({ hp: 64, hpMax: 100, flasks: 1, flasksMax: 2, cells: 12, scrap: 340, tier: 'A', boss: { name: 'LATCH-UP', hp: 410, hpMax: 600, pips: 3 } });
const RUN = { slot: 7, tick: 7300, kills: 9, killsBy: { killer_particle: 4, via_void: 3, seu_strike: 0, hot_carrier: 2, latchup: 0 }, cells: 12, scrap: 340, scrapLost: 340, damageDealt: 812, damageTaken: 136, parries: 5 };
const NONE = { pressed: {}, down: {} };
const press = (...a) => ({ pressed: Object.fromEntries(a.map((k) => [k, true])), down: Object.fromEntries(a.map((k) => [k, true])) });
function makeUI(o = {}) {
  const storage = o.storage || memStorage();
  const save = createSave({ storage });
  const ui = createUI({ save, showAll: o.showAll ?? true });
  ui.setHud(HUD_STATE());
  return { ui, save, storage };
}
// Press, then idle ticks so the 2 tick guard after a screen change is over.
const tap = (ui, ...a) => { ui.step(press(...a)); ui.step(NONE); ui.step(NONE); ui.step(NONE); };
const drain = (ui) => { const out = []; for (let c = ui.take(); c; c = ui.take()) out.push(c.type + (c.id ? ':' + c.id : '')); return out; };
const bounds = (list) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of list) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); y0 = Math.min(y0, r.y - r.h / 2); y1 = Math.max(y1, r.y + r.h / 2); } return { x0, y0, x1, y1 }; };
const digest = (list) => { let h = 2166136261; for (const r of list) for (const v of [r.x, r.y, r.w, r.h, r.z, parseInt(r.palette.slice(1), 16)]) { h ^= Math.round(v * 2); h = Math.imul(h, 16777619) >>> 0; } return h; };
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// ---------------------------------------------------------------- font
t('font: every character of the UI text has a glyph', () => {
  const texts = [];
  for (const e of CODEX) for (const s of [1, 2]) { const l = layoutEntry(e, 300, s); texts.push(l.title, ...l.lines.map((x) => x.text)); }
  for (const a of BIND_ACTIONS) texts.push(ACTION_LABEL[a], ...DEFAULT_KEYS[a].map(keyLabel));
  for (let i = 0; i < 17; i++) texts.push(padLabel(i));
  for (const k of Object.keys(TIER_INFO)) texts.push(TIER_INFO[k].size);
  let chars = 0;
  for (const s of texts) for (const ch of s) { chars++; assert.ok(hasGlyph(ch), `no glyph for "${ch}" in "${s}"`); }
  assert.ok(chars > 5000);
});
t('font: widths, numbers and wrapping', () => {
  assert.equal(textWidth('A'), 3); assert.equal(textWidth('AB'), 7); assert.equal(textWidth('M'), 5); assert.equal(textWidth('AB', 2), 14); assert.equal(textWidth(''), 0);
  for (const v of [0, 7, 10, 99, 100, 12345]) assert.equal(intWidth(v), textWidth(String(v)), 'int ' + v);
  const lines = wrapText(caps('A human hair is about 70 um wide. To a chip it is a boulder.'), 120, 1);
  assert.ok(lines.length >= 2);
  for (const l of lines) assert.ok(textWidth(l) <= 120, l);
  assert.equal(lines.join(' '), 'A HUMAN HAIR IS ABOUT 70 um WIDE. TO A CHIP IT IS A BOULDER.');
});
t('font: caps keeps units small', () => {
  assert.equal(caps('about 25 um, 70 m/s, 50 kHz and 92 eV (100 nm)'), 'ABOUT 25 um, 70 m/s, 50 kHz AND 92 eV (100 nm)');
  assert.equal(caps('+100 mA per cm2'), '+100 mA PER cm2');
});

// ---------------------------------------------------------------- pen
t('pen: flat SHARED colours, UI depth, no light masks', () => {
  const pen = createPen(), out = [];
  pen.begin(out, 100.7, 20.2);
  pen.rect(1, 2, 10, 4, UI_COLORS.red); pen.text('HP 12', 0, 0, UI_COLORS.text, 2); pen.frame(0, 0, 9, 9, UI_COLORS.panel, UI_COLORS.mute);
  assert.equal(out[0].x, 100 + 1 + 5); assert.equal(out[0].y, 20 + 2 + 2);          // the camera's whole px are added
  for (const r of out) {
    assert.equal(r.type, 'rbox'); assert.equal(r.normalMode, 'flat'); assert.equal(r.emissive, null);
    assert.deepEqual([...r.ramp], [r.palette, r.palette, r.palette]);
    assert.ok(SHARED.has(r.palette), r.palette);
    assert.ok(r.z >= UI_Z && r.z <= 1999);
    assert.ok(r.mask.includes('noglow') && r.mask.includes('noshadow'));
  }
  for (const c of Object.values(UI_COLORS)) assert.ok(SHARED.has(c), 'UI colour ' + c + ' is not in SHARED');
});
t('pen: int draws the same shapes as text', () => {
  const a = createPen(), b = createPen(), oa = [], ob = [];
  for (const v of [0, 5, 64, 340, 99999]) {
    oa.length = ob.length = 0; a.begin(oa); b.begin(ob);
    const wa = a.int(v, 10, 10, UI_COLORS.text, 2), wb = b.text(String(v), 10, 10, UI_COLORS.text, 2);
    assert.equal(wa, wb);
    const key = (r) => `${r.x},${r.y},${r.w},${r.h}`;
    assert.deepEqual(oa.map(key).sort(), ob.map(key).sort(), 'int ' + v);
    oa.length = 0; a.begin(oa); a.intRight(v, 100, 0, UI_COLORS.text);
    assert.equal(bounds(oa).x1, 100);
  }
});
t('pen: records are pooled (no new record after the first frame)', () => {
  const pen = createPen(), out = [];
  pen.begin(out); pen.text('HAIRLINE 0123', 0, 0, UI_COLORS.text);
  const first = out.slice(), size = pen.poolSize;
  for (let i = 0; i < 50; i++) { out.length = 0; pen.begin(out); pen.text('HAIRLINE 0123', i, 0, UI_COLORS.text); }
  assert.equal(pen.poolSize, size);
  out.forEach((r, i) => assert.equal(r, first[i]));
});

// ---------------------------------------------------------------- HUD
t('hud: carrier sizes are the SCALE.md tier table', () => {
  assert.equal(sizeLabel(2000), '2.0 um'); assert.equal(sizeLabel(100), '100 nm'); assert.equal(sizeLabel(10), '10 nm'); assert.equal(sizeLabel(1.6), '1.6 nm');
  const rows = SCALE_MD.split('\n').filter((l) => /^\| [ABCD] /.test(l));
  assert.equal(rows.length, 4);
  for (const r of rows) {
    const id = r[2], info = TIER_INFO[id];
    assert.ok(r.includes(info.size.replace(' um', ' um').replace(/ (nm|um)$/, ' $1')), `tier ${id}: ${info.size} is not in "${r}"`);
  }
  assert.deepEqual(Object.keys(TIER_INFO).map((k) => TIER_INFO[k].view), ['side', 'plan', 'solid', 'lattice']);
});
t('hud: boxes are inside the screen and apart, at scale 1 and 2', () => {
  for (const sc of [1, 2]) {
    const L = hudLayout(sc, { cells: 9999, scrap: 99999 });
    const boxes = Object.entries(L);
    for (const [k, b] of boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 480 && b.y + b.h <= 270, `${k} at scale ${sc}`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!hit(boxes[i][1], boxes[j][1]), `${boxes[i][0]} touches ${boxes[j][0]} at scale ${sc}`);
    // The middle of the screen is free: the HUD keeps to the top corners and the bottom edge.
    for (const [k, b] of boxes) assert.ok(b.y + b.h <= 30 * sc || b.y >= 270 - 24 * sc, `${k} is in the play area`);
  }
});
t('hud: bar widths follow the numbers; the boss bar shows only with a boss', () => {
  const hud = createHud(), pen = createPen(), out = [];
  const st = HUD_STATE();
  const draw = (sc = 1) => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, sc); return out; };
  const green = () => out.filter((r) => r.palette === UI_COLORS.green && r.h === 5 && r.y < 12).reduce((m, r) => Math.max(m, r.w), 0);
  draw(); assert.equal(green(), 64);
  st.hp = 100; draw(); assert.equal(green(), 100);
  st.hp = 0; draw(); assert.equal(out.filter((r) => r.palette === UI_COLORS.green && r.h === 5 && r.y < 12).length, 0);
  st.hp = 1; draw(); assert.ok(out.some((r) => r.palette === UI_COLORS.amber && r.h === 5 && r.y < 12 && r.w >= 1), 'low health is amber and at least 1 px');
  const withBoss = draw().length;
  const b = bounds(out); assert.ok(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= 480 && b.y1 <= 270);
  const red = out.filter((r) => r.palette === UI_COLORS.red && r.h === 5 && r.y > 200);
  assert.equal(Math.round(red[0].w), Math.round(196 * 410 / 600));
  st.boss = null; assert.ok(draw().length < withBoss);
  // Round 6: the drop to 0 above started the screen-edge flash. Its edges reach the bottom until it ends.
  assert.ok(hud.flash > 0 && out.some((r) => r.y > 200), 'the damage flash is on the bottom edge');
  for (let i = 0; i < FLASH; i++) draw();
  assert.equal(hud.flash, 0);
  assert.ok(!out.some((r) => r.y > 200), 'no shape at the bottom with no boss');
  // Flasks: 2 slots, 1 full.
  st.flasks = 2; draw(); const full2 = out.filter((r) => r.palette === UI_COLORS.green && r.w === 5 && r.h === 5).length;
  st.flasks = 0; draw(); const full0 = out.filter((r) => r.palette === UI_COLORS.green && r.w === 5 && r.h === 5).length;
  assert.equal(full2, 2); assert.equal(full0, 0);
  for (const sc of [1, 2]) { st.boss = HUD_STATE().boss; const bb = bounds(draw(sc)); assert.ok(bb.x0 >= 0 && bb.x1 <= 480 && bb.y1 <= 270, 'scale ' + sc); }
});
t('hud: the damage trail holds, then runs down, the same way each time', () => {
  const run = () => {
    const hud = createHud(), st = HUD_STATE(), log = [];
    st.hp = 100; hud.step(st);
    st.hp = 60;
    for (let i = 0; i < 200; i++) { hud.step(st); log.push(hud.trail); }
    return log;
  };
  const a = run(), b = run();
  assert.deepEqual(a, b);
  assert.equal(a[10], 100, 'the trail holds first');
  assert.ok(a[40] < 100 && a[40] > 60, 'then it runs down');
  assert.equal(a[199], 60);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] <= a[i - 1]);
});
t('hud: state from the run object of engine/game', () => {
  const s = hudStateFrom({ hp: 70, hpMax: 100, flasks: 1, flasksMax: 2, cells: 3, scrap: 9 }, 'plan', { alive: true, hp: 5, hpMax: 10 });
  assert.equal(s.tier, 'B'); assert.equal(s.hp, 70); assert.equal(s.boss.hp, 5); assert.equal(s.boss.pips, 3);
  const s2 = hudStateFrom({ hp: 70, hpMax: 100, flasks: 1, flasksMax: 2, cells: 3, scrap: 9 }, 'solid', null, s);
  assert.equal(s2, s); assert.equal(s.tier, 'C'); assert.equal(s.boss, null);
});

// ---- round 6: gain meter, stun and slow, the damage flash, the banner
t('hud: the gain meter is under the boss bar, amber, and red from GAIN_HOT', () => {
  const hud = createHud(), pen = createPen(), out = [], st = HUD_STATE();
  const draw = (sc = 1) => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, sc); return out; };
  for (const sc of [1, 2]) {
    const L = hudLayout(sc, st);
    assert.ok(L.gain.y >= L.boss.y + L.boss.h, 'under the bar'); assert.equal(L.gain.x, L.boss.x); assert.equal(L.gain.w, L.boss.w);
    assert.ok(L.gain.y + L.gain.h <= 270 - 2 * sc, 'the flash edge stays free');
    const fill = (c) => out.filter((r) => r.palette === c && r.h === 3 * sc && r.y - r.h / 2 === L.gain.y + sc && r.w > sc).reduce((m, r) => Math.max(m, r.w), 0);
    const iw = L.gain.w - 2 * sc;
    st.boss.gain = 0.5; st.boss.latched = false; draw(sc);
    assert.equal(fill(UI_COLORS.amber), Math.round(iw * 0.5)); assert.equal(fill(UI_COLORS.red), 0);
    st.boss.gain = 0.25; draw(sc); assert.equal(fill(UI_COLORS.amber), Math.round(iw * 0.25));
    st.boss.gain = GAIN_HOT; draw(sc); assert.equal(fill(UI_COLORS.red), Math.round(iw * GAIN_HOT)); assert.equal(fill(UI_COLORS.amber), 0);
    st.boss.gain = 0; draw(sc); assert.equal(fill(UI_COLORS.amber), 0);
    st.boss.gain = 1; st.boss.latched = true;
    let full = 0; for (let i = 0; i < 16; i++) { draw(sc); full = Math.max(full, fill(UI_COLORS.red)); }
    assert.equal(full, iw, 'latched: the meter is full');
    const b = bounds(out); assert.ok(b.x0 >= 0 && b.x1 <= 480 && b.y1 <= 270);
    // A boss with no gain keeps the old look: no meter.
    st.boss.gain = -1; st.boss.latched = false; draw(sc);
    assert.ok(!out.some((r) => r.y - r.h / 2 >= L.gain.y), 'no meter without a gain');
    delete st.boss.gain; draw(sc);
    assert.ok(!out.some((r) => r.y - r.h / 2 >= L.gain.y));
  }
});
t('hud: stun and slow icons sit right of the health box and drain', () => {
  const hud = createHud(), pen = createPen(), out = [], st = HUD_STATE(); st.boss = null;
  const draw = (sc = 1) => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, sc); return out; };
  for (const sc of [1, 2]) {
    const L = hudLayout(sc, st), S = L.status;
    const inBox = (r) => r.x - r.w / 2 >= S.x && r.x + r.w / 2 <= S.x + S.w && r.y - r.h / 2 >= S.y && r.y + r.h / 2 <= S.y + S.h;
    const base = draw(sc).length;
    assert.ok(!out.some(inBox), 'no icon without a state');
    assert.equal(S.x, L.hp.x + L.hp.w + 2 * sc); assert.equal(S.y, L.hp.y);
    st.stun = 40; draw(sc);
    const amber = out.filter((r) => inBox(r) && r.palette === UI_COLORS.amber);
    assert.ok(amber.length >= 5, 'the stun icon is amber'); assert.ok(out.length > base);
    const bar = () => out.filter((r) => inBox(r) && r.palette === UI_COLORS.text && r.h === sc).reduce((m, r) => Math.max(m, r.w), 0);
    assert.equal(bar(), 7 * sc, 'the time bar starts full');
    st.stun = 20; draw(sc); assert.equal(bar(), Math.round(3.5) * sc);
    st.stun = 0; st.slow = 90; draw(sc);
    assert.ok(out.some((r) => inBox(r) && r.palette === UI_COLORS.cyan), 'the slow icon is cyan');
    assert.ok(!out.some((r) => inBox(r) && r.palette === UI_COLORS.amber));
    st.stun = 30; draw(sc);
    const cy = out.filter((r) => inBox(r) && r.palette === UI_COLORS.cyan), am = out.filter((r) => inBox(r) && r.palette === UI_COLORS.amber);
    assert.ok(Math.min(...cy.map((r) => r.x - r.w / 2)) >= Math.max(...am.map((r) => r.x + r.w / 2)), 'two icons side by side');
    st.stun = 0; st.slow = 0; draw(sc);
  }
});
t('hud: a drop in health flashes the screen edge, 2 px and then 1 px', () => {
  const hud = createHud(), pen = createPen(), out = [], st = HUD_STATE(); st.boss = null;
  const draw = (sc = 1) => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, sc); return out; };
  draw(); assert.equal(hud.flash, 0, 'the first state is not a hit');
  const edges = () => out.filter((r) => r.palette === UI_COLORS.red && (r.w === 480 || r.h >= 266));
  assert.equal(edges().length, 0);
  st.hp -= 10; draw();
  assert.equal(hud.flash, FLASH);
  let e = edges(); assert.equal(e.length, 4);
  assert.deepEqual(e.filter((r) => r.w === 480).map((r) => r.h), [2, 2]);
  assert.ok(e.some((r) => r.y === 1) && e.some((r) => r.y === 269) && e.some((r) => r.x === 1) && e.some((r) => r.x === 479));
  const thick = [];
  for (let i = 0; i < FLASH; i++) { draw(); e = edges(); thick.push(e.length ? e[0].h : 0); }
  assert.deepEqual(thick, [...Array(FLASH - FLASH_THIN - 1).fill(2), ...Array(FLASH_THIN).fill(1), 0]);
  st.hp += 20; draw(); assert.equal(hud.flash, 0, 'healing does not flash');
  st.hp -= 1; draw(2); e = edges(); assert.deepEqual(e.filter((r) => r.w === 480).map((r) => r.h), [4, 4], 'scale 2');
  hud.reset(); st.hp = 5; draw(); assert.equal(hud.flash, 0, 'a new run does not flash');
});
t('hud: the banner is in the HUD row, between the boxes, and ends', () => {
  const hud = createHud(), pen = createPen(), out = [], st = HUD_STATE(); st.cells = 9999; st.scrap = 99999; st.stun = 10; st.slow = 10;
  const draw = (sc = 1) => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, sc); return out; };
  for (const sc of [1, 2]) {
    const L = hudLayout(sc, st), B = L.banner;
    const base = draw(sc).length;
    hud.banner('CODEX: NEW ENTRY', UI_COLORS.cyan, 'NEW CODEX', 60);
    assert.equal(hud.bannerText, 'CODEX: NEW ENTRY');
    for (let i = 0; i < 10; i++) draw(sc);
    const extra = out.length - base; assert.ok(extra > 20, 'the text is drawn');
    // Every banner shape is inside the banner box: compare with a frame that has no banner.
    const mine = out.filter((r) => r.x - r.w / 2 >= B.x && r.x + r.w / 2 <= B.x + B.w && r.y - r.h / 2 >= B.y && r.y + r.h / 2 <= B.y + B.h);
    assert.equal(mine.length, extra, 'scale ' + sc + ': the banner keeps to its box');
    const want = textWidth('CODEX: NEW ENTRY', sc) + 8 * sc <= B.w ? 'CODEX: NEW ENTRY' : 'NEW CODEX';
    assert.ok(textWidth(want, sc) + 8 * sc <= B.w, 'a text fits at scale ' + sc);
    for (let i = 0; i < 60; i++) draw(sc);
    assert.equal(hud.bannerText, ''); assert.equal(out.length, base, 'the banner is gone');
  }
});
t('hud: the new parts make no record after the first frames', () => {
  const hud = createHud(), pen = createPen(), out = [], st = HUD_STATE(); st.stun = 50; st.slow = 50; st.boss.gain = 0.9;
  hud.banner('CODEX: NEW ENTRY', UI_COLORS.cyan, 'NEW CODEX', 1e6);
  const draw = () => { out.length = 0; pen.begin(out); hud.step(st); hud.draw(pen, st, 1); };
  for (let i = 0; i < 20; i++) draw();
  st.hp -= 1; draw();
  const size = pen.poolSize;
  for (let i = 0; i < 200; i++) { if (i % 30 === 0) st.hp = Math.max(1, st.hp - 1); st.boss.gain = (i % 100) / 100; draw(); }
  assert.ok(pen.poolSize <= size + 8, 'the pool does not grow: ' + size + ' -> ' + pen.poolSize);
});
t('hud: state from the run and the boss of engine/game carries stun, slow, gain and latched', () => {
  const s = hudStateFrom({ hp: 70, hpMax: 100, flasks: 1, flasksMax: 2, cells: 3, scrap: 9, stunLeft: 12, slowLeft: 0 }, 'plan', { alive: true, hp: 5, hpMax: 10, gain: 0.4, state: 'idle' });
  assert.equal(s.stun, 12); assert.equal(s.slow, 0); assert.equal(s.boss.gain, 0.4); assert.equal(s.boss.latched, false);
  hudStateFrom({ hp: 70, hpMax: 100, slowLeft: 30 }, 'plan', { alive: true, hp: 5, hpMax: 10, gain: 1, state: 'latched' }, s);
  assert.equal(s.stun, 0); assert.equal(s.slow, 30); assert.equal(s.boss.latched, true);
  hudStateFrom({ hp: 70, hpMax: 100 }, 'plan', { alive: true, hp: 5, hpMax: 10 }, s);
  assert.equal(s.boss.gain, -1, 'a boss with no gain has no meter');
});
t('ui: a new codex entry raises the banner; a known one does not', () => {
  const { ui } = makeUI({ showAll: false }); ui.open('play');
  const id = CODEX[0].id;
  assert.equal(ui.hud.bannerText, '');
  assert.equal(ui.unlock(id), true); assert.equal(ui.hud.bannerText, 'CODEX: NEW ENTRY');
  ui.banner(''); assert.equal(ui.hud.bannerText, '');
  assert.equal(ui.unlock(id), false); assert.equal(ui.hud.bannerText, '');
  ui.banner('TUNNEL PATTERN LOADED', UI_COLORS.green, 'PATTERN'); assert.equal(ui.hud.bannerText, 'TUNNEL PATTERN LOADED');
});

// ---------------------------------------------------------------- codex
t('codex: the list is BIBLE.md section 18, and the data is well formed', () => {
  assert.deepEqual(checkCodex(CODEX), []);
  const sec = BIBLE_MD.slice(BIBLE_MD.indexOf('## 18. Codex entries list'), BIBLE_MD.indexOf('## 19.'));
  const ids = [...sec.matchAll(/^\| `(c_[a-z0-9_]+)`/gm)].map((m) => m[1]);
  assert.ok(ids.length >= 30);
  const mine = new Set(CODEX.map((e) => e.id));
  for (const id of ids) assert.ok(mine.has(id), `BIBLE entry ${id} is missing from the codex`);
  // A play guide (round 16: c_keep_lens) tells how a game rule works, not a fact of chips. It is not in the fact list
  // until the docs add it, so it must be marked: `guide`, the game license tag L, no numbers.
  const guides = CODEX.filter((e) => e.guide);
  for (const e of guides) assert.ok(e.tag === 'L' && e.numbers.length === 0, `${e.id}: a guide is tag L with no numbers`);
  for (const id of mine) assert.ok(ids.includes(id) || id === 'c_killer_particle' || guides.some((e) => e.id === id), `${id} is not in BIBLE.md section 18`);
});
t('codex: every number is in SCALE.md, with the same tag', () => {
  const lines = SCALE_MD.split('\n');
  const sec2 = [lines.findIndex((l) => l.startsWith('## 2.')), lines.findIndex((l) => l.startsWith('## 3.'))];
  let count = 0;
  for (const e of CODEX) for (const num of e.numbers) {
    count++;
    assert.ok(num.src, `${e.id}: "${num.label}" has no src`);
    const at = lines.map((l, i) => (l.includes(num.src) ? i : -1)).filter((i) => i >= 0);
    assert.ok(at.length > 0, `${e.id}: "${num.src}" is not in SCALE.md`);
    // The digits of the shown value are in the quoted text.
    for (const tok of num.value.match(/[+-]?\d[\d,.]*(e-?\d+)?/g) || []) assert.ok(num.src.includes(tok.replace(/[.,]$/, '')), `${e.id}: ${tok} of "${num.value}" is not in "${num.src}"`);
    const isU = num.tag.split('/').includes('U');
    const tagsOf = (i) => (i > sec2[0] && i < sec2[1] ? ['D'] : [...lines[i].matchAll(/\[([SBDLU])[\],]/g)].map((m) => m[1]));
    const onlyU = at.every((i) => { const tg = tagsOf(i); return tg.includes('U') && tg.every((x) => x === 'U'); });
    const anyU = at.some((i) => tagsOf(i).includes('U'));
    if (isU) assert.ok(anyU, `${e.id}: "${num.label}" is tagged U but SCALE.md does not tag "${num.src}" as [U]`);
    else {
      assert.ok(!onlyU, `${e.id}: "${num.label}" is [U] in SCALE.md and must be marked unverified`);
      assert.ok(at.some((i) => tagsOf(i).some((x) => x !== 'U')), `${e.id}: no tag found for "${num.src}"`);
    }
  }
  assert.ok(count >= 55, 'numbers: ' + count);
});
t('codex: every SCALE.md row that is only [U] and is shown is marked', () => {
  // The list of section 7, "Still unverified": the codex may show these only with a U tag.
  const shownU = CODEX.flatMap((e) => e.numbers.filter((x) => x.tag.split('/').includes('U')).map((x) => e.id + ':' + x.label));
  assert.deepEqual(shownU.sort(), ['c_cell_rows:Row height (game value)', 'c_highk:HfO2 skin (game value)', 'c_licence:Molecular motor body', 'c_plasma:Claimed electron temperature', 'c_plasma:The same in kelvin', 'c_scribe:Saw kerf'].sort());
  for (const e of CODEX) for (const x of e.numbers) if (/240 nm|2 nm$|kerf|25 to 50 eV|580,000/.test(x.value + x.label)) assert.ok(x.tag.includes('U') || x.label.includes('EOT') || /12 nm|92 nm/.test(x.value), `${e.id}: ${x.label}`);
});
t('codex: unverified entries and numbers are marked on the page', () => {
  const st = Object.fromEntries(CODEX.map((e) => [e.id, entryStatus(e)]));
  assert.equal(st.c_plasma, 'unverified');
  for (const id of ['c_scribe', 'c_cell_rows', 'c_highk', 'c_licence']) assert.equal(st[id], 'partial', id);
  assert.equal(st.c_hair, 'verified'); assert.equal(st.c_fin, 'verified');
  assert.equal(Object.values(st).filter((s) => s === 'unverified').length, 1);
  for (const e of CODEX) for (const sc of [1, 2]) {
    const l = layoutEntry(e, sc === 1 ? 304 : 460, sc);
    const red = l.lines.filter((x) => x.color === UI_COLORS.red);
    const uNums = e.numbers.filter((x) => x.tag.split('/').includes('U'));
    if (st[e.id] === 'verified' || st[e.id] === 'license') assert.equal(red.length, 0, e.id);
    for (const x of uNums) assert.ok(red.some((r) => r.text.includes('UNVERIFIED')) && red.some((r) => r.text.startsWith(caps(x.label).slice(0, 8))), `${e.id}: ${x.label} is not marked`);
    if (st[e.id] === 'unverified') assert.ok(l.lines[0].color === UI_COLORS.red && l.lines[0].text.startsWith('UNVERIFIED'), e.id);
    for (const x of l.lines) assert.ok(textWidth(x.text, sc) <= (sc === 1 ? 304 : 460), `${e.id}: line too wide at scale ${sc}: ${x.text}`);
    assert.ok(l.lines.some((x) => x.text.startsWith('SOURCE:')), e.id + ' shows its source');
  }
});
t('codex: the alien claim is corrected, not repeated as fact', () => {
  const e = CODEX.find((x) => x.id === 'c_transistor_1947');
  assert.match(e.text, /Bell Labs, December 1947/); assert.match(e.text, /no evidence/);
  assert.match(e.title, /not alien/);
});
t('codex: mergeCodex joins by id', () => {
  const m = mergeCodex(CODEX, [{ ...CODEX[0], title: 'Hair 2' }, { id: 'c_new', title: 'New', text: 'x', source: 'y', tag: 'S', numbers: [] }]);
  assert.equal(m.length, CODEX.length + 1); assert.equal(m[0].title, 'Hair 2'); assert.equal(m[m.length - 1].id, 'c_new'); assert.equal(CODEX[0].title, 'The hair');
});

// ---------------------------------------------------------------- screens
t('screens: every mode at both scales stays on the screen, in SHARED colours', () => {
  const { ui } = makeUI();
  for (const sc of [1, 2]) for (const mode of MODES) {
    ui.setScale(sc); ui.open(mode, { run: RUN, cause: 'hot_carrier', tier: 'B' });
    const out = ui.build([]);
    assert.ok(out.length > 100, `${mode} draws`);
    const b = bounds(out);
    assert.ok(b.x0 >= 0 && b.y0 >= 0 && b.x1 <= 480 && b.y1 <= 270, `${mode} at scale ${sc}: ${JSON.stringify(b)}`);
    for (const r of out) assert.ok(SHARED.has(r.palette), `${mode}: ${r.palette}`);
    assert.equal(ui.blocking, mode !== 'play');
    assert.equal(ui.fullscreen, !['play', 'pause', 'death'].includes(mode));
    if (ui.fullscreen) assert.ok(out[0].w === 480 && out[0].h === 270 && out[0].palette === UI_COLORS.panel, `${mode} covers the screen`);
  }
});
t('screens: every codex entry and every controls row stays on the screen', () => {
  const { ui } = makeUI();
  for (const sc of [1, 2]) {
    ui.setScale(sc); ui.open('codex'); ui.step(NONE); ui.step(NONE);
    for (let i = 0; i < CODEX.length; i++) {
      assert.equal(ui.selected, CODEX[i].id);
      if (sc === 2) tap(ui, 'jump');
      for (let k = 0; k < 6; k++) {
        const b = bounds(ui.build([]));
        assert.ok(b.x0 >= 0 && b.x1 <= 480 && b.y1 <= 270, `${CODEX[i].id} at scale ${sc}`);
        tap(ui, sc === 1 ? 'right' : 'down');
      }
      if (sc === 2) tap(ui, 'roll');
      tap(ui, 'down');
    }
    assert.equal(ui.selected, CODEX[0].id, 'the list wraps');
    ui.open('controls'); ui.step(NONE); ui.step(NONE);
    for (let i = 0; i < BIND_ACTIONS.length + 2; i++) { const b = bounds(ui.build([])); assert.ok(b.x1 <= 480 && b.y1 <= 270); tap(ui, 'down'); }
  }
});
t('screens: title, start, pause, resume, quit', () => {
  const { ui } = makeUI();
  assert.equal(ui.mode, 'title'); assert.ok(ui.blocking);
  tap(ui, 'roll'); assert.equal(ui.mode, 'title', 'back does nothing on the title');
  tap(ui, 'jump'); assert.equal(ui.mode, 'play'); assert.ok(!ui.blocking);
  assert.deepEqual(drain(ui), ['start']);
  tap(ui, 'attack'); assert.equal(ui.mode, 'play', 'play keys do not reach the UI');
  tap(ui, 'pause'); assert.equal(ui.mode, 'pause'); assert.ok(ui.blocking); assert.ok(!ui.fullscreen);
  tap(ui, 'pause'); assert.equal(ui.mode, 'play');
  assert.deepEqual(drain(ui), ['pause', 'resume']);
  tap(ui, 'pause'); tap(ui, 'down'); assert.equal(ui.selected, 'codex');
  tap(ui, 'interact'); assert.equal(ui.mode, 'codex');
  tap(ui, 'roll'); assert.equal(ui.mode, 'pause'); assert.equal(ui.selected, 'codex', 'the cursor is where it was');
  tap(ui, 'up'); tap(ui, 'up'); assert.equal(ui.selected, 'quit', 'the menu wraps');
  tap(ui, 'jump'); assert.equal(ui.mode, 'title');
  assert.deepEqual(drain(ui), ['pause', 'quit']);
});
t('screens: one press does not act on two screens', () => {
  const { ui } = makeUI();
  ui.step(press('jump')); assert.equal(ui.mode, 'play');
  ui.open('pause');
  ui.step(press('jump')); assert.equal(ui.mode, 'pause', 'the press that opened the menu does not choose in it');
  ui.step(NONE); ui.step(NONE);
  ui.step(press('jump')); assert.equal(ui.mode, 'play');
});
t('screens: a held direction repeats', () => {
  const { ui } = makeUI();
  ui.open('codex');
  ui.step(NONE); ui.step(NONE);
  ui.step(press('down'));
  for (let i = 0; i < 60; i++) ui.step({ pressed: {}, down: { down: true } });
  const at = CODEX.findIndex((e) => e.id === ui.selected);
  assert.ok(at >= 5 && at <= 9, 'moved ' + at);
});
t('screens: death waits, then the lot report, then restart', () => {
  const { ui } = makeUI();
  ui.open('play'); ui.open('death', { run: RUN, cause: 'hot_carrier', tier: 'B' });
  assert.ok(ui.blocking && !ui.fullscreen);
  for (let i = 0; i < 20; i++) ui.step(press('attack'));
  assert.equal(ui.mode, 'death', 'a player who is still attacking does not skip the band');
  for (let i = 0; i < 30; i++) ui.step(NONE);
  tap(ui, 'jump'); assert.equal(ui.mode, 'recap'); assert.ok(ui.fullscreen);
  const n1 = ui.build([]).length; assert.ok(n1 > 800);
  tap(ui, 'roll'); assert.equal(ui.mode, 'recap');
  tap(ui, 'jump'); assert.equal(ui.mode, 'play');
  assert.deepEqual(drain(ui), ['restart']);
});
t('screens: settings change the save and send a command', () => {
  const { ui, save, storage } = makeUI();
  ui.open('settings');
  ui.step(NONE); ui.step(NONE);
  assert.equal(ui.selected, 'shake'); assert.equal(save.data.settings.shake, true);
  tap(ui, 'jump'); assert.equal(save.data.settings.shake, false);
  assert.equal(JSON.parse(storage.m.get(SAVE_KEY)).settings.shake, false);
  tap(ui, 'down'); tap(ui, 'right'); assert.equal(save.data.settings.quality, 'low');
  tap(ui, 'left'); tap(ui, 'left'); assert.equal(save.data.settings.quality, 'high');
  assert.deepEqual(drain(ui), ['setting:shake', 'setting:quality', 'setting:quality', 'setting:quality']);
  tap(ui, 'down'); tap(ui, 'right'); assert.equal(save.data.settings.hudScale, 1);
  tap(ui, 'down'); tap(ui, 'right'); assert.equal(save.data.settings.touch, 'on');
  tap(ui, 'down'); for (let i = 0; i < 5; i++) tap(ui, 'right'); assert.equal(save.data.settings.volume, 10);
  assert.deepEqual(drain(ui), ['setting:hudScale', 'setting:touch', 'setting:volume', 'setting:volume'], 'no command when the volume is at its end');
  // Erase needs two presses, and keeps the settings.
  save.data.codex.c_hair = true; save.data.abilities.shrink_1 = true; save.write();
  tap(ui, 'down'); assert.equal(ui.selected, 'erase');
  tap(ui, 'jump'); assert.equal(save.data.codex.c_hair, true); assert.match(ui.note, /AGAIN/);
  tap(ui, 'jump'); assert.equal(save.data.codex.c_hair, undefined); assert.equal(save.data.abilities.shrink_1, false);
  assert.equal(save.data.settings.shake, false, 'settings stay');
  assert.ok(drain(ui).includes('erase'));
  // Moving away disarms.
  tap(ui, 'jump'); tap(ui, 'up'); tap(ui, 'down'); save.data.codex.c_fin = true; tap(ui, 'jump');
  assert.equal(save.data.codex.c_fin, true);
});
t('screens: rebinding takes the next key, swaps a taken one, and keeps Escape', () => {
  const { ui, save } = makeUI();
  const keys = () => save.data.settings.bindings.keys;
  ui.open('controls'); ui.step(NONE); ui.step(NONE);
  for (let i = 0; i < 4; i++) tap(ui, 'down');
  assert.equal(ui.selected, 'jump');
  tap(ui, 'jump'); assert.equal(ui.capturing, 'keys');
  ui.step(press('down')); assert.equal(ui.selected, 'jump', 'the menu does not move while it waits for a key');
  assert.equal(ui.captureKey('KeyJ'), true);               // J was attack
  assert.equal(ui.capturing, null);
  assert.equal(keys().jump[0], 'KeyJ'); assert.equal(keys().attack[0], 'Space', 'the two swapped');
  assert.match(ui.note, /SWAPPED WITH ATTACK/);
  assert.ok(drain(ui).includes('bindings:jump'));
  assert.equal(ui.captureKey('KeyQ'), false, 'no capture is open');
  ui.step(NONE); ui.step(NONE);
  tap(ui, 'jump'); ui.captureKey('Escape'); assert.equal(keys().jump[0], 'KeyJ', 'Escape cancels'); assert.equal(ui.capturing, null);
  // The pad column.
  ui.step(NONE); ui.step(NONE); tap(ui, 'right'); tap(ui, 'right'); tap(ui, 'jump'); assert.equal(ui.capturing, 'pad');
  assert.equal(ui.captureKey('KeyQ'), false);
  ui.capturePad(7); assert.equal(save.data.settings.bindings.pad.jump[0], 7);
  // Escape on pause cannot be changed.
  ui.step(NONE); ui.step(NONE); tap(ui, 'left'); tap(ui, 'left');
  while (ui.selected !== 'pause') tap(ui, 'down');
  tap(ui, 'jump'); assert.equal(ui.capturing, null); assert.match(ui.note, /ESC ALWAYS PAUSES/);
  tap(ui, 'down'); assert.equal(ui.selected, 'reset'); tap(ui, 'jump');
  assert.deepEqual(save.data.settings.bindings, defaultBindings());
});
t('screens: a codex entry is hidden until it is found', () => {
  const { ui, save } = makeUI({ showAll: false });
  ui.open('codex');
  const hidden = ui.build([]).length;
  assert.equal(ui.unlock('c_nope'), false);
  assert.equal(ui.unlock('c_hair'), true); assert.equal(ui.unlock('c_hair'), false);
  assert.equal(save.data.codex.c_hair, true);
  assert.ok(ui.build([]).length > hidden + 200, 'the found entry shows its text');
});
t('screens: same inputs give the same shapes; the record pool stops growing', () => {
  const script = ['jump', null, 'pause', 'down', 'jump', 'down', 'down', 'right', 'roll', 'down', 'jump', 'down', 'right', 'roll', 'down', 'jump', 'down', 'jump', 'roll', 'roll', null];
  const runOnce = () => {
    const { ui } = makeUI();
    const hashes = [], out = [];
    for (let loop = 0; loop < 3; loop++) for (const a of script) {
      for (let k = 0; k < 4; k++) { ui.step(a && k === 0 ? press(a) : NONE); out.length = 0; ui.build(out); }
      hashes.push(digest(out));
    }
    return { hashes, pool: ui.pen.poolSize, ui, out };
  };
  const a = runOnce(), b = runOnce();
  assert.deepEqual(a.hashes, b.hashes);
  assert.ok(new Set(a.hashes).size >= 8, 'the script visits several screens');
  const size = a.pool;
  for (const m of ['codex', 'pause', 'title', 'recap', 'controls']) { a.ui.open(m, { run: RUN }); for (let i = 0; i < 100; i++) { a.ui.step(NONE); a.out.length = 0; a.ui.build(a.out); } }
  const grown = a.ui.pen.poolSize;
  for (const m of ['codex', 'pause', 'title', 'recap', 'controls']) { a.ui.open(m, { run: RUN }); for (let i = 0; i < 100; i++) { a.ui.step(NONE); a.out.length = 0; a.ui.build(a.out); } }
  assert.equal(a.ui.pen.poolSize, grown, 'no new record in the second pass');
  assert.ok(grown >= size);
});
t('screens: commands are plain data from a fixed pool', () => {
  const { ui } = makeUI();
  ui.open('settings'); ui.step(NONE); ui.step(NONE);
  for (let i = 0; i < 20; i++) ui.step(press('jump'));
  const got = drain(ui);
  assert.ok(got.length <= 16 && got.length >= 1);
  assert.equal(ui.take(), null);
});

// ---------------------------------------------------------------- save
t('save: version field, round trip, one data object', () => {
  const storage = memStorage();
  const save = createSave({ storage });
  assert.equal(save.status, 'new'); assert.equal(save.data.v, SAVE_VERSION); assert.equal(SAVE_VERSION, 2);
  const ref = save.data;
  save.data.abilities.shrink_1 = true; save.data.hops.hop_ab = true; save.data.codex.c_hair = true; save.data.settings.volume = 3;
  assert.equal(save.write(), true);
  const again = createSave({ storage });
  assert.equal(again.status, 'loaded');
  assert.deepEqual(again.data, save.data);
  assert.equal(JSON.parse(storage.m.get(SAVE_KEY)).v, 2);
  save.reset(); assert.equal(save.data, ref); assert.deepEqual(save.data, emptySave());
});
t('save: a version 1 save is taken over and kept', () => {
  const old = JSON.stringify({ v: 1, abilities: { shrink_1: true, shrink_2: false }, hops: { 'side>plan': true }, ports: { P1: true } });
  const storage = memStorage({ [OLD_SAVE_KEY]: old });
  const save = createSave({ storage });
  assert.equal(save.status, 'migrated');
  assert.equal(save.data.v, 2); assert.equal(save.data.abilities.shrink_1, true); assert.equal(save.data.ports.P1, true);
  assert.deepEqual(save.data.codex, {}); assert.equal(save.data.settings.shake, true);
  assert.equal(storage.m.get(OLD_SAVE_KEY), old, 'the old save is not deleted');
  assert.ok(storage.m.has(SAVE_KEY), 'the new save is written at once');
  assert.equal(createSave({ storage }).status, 'loaded');
});
t('save: safe fallback for bad text, bad fields, a storage that throws, no storage', () => {
  for (const bad of ['{not json', '"a string"', '[1,2]', 'null', '']) {
    const storage = memStorage({ [SAVE_KEY]: bad });
    const save = createSave({ storage });
    if (bad === '') { assert.deepEqual(save.data, emptySave()); continue; }
    assert.equal(save.status, 'recovered', bad); assert.deepEqual(save.data, emptySave());
    assert.equal(storage.m.get(SAVE_KEY + '.bad'), bad, 'the bad text is kept');
    assert.equal(save.write(), true);
  }
  const dirty = cleanSave({ v: 2, abilities: { shrink_1: 'yes', shrink_2: true, 'bad key!': true, tunnel: true }, hops: [1], ports: { ok: true, no: 1 }, codex: { c_hair: true, '<x>': true },
    settings: { shake: 'no', quality: 'ultra', hudScale: 9, touch: 5, volume: 99, bindings: { keys: { jump: ['KeyJ', 7, 'KeyJ'], left: 'x' }, pad: { jump: [99] } } }, stats: { runs: -3, deaths: 2.7, clears: 'x' } });
  assert.deepEqual(dirty.abilities, { shrink_1: false, shrink_2: true, tunnel: true });
  assert.deepEqual(dirty.hops, {}); assert.deepEqual(dirty.ports, { ok: true }); assert.deepEqual(dirty.codex, { c_hair: true });
  assert.deepEqual({ ...dirty.settings, bindings: 0 }, { shake: true, quality: 'auto', hudScale: 0, touch: 'auto', volume: 8, bindings: 0 });
  assert.deepEqual(dirty.settings.bindings.keys.jump, ['KeyJ']); assert.deepEqual(dirty.settings.bindings.pad.jump, [0]);
  assert.deepEqual(dirty.settings.bindings.keys.left, DEFAULT_KEYS.left.slice(0, 2));
  assert.deepEqual(dirty.stats, { runs: 0, deaths: 2, clears: 0, cells: 0, bestTicks: 0 });
  const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const s1 = createSave({ storage: thrower });
  assert.equal(s1.status, 'memory'); assert.equal(s1.write(), false); assert.deepEqual(s1.data, emptySave()); assert.match(s1.error, /denied/);
  const full = memStorage(); full.setItem = () => { throw new Error('quota'); };
  const s2 = createSave({ storage: full });
  s2.data.codex.c_fin = true; assert.equal(s2.write(), false); assert.equal(s2.data.codex.c_fin, true, 'the game goes on in memory');
  const s3 = createSave({});
  assert.equal(s3.status, 'memory'); assert.equal(s3.write(), false); s3.reset(); assert.deepEqual(s3.data, emptySave());
});
t('save: a newer save is read and not written over', () => {
  const text = JSON.stringify({ v: 3, abilities: { shrink_1: true }, future: { x: 1 }, codex: { c_hair: true } });
  const storage = memStorage({ [SAVE_KEY]: text });
  const save = createSave({ storage });
  assert.equal(save.status, 'newer'); assert.equal(save.data.abilities.shrink_1, true); assert.equal(save.data.codex.c_hair, true);
  assert.equal(save.write(), false); assert.equal(storage.m.get(SAVE_KEY), text);
});
t('save: run stats', () => {
  const save = createSave({ storage: memStorage() });
  recordRun(save, { tick: 5000, cells: 4 }, false); recordRun(save, { tick: 9000, cells: 10 }, true); recordRun(save, { tick: 7000, cells: 1 }, true);
  assert.deepEqual(save.data.stats, { runs: 3, deaths: 1, clears: 2, cells: 15, bestTicks: 7000 });
});

// ---------------------------------------------------------------- bindings
t('bindings: defaults are the core keys and work as a core keymap', () => {
  const b = defaultBindings();
  for (const a of BIND_ACTIONS) assert.deepEqual(b.keys[a], DEFAULT_KEYS[a].slice(0, 2));
  assert.deepEqual(cleanBindings(b), b); assert.deepEqual(cleanBindings(null), b); assert.deepEqual(cleanBindings({ keys: 3 }), b);
  rebindKey(b, 'jump', 0, 'KeyG');
  const input = createInput(keymapOf(b));
  input.setKey('KeyG', true); input.poll(); assert.ok(input.pressed('jump'));
  assert.equal(input.setKey('Space', true), false, 'Space is free now');
  assert.equal(input.setKey('F3', true), true, 'the tool key stays');
  assert.equal(keyLabel('KeyG'), 'G'); assert.equal(keyLabel('ArrowLeft'), 'LEFT'); assert.equal(keyLabel('Digit4'), '4'); assert.equal(padLabel(0), 'A'); assert.equal(padLabel(20), 'B20');
});
t('bindings: rebinding rules', () => {
  const b = defaultBindings();
  assert.deepEqual(rebindKey(b, 'attack', 0, 'KeyL'), { ok: true, swapped: 'roll', reason: '' });       // L was roll slot 1
  assert.deepEqual(b.keys.attack, ['KeyL', 'KeyZ']); assert.deepEqual(b.keys.roll, ['ShiftLeft', 'KeyJ']);
  assert.equal(rebindKey(b, 'attack', 1, 'KeyL').ok, true); assert.deepEqual(b.keys.attack, ['KeyZ', 'KeyL'], 'the two slots of one action swap');
  assert.equal(rebindKey(b, 'interact', 1, 'KeyU').ok, false, 'PARRY has one key and the slot is empty: no swap is possible');
  assert.deepEqual(b.keys.skill1, ['KeyU']);
  assert.equal(rebindKey(b, 'interact', 1, 'KeyZ').ok, true); assert.deepEqual(b.keys.interact, ['KeyE', 'KeyZ']); assert.deepEqual(b.keys.attack, ['KeyL']);
  assert.equal(rebindKey(b, 'jump', 0, FIXED_KEY).ok, false); assert.equal(rebindKey(b, 'pause', 0, 'KeyX').ok, false);
  assert.equal(rebindKey(b, 'pause', 1, 'KeyX').ok, true); assert.deepEqual(b.keys.pause, ['Escape', 'KeyX']);
  assert.equal(rebindKey(b, 'nope', 0, 'KeyX').ok, false); assert.equal(rebindKey(b, 'jump', 0, 'bad code!').ok, false); assert.equal(rebindKey(b, 'jump', 5, 'KeyX').ok, false);
  assert.deepEqual(rebindPad(b, 'jump', 0, 2), { ok: true, swapped: 'attack', reason: '' }); assert.deepEqual(b.pad.attack, [0]);
  // After any sequence: one action per code, and no action without a key.
  const codes = ['KeyA', 'KeyB', 'Space', 'KeyJ', 'ShiftLeft', 'KeyE', 'Enter', 'KeyP', 'ArrowUp', 'Escape'];
  let s = 12345;
  for (let i = 0; i < 400; i++) { s = (s * 1103515245 + 12345) >>> 0; rebindKey(b, BIND_ACTIONS[s % BIND_ACTIONS.length], (s >> 8) % 2, codes[(s >> 12) % codes.length]); }
  const all = BIND_ACTIONS.flatMap((a) => b.keys[a]);
  assert.equal(new Set(all).size, all.length, 'a key is on one action');
  for (const a of BIND_ACTIONS) assert.ok(b.keys[a].length >= 1 && b.keys[a].length <= 2, a);
  assert.ok(b.keys.pause.includes('Escape'));
  assert.deepEqual(cleanBindings(b), b, 'the result is a clean value');
});

// ---------------------------------------------------------------- gamepad and feed
const fakePad = (down = [], axes = [0, 0, 0, 0], mapping = 'standard') => ({ connected: true, id: 'Fake pad', mapping, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });
t('gamepad: buttons, stick, dead zone, last button, unplug', () => {
  let pads = [null];
  const pad = createGamepad({ getPads: () => pads });
  assert.equal(pad.poll().connected, false);
  pads = [null, fakePad([0, 15])];
  let st = pad.poll();
  assert.ok(st.connected && st.actions.jump && st.actions.right && !st.actions.left && !st.actions.attack);
  assert.equal(st.last, 0);
  assert.equal(pad.poll().last, -1, 'last is the button that went down in this poll');
  pads = [fakePad([], [-0.9, 0.1])]; st = pad.poll(); assert.ok(st.actions.left && !st.actions.up && !st.actions.down && !st.actions.jump);
  pads = [fakePad([], [0.2, 0.2])]; st = pad.poll(); assert.ok(!st.actions.left && !st.actions.right && !st.actions.down, 'dead zone'); assert.equal(st.ax, 0);
  pads = [fakePad([], [0.7, -0.7])]; st = pad.poll(); assert.ok(st.actions.right && st.actions.up);
  pads = [{ ...fakePad(), buttons: fakePad().buttons.map((b, i) => (i === 7 ? { pressed: false, value: 0.8 } : b)) }];
  const b = defaultBindings(); rebindPad(b, 'attack', 0, 7); pad.setBindings(b);
  assert.ok(pad.poll().actions.attack, 'an analog trigger counts past half way');
  pads = [fakePad([2], [0, 0], ''), fakePad([1])]; pad.setBindings(defaultBindings());
  st = pad.poll(); assert.ok(st.actions.roll && !st.actions.attack, 'a pad with the standard mapping is used first');
  pads = []; st = pad.poll(); assert.ok(!st.connected && !st.actions.roll);
  assert.equal(createGamepad({ getPads: () => null }).poll().connected, false);
});
t('feed: pad and touch reach the core input on changes only', () => {
  const input = createInput(), feed = createInputFeed();
  const padA = Object.fromEntries(BIND_ACTIONS.map((a) => [a, false])), touchA = { ...padA };
  input.setKey('ArrowLeft', true);
  feed.apply(input, padA, touchA); input.poll();
  assert.ok(input.down('left'), 'an idle pad does not let go of a held key');
  touchA.jump = true; feed.apply(input, padA, touchA); input.poll(); assert.ok(input.pressed('jump'));
  feed.apply(input, padA, touchA); input.poll(); assert.ok(input.down('jump') && !input.pressed('jump'));
  padA.jump = true; touchA.jump = false; feed.apply(input, padA, touchA); input.poll(); assert.ok(input.down('jump') && !input.released('jump'), 'the two sources are joined');
  padA.jump = false; feed.apply(input, padA, null); input.poll(); assert.ok(input.released('jump'));
  padA.roll = true; feed.apply(input, padA, null); feed.release(input); input.poll(); assert.ok(!input.down('roll'));
  const data = readInput(input);
  assert.equal(data.down.left, true); assert.equal(data.pressed.left, false); assert.equal(Object.keys(data.down).length, BIND_ACTIONS.length);
  const again = readInput(input, data); assert.equal(again, data, 'the same object is filled again');
});

// ---------------------------------------------------------------- touch layout
const VIEWPORTS = [[390, 844], [320, 568], [360, 640], [375, 667], [412, 915], [844, 390], [568, 320], [667, 375], [640, 360], [1024, 768], [800, 600], [768, 1024]];
t('touch: every target is 44 px or more, inside the window, and apart', () => {
  for (const extra of [false, true]) for (const [w, h] of VIEWPORTS) {
    const L = touchLayout(w, h, { extra });
    const boxes = [['stick', L.stick], ...Object.entries(L.buttons)].map(([k, c]) => [k, { x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r, c }]);
    boxes.push(['pause', L.pause]);
    assert.equal(Object.keys(L.buttons).length, extra ? 7 : 4);   // round 11: the shoot button is an extra
    for (const k of ['jump', 'attack', 'roll', 'interact']) assert.ok(L.buttons[k], k);
    for (const [k, b] of boxes) {
      assert.ok(b.w >= MIN_TARGET && b.h >= MIN_TARGET, `${k} is ${b.w} px at ${w}x${h}`);
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${k} leaves the window at ${w}x${h}: ${JSON.stringify(b)}`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i][1], b = boxes[j][1];
      if (a.c && b.c) assert.ok(Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y) >= a.c.r + b.c.r + 4, `${boxes[i][0]} and ${boxes[j][0]} are closer than 4 px at ${w}x${h}`);
      else assert.ok(!hit(a, b), `${boxes[i][0]} touches ${boxes[j][0]} at ${w}x${h}`);
    }
    assert.ok(L.stick.x < w / 2 && L.buttons.jump.x > w / 2, 'stick left, buttons right');
    assert.equal(L.mode, h > w ? 'portrait' : 'landscape');
  }
});
t('touch: in portrait at 390 and 320 the controls are under the picture', () => {
  for (const [w, h] of [[390, 844], [320, 568], [360, 640], [375, 667]]) for (const extra of [false, true]) {
    const L = touchLayout(w, h, { extra });
    const canvasBottom = (h + w * 270 / 480) / 2;         // the page centres a 16:9 canvas of the window's width
    const tops = [L.stick.y - L.stick.r, ...Object.values(L.buttons).map((c) => c.y - c.r)];
    assert.ok(Math.min(...tops) >= canvasBottom, `${w}x${h} extra ${extra}: a control at ${Math.min(...tops)} covers the picture (bottom ${canvasBottom})`);
    const canvasTop = (h - w * 270 / 480) / 2;
    assert.ok(L.pause.y + L.pause.h <= canvasTop, 'the pause button is over the picture');
  }
});
t('touch: device check', () => {
  assert.equal(isTouchDevice(null), false);
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 0 }, matchMedia: () => ({ matches: false }) }), false);
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 5 } }), true);
  assert.equal(isTouchDevice({ navigator: { maxTouchPoints: 0 }, matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }) }), true);
  assert.equal(isTouchDevice({ navigator: {}, ontouchstart: null }), true);
});

console.log(`\nui: ${n} tests passed`);

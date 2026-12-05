// ui/gearview.js: lane ITEMS2. What the player sees of the items, outside main.js:
//   in the room   the new items' effects, held shapes, the decoy's silhouette and their floor looks (rig draw)
//   the card      ui/card.js in a DOM canvas of its own: over a floor item (standing on it, or the mouse on it),
//                 a HUD slot (mouse hover; on touch one of four small slot chips held down: reading never presses an
//                 action button) or a safehouse offer. It looks for a place that covers neither the hero, an enemy,
//                 the item, the HUD, the touch controls nor a story bubble; in a fight it shrinks to the compact
//                 card (or hides); it is hidden in menus, boss intros, room wipes and death, takes no input and
//                 never pauses anything
//   the armory    ui/armory.js, the codex's ARMORY tab; which items have been met is kept in its own save
//
//   const gv = createGearView({ sys, game, state, canvas, hero, enemyContent(), run(), palette(), demoRigs, internalW, harness })
//   gv.submit(tick)  gv.pod(id, fallback)  gv.bossFields(boss)  gv.frame(view)  gv.reserve()  gv.preview()

import { LAYER, ACTION, TEAM, ENTITY } from '../contracts.js';
import { ICON } from './icons.js';
import * as save from '../core/save.js';
import { ITEM_INFO, hasItem } from '../game/items.js';
import { gearRigDefs, pickupRigDefs } from '../game/gearrigs.js';
import { arsenalRigDefs } from '../game/arsenal.js';
import { createDemo } from './demo.js';
import { createSurface, fill, frame, icon } from './raster.js';
import { CARD, paintCard } from './card.js';
import { createArmory } from './armory.js';

const SLOT_KEY = 'FKJEQR';                     // the HUD's round slots, by key cap (ui/hud.js slotRects)
const CHIP_MS = 120;                           // a slot chip held this long shows its item's card
const CHIPS = ['melee', 'ranged', 'skill1', 'skill2'];
const NEAR = 260;                              // CSS px: how far from the hero the card may sit before a farther place is tried
const FIGHT_HOLD = 45;                         // frames the compact card stays after the last enemy lost interest
const SHOP_K = { wide: 2, phone: 1, portrait: 1.15 };

export function createGearView(deps) {
  const { sys, canvas } = deps;
  const rigDefs = gearRigDefs(), podDefs = pickupRigDefs();
  const rigs = {}, pods = {};
  for (const k in rigDefs) rigs[k] = sys.rigDraw.registerRig(rigDefs[k]);
  for (const k in podDefs) pods[k] = sys.rigDraw.registerRig(podDefs[k]);
  const oneBone = new Float32Array([0, 0, 1, 0]), mirror = new Float32Array([0, 0, -1, 0]), spin = new Float32Array([0, 0, 1, 0]);

  // ---- the room
  function thing(kind, x, y, ang, facing, glow) {
    const rd = sys.rigDraw;
    if (kind === 'decoy') {
      const d = sys.gear.decoy;
      if (d.bones && (glow >= 1 || (tickNow & 7) !== 0)) rd.submit(deps.hero.rigHandle, d.bones, Math.round(d.x), Math.round(d.y), d.facing, LAYER.PICKUP, 0, 0, sys.palette.rampId('neon_cyan'), 0, glow >= 1 ? 7 : 3);
      return;
    }
    const h = rigs[kind];
    if (h === undefined) return;
    const em = glow >= 1 ? 3 : 0;
    if (ang !== 0) { spin[2] = Math.cos(ang); spin[3] = Math.sin(ang); rd.submit(h, spin, Math.round(x), Math.round(y), 1, LAYER.PICKUP, 0, 0, 0, 0, em); }
    else rd.submit(h, facing < 0 ? mirror : oneBone, Math.round(x), Math.round(y), facing, LAYER.PICKUP, 0, 0, 0, 0, em);
  }
  let tickNow = 0;

  // ---- what has been met
  let met = new Set();
  try { const rec = save.loadSave('armory', { ids: [] }); met = new Set(Array.isArray(rec.ids) ? rec.ids.filter((i) => ITEM_INFO[i]) : []); } catch (_) { /* storage may be blocked */ }
  let metDirty = false;
  function mark(id) { if (id && ITEM_INFO[id] && !met.has(id)) { met.add(id); metDirty = true; } }
  function scan() {
    if (deps.game.mode !== 'run') return;
    const S = sys.loadout.state;
    mark(S.melee); mark(S.ranged); mark(S.skill1); mark(S.skill2);
    for (let i = 0; i < S.drops.length; i++) mark(S.drops[i].id);
    if (sys.screens.active === 'safehouse') for (let i = 0; i < S.stock.length; i++) mark(S.stock[i].id);
    if (metDirty) { metDirty = false; try { save.writeSave('armory', { ids: [...met] }); } catch (_) { /* blocked */ } if (armory) armory.refresh(); }
  }

  // ---- the demo and the card
  let demo = null, el = null, surf = null, armory = null, paletteSeen = null;
  let mouseX = -1, mouseY = -1, mouseMoved = false;
  let chipBox = null, chipHeld = -1, chipAt = 0, fightT = 0, fighting = false, frameN = 0, movedAt = -99;
  const chips = [];
  let shown = null;                              // { id, mode, layout, k, x, y, w, h, model }
  let lastT = 0, acc = 0, paintAge = 9, lastSig = '', shopRow = 0, obstaclesNow = [], wantNow = null, hiddenWhy = '';
  window.addEventListener('mousemove', (e) => { mouseMoved = mouseMoved || e.clientX !== mouseX || e.clientY !== mouseY; mouseX = e.clientX; mouseY = e.clientY; });
  document.addEventListener('mouseleave', () => { mouseX = mouseY = -1; });
  window.addEventListener('touchstart', () => { mouseX = mouseY = -1; }, { capture: true, passive: true });

  function makeDemo() {
    if (demo) return demo;
    const content = deps.enemyContent().brawler, rat = deps.enemyContent().rat;
    demo = createDemo({ heroRig: deps.hero.rig, heroClips: deps.hero.clips, dummy: { rig: content.rig, clips: content.clips }, small: { rig: rat.rig, clips: rat.clips }, palette: sys.palette,
      rigs: { gear: rigDefs, arsenal: arsenalRigDefs(), drone: deps.demoRigs.drone, mine: deps.demoRigs.mine, grenade: deps.demoRigs.grenade } });
    return demo;
  }
  function element() {
    if (el) return el;
    el = document.createElement('canvas');
    el.id = 'pv-card';
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:11;display:none;pointer-events:none;image-rendering:pixelated;filter:drop-shadow(0 3px 8px rgba(0,0,0,0.6))';
    document.body.appendChild(el);
    return el;
  }
  function hide(why) { hiddenWhy = why || ''; shown = null; wantNow = null; if (el) el.style.display = 'none'; }

  const touchOn = () => !!(sys.menus.touch && sys.menus.touch.active);
  const skillsFull = (S) => !!(S.skill1 && S.skill2);

  /** What a floor item (or an offer) would replace, and the keys that choose it. */
  function against(id, shop) {
    const S = sys.loadout.state, slot = ITEM_INFO[id].slot;
    if (slot === 'melee') return { vs: [S.melee], keys: ['E'] };
    if (slot === 'ranged') return { vs: [S.ranged], keys: ['E'] };
    if (shop) return { vs: S.skill2 ? [S.skill2] : [], keys: ['E'] };       // the vendor puts a skill in slot 2
    if (skillsFull(S)) return { vs: [S.skill1, S.skill2], keys: ['Q', 'E'] };
    return { vs: [], keys: ['E'] };
  }

  // ---- geometry, all in CSS px of the page
  let rect = null, kc = 1;                       // the game canvas, and CSS px per backbuffer px
  function geometry() { rect = canvas.getBoundingClientRect(); kc = sys.ui.backW > 0 ? rect.width / sys.ui.backW : 1; }
  const fromBack = (x, y, w, h, why) => ({ x: rect.left + x * kc, y: rect.top + y * kc, w: w * kc, h: h * kc, why });
  function worldBox(v, x, y, w, h, why) {
    const L = sys.ui.layer, bx = L.viewToBackX(x - v.camX), by = L.viewToBackY(y - v.camY);
    const bx1 = L.viewToBackX(x + w - v.camX), by1 = L.viewToBackY(y + h - v.camY);
    return fromBack(bx, by, bx1 - bx, by1 - by, why);
  }
  const inside = (r, x, y, pad) => x >= r.x - pad && y >= r.y - pad && x < r.x + r.w + pad && y < r.y + r.h + pad;
  const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  function slotItem(key) { const S = sys.loadout.state; return key === 'J' ? S.melee : key === 'K' ? S.ranged : key === 'Q' ? S.skill1 : key === 'E' ? S.skill2 : ''; }

  // ---- touch: the HUD's slots as four small chips of their own. Holding one only reads it; the action buttons
  // stay for acting (and for charging).
  function buildChips() {
    chipBox = document.createElement('div');
    chipBox.id = 'pv-chips';
    chipBox.dataset.armory = '1';                // ui/touch.js leaves these touches alone
    chipBox.style.cssText = 'position:fixed;left:0;top:0;z-index:10;display:none';
    CHIPS.forEach((slot, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = 18;
      c.dataset.slot = slot;
      c.style.cssText = 'position:fixed;display:none;image-rendering:pixelated;touch-action:none;opacity:0.9';
      const on = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); chipHeld = i; chipAt = performance.now(); };
      const off = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); if (chipHeld === i) chipHeld = -1; };
      c.addEventListener('touchstart', on, { passive: false });
      c.addEventListener('touchend', off, { passive: false });
      c.addEventListener('touchcancel', off, { passive: false });
      c.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { passive: false });
      for (const n of ['mousedown', 'mouseup', 'click', 'contextmenu']) c.addEventListener(n, (e) => { e.preventDefault(); e.stopPropagation(); });
      chipBox.appendChild(c);
      chips.push({ el: c, slot, id: '', on: null, rect: null });
    });
    document.body.appendChild(chipBox);
    window.addEventListener('blur', () => { chipHeld = -1; });
  }
  function updateChips() {
    const run = deps.run(), pl = sys.player;
    const show = touchOn() && !!pl && !pl.dead && !!sys.ui.layer && !sys.menus.active && !sys.screens.active && !deps.game.won && !(deps.game.mode === 'run' && run && run.busy);
    if (!show) { chipHeld = -1; if (chipBox) chipBox.style.display = 'none'; for (const c of chips) c.rect = null; return; }
    if (!chipBox) buildChips();
    geometry();
    chipBox.style.display = 'block';
    const portrait = window.innerHeight > window.innerWidth, S = portrait ? 36 : 30, v = sys.hud.blocks.vitals;
    const vit = v[2] > 0 ? fromBack(v[0], v[1], v[2], v[3]) : { x: 8, y: 6, w: 0, h: 40 };
    const x0 = Math.round(portrait ? 8 : Math.max(6, vit.x)), y0 = Math.round(portrait ? rect.bottom + 8 : vit.y + vit.h + 5);
    const L = sys.loadout.state;
    let n = 0;
    chips.forEach((c, i) => {
      const id = L[c.slot] || '', held = chipHeld === i;
      if (!ITEM_INFO[id]) { c.rect = null; c.el.style.display = 'none'; return; }
      if (c.id !== id || c.on !== held) {
        c.id = id; c.on = held;
        const s = createSurface(18, 18), ic = ICON[ITEM_INFO[id].icon], iw = sys.font.icons[ic * 4 + 2], ih = sys.font.icons[ic * 4 + 3];
        fill(s, 0, 0, 18, 18, held ? 0x2a3a58 : 0x0d1422, 0.85); frame(s, 0, 0, 18, 18, held ? 0xffd75a : 0x4a6080);
        icon(s, sys.font, ic, (18 - Math.min(iw, 18)) >> 1, (18 - Math.min(ih, 18)) >> 1, 1);
        c.el.getContext('2d').putImageData(new ImageData(s.data, 18, 18), 0, 0);
      }
      const x = x0 + n * (S + 6);
      n++;
      c.rect = { x, y: y0, w: S, h: S };
      const st = c.el.style;
      st.display = 'block'; st.left = x + 'px'; st.top = y0 + 'px'; st.width = st.height = S + 'px';
    });
  }

  /** The item the player is asking about right now, or null. */
  function pick(v) {
    const lo = sys.loadout.state, screens = sys.screens;
    if (screens.active === 'safehouse') {
      const stock = lo.stock;
      if (!stock.length) return null;
      const rows = screens.rows();
      // a mouse that moves onto a row selects it, so the card and Enter always speak of the same offer
      if (!touchOn() && mouseMoved && mouseX >= 0) for (let i = 0; i < rows.length; i++) if (rows[i].w > 0 && inside(fromBack(rows[i].x, rows[i].y, rows[i].w, rows[i].h), mouseX, mouseY, 0)) screens.select(i);
      mouseMoved = false;
      const k = screens.cursor < stock.length ? screens.cursor : -1;
      if (k >= 0) shopRow = k;
      if (shopRow >= stock.length) shopRow = 0;
      const s = stock[shopRow];
      return { id: s.id, mode: 'shop', price: s.sold ? 'SOLD' : s.price + ' BITS', ...against(s.id, true) };
    }
    if (screens.active) return null;
    const touch = touchOn();
    if (!touch && mouseX >= 0) {
      const sr = sys.hud.slotRects;
      for (let i = 0; i < SLOT_KEY.length; i++) {
        if (!(sr[i * 3 + 2] > 0)) continue;
        const r = fromBack(sr[i * 3], sr[i * 3 + 1], sr[i * 3 + 2], sr[i * 3 + 2]);
        const id = slotItem(SLOT_KEY[i]);
        if (id && inside(r, mouseX, mouseY, 2)) return { id, mode: 'slot', vs: [], keys: [], target: r };
      }
      for (let i = 0; i < lo.drops.length; i++) {
        const d = lo.drops[i];
        if (!ITEM_INFO[d.id]) continue;
        const r = worldBox(v, d.x - 11, d.y - 27, 22, 28);
        if (inside(r, mouseX, mouseY, 3)) return { id: d.id, mode: i === lo.focus ? 'floor' : 'hover', drop: i, target: r, ...against(d.id) };
      }
    }
    if (touch && chipHeld >= 0 && chips[chipHeld].rect && performance.now() - chipAt >= CHIP_MS) return { id: chips[chipHeld].id, mode: 'held', vs: [], keys: [], target: chips[chipHeld].rect };
    if (lo.focus >= 0 && lo.focus < lo.drops.length) {
      const d = lo.drops[lo.focus];
      if (ITEM_INFO[d.id]) return { id: d.id, mode: 'floor', drop: lo.focus, ...against(d.id) };
    }
    return null;
  }

  /** Why no card may show now, or ''. */
  function blocked() {
    const pl = sys.player, run = deps.run();
    if (!pl || !sys.ui.layer) return 'boot';
    if (sys.menus.active) return 'menu';
    if (deps.game.won) return 'won';
    if (sys.screens.active && sys.screens.active !== 'safehouse') return 'screen';
    if (sys.screens.active) return '';
    if (pl.dead) return 'dead';
    if (sys.boss && sys.boss.stateName === 'intro') return 'boss intro';
    if (deps.game.mode === 'run' && run && (run.busy || run.iris > 0.02)) return 'wipe';
    return '';
  }

  /** Everything the card must not cover. */
  function obstacles(v, want) {
    const out = [];
    if (sys.screens.active === 'safehouse') {
      for (const r of sys.screens.rows()) if (r.w > 0) out.push(fromBack(r.x, r.y, r.w, r.h, 'row'));
      const p = sys.screens.panelRect;
      if (p[2] > 0) out.push(fromBack(p[0], p[1], p[2], p[3], 'panel'));
      return out;
    }
    const pl = sys.player, B = sys.hud.blocks, ui = sys.ui;
    out.push(worldBox(v, pl.x - 15, pl.y - 42, 30, 46, 'hero'));
    for (const k of ['vitals', 'map', 'slots', 'boss', 'prompt', 'banner', 'money']) { const b = B[k]; if (b[2] > 0) out.push(fromBack(b[0], b[1], b[2], b[3], k)); }
    if (want && want.drop !== undefined) { const d = sys.loadout.state.drops[want.drop]; if (d) out.push(worldBox(v, d.x - 10, d.y - 25, 20, 26, 'item')); }
    const sp = sys.speech && sys.speech.rect;
    if (sp && sp[2] > 0) out.push(fromBack(sp[0], sp[1], sp[2], sp[3], 'speech'));
    if (touchOn()) {
      const L = sys.menus.touch.layout();
      for (const b of L.buttons) if (b.shown) out.push({ x: b.x - b.r - 4, y: b.y - b.r - 4, w: 2 * b.r + 8, h: 2 * b.r + 8, why: 'button ' + b.id });
      const s = L.stick; out.push({ x: s.x - s.r - 2, y: s.y - s.r - 2, w: 2 * s.r + 4, h: 2 * s.r + 4, why: 'stick' });
      for (const c of chips) if (c.rect) out.push({ ...c.rect, why: 'chip' });
    }
    // every live enemy on screen: the card never lies over one
    const cb = sys.combat, acts = sys.actors;
    for (let i = 0; i < cb.count; i++) {
      const t = cb.list[i];
      if (!cb.alive[t] || cb.team[t] !== TEAM.ENEMY) continue;
      const a = cb.actorOf[t], boss = cb.kind[t] === ENTITY.BOSS;
      let r;
      if (boss && sys.boss) r = worldBox(v, sys.boss.x - 30, sys.boss.y - 72, 60, 74, 'enemy');
      else if (a >= 0) r = worldBox(v, acts.x[a] - 5, acts.y[a] - 6, acts.w[a] + 10, acts.h[a] + 10, 'enemy');
      else { cb.center(t, centre); r = worldBox(v, centre[0] - 12, centre[1] - 18, 24, 36, 'enemy'); }
      out.push(r);
    }
    return out;
  }
  const centre = new Float32Array(2);

  /** Find a card that fits somewhere clear: in a calm room the largest one near the hero and its subject, in a
   *  fight the compact one at a steady spot. Null when nothing fits (it hides). */
  function place(v, want, obs, fight) {
    const vw = window.innerWidth, vh = window.innerHeight, dpr = window.devicePixelRatio || 1, portrait = vh > vw;
    const kMax = vw >= 1300 && vh >= 620 ? 2 : portrait ? 1.5 : 1.34;
    const ks = [];
    for (const k of [2, 1.67, 1.5, 1.34, 1.25, 1.15, 1.05, 1, 0.9]) { if (k > kMax) continue; const q = Math.max(1, Math.floor(k * dpr + 1e-6)) / dpr; const use = dpr <= 1.01 ? k : q; if (use <= kMax + 1e-6 && use >= 0.85 && !ks.includes(use)) ks.push(use); }
    const free = (r) => r.x >= 3 && r.y >= 3 && r.x + r.w <= vw - 3 && r.y + r.h <= vh - 3 && !obs.some((o) => meets(r, o));
    const hero = obs.find((o) => o.why === 'hero') || { x: vw / 2, y: vh / 2, w: 0, h: 0 };
    const target = want.target || obs.find((o) => o.why === 'item') || hero;
    const gap = (r, s) => Math.hypot(Math.max(s.x - r.x - r.w, 0, r.x - s.x - s.w), Math.max(s.y - r.y - r.h, 0, r.y - s.y - s.h));
    const subject = want.target || hero;
    // keep the card where it is while that stays clear and close: it must not jump about as the hero shifts, nor
    // hop from drop to drop as he walks along a row of them
    if (shown && shown.fight === fight && shown.mode !== 'shop' && free(shown) && (fight || shown.layout !== 'mini') &&
        ((shown.id === want.id && shown.mode === want.mode) || (shown.mode === want.mode && gap(shown, subject) < NEAR / 2))) return shown;
    const tx = target.x + target.w / 2;
    const clamp = (x, y, w, h) => ({ x: Math.round(Math.max(3, Math.min(vw - w - 3, x))), y: Math.round(Math.max(3, Math.min(vh - h - 3, y))), w, h });
    const under = rect.bottom;                                   // portrait: below the picture, over no one
    const anchorsFor = (w, h) => {
      const a = [];
      if (want.mode === 'slot') a.push([tx - w / 2, target.y - h - 8], [vw - w - 8, target.y - h - 8]);
      if (want.mode === 'held') a.push([target.x, target.y + target.h + 8]);
      if (portrait) a.push([(vw - w) / 2, under + 58], [(vw - w) / 2, under + 6]);
      return a;
    };
    const tryAt = (layout, k, anchors, near) => {
      const w = CARD[layout].w * k, h = CARD[layout].h * k;
      for (const [x, y] of anchors) { const r = clamp(x, y, w, h); if (free(r) && gap(r, subject) <= near) return { ...r, layout, k, fight }; }
      return null;
    };
    const search = (layout, k, near) => {                         // everywhere, nearest to the subject first
      const w = CARD[layout].w * k, h = CARD[layout].h * k;
      let best = null, bd = 1e18;
      for (let y = 3; y + h <= vh - 3; y += 9) for (let x = 3; x + w <= vw - 3; x += 9) {
        const d = (x + w / 2 - tx) ** 2 + (y + h / 2 - (target.y - h / 2)) ** 2;
        if (d >= bd) continue;
        const r = { x, y, w, h };
        if (gap(r, subject) <= near && free(r)) { best = r; bd = d; }
      }
      return best ? { ...best, layout, k, fight } : null;
    };
    if (!fight) {
      for (const near of [NEAR, 1e9]) for (const k of ks) for (const layout of ['tall', 'wide']) {
        if (near < 1e9 && k < 1 && layout === 'tall') continue;
        const w = CARD[layout].w * k, h = CARD[layout].h * k;
        const anchors = anchorsFor(w, h);
        // beside him with room to spare first, so a few steps along a row of drops do not push it away
        anchors.push([tx - w / 2, Math.min(target.y, hero.y) - h - 10]);
        for (const off of [72, 28]) anchors.push([hero.x - w - off, hero.y + hero.h - h], [hero.x + hero.w + off, hero.y + hero.h - h]);
        const got = tryAt(layout, k, anchors, portrait || want.mode === 'slot' || want.mode === 'held' ? 1e9 : near) || search(layout, k, near);
        if (got) return got;
      }
    } else if (portrait) {
      for (const k of ks) { const w = CARD.tall.w * k, h = CARD.tall.h * k; if (under + 6 + h > vh - 3) continue; const got = tryAt('tall', k, [[(vw - w) / 2, under + 58], [(vw - w) / 2, under + 6]], 1e9); if (got && got.y >= under) return got; }
    }
    // the compact card, at fixed spots so it does not wander after the fighters
    for (const k of ks.filter((q) => q <= 1.5)) {
      const w = CARD.mini.w * k, h = CARD.mini.h * k;
      const anchors = anchorsFor(w, h);
      anchors.push([(vw - w) / 2, rect.top + 6], [(vw - w) / 2, rect.top + rect.height * 0.14], [(vw - w) / 2, rect.bottom - h - 6], [8, rect.top + rect.height * 0.27], [vw - w - 8, rect.top + rect.height * 0.3]);
      const got = tryAt('mini', k, anchors, 1e9);
      if (got) return got;
    }
    return fight ? null : search('mini', ks[ks.length - 1], 1e9);
  }

  /** The safehouse card's place: the strip runscreens leaves free for it. */
  function placeShop() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const r = shopSize();
    if (!r) return null;
    if (r.portrait) return { x: Math.round((vw - r.w) / 2), y: Math.round(vh - r.h - 6), w: r.w, h: r.h, layout: 'tall', k: r.k };
    return { x: Math.round(vw - r.w - 6), y: Math.round(Math.max(6, (vh - r.h) / 2)), w: r.w, h: r.h, layout: 'tall', k: r.k };
  }
  function shopSize() {
    const vw = window.innerWidth, vh = window.innerHeight, portrait = vh > vw, dpr = window.devicePixelRatio || 1;
    let k = portrait ? SHOP_K.portrait : vw >= 1300 && vh >= 620 ? SHOP_K.wide : SHOP_K.phone;
    if (dpr > 1.01) k = Math.max(1, Math.floor(k * dpr)) / dpr;
    const w = CARD.tall.w * k, h = CARD.tall.h * k;
    if (!portrait && vw - w < 430) return null;
    return { w, h, k, portrait };
  }

  function paint(model) {
    const e = element();
    if (!surf || surf.w !== CARD[model.layout].w || surf.h !== CARD[model.layout].h) surf = createSurface(CARD[model.layout].w, CARD[model.layout].h);
    paintCard(surf, model, { font: sys.font, demo: makeDemo() });
    if (e.width !== surf.w || e.height !== surf.h) { e.width = surf.w; e.height = surf.h; }
    e.getContext('2d').putImageData(new ImageData(surf.data, surf.w, surf.h), 0, 0);
  }

  function clockTicks() {
    const now = performance.now();
    if (deps.harness) { lastT = now; return 0; }
    acc += Math.min(100, now - lastT) * 0.06; lastT = now;
    const n = Math.min(4, Math.floor(acc));
    acc -= Math.floor(acc);
    return n;
  }

  function update(v) {
    const pal = deps.palette();
    if (pal !== paletteSeen) { paletteSeen = pal; if (demo) demo.painter.reset(); }
    scan();
    frameN++;
    updateChips();
    // a fight: someone is after the hero (or the boss is up); held a moment so the card does not flicker
    const inFight = !!(sys.ai && sys.ai.aggroCount > 0) || !!(sys.boss && sys.boss.alive && sys.boss.stateName !== 'intro');
    fightT = inFight ? FIGHT_HOLD : Math.max(0, fightT - 1);
    fighting = fightT > 0 && !sys.screens.active;
    const n = clockTicks();
    // the armory page
    const inArmory = sys.menus.active === 'codex' && sys.codex && sys.codex.armory;
    if (inArmory && !armory) {
      armory = createArmory({ font: sys.font, found: (id) => met.has(id), carried: (slot) => { const S = sys.loadout.state; return slot === 'melee' ? S.melee : slot === 'ranged' ? S.ranged : S.skill1; },
        onCodex: () => { sys.codex.tapCode(20); }, onBack: () => { sys.input.setVirtual(ACTION.PAUSE, true); sys.input.setVirtual(ACTION.PAUSE, false); } });
      sys.codex.onArmoryKey = (dir) => (sys.codex.armory ? armory.key(dir) : false);
    }
    if (armory) {
      armory.show(!!inArmory);
      if (inArmory) { hide('armory'); const d = makeDemo(); armory.frame(d); if (n) d.tick(n); return; }
    }
    const why = blocked();
    if (why) return hide(why);
    geometry();
    const want = pick(v);
    if (!want || !hasItem(want.id)) return hide('nothing');
    wantNow = want;
    const obs = obstacles(v, want);
    obstaclesNow = obs;
    let at = want.mode === 'shop' ? placeShop() : place(v, want, obs, fighting);
    // in a fight a card that has just moved does not chase round the screen: it waits a moment
    if (at && fighting && at !== shown && frameN - movedAt < 20 && (!shown || shown.x !== at.x || shown.y !== at.y)) at = null;
    if (!at) return hide(fighting ? 'fight' : 'no room');
    if (!shown || shown.x !== at.x || shown.y !== at.y) movedAt = frameN;
    const d = makeDemo();
    d.set(want.id);
    if (n) d.tick(n);
    paintAge += n || 0;
    const model = { id: want.id, layout: at.layout, vs: want.vs || [], keys: want.keys || [], mode: want.mode, price: want.price, touch: touchOn() };
    const sig = want.id + want.mode + at.layout + model.vs.join() + (want.price || '') + model.touch;
    const e = element();
    if (sig !== lastSig || paintAge >= 2 || deps.harness) { lastSig = sig; paintAge = 0; paint(model); }
    shown = { id: want.id, mode: want.mode, layout: at.layout, fight: !!at.fight, k: at.k, x: at.x, y: at.y, w: at.w, h: at.h, model };
    hiddenWhy = '';
    const s = e.style;
    s.display = 'block'; s.left = at.x + 'px'; s.top = at.y + 'px'; s.width = at.w + 'px'; s.height = at.h + 'px';
  }

  return {
    get demo() { return makeDemo(); },
    get armory() { return armory; },
    /** Merge: what of the item views is on screen this frame, CSS px, for the tutorial card to keep clear of
     *  (the player asked for these, so the lesson is the one that steps aside). add(x, y, w, h). */
    eachRect(add) {
      if (shown && el && el.style.display !== 'none') add(shown.x, shown.y, shown.w, shown.h);
      for (let i = 0; i < chips.length; i++) { const r = chips[i].rect; if (r) add(r.x, r.y, r.w, r.h); }
    },
    met,
    mark,
    submit(tick) { tickNow = tick; sys.gear.forEachDraw(thing); },
    pod(id, fallback) { const h = pods[id]; return h === undefined ? fallback : h; },
    /** Before the boss thinks: a stasis field slows her, a fresh decoy draws her aim. */
    bossFields(b) {
      const g = sys.gear;
      b.slow = g.timeScale(b.x, b.y - 30, 2, b.id);
      if (g.bossLured(b.x, b.y - 20)) b.setLure(g.lureRect[0] + 5, g.lureRect[1] + 14); else b.setLure();
    },
    frame(v) {
      try { update(v); } catch (e) { hide('error'); if (!this.error) { this.error = String(e && e.stack || e); console.error('preview: ' + this.error); } }
    },
    error: '',
    /** Room runscreens leaves for the offer's card, backbuffer px. */
    reserve() {
      const r = shopSize(), out = { right: 0, bottom: 0 };
      if (!r || !sys.loadout.state.stock.length) return out;
      geometry();
      if (r.portrait) out.bottom = Math.round((r.h + 10) / kc); else out.right = Math.round((r.w + 12) / kc);
      return out;
    },
    preview() {
      return {
        card: shown ? { id: shown.id, mode: shown.mode, layout: shown.layout, k: shown.k, rect: { x: shown.x, y: shown.y, w: shown.w, h: shown.h }, vs: shown.model.vs, keys: shown.model.keys, visible: !!el && el.style.display !== 'none' } : null,
        want: wantNow ? wantNow.id : '', hidden: hiddenWhy, obstacles: obstaclesNow, demo: demo ? demo.info() : null, armory: armory ? armory.layout() : null, found: [...met],
        fight: fighting, chips: chips.filter((c) => c.rect).map((c) => ({ slot: c.slot, id: c.id, ...c.rect })),
      };
    },
  };
}

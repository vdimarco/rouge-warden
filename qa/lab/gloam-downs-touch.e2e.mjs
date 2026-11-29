// Gloam Downs' touch controls in a real browser (public/lab/gloam-downs/?run&test), on software WebGL 2 (openspec/changes/gloam-downs-touch):
//   two thumbs: real touches through CDP Input.dispatchTouchEvent in a mobile context, two fingers with their own ids, as a phone sends
//     them. The stick held with each button (Attack, Roll, Jump, Ability 1, Ability 2, Heal, Off-hand) in both orders keeps both held
//     and the button acts; lifting the button keeps the stick walking; two buttons at once both act; two fingers on one button and one
//     lifted keeps it held; a finger that starts on a button never moves the stick or the view; a finger that starts on the view never
//     presses a button; a touch 8 px off a button's drawn edge presses it and does not turn the view; a finger still down after the
//     window lost focus moves the lamplighter again when it moves;
//   six layouts (320x640, 390x844, 360x640, 844x390, 800x600, 1280x720 with touch): Attack 80 px or more, the others 60 px or more,
//     8 px or more apart, inside the screen, on nothing else (HUD, tools, Lab bar, gear row, each other); on an upright phone every
//     button right of the half-way line; the stick resting at the bottom left on nothing; in the Lamp-room the Use prompt on no button,
//     not on the stick, and inside the screen; the resting stick on no gear row or tool; each button's word inside its disc at 10 px
//     or more; the Use prompt not on the gear row;
//   the first-run hint: at every layout inside the screen and on no HUD, gear row, tool, stick or button, and never on the Use prompt;
//   the desktop: at 1280x720 with no touch no touch button and no stick show, and keys and the mouse still move and swing.
// Each check prints PASS or FAIL and the run goes on; it exits 1 if any failed. Screenshots go to SHOTS (a folder) when it is set.
// Needs this tree served:   python3 -m http.server 8765 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-touch.e2e.mjs   (SITE_URL to point elsewhere, SHOTS=<dir>, ONLY=layout,hall,coach,touch,desk)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
const ONLY = process.env.ONLY;
const part = k => !ONLY || ONLY.split(',').includes(k);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ executablePath, args: GL });
let passed = 0;
const failed = [];
const check = (ok, name, data) => {
  const line = name + (data !== undefined ? ' ' + JSON.stringify(data) : '');
  if (ok) { passed++; console.log('PASS ' + line); } else { failed.push(line); console.log('FAIL ' + line); }
  return ok;
};
const G = (page, fn, arg) => page.evaluate(fn, arg);
// health kept full and cooldowns empty, so a foe or a cooldown cannot spoil an input check
const tick = (page, s, held = 'live') => G(page, ([s, h]) => { window.__gloam.set?.({ hp: 9999 }); return window.__gloam.tick(s, h); }, [s, held]);
const SAVE = { v: 4, seen: true, bank: 0 };
const BTN = { attack: '#bAttack', roll: '#bRoll', jump: '#bJump', ab1: '#bAb1', ab2: '#bAb2', heal: '#bHeal', off: '#bOff' };

async function open(vp, where, touch = true, hint = false) {
  const ctx = await browser.newContext({ viewport: vp, ...(touch ? { hasTouch: true, isMobile: true } : {}), deviceScaleFactor: 1 });
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(o => { try { localStorage.setItem('gloam-downs.run.v4', JSON.stringify(o)); if (!o.hint) localStorage.setItem('gloam-downs.touch-hint', '1'); } catch {} }, { ...SAVE, hint });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (where === 'hall') {
    await page.goto(`${SITE}/lab/gloam-downs/?run&test&hall`);
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.state().place === 'lamproom', null, { timeout: 240000 });
  } else {
    await page.goto(`${SITE}/lab/gloam-downs/?run&test&seed=7`);
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.run()?.mode === 'lamp', null, { timeout: 240000 });
    if (touch) await page.tap('#bLampBegin'); else await page.click('#bLampBegin');
    await page.waitForFunction(() => window.__gloam.run().mode === 'play', null, { timeout: 240000 });
    await G(page, () => window.__gloam.set({ abilities: [{ id: 'bomb' }, { id: 'flare' }], cool: [0, 0] }));
    await G(page, () => window.__gloam.gear?.({ offhand: { id: 'sling' } }));
    // past the place's name card
    await tick(page, 3.2, {});
  }
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  // every touchStart and touchMove lists all the fingers on the glass; a touchEnd lists the fingers that lift
  const send = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 6, radiusY: 6, force: 1 })) });
  return { ctx, page, errors, send };
}

// the rects of the controls (null when not shown)
const rects = page => G(page, () => {
  const shown = el => el && !el.hidden && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const R = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const out = {};
  const sel = { coach: '#coach', attack: '#bAttack', roll: '#bRoll', jump: '#bJump', ab1: '#bAb1', ab2: '#bAb2', heal: '#bHeal', off: '#bOff', stick: '#stick', use: '#bUse', hud: '#hud', tools: '#tools', back: '.labbar .back', menu: '#menu', gear: '#gear', where: '#where', life: '#life', count: '#count' };
  for (const [k, s] of Object.entries(sel)) { const el = document.querySelector(s); out[k] = shown(el) ? R(el) : null; }
  out.live = window.__gloam.inputs ? document.getElementById('stick').classList.contains('live') : false;
  out.vw = innerWidth; out.vh = innerHeight;
  return out;
});
const centre = r => [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2)];
const over = (a, b) => a && b && a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const inside = (r, w, h) => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5;
const gapOf = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) - a.w / 2 - b.w / 2;
const snap = page => G(page, () => {
  const s = window.__gloam.state(), r = window.__gloam.run();
  return { x: s.x, z: s.z, y: s.y, ground: s.ground, move: s.act?.move ?? null, yaw: s.cam?.yaw ?? 0, ab: (r?.abilities || []).map(a => (a ? +(a.left || 0).toFixed(2) : null)),
    in: held(), live: shownStick(), on: [...document.querySelectorAll('.act.on, .jump.on')].map(b => b.id) };
  // a page from before this change has no inputs hook and no resting stick: what is held is read from the pressed buttons and the shown
  // stick there, so this check can run on it too
  function shownStick() { const e = document.getElementById('stick'); return window.__gloam.inputs ? e.classList.contains('live') : !e.hidden; }
  function held() {
    if (window.__gloam.inputs) return window.__gloam.inputs();
    const ids = { bAttack: 'attack', bRoll: 'roll', bJump: 'jump', bAb1: 'ab1', bAb2: 'ab2', bHeal: 'heal', bOff: 'off' }, o = { mx: shownStick() ? 1 : 0, mz: 0 };
    for (const [id, n] of Object.entries(ids)) o[n] = !!document.getElementById(id)?.classList.contains('on');
    return o;
  }
});
const dist = (a, b) => +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2);
const tilted = s => !!s.in && Math.hypot(s.in.mx, s.in.mz) > 0.3;
async function settle(page) {
  await tick(page, 1.0, {});
  await G(page, () => { const p = window.__gloam.points(); if (p) window.__gloam.teleport(p.spawn.p[0], p.spawn.p[2], p.spawn.yaw); window.__gloam.set?.({ cool: [0, 0], hp: 9999 }); window.__gloam.clearPosts?.(); });
  await tick(page, 0.3, {});
}
// a cut of the blade's string, as the pose names it (cut1, cut2, fin, ...)
const swing = m => !!m && /^(cut|fin|hit|slam|hang|plunge)/.test(m);
// the ways a button shows that it acted, read from the game
function acted(name, before, steps) {
  if (name === 'jump') return steps.some(s => s.y - before.y > 0.15 || s.ground === false);
  if (name === 'ab1') return steps.some(s => (s.ab[0] ?? 0) > 0);
  if (name === 'ab2') return steps.some(s => (s.ab[1] ?? 0) > 0);
  if (name === 'roll') return steps.some(s => s.move === 'roll');
  if (name === 'attack') return steps.some(s => swing(s.move));
  // Heal and the off-hand: the input is held (a drink needs a lost flask's worth of health, the off-hand a foe)
  return steps.some(s => s.in?.[name]);
}

try {
  /* ---------------- six layouts, in a run ---------------- */
  if (part('layout')) {
    const t = await open({ width: 390, height: 844 }, 'run');
    for (const [w, h] of [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]]) {
      await t.page.setViewportSize({ width: w, height: h });
      await t.page.waitForTimeout(250);
      await tick(t.page, 0.1, {});
      const r = await rects(t.page), at = `${w}x${h}`;
      const names = Object.keys(BTN), bs = names.map(n => [n, r[n]]);
      check(bs.every(([, b]) => b), `${at}: every touch button shows in a run`, bs.filter(([, b]) => !b).map(([n]) => n));
      const shown = bs.filter(([, b]) => b);
      check(r.attack && Math.min(r.attack.w, r.attack.h) >= 80 - 0.5, `${at}: Attack is 80 px or more`, r.attack && Math.round(r.attack.w));
      const small = shown.filter(([n, b]) => n !== 'attack' && Math.min(b.w, b.h) < 60 - 0.5).map(([n, b]) => `${n} ${Math.round(b.w)}`);
      check(!small.length, `${at}: the other buttons are 60 px or more`, small);
      const tight = [];
      for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) { const g = gapOf(shown[i][1], shown[j][1]); if (g < 8 - 0.5) tight.push(`${shown[i][0]}-${shown[j][0]} ${g.toFixed(1)}`); }
      check(!tight.length, `${at}: the buttons are 8 px or more apart`, tight);
      check(shown.every(([, b]) => inside(b, w, h)), `${at}: the buttons are inside the screen`);
      const on = [];
      for (const [n, b] of shown) for (const k of ['hud', 'tools', 'back', 'menu', 'gear', 'stick']) if (over(b, r[k])) on.push(`${n} on ${k}`);
      check(!on.length, `${at}: no button covers the HUD, the tools, the Lab bar, the gear row or the stick`, on);
      if (h > w) {
        const past = shown.filter(([, b]) => b.x < w / 2).map(([n, b]) => `${n} from ${Math.round(b.x)}`);
        check(!past.length, `${at}: every button is right of the half-way line (${w / 2})`, past);
      }
      check(r.stick && !r.live && r.stick.x < w / 2 && r.stick.y + r.stick.h > h * 0.6 && inside(r.stick, w, h) && !over(r.stick, r.hud), `${at}: the stick rests at the bottom left, inside the screen, clear of the HUD`, r.stick && [Math.round(r.stick.x), Math.round(r.stick.y), Math.round(r.stick.w)]);
      const under = ['gear', 'where', 'life', 'count', 'tools', 'back', 'menu'].filter(k => over(r.stick, r[k]));
      check(!under.length, `${at}: the resting stick and its MOVE are on nothing else (gear row, HUD marks, tools)`, { stick: r.stick && [Math.round(r.stick.x), Math.round(r.stick.y), Math.round(r.stick.w)], gear: r.gear && [Math.round(r.gear.x), Math.round(r.gear.y), Math.round(r.gear.w), Math.round(r.gear.h)], under });
      // each button's word fits inside its disc, 4 px in from the rim, at 10 px or more (12 on Attack): with the longest off-hand name
      for (const id of ['buckler', 'chain', 'shade']) {
        await G(t.page, id => window.__gloam.gear?.({ offhand: { id } }), id);
        await tick(t.page, 0.05, {});
        const fit = await G(t.page, () => [...document.querySelectorAll('.act:not([hidden]), .jump:not([hidden])')].map(el => {
          const b = el.querySelector(':scope > b:not(#healN)'), d = el.getBoundingClientRect();
          if (!b || !b.textContent.trim()) return null;
          const r = b.getBoundingClientRect(), cx = d.left + d.width / 2, cy = d.top + d.height / 2, R = d.width / 2 - 4;
          const out = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].some(([x, y]) => Math.hypot(x - cx, y - cy) > R);
          return { id: el.id, word: b.textContent, px: parseFloat(getComputedStyle(b).fontSize), out };
        }).filter(Boolean));
        const bad = fit.filter(f => f.out || f.px < (f.id === 'bAttack' ? 12 : 10));
        check(fit.length >= 5 && !bad.length, `${at}: every button's word (off-hand ${id}) fits its disc at 10 px or more`, bad.length ? bad : fit.map(f => `${f.word} ${f.px}`));
      }
      check(await G(t.page, () => document.scrollingElement.scrollWidth <= innerWidth + 1), `${at}: no sideways scroll`);
      if (SHOTS) { await G(t.page, () => window.__gloam.draw()); await t.page.screenshot({ path: `${SHOTS}/run-${at}.png` }); }
    }
    check(!t.errors.length, 'no page errors in the layouts', t.errors);
    await t.ctx.close();
  }

  /* ---------------- the Lamp-room's Use prompt ---------------- */
  if (part('hall')) {
    const t = await open({ width: 390, height: 844 }, 'hall');
    await G(t.page, () => { const st = window.__gloam.hall().stations[0]; window.__gloam.teleport(st.at[0], st.at[1], Math.atan2(st.obj[0] - st.at[0], st.obj[1] - st.at[1])); });
    for (const [w, h] of [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]]) {
      await t.page.setViewportSize({ width: w, height: h });
      await t.page.waitForTimeout(250);
      await tick(t.page, 0.3, {});
      const r = await rects(t.page), at = `hall ${w}x${h}`;
      if (!check(!!r.use, `${at}: the Use prompt shows at a station`)) continue;
      const on = Object.keys(BTN).filter(n => over(r.use, r[n]));
      check(!on.length && !over(r.use, r.stick) && !over(r.use, r.hud) && inside(r.use, w, h) && Math.min(r.use.w, r.use.h) >= 44, `${at}: the Use prompt is on no button, not on the stick or the HUD, 44 px and inside the screen`, { use: [Math.round(r.use.x), Math.round(r.use.y), Math.round(r.use.w), Math.round(r.use.h)], on });
      // not under the left thumb: 24 px or more clear of the stick's resting ring, and out of the bottom-left corner where a thumb lands
      const ring = r.stick && { x: r.stick.x - 24, y: r.stick.y - 24, w: r.stick.w + 48, h: r.stick.h + 48 };
      check(!over(r.use, ring) && !(r.use.x < w * 0.25 && r.use.y + r.use.h > h * 0.6), `${at}: the Use prompt is not under the left thumb`, [Math.round(r.use.x), Math.round(r.use.y)]);
      check(!over(r.stick, r.gear) && !over(r.use, r.gear), `${at}: the resting stick and the Use prompt are not on the gear row`, { stick: r.stick && [Math.round(r.stick.x), Math.round(r.stick.y), Math.round(r.stick.w)], gear: r.gear && [Math.round(r.gear.x), Math.round(r.gear.y), Math.round(r.gear.w), Math.round(r.gear.h)] });
      if (SHOTS) { await G(t.page, () => window.__gloam.draw()); await t.page.screenshot({ path: `${SHOTS}/hall-${w}x${h}.png` }); }
    }
    check(!t.errors.length, 'no page errors in the hall', t.errors);
    await t.ctx.close();
  }

  /* ---------------- the first-run hint ---------------- */
  if (part('coach')) {
    const t = await open({ width: 390, height: 844 }, 'run', true, true);
    for (const [w, h] of [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]]) {
      await t.page.setViewportSize({ width: w, height: h });
      await t.page.waitForTimeout(250);
      await tick(t.page, 0.1, {});
      const r = await rects(t.page), at = `hint ${w}x${h}`;
      if (!check(!!r.coach, `${at}: the first-run hint shows`)) continue;
      const on = ['hud', 'gear', 'where', 'life', 'count', 'tools', 'back', 'menu', 'stick', ...Object.keys(BTN)].filter(k => over(r.coach, r[k]));
      check(!on.length && inside(r.coach, w, h), `${at}: the hint is inside the screen and covers no HUD, gear row, tools, stick or button`, { coach: [Math.round(r.coach.x), Math.round(r.coach.y), Math.round(r.coach.w), Math.round(r.coach.h)], on, hud: r.hud && [Math.round(r.hud.x), Math.round(r.hud.y), Math.round(r.hud.w), Math.round(r.hud.h)] });
      if (SHOTS) { await G(t.page, () => window.__gloam.draw()); await t.page.screenshot({ path: `${SHOTS}/hint-${w}x${h}.png` }); }
    }
    check(!t.errors.length, 'no page errors with the hint', t.errors);
    await t.ctx.close();
    const u = await open({ width: 844, height: 390 }, 'hall', true, true);
    await tick(u.page, 0.3, {});
    const away = await rects(u.page);
    await G(u.page, () => { const st = window.__gloam.hall().stations[0]; window.__gloam.teleport(st.at[0], st.at[1], Math.atan2(st.obj[0] - st.at[0], st.obj[1] - st.at[1])); });
    await tick(u.page, 0.3, {});
    const at = await rects(u.page);
    check(!!away.coach && !!at.use && !over(at.coach, at.use), 'hall 844x390: the hint shows away from a station and is never on the Use prompt', { away: !!away.coach, coach: !!at.coach, use: !!at.use });
    await u.ctx.close();
  }

  /* ---------------- two thumbs ---------------- */
  if (part('touch')) for (const [w, h] of [[390, 844], [844, 390]]) {
    const t = await open({ width: w, height: h }, 'run');
    const { page, send } = t, at = `${w}x${h}`;
    const r0 = await rects(page);
    const s0 = [Math.round(w * 0.2), Math.round(h * 0.7)], s1 = [s0[0], s0[1] - 60];
    const btn = n => centre(r0[n]);
    for (const name of Object.keys(BTN)) {
      if (!r0[name]) { check(false, `${at}: ${name} shows`); continue; }
      // the stick first, then the button
      await settle(page);
      await send('touchStart', [[...s0, 1]]);
      await send('touchMove', [[...s1, 1]]);
      await tick(page, 0.2);
      const a = await snap(page);
      await send('touchStart', [[...s1, 1], [...btn(name), 2]]);
      const steps = [];
      for (let i = 0; i < 5; i++) { await tick(page, 0.06); steps.push(await snap(page)); }
      const both = steps[0];
      check(tilted(both) && both.in?.[name] && both.live, `${at}: stick, then ${name}: both held`, { in: both.in, live: both.live });
      check(acted(name, a, steps), `${at}: stick, then ${name}: ${name} acts`, [...new Set(steps.map(s => s.move))]);
      await send('touchEnd', [[...btn(name), 2]]);
      await tick(page, 0.6);
      const b = await snap(page);
      await tick(page, 0.4);
      const c = await snap(page);
      check(tilted(b) && b.live && !b.in?.[name] && dist(b, c) > 0.8, `${at}: stick, then ${name}: lifting ${name} keeps the stick walking`, { walked: dist(b, c), live: b.live });
      await send('touchEnd', [[...s1, 1]]);
      await tick(page, 0.1);
      // the button first, then the stick
      await settle(page);
      const d = await snap(page);
      await send('touchStart', [[...btn(name), 1]]);
      const st2 = [];
      for (let i = 0; i < 2; i++) { await tick(page, 0.06); st2.push(await snap(page)); }
      await send('touchStart', [[...btn(name), 1], [...s0, 2]]);
      await send('touchMove', [[...btn(name), 1], [...s1, 2]]);
      for (let i = 0; i < 3; i++) { await tick(page, 0.06); st2.push(await snap(page)); }
      const e = st2[st2.length - 1];
      check(tilted(e) && e.in?.[name] && e.live, `${at}: ${name}, then stick: both held`, { in: e.in, live: e.live });
      check(acted(name, d, st2), `${at}: ${name}, then stick: ${name} acts`);
      await send('touchEnd', [[...btn(name), 1]]);
      await tick(page, 0.6);
      const f = await snap(page);
      await tick(page, 0.4);
      check(tilted(f) && dist(f, await snap(page)) > 0.8, `${at}: ${name}, then stick: lifting ${name} keeps the stick walking`);
      await send('touchEnd', [[...s1, 2]]);
      await tick(page, 0.1);
    }
    // two buttons at once, and three fingers with the stick
    for (const [p, q] of [['attack', 'roll'], ['ab1', 'ab2'], ['attack', 'jump']]) {
      await settle(page);
      const a = await snap(page);
      await send('touchStart', [[...s0, 3]]);
      await send('touchMove', [[...s1, 3]]);
      await send('touchStart', [[...s1, 3], [...btn(p), 1]]);
      await tick(page, 0.04);
      await send('touchStart', [[...s1, 3], [...btn(p), 1], [...btn(q), 2]]);
      // the second of two moves may wait for the first to end (a roll, then the buffered cut)
      const steps = [];
      for (let i = 0; i < 12; i++) { await tick(page, 0.06); steps.push(await snap(page)); }
      check(steps[0].in?.[p] && steps[0].in?.[q] && tilted(steps[0]) && acted(p, a, steps) && acted(q, a, steps), `${at}: the stick with ${p} and ${q} at once: all three held, both act`, { in: steps[0].in, moves: [...new Set(steps.map(s => s.move))], ab: steps.at(-1).ab });
      await send('touchEnd', [[...btn(p), 1], [...btn(q), 2], [...s1, 3]]);
      await tick(page, 0.1);
    }
    // two fingers on one button, one lifts: it stays held
    {
      await settle(page);
      const [x, y] = btn('attack');
      await send('touchStart', [[x - 10, y, 1]]);
      await send('touchStart', [[x - 10, y, 1], [x + 10, y, 2]]);
      await tick(page, 0.05);
      await send('touchEnd', [[x + 10, y, 2]]);
      await tick(page, 0.05);
      const s = await snap(page);
      check(s.in?.attack && s.on.includes('bAttack'), `${at}: two fingers on Attack and one lifted: Attack stays held`, { in: s.in?.attack, on: s.on });
      await send('touchEnd', [[x - 10, y, 1]]);
      await tick(page, 0.05);
      const u = await snap(page);
      check(!u.in?.attack && !u.on.includes('bAttack'), `${at}: both lifted: Attack lets go`);
    }
    // a finger that starts on a button and slides onto the stick's half or the view: no walk, no turn
    {
      await settle(page);
      const a = await snap(page), [x, y] = btn('roll');
      await send('touchStart', [[x, y, 1]]);
      for (const k of [0.3, 0.6, 1]) await send('touchMove', [[Math.round(x + (s1[0] - x) * k), Math.round(y + (s1[1] - y) * k), 1]]);
      await tick(page, 0.3);
      const s = await snap(page);
      check(!tilted(s) && !s.live && Math.abs(s.yaw - a.yaw) < 0.02, `${at}: a finger that starts on Roll and slides to the left never moves the stick or the view`, { in: s.in, live: s.live, turn: +(s.yaw - a.yaw).toFixed(3) });
      await send('touchEnd', [[...s1, 1]]);
      await tick(page, 0.1);
    }
    // a finger that starts on the view and slides over a button: it looks, and presses nothing
    {
      await settle(page);
      const a = await snap(page), [x, y] = btn('attack'), from = [Math.round(w * 0.62), Math.round(h * 0.3)];
      await send('touchStart', [[...from, 1]]);
      for (const k of [0.3, 0.6, 1]) await send('touchMove', [[Math.round(from[0] + (x - from[0]) * k), Math.round(from[1] + (y - from[1]) * k), 1]]);
      await tick(page, 0.1);
      const s = await snap(page);
      check(!s.in?.attack && !s.on.length && !swing(s.move) && Math.abs(s.yaw - a.yaw) > 0.05, `${at}: a finger that starts on the view and slides over Attack turns the view and presses nothing`, { in: s.in?.attack, on: s.on });
      await send('touchEnd', [[x, y, 1]]);
      await tick(page, 0.1);
    }
    // a near miss: 8 px off Roll's drawn edge, away from Attack, presses Roll and does not turn the view
    {
      await settle(page);
      // the way out of Roll's edge that is furthest from every other button, so Roll is the nearest
      const a = await snap(page), R = r0.roll, [rx, ry] = centre(R), others = Object.keys(BTN).filter(n => n !== 'roll' && r0[n]).map(n => r0[n]);
      let p = null, room = -1;
      for (let k = 0; k < 32; k++) {
        const q = [Math.round(rx + Math.cos((k * Math.PI) / 16) * (R.w / 2 + 8)), Math.round(ry + Math.sin((k * Math.PI) / 16) * (R.w / 2 + 8))];
        if (q[0] < w / 2 || q[1] < 0 || q[1] > h - 2 || q[0] > w - 2) continue;
        const e = Math.min(...others.map(o => Math.hypot(q[0] - o.x - o.w / 2, q[1] - o.y - o.h / 2) - o.w / 2));
        if (e > room) { room = e; p = q; }
      }
      await send('touchStart', [[...p, 1]]);
      const steps = [];
      for (let i = 0; i < 4; i++) { await tick(page, 0.06); steps.push(await snap(page)); }
      await send('touchEnd', [[...p, 1]]);
      check(steps[0].in?.roll && acted('roll', a, steps) && Math.abs(steps.at(-1).yaw - a.yaw) < 0.02, `${at}: a touch 8 px off Roll's edge presses Roll and does not turn the view`, { at: p, in: steps[0].in?.roll, moves: [...new Set(steps.map(s => s.move))] });
      await tick(page, 0.3);
    }
    // a finger still down when the window loses focus (a call, a notification): it walks again as soon as it moves
    {
      await settle(page);
      await send('touchStart', [[...s0, 1]]);
      await send('touchMove', [[...s1, 1]]);
      await tick(page, 0.1);
      await G(page, () => window.dispatchEvent(new Event('blur')));
      await tick(page, 0.1);
      const s = await snap(page);
      // the run pauses when the window loses focus: back to play, the finger still on the glass
      await G(page, () => window.__gloam.close());
      await tick(page, 0.05);
      await send('touchMove', [[s1[0], s1[1] - 2, 1]]);
      await send('touchMove', [[s1[0], s1[1] - 60, 1]]);
      // pointer moves reach the page with the next frame
      await page.waitForTimeout(100);
      await tick(page, 0.1);
      const a = await snap(page);
      await tick(page, 0.4);
      const b = await snap(page);
      check(!tilted(s) && tilted(a) && dist(a, b) > 0.8, `${at}: after the window lost focus, the finger still down walks again when it moves`, { after: tilted(s), walked: dist(a, b) });
      await send('touchEnd', [[s1[0], s1[1] - 60, 1]]);
      await tick(page, 0.1);
    }
    if (SHOTS) {
      await send('touchStart', [[...s0, 1]]);
      await send('touchMove', [[...s1, 1]]);
      await send('touchStart', [[...s1, 1], [...btn('attack'), 2]]);
      await tick(page, 0.05);
      await G(page, () => window.__gloam.draw());
      await page.screenshot({ path: `${SHOTS}/press-${at}.png` });
      await send('touchEnd', [[...s1, 1], [...btn('attack'), 2]]);
    }
    check(!t.errors.length, `${at}: no page errors with two thumbs`, t.errors);
    await t.ctx.close();
  }

  /* ---------------- the desktop: no touch controls, keys and the mouse unchanged ---------------- */
  if (part('desk')) {
    const t = await open({ width: 1280, height: 720 }, 'run', false);
    const { page } = t;
    const r = await rects(page);
    check(Object.keys(BTN).every(n => !r[n]) && !r.stick, '1280x720 with no touch: no touch button and no stick show', Object.keys(BTN).filter(n => r[n]));
    await settle(page);
    const a = await snap(page);
    await page.keyboard.down('w');
    await tick(page, 0.6);
    await page.keyboard.up('w');
    const b = await snap(page);
    check(dist(a, b) > 1, 'W walks', dist(a, b));
    await settle(page);
    await page.keyboard.down('j');
    const steps = [];
    for (let i = 0; i < 4; i++) { await tick(page, 0.06); steps.push(await snap(page)); }
    await page.keyboard.up('j');
    check(steps.some(s => swing(s.move)), 'J swings');
    await settle(page);
    await page.mouse.move(640, 300);
    await page.mouse.down();
    const ms = [];
    for (let i = 0; i < 4; i++) { await tick(page, 0.06); ms.push(await snap(page)); }
    await page.mouse.up();
    check(ms.some(s => swing(s.move)), 'a left click on the view swings');
    check(!t.errors.length, 'no page errors on the desktop', t.errors);
    await t.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`${passed} passed, ${failed.length} failed`);
if (failed.length) { for (const f of failed) console.log('  FAILED ' + f); process.exit(1); }

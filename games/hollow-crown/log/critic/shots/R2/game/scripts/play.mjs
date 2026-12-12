// Live match as a player: keyboard menus, lane, last hits, casts by key, a death. Brannoc, seed 3, Low, 1280x720.
import fs from 'node:fs';
import { open, SHOTS, fmt } from './common.mjs';
const { b, page, errors } = await open(1280, 720, 'low', 3);
const T0 = Date.now();
const step = (n) => page.evaluate((n) => { window.__hc.step(n); return window.__hc.flow().screen; }, n);
// menus by keyboard
const menu = [];
for (let i = 0; i < 30; i++) {
  const sc = await step(1);
  if (sc === 'match') break;
  let key = 'Enter';
  if (sc === 'pick') key = menu.filter((m) => m[0] === 'pick').length < 4 ? 'ArrowDown' : 'Enter';
  if (sc === 'loading') key = null;
  if (key) await page.keyboard.press(key);
  menu.push([sc, key]);
  await step(2);
}
for (let i = 0; i < 60 && (await step(1)) !== 'match'; i++);
const st0 = await page.evaluate(() => { const s = window.__hc.state(); return { screen: s.screen, player: s.player, picks: s.picks, difficulty: s.difficulty, size: s.size, me: s.heroes.find((h) => h.self), structures: s.structures }; });
console.log('menu', JSON.stringify(menu));
console.log('start', JSON.stringify({ ...st0, structures: undefined }));
if (st0.screen !== 'match') { console.log('no match by keyboard; fallback start'); await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3 })); }
await page.screenshot({ path: SHOTS + 'p0-match-start.png' });
const S = () => page.evaluate(() => {
  const s = window.__hc.state(); const me = s.heroes.find((h) => h.self);
  const foes = s.units.filter((u) => u.team !== me.team && u.team <= 1 && u.hp > 0).map((u) => ({ id: u.id, kind: u.kind, x: u.x, z: u.z, hp: u.hp, d: Math.hypot(u.x - me.x, u.z - me.z) })).sort((a, b) => a.d - b.d).slice(0, 6);
  const ci = window.__hc.cameraInfo();
  return { t: s.time, me, foes, score: s.score, ci, screen: s.screen, structures: s.structures };
});
async function mouseAt(x, z, ci) {
  const p = await page.evaluate(([x, z]) => window.__hc.project(x, 0, z), [x, z]);
  const viewW = 1280 / ci.scale, m = (ci.lowRes[0] - viewW) / 2;
  const cx = Math.max(5, Math.min(1275, (p[0] - m) * ci.scale)), cy = Math.max(5, Math.min(715, (p[1] - m) * ci.scale));
  await page.mouse.move(cx, cy); return [cx, cy];
}
const s0 = await S();
const myStruct = s0.structures.filter((x) => x.team === s0.me.team);
const foeStruct = s0.structures.filter((x) => x.team !== s0.me.team);
console.log('me', JSON.stringify(s0.me), 'mine', JSON.stringify(myStruct.map((x) => [x.type, Math.round(x.x), Math.round(x.z)])), 'foe', JSON.stringify(foeStruct.map((x) => [x.type, Math.round(x.x), Math.round(x.z)])));
// mid lane: the line from my base to the foe base; the front is the middle of the map
const mid = [64, 64];
const log = [], shots = [];
let deaths = 0, lastAlive = true, deathAt = -1, respawnAt = -1, phase = 'lane', lastGold = s0.me.gold;
const keyLog = { cast: 0, failed: 0, level: 0 };
const shoot = async (name) => { await page.evaluate(() => window.__hc.render()); await page.screenshot({ path: SHOTS + name }); shots.push(name); };
await page.keyboard.press('Space'); // center camera on hero (hold key)
let nextShot = [30, 90, 150, 210, 270];
for (let it = 0; it < 900; it++) {
  await step(15);
  const s = await S();
  if (s.screen !== 'match' || s.t > 600) break;
  const me = s.me;
  if (!me.alive && lastAlive) { deaths++; deathAt = s.t; await shoot(`p-death-${fmt(s.t).replace(':', 'm')}.png`); }
  if (me.alive && !lastAlive) { respawnAt = s.t; await shoot(`p-respawn-${fmt(s.t).replace(':', 'm')}.png`); }
  lastAlive = me.alive;
  // keep the camera on the hero
  await page.evaluate(() => window.__hc.command({ type: 'center', on: true }));
  if (me.alive) {
    // spend skill points: R, Q, W, E
    for (const k of ['KeyR', 'KeyQ', 'KeyE', 'KeyW']) { await page.keyboard.down('Control'); await page.keyboard.press(k); await page.keyboard.up('Control'); }
    const foe = s.foes[0];
    if (phase === 'lane') {
      if (s.t > 360 && deaths === 0) phase = 'dive';
      if (foe && foe.d < 7) {
        await mouseAt(foe.x, foe.z, s.ci);
        await page.evaluate((id) => window.__hc.command({ type: 'attackMove', x: 0, z: 0 }) && 0, 0);
        // right-click on the foe position (attack-move there, as A + click)
        await page.evaluate(([x, z]) => window.__hc.command({ type: 'attackMove', x, z }), [foe.x, foe.z]);
        if (it % 4 === 0) for (const k of ['KeyQ', 'KeyW', 'KeyE', 'KeyR']) await page.keyboard.press(k);
      } else {
        await page.evaluate(([x, z]) => window.__hc.command({ type: 'attackMove', x, z }), mid);
      }
      if (me.hp < 120 && it % 2 === 0) await page.evaluate(([x, z]) => window.__hc.command({ type: 'move', x, z }), [myStruct[0].x, myStruct[0].z]);
    } else if (phase === 'dive') {
      const t = foeStruct.find((x) => x.type === 'watch') || foeStruct[0];
      await page.evaluate(([x, z]) => window.__hc.command({ type: 'move', x, z }), [t.x, t.z]);
      if (deaths > 0) phase = 'after';
    } else {
      await page.evaluate(([x, z]) => window.__hc.command({ type: 'attackMove', x, z }), mid);
    }
  }
  if (nextShot.length && s.t >= nextShot[0]) { nextShot.shift(); await shoot(`p-${phase}-${fmt(s.t).replace(':', 'm')}.png`); }
  if (it % 8 === 0) log.push({ t: fmt(s.t), phase, lv: me.level, hp: Math.round(me.hp), mana: Math.round(me.mana), gold: me.gold, items: me.items.length, k: me.kills, d: me.deaths, a: me.assists, pos: [Math.round(me.x), Math.round(me.z)], near: s.foes[0] ? s.foes[0].d.toFixed(1) : '-', score: s.score });
  if (phase === 'after' && respawnAt > 0 && s.t > respawnAt + 20) break;
}
// scoreboard by Tab
await page.keyboard.down('Tab'); await step(1); await shoot('p-scoreboard.png');
const sb = await page.evaluate(() => window.__hc.ui().filter((w) => w.text || w.label).map((w) => (w.text || w.label)).slice(0, 120));
await page.keyboard.up('Tab');
const cmds = await page.evaluate(() => window.__hc.commands().filter((c) => c.type === 'cast' || c.type === 'levelUp').map((c) => ({ t: c.type, slot: c.slot, ok: c.did && c.did.ok, reason: c.did && c.did.reason, learn: c.did && c.did.learn !== undefined ? (c.did.ok ?? true) : undefined })));
const ev = await page.evaluate(() => { const c = {}; for (const x of window.__hc.events(0)) c[x.type] = (c[x.type] || 0) + 1; return c; });
const casts = cmds.filter((c) => c.t === 'cast');
console.log('timeline', JSON.stringify(log));
console.log('casts', casts.length, 'ok', casts.filter((c) => c.ok !== false).length, 'refused', JSON.stringify(casts.filter((c) => c.ok === false).reduce((a, c) => (a[c.reason] = (a[c.reason] || 0) + 1, a), {})));
console.log('levelUps', cmds.filter((c) => c.t === 'levelUp').length);
console.log('deaths', deaths, 'deathAt', deathAt, 'respawnAt', respawnAt);
console.log('events', JSON.stringify(ev));
console.log('scoreboard', JSON.stringify(sb));
console.log('shots', shots.join(' '));
console.log('secs', (Date.now() - T0) / 1000, 'errors', errors.length, JSON.stringify(errors.slice(0, 5)));
await b.close();

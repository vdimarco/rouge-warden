import { TABLES } from './match_harness.mjs';
const C = await import('/home/user/rouge-warden/public/hollow-crown/game/content/abilities.js');
const HH = await import('/home/user/rouge-warden/public/hollow-crown/game/content/heroes.js');
const rows = [];
for (const a of C.ABILITIES) {
  const h = a.id.split('.')[0]; const def = TABLES[h]; if (!def || !a.anim) continue;
  const clip = def.clips[a.anim];
  const cp = Array.isArray(a.castPoint) ? a.castPoint : [a.castPoint];
  if (!clip) { rows.push(`${a.id} anim ${a.anim} MISSING in table`); continue; }
  const rel = clip.events.find((e) => /release|hit|land|slam|cast|throw|impact/.test(e.name));
  const evs = clip.events.map((e) => e.name + '@' + e.t.toFixed(3)).join(' ');
  rows.push(`${a.id.padEnd(10)} castPoint ${JSON.stringify(a.castPoint)} s (${cp.map((c) => Math.ceil(c * 30 - 1e-9)).join('/')} ticks) | ${a.anim} len ${clip.length.toFixed(3)} first key event ${rel ? rel.name + '@' + rel.t.toFixed(3) + ' s = ' + (rel.t * 30).toFixed(1) + ' ticks, diff ' + ((rel.t - cp[0]) * 30).toFixed(1) + ' ticks' : 'none'} | ${evs}`);
}
console.log(rows.join('\n'));
for (const h of HH.HERO_IDS) { const H = HH.HEROES[h]; console.log(h, 'attack', JSON.stringify(H.attack || H.stats && H.stats.attack || null), 'interval', H.interval ?? H.attackInterval ?? H.stats?.interval ?? JSON.stringify(Object.keys(H))); }

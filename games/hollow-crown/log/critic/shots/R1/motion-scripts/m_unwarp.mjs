import { TABLES } from './match_harness.mjs';
const U = (await import('/home/user/rouge-warden/public/hollow-crown/game/content/units.js')).UNITS;
const H = (await import('/home/user/rouge-warden/public/hollow-crown/game/content/heroes.js')).HEROES;
for (const id of Object.keys(TABLES)) {
  const def = TABLES[id]; const st = U[id]?.kind?.stats || U[id]?.stats; const iv = st?.atkInterval ?? st?.interval ?? st?.attackInterval;
  for (const c of ['attack', 'attackA', 'attackB']) { const cl = def.clips[c]; if (!cl) continue; const e = cl.events.find((x) => x.name === 'hit' || x.name === 'release'); if (!e) continue;
    const want = iv ? Math.ceil(iv * 30 * 0.35 - 1e-9) - 1 : null; // sim land tick after the attack event
    console.log(`${(id + '.' + c).padEnd(22)} ${e.name} at ${e.t.toFixed(3)} s = ${(e.t * 30).toFixed(1)} ticks | interval ${iv ?? '?'} s -> sim lands ${want ?? '?'} ticks after the attack event | unwarped off by ${want != null ? (e.t * 30 - want).toFixed(1) : '?'} ticks`); }
}

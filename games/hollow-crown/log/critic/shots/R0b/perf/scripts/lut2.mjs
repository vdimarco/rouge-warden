const B = await import('/home/user/rouge-warden/games/hollow-crown/tools/palette/build.mjs');
const P = await import('/home/user/rouge-warden/public/hollow-crown/engine/render/palette.js');
const pals = B.buildPalettes().palettes;
const names = Object.keys(pals);
let tot = 0; const per = [];
const t0 = performance.now();
for (const n of names) { const cols = pals[n].colors || pals[n]; const t = performance.now(); P.buildPaletteLUT(cols.slice(0, P.MAX_COLORS), {}); const d = performance.now() - t; per.push(d.toFixed(0)); tot += d; }
console.log('places', names.length, 'per place ms', per.join(' '), 'total ms', tot.toFixed(0));

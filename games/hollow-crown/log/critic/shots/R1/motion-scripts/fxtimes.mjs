const { ABILITY_FX } = await import('/home/user/rouge-warden/public/hollow-crown/game/fx/abilities/index.js');
const C = await import('/home/user/rouge-warden/public/hollow-crown/game/content/abilities.js');
const delayOf = (effs) => { for (const e of effs || []) { if (e.op === 'delay') return e.seconds; if (e.op === 'projectile' || e.op === 'missile' || e.op === 'line' || e.op === 'shot') return 'proj:' + (e.speed || '?'); } return 0; };
for (const a of C.ABILITIES.filter((a) => /^(brannoc|sela|oriel|mirrow|gorrum|wren)\.[qwer]$/.test(a.id))) {
  const d = ABILITY_FX[a.id]; const ts = d ? [...new Set((d.keys || d.parts || d.steps || d.layers || []).map((k) => k.t))].sort((x, y) => x - y) : null;
  console.log(a.id.padEnd(9), 'castPoint', a.castPoint, '| sim first effect op', (a.effects || []).map((e) => e.op).join(','), 'delay', JSON.stringify(delayOf(a.effects)), '| fx key times', JSON.stringify(ts), d && !ts ? Object.keys(d) : '');
}

// State hash for replay checks: FNV-1a over the exact bits of every live entity's main fields,
// its statuses, ability cooldowns, the tick and the sim rng state. No allocation.
import { SLOTS } from './status.js';
import { SLOT_COUNT } from './ability.js';

const F64 = new Float64Array(1);
const U32 = new Uint32Array(F64.buffer);
const FLOATS = ['x', 'z', 'yaw', 'vx', 'vz', 'hp', 'mana', 'hpMax', 'speed', 'damage', 'gx', 'gz', 'castX', 'castZ', 'pLeft'];
const INTS = ['gen', 'mask', 'flags', 'team', 'kind', 'dead', 'order', 'target', 'ordTarget', 'atkCd', 'atkWind', 'atkTarget', 'castPhase', 'castT', 'moveMode', 'mvT', 'life'];

function mix(h, v) {
  h ^= v & 0xff; h = Math.imul(h, 16777619);
  h ^= (v >>> 8) & 0xff; h = Math.imul(h, 16777619);
  h ^= (v >>> 16) & 0xff; h = Math.imul(h, 16777619);
  h ^= v >>> 24; h = Math.imul(h, 16777619);
  return h;
}
function mixF(h, x) { F64[0] = x; return mix(mix(h, U32[0]), U32[1]); }

export function stateHash(ctx) {
  const w = ctx.world, f = w.f, live = w.live, n = w.count, st = ctx.status, ab = ctx.ab;
  let h = 0x811c9dc5;
  h = mix(h, ctx.tick);
  const rs = ctx.rngSim.state();
  for (let k = 0; k < 4; k++) h = mix(h, rs[k]);
  for (let k = 0; k < n; k++) {
    const i = live[k];
    h = mix(h, i);
    for (let q = 0; q < INTS.length; q++) h = mix(h, f[INTS[q]][i]);
    for (let q = 0; q < FLOATS.length; q++) h = mixF(h, f[FLOATS[q]][i]);
    if (st.count[i]) {
      for (let s = i * SLOTS; s < (i + 1) * SLOTS; s++) {
        if (st.def[s] < 0) continue;
        h = mix(h, st.def[s]); h = mix(h, st.ticks[s]); h = mix(h, st.stacks[s]); h = mixF(h, st.value[s]); h = mixF(h, st.shield[s]);
      }
    }
    for (let s = i * SLOT_COUNT; s < (i + 1) * SLOT_COUNT; s++) if (ab.def[s] >= 0) { h = mix(h, ab.cd[s]); h = mix(h, ab.rank[s]); }
  }
  return h >>> 0;
}

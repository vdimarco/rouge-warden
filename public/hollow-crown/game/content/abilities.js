// Abilities and statuses as data for engine/sim loadAbilities (ARCHITECTURE 2.8). Package G3.
// Numbers come from BIBLE 4 (heroes), 5 and 6 (creeps, camps, boss) and 14 (items).
// Ids: '<hero>.q|w|e|r', traits '<hero>.trait', item actives '<item>.use', monsters '<unit>.<move>'.
// Conventions:
// - Ability damage is 'arcane' (cut by the 15% base magic resist); attacks are 'steel' (cut by armor).
// - castPoint and backswing are not in the BIBLE. castPoint is the clip's castEvent time from the pose tables
//   (game/content/anim, R1 CR-motion 4), so the sim's cast tick and the body's cast frame agree within a tick.
//   R abilities with a channel name castR_in, then animLoop and animOut.
// - The few kits that need code call game hooks ('hook' op); they live in game/rules/hooks.js.
// - Stun lengths the BIBLE leaves open: Furnace Drop 1.0 s (BIBLE 4 range of 0.8 to 2.0 s).

// ---------- statuses ----------
const debuff = { dispel: 'basic', debuff: true };
const buff = { dispel: 'basic' };
const perm = { dispel: 'none' }; // traits and items: permanent, never dispelled

const ITEM_STATUSES = [
  { id: 'item.copper-knife', ...perm, stack: 'independent', mods: [{ stat: 'damage', flat: 12 }] },
  { id: 'item.quilted-vest', ...perm, stack: 'independent', mods: [{ stat: 'armor', flat: 4 }] },
  { id: 'item.wick-charm', ...perm, stack: 'independent', mods: [{ stat: 'manaMax', flat: 150 }, { stat: 'manaRegen', flat: 1 }] },
  { id: 'item.bramble-band', ...perm, stack: 'independent', mods: [{ stat: 'hpMax', flat: 200 }] },
  { id: 'item.roadwalker-boots', ...perm, stack: 'independent', mods: [{ stat: 'speed', flat: 0.6 }] },
  { id: 'item.cinderedge', ...perm, stack: 'independent', mods: [{ stat: 'damage', flat: 30 }],
    onAttack: [{ op: 'status', id: 'cinderedge-burn', duration: 2, value: 10 }] },
  { id: 'item.briarcoat', ...perm, stack: 'independent', mods: [{ stat: 'armor', flat: 6 }, { stat: 'hpMax', flat: 300 }, { stat: 'reflect', flat: 20 }] },
  { id: 'item.moonlit-lens', ...perm, stack: 'independent', mods: [{ stat: 'manaMax', flat: 300 }, { stat: 'spellAmp', flat: 15 }] },
  { id: 'item.gale-striders', ...perm, stack: 'independent', mods: [{ stat: 'speed', flat: 1.2 }, { stat: 'atkSpeed', flat: 25 }] },
  { id: 'item.heartwood-totem', ...perm, stack: 'independent', mods: [{ stat: 'hpMax', flat: 250 }, { stat: 'manaMax', flat: 150 }] },
];

export const STATUSES = [
  // shared control and damage over time
  { id: 'stun', ...debuff, dispel: 'strong', stack: 'strongest', duration: 1, flags: ['STUN'] },
  { id: 'root', ...debuff, stack: 'strongest', duration: 1, flags: ['ROOT'] },
  { id: 'slow', ...debuff, stack: 'strongest', duration: 1, mods: [{ stat: 'speed', pct: '-value' }] },
  { id: 'brannoc.burn', ...debuff, stack: 'refresh', duration: 3, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },
  { id: 'cinderedge-burn', ...debuff, stack: 'refresh', duration: 2, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },
  { id: 'mirrow.bleed', ...debuff, stack: 'refresh', duration: 4, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },

  // Brannoc
  { id: 'heavy-frame', ...perm, flags: ['KNOCK_IMMUNE'] },
  { id: 'banked-heat', ...perm, onAttack: [{ op: 'hook', name: 'bankedHeatBurst' }] },
  { id: 'heat-ready', ...perm }, // marker for the HUD and fx: the next attack bursts

  // Sela
  { id: 'candlehat', ...perm },
  // Fuse Bolt: the bolt sticks, then pops after 0.8 s for 50% more than the hit (1.5 x) in radius 1.5.
  { id: 'sela.fuse', debuff: true, dispel: 'none', stack: 'independent', duration: 0.8,
    onExpire: [{ op: 'area', at: 'target', radius: 1.5, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 'value', scale: 1.5 }] }] },
  // Flare: enemies inside take value % more damage from the flare's owner (amplify keys on the source).
  { id: 'sela.flared', ...debuff, stack: 'refresh', duration: 0.6, amplify: true },
  { id: 'sela.quick-step', ...buff, stack: 'refresh', duration: 3 }, // value = bonus damage; read by the attack hook

  // Oriel
  { id: 'warm-breath', ...perm },
  { id: 'warm-breath-speed', ...buff, stack: 'refresh', duration: 1.5, mods: [{ stat: 'speed', pct: 10 }] },
  { id: 'oriel.bulwark', ...buff, stack: 'refresh', duration: 4, shield: true,
    onBreak: [{ op: 'area', at: 'target', radius: 2, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: [40, 70, 100] }] }] },

  // Mirrow
  { id: 'night-born', ...perm },
  { id: 'night-born-on', ...perm, mods: [{ stat: 'speed', pct: 10 }, { stat: 'damage', pct: 8 }] },
  { id: 'mirrow.blind', ...debuff, stack: 'refresh', duration: 2, mods: [{ stat: 'miss', flat: 50 }] },
  { id: 'mirrow.veiled', ...buff, stack: 'refresh', duration: 2, flags: ['HIDDEN'], endOn: ['attack', 'cast'] },
  // Lampsnuffer: silenced, and vision drops to 2 tiles (hooks.updateVision reads this status).
  { id: 'mirrow.snuffed', ...debuff, stack: 'strongest', duration: 2, flags: ['SILENCE'] },

  // Gorrum
  { id: 'deep-roots', ...perm },
  { id: 'deep-roots-on', ...perm, mods: [{ stat: 'hpRegen', flat: 2 }] },
  { id: 'gorrum.overgrowth', dispel: 'none', upkeep: 8, tickEvery: 1, mods: [{ stat: 'speed', pct: -15 }],
    onTick: [{ op: 'hook', name: 'healPctMax', pct: [2, 4, 6] }] },
  { id: 'gorrum.elder', ...buff, dispel: 'none', stack: 'refresh', duration: 8, flags: ['SLOW_IMMUNE'],
    mods: [{ stat: 'damage', pct: 30 }, { stat: 'hpMax', flat: [300, 450, 600] }],
    onApply: [{ op: 'hook', name: 'elderGrow' }], onExpire: [{ op: 'hook', name: 'elderShrink' }],
    onAttack: [{ op: 'hook', name: 'cleave' }] },

  // Wren
  { id: 'resonance', ...perm },
  { id: 'wren.resonating', ...debuff, stack: 'refresh', duration: 3 },
  { id: 'wren.shatterward', ...buff, stack: 'refresh', duration: 2.5, shield: true,
    onExpire: [{ op: 'area', at: 'target', radius: 2, mask: 'enemy', effects: [{ op: 'status', id: 'slow', duration: 1.5, value: 40 }] }] },

  // ----- Wave 1 (R5, P5A): Pell, Hesper, Fenna, Ossery (BIBLE 4.8 to 4.11)
  // Pell: every kill halves what is left of Rooftop Hop's cooldown and gives 15 mana. The victim is already
  // dead when onKill runs (a test on it fails), so the trait keys on any kill; setCooldown and mana fall
  // back to the holder when the target is dead.
  { id: 'clean-sweep', ...perm, onKill: [{ op: 'setCooldown', slot: 2, pct: 50 }, { op: 'mana', amount: 15 }] },
  // Sooted: Pell's hits land value % harder (amplify keys on the source, like the flare).
  { id: 'pell.sooted', ...debuff, stack: 'refresh', duration: 4, amplify: true },
  // Hesper: slag skin, +2 armor, and her attacks slow 15% for 0.8 s.
  { id: 'slag-skin', ...perm, mods: [{ stat: 'armor', flat: 2 }], onAttack: [{ op: 'status', id: 'slow', duration: 0.8, value: 15 }] },
  { id: 'hesper.choked', ...debuff, stack: 'strongest', duration: 1, flags: ['SILENCE'] },
  // Fenna: silk sense (+2 vision, +0.5 mana regen); the thread heals value a second; the cocoon is the save.
  { id: 'silk-sense', ...perm, mods: [{ stat: 'vision', flat: 2 }, { stat: 'manaRegen', flat: 0.5 }] },
  { id: 'fenna.thread', ...buff, stack: 'refresh', duration: 4, tickEvery: 1, onTick: [{ op: 'heal', amount: 'value' }] },
  { id: 'fenna.cocoon', dispel: 'none', stack: 'refresh', duration: 1.25, flags: ['INVULN', 'STUN'],
    onExpire: [{ op: 'heal', amount: 'value' }] },
  { id: 'fenna.shroud', ...buff, stack: 'refresh', duration: 1, mods: [{ stat: 'dmgTaken', pct: '-value' }] },
  // Ossery: long stalk (+1 attack range); dug in: braced (75% slower), +range and +15% damage.
  // R6 P6A: was a root. Bots ordered moves while rooted and Ossery stood still 3 to 5 s in 7 of 10
  // matches (bot.mjs 10 normal 201); braced, it can still edge out of a spell.
  { id: 'long-stalk', ...perm, mods: [{ stat: 'range', flat: 1 }] },
  { id: 'ossery.dug', ...buff, dispel: 'none', stack: 'refresh', duration: 5,
    mods: [{ stat: 'range', flat: 'value' }, { stat: 'damage', pct: 15 }, { stat: 'speed', pct: -75 }] },

  // ----- Wave 2 (R6, P6A): Corran, Ysolde, Dace, Hollin, Quill, Lisle (BIBLE 4.12 to 4.17)
  // Corran: his attacks dent armour by 2 for 3 s (Ringing Iron); the anvil is a shield that rings out when it breaks.
  { id: 'ringing-iron', ...perm, onAttack: [{ op: 'status', id: 'corran.dented', duration: 3, value: 2 }] },
  { id: 'corran.dented', ...debuff, stack: 'refresh', duration: 3, mods: [{ stat: 'armor', flat: '-value' }] },
  { id: 'corran.anvil', ...buff, stack: 'refresh', duration: 3, shield: true,
    onBreak: [{ op: 'area', at: 'target', radius: 2.2, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: [60, 95, 130] }, { op: 'status', id: 'slow', duration: 1.5, value: 30 }] }] },
  // Ysolde: kindled ink (+10% spell damage); hushed (silenced); the ember mark makes her hits land harder.
  { id: 'kindled-ink', ...perm, mods: [{ stat: 'spellAmp', flat: 10 }] },
  { id: 'ysolde.burn', ...debuff, stack: 'refresh', duration: 3, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },
  { id: 'ysolde.hushed', ...debuff, stack: 'strongest', duration: 1, flags: ['SILENCE'] },
  { id: 'ysolde.marked', ...debuff, stack: 'refresh', duration: 4, amplify: true },
  // Dace: scald shot (every attack splashes 15 round its target); scalded in the steam: 40% of attacks miss.
  { id: 'scald-shot', ...perm, onAttack: [{ op: 'area', at: 'target', radius: 1.2, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 15 }] }] },
  { id: 'dace.scalded', ...debuff, stack: 'refresh', duration: 0.6, mods: [{ stat: 'miss', flat: 40 }] },
  // Hollin: thick bark (reflects 16 of each hit; R6 tune: was 12); bark skin on an ally: +3 armour under the shield.
  { id: 'thick-bark', ...perm, onAttacked: [{ op: 'damage', mask: 'enemy', type: 'true', amount: 16 }] },
  { id: 'hollin.bark', ...buff, stack: 'refresh', duration: 4, shield: true, mods: [{ stat: 'armor', flat: 3 }] },
  // Quill: barbed tips (each attack bleeds 8 a second for 3 s); hunter's focus: faster attacks.
  { id: 'barbed-tips', ...perm, onAttack: [{ op: 'status', id: 'quill.barbed', duration: 3, value: 8 }] },
  { id: 'quill.barbed', ...debuff, stack: 'refresh', duration: 3, tickEvery: 1, onTick: [{ op: 'damage', type: 'arcane', amount: 'value' }] },
  { id: 'quill.focus', ...buff, stack: 'refresh', duration: 4, mods: [{ stat: 'atkSpeed', flat: 'value' }] },
  // Lisle: damp cloak (+6% move speed); fogged (30% miss); drift on an ally (+25% speed); drowned (silenced).
  { id: 'damp-cloak', ...perm, mods: [{ stat: 'speed', pct: 6 }] },
  { id: 'lisle.fogged', ...debuff, stack: 'refresh', duration: 0.6, mods: [{ stat: 'miss', flat: 30 }] },
  { id: 'lisle.drift', ...buff, stack: 'refresh', duration: 3, mods: [{ stat: 'speed', pct: 25 }] },
  { id: 'lisle.drowned', ...debuff, stack: 'strongest', duration: 0.6, flags: ['SILENCE'] },

  // items and match rules
  ...ITEM_STATUSES,
  { id: 'mending', ...buff, stack: 'refresh', duration: 10, tickEvery: 1, onTick: [{ op: 'heal', amount: 30 }] },
  { id: 'swiftwater', ...buff, dispel: 'none', stack: 'refresh', duration: 60, mods: [{ stat: 'speed', pct: 15 }, { stat: 'vision', flat: 2 }] },
  { id: 'regents-ember', ...buff, dispel: 'none', stack: 'refresh', duration: 120, mods: [{ stat: 'hpRegen', pct: 20 }, { stat: 'manaRegen', pct: 20 }] },
  { id: 'ember-creep', ...buff, dispel: 'none', stack: 'refresh', duration: 1.2, mods: [{ stat: 'damage', pct: 30 }, { stat: 'hpMax', pct: 30 }] },
  { id: 'second-wick', ...perm, duration: 240 },
  // P4D (R4, M-OBJECTIVES): a taken Lantern well (content/objectives.js).
  { id: 'wellglow', ...buff, dispel: 'none', stack: 'refresh', duration: 75, mods: [{ stat: 'damage', pct: 12 }, { stat: 'hpRegen', pct: 40 }, { stat: 'manaRegen', pct: 40 }, { stat: 'vision', flat: 2 }] },
  { id: 'hold-fast', dispel: 'none', stack: 'refresh', duration: 5, flags: ['INVULN'] },
  { id: 'enrage', ...perm, mods: [{ stat: 'atkSpeed', flat: 50 }] },
  { id: 'lampmoth.dust', ...perm, onAttack: [{ op: 'status', id: 'slow', duration: 1, value: 15 }] },
];

// ---------- abilities ----------
const A = (o) => ({ levels: 3, castPoint: 0.25, backswing: 0.25, ...o });
const dmg = (amount) => ({ op: 'damage', type: 'arcane', amount });

const HERO_ABILITIES = [
  // ----- Brannoc, the Kilnwarden (BIBLE 4.1)
  { id: 'brannoc.trait', target: 'passive', passive: 'heavy-frame', levels: 1 },
  A({ id: 'brannoc.q', slot: 'Q', target: 'point', range: 7, cooldown: 9, cost: { mana: 80 }, anim: 'castQ', castPoint: 0.417, castEvent: 'cast',
    telegraph: 0.4, radius: 2.5,
    effects: [{ op: 'delay', seconds: 0.4, effects: [{ op: 'area', radius: 2.5, mask: 'enemy', effects: [
      dmg([70, 120, 170]),
      { op: 'status', id: 'brannoc.burn', duration: 3, value: [15, 20, 25] },
      { op: 'status', id: 'slow', duration: 2, value: 20 },
    ] }] }] }),
  A({ id: 'brannoc.w', slot: 'W', target: 'direction', range: 4, cooldown: 12, cost: { mana: 90 }, anim: 'castW', castPoint: 0.333, castEvent: 'cast', angle: 90,
    effects: [{ op: 'cone', length: 4, angle: 90, mask: 'enemy', effects: [dmg([50, 90, 130]), { op: 'knock', distance: 2.5, seconds: 0.3 }] }] }),
  { id: 'brannoc.e', slot: 'E', target: 'passive', passive: 'banked-heat', levels: 3, range: 2, radius: 2 },
  A({ id: 'brannoc.r', slot: 'R', target: 'point', range: 8, cooldown: [80, 70, 60], cost: { mana: [150, 175, 200] }, anim: 'castR', castPoint: 0.333, castEvent: 'leapStart', radius: 3.5,
    effects: [{ op: 'leap', seconds: 0.5, onLand: [ // leapStart 0.333 + 0.5 = land 0.833 in the castR table
      { op: 'area', radius: 3.5, mask: 'enemy', effects: [dmg([150, 250, 350]), { op: 'status', id: 'stun', duration: 1.0 }] },
      { op: 'spawnZone', radius: 3.5, duration: 3, every: 1, mask: 'enemy', effects: [dmg(30)] },
      { op: 'light', radius: 3.5, color: '#ff8a2a', duration: 3 },
    ] }] }),

  // ----- Sela Quickwick, the Lamplighter (BIBLE 4.2)
  { id: 'sela.trait', target: 'passive', passive: 'candlehat', levels: 1 },
  A({ id: 'sela.q', slot: 'Q', target: 'direction', range: 10, cooldown: 8, cost: { mana: 70 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', width: 0.8,
    effects: [{ op: 'projectile', kind: 'free', speed: 18, radius: 0.4, range: 10, pierce: 0, mask: 'enemy', onHit: [
      dmg([80, 130, 180]), { op: 'status', id: 'sela.fuse', value: [80, 130, 180] },
    ] }] }),
  A({ id: 'sela.w', slot: 'W', target: 'point', range: 12, cooldown: 20, cost: { mana: 60 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', radius: 6,
    effects: [
      { op: 'spawnZone', radius: 6, duration: 6, every: 0.5, mask: 'enemy', effects: [{ op: 'status', id: 'sela.flared', duration: 0.6, value: [10, 15, 20] }] },
      { op: 'light', radius: 6, color: '#ffd36b', duration: 6 },
      { op: 'reveal', radius: 6, duration: 6, trueSight: true },
    ] }),
  A({ id: 'sela.e', slot: 'E', target: 'direction', range: 3.5, backswing: 0.1, cooldown: [11, 9, 7], cost: { mana: 50 }, anim: 'castE', castPoint: 0.1, castEvent: 'cast',
    effects: [{ op: 'dash', distance: 3.5, seconds: 0.2 }, { op: 'status', id: 'sela.quick-step', to: 'self', duration: 3, value: [40, 70, 100] }] }),
  // Wickstorm: 10 bolts over 2.5 s (a pulse every 7 ticks), fanned evenly across a 60 deg cone.
  A({ id: 'sela.r', slot: 'R', target: 'direction', range: 8, cooldown: [75, 65, 55], cost: { mana: [120, 150, 180] }, anim: 'castR_in', castPoint: 0.333, castEvent: 'cast', animLoop: 'castR_loop', animOut: 'castR_out', angle: 60,
    channel: { seconds: 2.5, every: 0.23, effects: [{ op: 'hook', name: 'wickBolt' }] } }),

  // ----- Oriel, the Glasswright (BIBLE 4.3)
  { id: 'oriel.trait', target: 'passive', passive: 'warm-breath', levels: 1 },
  // Lens Beam: the 0.5 s focus is the cast point.
  A({ id: 'oriel.q', slot: 'Q', target: 'direction', range: 9, cooldown: 10, cost: { mana: 90 }, anim: 'castQ', castPoint: 0.5, castEvent: 'cast', width: 1,
    effects: [
      { op: 'line', length: 9, width: 1, mask: 'enemy', effects: [dmg([90, 150, 210])] },
      { op: 'line', length: 9, width: 1, mask: 'ally', effects: [{ op: 'hook', name: 'notCaster', fx: [{ op: 'heal', amount: [60, 100, 140] }] }] },
    ] }),
  A({ id: 'oriel.w', slot: 'W', target: 'unit', targetMask: 'ally hero', range: 7, cooldown: 14, cost: { mana: 80 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast',
    effects: [{ op: 'shield', id: 'oriel.bulwark', amount: [100, 160, 220], duration: 4 }, { op: 'status', id: 'warm-breath-speed' }] }),
  A({ id: 'oriel.e', slot: 'E', target: 'point', range: 8, cooldown: 13, cost: { mana: 85 }, anim: 'castE', castPoint: 0.333, castEvent: 'cast', radius: 1.5,
    effects: [{ op: 'projectile', kind: 'arc', speed: 16, onHit: [{ op: 'area', radius: 1.5, mask: 'enemy', effects: [
      dmg([40, 70, 100]), { op: 'status', id: 'root', duration: [1.0, 1.3, 1.6] },
    ] }] }] }),
  A({ id: 'oriel.r', slot: 'R', target: 'point', range: 6, cooldown: [90, 80, 70], cost: { mana: [150, 175, 200] }, anim: 'castR', castPoint: 0.583, castEvent: 'cast', radius: 4,
    effects: [
      { op: 'spawnZone', radius: 4, duration: [4, 5, 6], every: 1, mask: 'ally', blocksProjectiles: true, effects: [{ op: 'heal', amount: [50, 75, 100] }] },
      { op: 'light', radius: 4, color: '#fff4d6', duration: 4 },
    ] }),

  // ----- Mirrow, the Duskmoth (BIBLE 4.4)
  { id: 'mirrow.trait', target: 'passive', passive: 'night-born', levels: 1 },
  A({ id: 'mirrow.q', slot: 'Q', target: 'none', range: 3, cooldown: 14, cost: { mana: 75 }, anim: 'castQ', castPoint: 0.25, castEvent: 'release', radius: 3,
    effects: [
      { op: 'area', at: 'self', radius: 3, mask: 'enemy', effects: [{ op: 'status', id: 'mirrow.blind', duration: 2 }] },
      { op: 'status', id: 'mirrow.veiled', to: 'self', duration: [1.5, 2, 2.5] },
    ] }),
  A({ id: 'mirrow.w', slot: 'W', target: 'unit', targetMask: 'enemy', range: 1.8, cooldown: 6, cost: { mana: 50 }, anim: 'castW', castPoint: 0.2, castEvent: 'hit',
    effects: [dmg([50, 85, 120]), { op: 'delay', seconds: 0.25, effects: [
      dmg([50, 85, 120]), { op: 'status', id: 'mirrow.bleed', duration: 4, value: [10, 15, 20] },
    ] }] }),
  // Moth Flit: night gives +2 range and half cooldown (hooks.setNight swaps the cast range and cooldown).
  A({ id: 'mirrow.e', slot: 'E', target: 'point', range: [6, 7, 8], backswing: 0.1, cooldown: [12, 10, 8], cost: { mana: 60 }, anim: 'castE', castPoint: 0.25, castEvent: 'release',
    nightRange: [8, 9, 10], nightCooldown: [6, 5, 4],
    effects: [{ op: 'if', test: 'isNight', then: [{ op: 'blink', range: [8, 9, 10] }], else: [{ op: 'blink', range: [6, 7, 8] }] }] }),
  A({ id: 'mirrow.r', slot: 'R', target: 'unit', targetMask: 'enemy hero', range: 5, cooldown: [70, 60, 50], cost: { mana: [120, 140, 160] }, anim: 'castR', castPoint: 0.55, castEvent: 'hit',
    effects: [
      { op: 'blink', range: 6 },
      { op: 'damage', type: 'arcane', amount: [120, 200, 280], bonusMissingHp: 10 },
      { op: 'status', id: 'mirrow.snuffed', duration: [1.5, 2, 2.5] },
    ] }),

  // ----- Gorrum, the Rootfist (BIBLE 4.5)
  { id: 'gorrum.trait', target: 'passive', passive: 'deep-roots', levels: 1 },
  A({ id: 'gorrum.q', slot: 'Q', target: 'direction', range: 8, cooldown: 11, cost: { mana: 80 }, anim: 'castQ', castPoint: 0.35, castEvent: 'release', width: 1.2,
    effects: [{ op: 'projectile', kind: 'free', speed: 16, radius: 0.6, range: 8, pierce: 0, mask: 'enemy hero', onHit: [
      dmg([60, 100, 140]), { op: 'status', id: 'root', duration: [1.0, 1.3, 1.6] }, { op: 'pull', distance: 2, seconds: 0.25 },
    ] }] }),
  A({ id: 'gorrum.w', slot: 'W', target: 'none', range: 2.8, cooldown: 7, cost: { mana: 60 }, anim: 'castW', castPoint: 0.45, castEvent: 'hit', radius: 2.8,
    effects: [{ op: 'area', at: 'self', radius: 2.8, mask: 'enemy', effects: [dmg([70, 120, 170]), { op: 'status', id: 'slow', duration: 1.5, value: 35 }] }] }),
  { id: 'gorrum.e', slot: 'E', target: 'toggle', toggle: 'gorrum.overgrowth', levels: 3, cooldown: 2, anim: 'castE', castPoint: 0.333, castEvent: 'release', upkeep: 8 },
  A({ id: 'gorrum.r', slot: 'R', target: 'none', cooldown: [85, 75, 65], cost: { mana: [100, 125, 150] }, anim: 'castR', castPoint: 0.5, castEvent: 'release',
    effects: [{ op: 'status', id: 'gorrum.elder', to: 'self', duration: [8, 10, 12] }] }),

  // ----- Wren, Choir of Shards (BIBLE 4.6)
  { id: 'wren.trait', target: 'passive', passive: 'resonance', levels: 1 },
  A({ id: 'wren.q', slot: 'Q', target: 'direction', range: 11, cooldown: 7, cost: { mana: 70 }, anim: 'castQ', castPoint: 0.3, castEvent: 'release', width: 0.8,
    effects: [{ op: 'projectile', kind: 'free', speed: 18, radius: 0.4, range: 11, pierce: 99, mask: 'enemy', onHit: [
      dmg([80, 130, 180]), { op: 'status', id: 'wren.resonating', duration: 3 },
    ] }] }),
  A({ id: 'wren.w', slot: 'W', target: 'point', range: 9, cooldown: 11, cost: { mana: 95 }, anim: 'castW', castPoint: 0.35, castEvent: 'release', telegraph: 0.6, radius: 2.2,
    effects: [{ op: 'delay', seconds: 0.6, effects: [{ op: 'area', radius: 2.2, mask: 'enemy', effects: [
      dmg([90, 150, 210]),
      { op: 'if', test: 'hasStatus', id: 'wren.resonating', then: [{ op: 'status', id: 'stun', duration: 1.0 }, { op: 'dispel', id: 'wren.resonating' }] },
    ] }] }] }),
  A({ id: 'wren.e', slot: 'E', target: 'none', cooldown: 16, cost: { mana: 60 }, anim: 'castE', castPoint: 0.25, castEvent: 'release', radius: 2,
    effects: [{ op: 'hook', name: 'selfTarget', fx: [{ op: 'shield', id: 'wren.shatterward', amount: [80, 130, 180], duration: 2.5 }] }] }),
  A({ id: 'wren.r', slot: 'R', target: 'point', range: 10, cooldown: [90, 80, 70], cost: { mana: [160, 190, 220] }, anim: 'castR_in', castPoint: 0.333, castEvent: 'end', animLoop: 'castR_loop', animOut: 'castR_out', radius: 5,
    channel: { seconds: 2, every: 0.66, effects: [{ op: 'area', radius: 5, mask: 'enemy', effects: [
      dmg([110, 170, 230]),
      { op: 'if', test: 'pulseIs', value: 3, then: [{ op: 'status', id: 'stun', duration: 1.0 }] },
    ] }] } }),

  // ===== Wave 1 (R5, P5A, M-ROSTER). Clips come from heroes-3.json (castEvent times copied from the
  // clip the hero's table is based on; see games/hollow-crown/tools/heroes3/make_heroes_3.mjs).
  // ----- Pell Sootstep, the Flue Runner (BIBLE 4.8): Emberhold mobile assassin, melee
  { id: 'pell.trait', target: 'passive', passive: 'clean-sweep', levels: 1 },
  // Flue Dash: hit everything on the 5-tile line, then dash down it.
  A({ id: 'pell.q', slot: 'Q', target: 'direction', range: 5, backswing: 0.1, cooldown: [10, 9, 8], cost: { mana: 65 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', width: 1.2,
    effects: [
      { op: 'line', length: 5, width: 1.2, mask: 'enemy', effects: [dmg([60, 100, 140]), { op: 'status', id: 'pell.sooted', duration: 4, value: [10, 15, 20] }] },
      { op: 'dash', distance: 5, seconds: 0.25 },
    ] }),
  // Soot Cloud: a burst round Pell that soots and slows.
  A({ id: 'pell.w', slot: 'W', target: 'none', range: 2.5, cooldown: [12, 11, 10], cost: { mana: 70 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', radius: 2.5,
    effects: [{ op: 'area', at: 'self', radius: 2.5, mask: 'enemy', effects: [
      dmg([50, 80, 110]), { op: 'status', id: 'pell.sooted', duration: 4, value: [10, 15, 20] }, { op: 'status', id: 'slow', duration: 1.5, value: 30 },
    ] }] }),
  // Rooftop Hop: a short blink (Clean Sweep halves its cooldown on a kill).
  A({ id: 'pell.e', slot: 'E', target: 'point', range: [5, 6, 7], backswing: 0.1, cooldown: [15, 13, 11], cost: { mana: 50 }, anim: 'castE', castPoint: 0.333, castEvent: 'cast',
    effects: [{ op: 'blink', range: [5, 6, 7] }] }),
  // Chimney Fall: leap to a point; the landing hits radius 2, roots, and hits again below 35% HP.
  A({ id: 'pell.r', slot: 'R', target: 'point', range: 8, cooldown: [70, 60, 50], cost: { mana: [120, 140, 160] }, anim: 'castR', castPoint: 0.333, castEvent: 'leapStart', radius: 2,
    effects: [{ op: 'leap', seconds: 0.5, onLand: [{ op: 'area', radius: 2, mask: 'enemy', effects: [
      dmg([150, 230, 310]), { op: 'status', id: 'root', duration: 0.6 },
      { op: 'if', test: 'hpBelow', value: 0.35, then: [dmg([90, 140, 190])] },
    ] }] }] }),

  // ----- Hesper Slagwright, the Foundry Keeper (BIBLE 4.9): Emberhold zone controller, ranged
  { id: 'hesper.trait', target: 'passive', passive: 'slag-skin', levels: 1 },
  // Slag Pour: a pool that burns and slows for 4 s.
  A({ id: 'hesper.q', slot: 'Q', target: 'point', range: 8, cooldown: [11, 10, 9], cost: { mana: 80 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', radius: 2,
    effects: [
      { op: 'spawnZone', radius: 2, duration: 4, every: 0.5, mask: 'enemy', effects: [dmg([12, 18, 24]), { op: 'status', id: 'slow', duration: 0.6, value: 30 }] },
      { op: 'light', radius: 2, color: '#ff8a2a', duration: 4 },
    ] }),
  // Kiln Ring: the ground glows 0.8 s, then roots and burns.
  A({ id: 'hesper.w', slot: 'W', target: 'point', range: 8, cooldown: [14, 13, 12], cost: { mana: 95 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', telegraph: 0.8, radius: 2.5,
    effects: [{ op: 'delay', seconds: 0.8, effects: [{ op: 'area', radius: 2.5, mask: 'enemy', effects: [
      dmg([70, 110, 150]), { op: 'status', id: 'root', duration: [1.0, 1.25, 1.5] },
    ] }] }] }),
  // Firebreak: a wall of sparks along a line; enemies on it are silenced.
  A({ id: 'hesper.e', slot: 'E', target: 'direction', range: 8, cooldown: [16, 14, 12], cost: { mana: 85 }, anim: 'castE', castPoint: 0.5, castEvent: 'cast', width: 1.6,
    effects: [{ op: 'line', length: 8, width: 1.6, mask: 'enemy', effects: [dmg([50, 80, 110]), { op: 'status', id: 'hesper.choked', duration: [1.0, 1.25, 1.5] }] }] }),
  // Foundry Floor: a wide floor of slag for 5 to 7 s.
  A({ id: 'hesper.r', slot: 'R', target: 'point', range: 9, cooldown: [85, 75, 65], cost: { mana: [150, 175, 200] }, anim: 'castR', castPoint: 0.583, castEvent: 'cast', radius: 4.5,
    effects: [
      { op: 'spawnZone', radius: 4.5, duration: [5, 6, 7], every: 0.5, mask: 'enemy', effects: [dmg([22, 30, 38]), { op: 'status', id: 'slow', duration: 0.6, value: 35 }] },
      { op: 'light', radius: 4.5, color: '#ff8a2a', duration: 5 },
    ] }),

  // ----- Fenna, the Silk Mender (BIBLE 4.10): Veilwood support saver, ranged
  { id: 'fenna.trait', target: 'passive', passive: 'silk-sense', levels: 1 },
  // Mending Thread: a heal now and a heal each second for 4 s.
  A({ id: 'fenna.q', slot: 'Q', target: 'unit', targetMask: 'ally hero', range: 8, cooldown: [9, 8, 7], cost: { mana: 80 }, anim: 'castQ', castPoint: 0.3, castEvent: 'release',
    effects: [{ op: 'heal', amount: [90, 140, 190] }, { op: 'status', id: 'fenna.thread', duration: 4, value: [15, 22, 30] }] }),
  // Snare Silk: a sticky shot that roots the first enemy.
  A({ id: 'fenna.w', slot: 'W', target: 'direction', range: 9, cooldown: [13, 12, 11], cost: { mana: 85 }, anim: 'castW', castPoint: 0.35, castEvent: 'release', width: 1,
    effects: [{ op: 'projectile', kind: 'free', speed: 16, radius: 0.5, range: 9, pierce: 0, mask: 'enemy', onHit: [
      dmg([70, 105, 140]), { op: 'status', id: 'root', duration: [1.0, 1.25, 1.5] },
    ] }] }),
  // Cocoon: wrap an allied hero: cleansed, untouchable and still for 1.25 s, then healed.
  A({ id: 'fenna.e', slot: 'E', target: 'unit', targetMask: 'ally hero', range: 7, cooldown: [24, 20, 16], cost: { mana: 90 }, anim: 'castE', castPoint: 0.25, castEvent: 'release',
    effects: [{ op: 'dispel', kind: 'basic' }, { op: 'status', id: 'fenna.cocoon', duration: 1.25, value: [60, 100, 140] }] }),
  // Shroud Weave: a 2 s channel; four pulses heal allied heroes within 6 and cut the damage they take.
  A({ id: 'fenna.r', slot: 'R', target: 'none', range: 6, cooldown: [90, 80, 70], cost: { mana: [150, 175, 200] }, anim: 'castR_in', castPoint: 0.333, castEvent: 'end', animLoop: 'castR_loop', animOut: 'castR_out', radius: 6,
    channel: { seconds: 2, every: 0.5, effects: [{ op: 'area', at: 'caster', radius: 6, mask: 'ally hero', effects: [
      { op: 'heal', amount: [45, 65, 85] }, { op: 'status', id: 'fenna.shroud', duration: 0.6, value: [25, 32, 40] },
    ] }] } }),

  // ----- Ossery, the Seed Mortar (BIBLE 4.11): Veilwood ranged siege
  { id: 'ossery.trait', target: 'passive', passive: 'long-stalk', levels: 1 },
  // Seed Lob: a seed arcs to the point and bursts.
  A({ id: 'ossery.q', slot: 'Q', target: 'point', range: 11, cooldown: [8, 7, 6], cost: { mana: 75 }, anim: 'castQ', castPoint: 0.35, castEvent: 'release', radius: 1.8,
    effects: [{ op: 'projectile', kind: 'arc', speed: 14, onHit: [{ op: 'area', radius: 1.8, mask: 'enemy', effects: [dmg([70, 110, 150])] }] }] }),
  // Burr Field: burrs that prick and slow for 5 s.
  A({ id: 'ossery.w', slot: 'W', target: 'point', range: 9, cooldown: [15, 14, 13], cost: { mana: 80 }, anim: 'castW', castPoint: 0.333, castEvent: 'release', radius: 2.5,
    effects: [{ op: 'spawnZone', radius: 2.5, duration: 5, every: 0.5, mask: 'enemy', effects: [dmg([10, 15, 20]), { op: 'status', id: 'slow', duration: 0.6, value: 30 }] }] }),
  // Dig In: brace for 5 s (75% slower) with +2 / 2.5 / 3 range and +15% damage.
  A({ id: 'ossery.e', slot: 'E', target: 'none', cooldown: [16, 14, 12], cost: { mana: 50 }, anim: 'castE', castPoint: 0.45, castEvent: 'hit',
    effects: [{ op: 'status', id: 'ossery.dug', to: 'self', duration: 5, value: [2, 2.5, 3] }] }),
  // Thornfall: the ground is marked for 1 s, then five volleys land 0.3 s apart.
  A({ id: 'ossery.r', slot: 'R', target: 'point', range: 16, cooldown: [80, 70, 60], cost: { mana: [130, 155, 180] }, anim: 'castR', castPoint: 0.5, castEvent: 'release', telegraph: 1.0, radius: 4,
    effects: [{ op: 'delay', seconds: 1.0, effects: [{ op: 'repeat', count: 5, every: 0.3, effects: [
      { op: 'area', radius: 4, mask: 'enemy', effects: [dmg([45, 70, 95])] },
    ] }] }] }),

  // ===== Wave 2 (R6, P6A, D1: 16 heroes). Clips come from heroes-3.json like wave 1 (make_heroes_3.mjs maps each
  // slot to a base clip; castPoint is that clip's castEvent time).
  // ----- Corran Bellhammer, the Anvil Bell (BIBLE 4.12): Emberhold bruiser, melee
  { id: 'corran.trait', target: 'passive', passive: 'ringing-iron', levels: 1 },
  // Toll Strike: a 70 deg swing 3.5 tiles long that hurts and slows.
  A({ id: 'corran.q', slot: 'Q', target: 'direction', range: 3.5, cooldown: [9, 8, 7], cost: { mana: 70 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', angle: 70,
    effects: [{ op: 'cone', length: 3.5, angle: 70, mask: 'enemy', effects: [dmg([75, 120, 165]), { op: 'status', id: 'slow', duration: 1.5, value: 30 }] }] }),
  // Anvil Ward: a shield on himself for 3 s; when it breaks it rings out (hurt and slow round him).
  A({ id: 'corran.w', slot: 'W', target: 'none', range: 2.2, cooldown: [16, 14, 12], cost: { mana: 80 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', radius: 2.2,
    effects: [{ op: 'hook', name: 'selfTarget', fx: [{ op: 'shield', id: 'corran.anvil', amount: [110, 170, 230], duration: 3 }] }] }),
  // Bell Rush: dash 5 tiles, then a ring round him that stuns 0.6 s.
  A({ id: 'corran.e', slot: 'E', target: 'direction', range: 5, backswing: 0.1, cooldown: [14, 13, 12], cost: { mana: 75 }, anim: 'castE', castPoint: 0.333, castEvent: 'cast', radius: 1.8,
    effects: [{ op: 'dash', distance: 5, seconds: 0.3 }, { op: 'delay', seconds: 0.3, effects: [{ op: 'area', at: 'caster', radius: 1.8, mask: 'enemy', effects: [
      dmg([50, 80, 110]), { op: 'status', id: 'stun', duration: 0.6 },
    ] }] }] }),
  // Great Peal: one blow on the ground; everyone within 4 is hurt and stunned 1 s, then slowed.
  A({ id: 'corran.r', slot: 'R', target: 'none', range: 4, cooldown: [85, 75, 65], cost: { mana: [120, 140, 160] }, anim: 'castR', castPoint: 0.417, castEvent: 'cast', radius: 4,
    effects: [{ op: 'area', at: 'self', radius: 4, mask: 'enemy', effects: [
      dmg([150, 230, 310]), { op: 'status', id: 'stun', duration: 1.0 }, { op: 'delay', seconds: 1.0, effects: [{ op: 'status', id: 'slow', duration: 2, value: 30 }] },
    ] }, { op: 'light', radius: 4, color: '#ffb84a', duration: 1 }] }),

  // ----- Ysolde Ashreader, the Ember Scribe (BIBLE 4.13): Emberhold mage, ranged
  { id: 'ysolde.trait', target: 'passive', passive: 'kindled-ink', levels: 1 },
  // Cinder Script: a line of burning script; the first enemy hit burns for 3 s.
  A({ id: 'ysolde.q', slot: 'Q', target: 'direction', range: 10, cooldown: [8, 7, 6], cost: { mana: 75 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', width: 0.8,
    effects: [{ op: 'projectile', kind: 'free', speed: 17, radius: 0.4, range: 10, pierce: 0, mask: 'enemy', onHit: [
      dmg([85, 135, 185]), { op: 'status', id: 'ysolde.burn', duration: 3, value: [16, 24, 32] },
    ] }] }),
  // Hush Seal: the ground glows 0.5 s, then hurts and silences.
  A({ id: 'ysolde.w', slot: 'W', target: 'point', range: 8, cooldown: [14, 13, 12], cost: { mana: 95 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', telegraph: 0.5, radius: 2,
    effects: [{ op: 'delay', seconds: 0.5, effects: [{ op: 'area', radius: 2, mask: 'enemy', effects: [
      dmg([75, 120, 165]), { op: 'status', id: 'ysolde.hushed', duration: [1.2, 1.5, 1.8] },
    ] }] }] }),
  // Ember Mark: an enemy hero takes 15 / 20 / 25% more damage from Ysolde for 4 s.
  A({ id: 'ysolde.e', slot: 'E', target: 'unit', targetMask: 'enemy hero', range: 8, cooldown: [15, 13, 11], cost: { mana: 60 }, anim: 'castE', castPoint: 0.5, castEvent: 'cast',
    effects: [dmg([55, 80, 105]), { op: 'status', id: 'ysolde.marked', duration: 4, value: [15, 20, 25] }] }),
  // Burning Page: a page of fire 1 s later, then three burns 0.6 s apart in radius 3.5.
  A({ id: 'ysolde.r', slot: 'R', target: 'point', range: 10, cooldown: [85, 75, 65], cost: { mana: [160, 190, 220] }, anim: 'castR', castPoint: 0.583, castEvent: 'cast', telegraph: 0.8, radius: 3.5,
    effects: [{ op: 'delay', seconds: 0.8, effects: [{ op: 'repeat', count: 3, every: 0.6, effects: [
      { op: 'area', radius: 3.5, mask: 'enemy', effects: [dmg([85, 130, 175])] },
    ] }, { op: 'light', radius: 3.5, color: '#ff7a3a', duration: 1.8 }] }] }),

  // ----- Dace Kettleback, the Boiler Gunner (BIBLE 4.14): Emberhold ranged siege
  { id: 'dace.trait', target: 'passive', passive: 'scald-shot', levels: 1 },
  // Boiler Shell: a shell arcs to the point, bursts and pushes 1.5 tiles out.
  A({ id: 'dace.q', slot: 'Q', target: 'point', range: 10, cooldown: [9, 8, 7], cost: { mana: 75 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', radius: 1.8,
    effects: [{ op: 'projectile', kind: 'arc', speed: 15, onHit: [{ op: 'area', radius: 1.8, mask: 'enemy', effects: [
      dmg([75, 115, 155]), { op: 'knock', distance: 1.5, seconds: 0.2, from: 'point' },
    ] }] }] }),
  // Steam Vent: a cloud for 4 s: a scald every 0.5 s, and 40% of attacks from inside miss.
  A({ id: 'dace.w', slot: 'W', target: 'point', range: 8, cooldown: [15, 14, 13], cost: { mana: 80 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', radius: 2.5,
    effects: [{ op: 'spawnZone', radius: 2.5, duration: 4, every: 0.5, mask: 'enemy', effects: [dmg([9, 13, 17]), { op: 'status', id: 'dace.scalded', duration: 0.6 }] }] }),
  // Pressure Jump: a 5-tile blast of steam carries him; where he lands, enemies within 2 are slowed.
  A({ id: 'dace.e', slot: 'E', target: 'direction', range: 5, backswing: 0.1, cooldown: [16, 14, 12], cost: { mana: 60 }, anim: 'castE', castPoint: 0.333, castEvent: 'cast', radius: 2,
    effects: [{ op: 'dash', distance: 5, seconds: 0.3 }, { op: 'delay', seconds: 0.3, effects: [{ op: 'area', at: 'caster', radius: 2, mask: 'enemy', effects: [{ op: 'status', id: 'slow', duration: 1.5, value: 35 }] }] }] }),
  // Long Kettle: a marked spot far away; 1.2 s later one heavy shell lands in radius 2.5.
  A({ id: 'dace.r', slot: 'R', target: 'point', range: 18, cooldown: [80, 70, 60], cost: { mana: [130, 155, 180] }, anim: 'castR', castPoint: 0.417, castEvent: 'cast', telegraph: 1.2, radius: 2.5,
    effects: [{ op: 'delay', seconds: 1.2, effects: [
      { op: 'area', radius: 2.5, mask: 'enemy', effects: [dmg([230, 340, 450]), { op: 'status', id: 'slow', duration: 2, value: 40 }] },
      { op: 'light', radius: 2.5, color: '#ffd080', duration: 1 },
    ] }] }),

  // ----- Hollin Barkward, the Moss Shell (BIBLE 4.15): Veilwood tank, melee
  { id: 'hollin.trait', target: 'passive', passive: 'thick-bark', levels: 1 },
  // Root Line: roots race 7 tiles along the aim; enemies on it are hurt and rooted.
  A({ id: 'hollin.q', slot: 'Q', target: 'direction', range: 7, cooldown: [12, 11, 10], cost: { mana: 85 }, anim: 'castQ', castPoint: 0.35, castEvent: 'release', width: 1.4,
    effects: [{ op: 'line', length: 7, width: 1.4, mask: 'enemy', effects: [dmg([60, 100, 140]), { op: 'status', id: 'root', duration: [1.0, 1.25, 1.5] }] }] }),
  // Bark Skin: an allied hero (or himself) gets a shield and +3 armour for 4 s.
  A({ id: 'hollin.w', slot: 'W', target: 'unit', targetMask: 'ally hero', range: 6, cooldown: [14, 12, 10], cost: { mana: 80 }, anim: 'castW', castPoint: 0.333, castEvent: 'release',
    effects: [{ op: 'shield', id: 'hollin.bark', amount: [90, 145, 200], duration: 4 }] }),
  // Shell Spin: a spin round him that hurts and slows.
  A({ id: 'hollin.e', slot: 'E', target: 'none', range: 2.4, cooldown: [8, 7, 6], cost: { mana: 55 }, anim: 'castE', castPoint: 0.45, castEvent: 'hit', radius: 2.4,
    effects: [{ op: 'area', at: 'self', radius: 2.4, mask: 'enemy', effects: [dmg([60, 100, 140]), { op: 'status', id: 'slow', duration: 2, value: 30 }] }] }),
  // Grove Hold: the ground is marked 0.6 s, then every enemy in radius 3.5 is hurt and rooted.
  A({ id: 'hollin.r', slot: 'R', target: 'point', range: 7, cooldown: [85, 75, 65], cost: { mana: [130, 155, 180] }, anim: 'castR', castPoint: 0.5, castEvent: 'release', telegraph: 0.6, radius: 3.5,
    effects: [{ op: 'delay', seconds: 0.6, effects: [{ op: 'area', radius: 3.5, mask: 'enemy', effects: [
      dmg([110, 170, 230]), { op: 'status', id: 'root', duration: [1.6, 1.9, 2.2] },
    ] }, { op: 'light', radius: 3.5, color: '#8af2a0', duration: 2 }] }] }),

  // ----- Quill Thornshot, the Bramble Archer (BIBLE 4.16): Veilwood carry, ranged
  { id: 'quill.trait', target: 'passive', passive: 'barbed-tips', levels: 1 },
  // Thorn Volley: a 40 deg fan of thorns 7 tiles long.
  A({ id: 'quill.q', slot: 'Q', target: 'direction', range: 7, cooldown: [9, 8, 7], cost: { mana: 70 }, anim: 'castQ', castPoint: 0.333, castEvent: 'cast', angle: 40,
    effects: [{ op: 'cone', length: 7, angle: 40, mask: 'enemy', effects: [dmg([70, 115, 160])] }] }),
  // Hunter's Focus: +30 / 45 / 60 attack speed for 4 s.
  A({ id: 'quill.w', slot: 'W', target: 'none', cooldown: [16, 14, 12], cost: { mana: 50 }, anim: 'castW', castPoint: 0.417, castEvent: 'cast', radius: 1,
    effects: [{ op: 'status', id: 'quill.focus', to: 'self', duration: 4, value: [30, 45, 60] }] }),
  // Vault: a 4-tile leap-step along the aim.
  A({ id: 'quill.e', slot: 'E', target: 'direction', range: 4, backswing: 0.1, cooldown: [13, 11, 9], cost: { mana: 45 }, anim: 'castE', castPoint: 0.333, castEvent: 'cast',
    effects: [{ op: 'dash', distance: 4, seconds: 0.2 }] }),
  // Heartwood Arrow: one arrow down a 20-tile line; the first enemy hero it meets is hurt and stunned.
  A({ id: 'quill.r', slot: 'R', target: 'direction', range: 20, cooldown: [80, 70, 60], cost: { mana: [120, 140, 160] }, anim: 'castR', castPoint: 0.333, castEvent: 'cast', width: 1.2,
    effects: [{ op: 'projectile', kind: 'free', speed: 24, radius: 0.6, range: 20, pierce: 0, mask: 'enemy hero', onHit: [
      dmg([200, 300, 400]), { op: 'status', id: 'stun', duration: [1.0, 1.25, 1.5] },
    ] }] }),

  // ----- Lisle Mistcaller, the Fog Warden (BIBLE 4.17): Veilwood zone controller, ranged
  { id: 'lisle.trait', target: 'passive', passive: 'damp-cloak', levels: 1 },
  // Mist Bank: a bank of river mist for 4 s: slowed, 30% of attacks miss, a chill every 0.5 s.
  A({ id: 'lisle.q', slot: 'Q', target: 'point', range: 8, cooldown: [12, 11, 10], cost: { mana: 80 }, anim: 'castQ', castPoint: 0.35, castEvent: 'release', radius: 2.5,
    effects: [{ op: 'spawnZone', radius: 2.5, duration: 4, every: 0.5, mask: 'enemy', effects: [
      dmg([14, 20, 26]), { op: 'status', id: 'slow', duration: 0.6, value: 30 }, { op: 'status', id: 'lisle.fogged', duration: 0.6 },
    ] }] }),
  // Undertow: the ground swirls 0.6 s, then hurts and drags 2 tiles toward Lisle.
  A({ id: 'lisle.w', slot: 'W', target: 'point', range: 8, cooldown: [13, 12, 11], cost: { mana: 90 }, anim: 'castW', castPoint: 0.3, castEvent: 'release', telegraph: 0.6, radius: 2,
    effects: [{ op: 'delay', seconds: 0.6, effects: [{ op: 'area', radius: 2, mask: 'enemy', effects: [
      dmg([90, 135, 180]), { op: 'pull', distance: 2, seconds: 0.3 },
    ] }] }] }),
  // Drift: an allied hero is cleansed and runs 25% faster for 3 s.
  A({ id: 'lisle.e', slot: 'E', target: 'unit', targetMask: 'ally hero', range: 7, cooldown: [16, 14, 12], cost: { mana: 60 }, anim: 'castE', castPoint: 0.25, castEvent: 'release',
    effects: [{ op: 'dispel', kind: 'basic' }, { op: 'status', id: 'lisle.drift', duration: 3 }] }),
  // Drowned Hollow: a hollow of deep fog for 4 to 6 s: inside, enemies are silenced, slowed and chilled.
  A({ id: 'lisle.r', slot: 'R', target: 'point', range: 9, cooldown: [85, 75, 65], cost: { mana: [150, 175, 200] }, anim: 'castR', castPoint: 0.35, castEvent: 'release', radius: 4,
    effects: [
      { op: 'spawnZone', radius: 4, duration: [4, 5, 6], every: 0.5, mask: 'enemy', effects: [dmg([14, 20, 26]), { op: 'status', id: 'slow', duration: 0.6, value: 25 }, { op: 'status', id: 'lisle.drowned', duration: 0.6 }] },
      { op: 'light', radius: 4, color: '#9ad8ff', duration: 4 },
    ] }),
];

// Item actives (BIBLE 14). Consumables have a 1 s cooldown so a double press uses one charge.
const ITEM_ABILITIES = [
  { id: 'mending-draught.use', target: 'none', levels: 1, cooldown: 1, effects: [{ op: 'hook', name: 'selfTarget', fx: [{ op: 'status', id: 'mending' }] }] },
  { id: 'watcher-seed.use', target: 'point', levels: 1, range: 5, cooldown: 1, effects: [{ op: 'summon', kind: 'watcher-sprout', duration: 180 }] },
  { id: 'moonlit-lens.use', target: 'point', levels: 1, range: 12, cooldown: 40, radius: 8, effects: [{ op: 'reveal', radius: 8, duration: 4, trueSight: true }] },
  { id: 'heartwood-totem.use', target: 'none', levels: 1, cooldown: 45, radius: 7,
    effects: [{ op: 'area', at: 'self', radius: 7, mask: 'ally hero', effects: [{ op: 'heal', amount: 150 }] }] },
];

// Monster moves cast by game/rules (BIBLE 6).
const MONSTER_ABILITIES = [
  { id: 'thornback.charge', target: 'point', levels: 1, effects: [{ op: 'dash', distance: 3, seconds: 0.3 }] },
  { id: 'cairnback.slam', target: 'none', levels: 1, castPoint: 0.6, backswing: 0.3, cooldown: 6, radius: 2,
    effects: [{ op: 'area', at: 'self', radius: 2, mask: 'enemy', effects: [{ op: 'damage', type: 'steel', amount: 120 }] }] },
  // Maul: Cindermaw's attack hits a 120 deg cone 2.5 tiles past its own radius (2), for 120.
  { id: 'cindermaw.maul', target: 'passive', passive: 'cindermaw.maul', levels: 1 },
  { id: 'cindermaw.spit', target: 'point', levels: 1, telegraph: 0.8, radius: 1.8,
    effects: [{ op: 'delay', seconds: 0.8, effects: [
      { op: 'area', radius: 1.8, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 100 }] }, // R1 CR-game 2: 150 -> 100
      { op: 'spawnZone', radius: 1.8, duration: 3, every: 1, mask: 'enemy', effects: [{ op: 'damage', type: 'arcane', amount: 40 }] },
      { op: 'light', radius: 1.8, color: '#ff6a1a', duration: 3 },
    ] }] },
  { id: 'cindermaw.quake', target: 'none', levels: 1, telegraph: 1.0, radius: 6,
    effects: [{ op: 'delay', seconds: 1.0, effects: [{ op: 'area', at: 'self', radius: 6, mask: 'enemy', effects: [
      { op: 'damage', type: 'arcane', amount: 100 }, { op: 'knock', distance: 3, seconds: 0.35 },
    ] }] }] },
];
STATUSES.push({ id: 'cindermaw.maul', ...perm, onAttack: [{ op: 'cone', length: 4.5, angle: 120, mask: 'enemy', effects: [{ op: 'damage', type: 'steel', amount: 120, attack: true }] }] });

export const ABILITIES = [...HERO_ABILITIES, ...ITEM_ABILITIES, ...MONSTER_ABILITIES];
export const ABILITY_BY_ID = Object.freeze(Object.fromEntries(ABILITIES.map((a) => [a.id, a])));

// Shape facts for input, touch aim and cast previews (E9 request): what the player aims and how big.
// target: 'point'|'unit'|'none'|'direction'|'toggle'|'passive'; shape: 'line'|'cone'|'circle'|null.
// range, radius, width and angle are for rank 1 (tiles, degrees); rank arrays give their first value.
const first = (v) => (Array.isArray(v) ? v[0] : v || 0);
export function abilityInfo(id) {
  const a = ABILITY_BY_ID[id];
  if (!a) return { id, target: 'none', shape: null, range: 0, radius: 0, width: 0, angle: 0, telegraph: 0 };
  const shape = a.angle ? 'cone' : a.width ? 'line' : a.radius ? 'circle' : null;
  return {
    id, target: a.target, shape, range: first(a.range), radius: first(a.radius), width: first(a.width), angle: first(a.angle),
    telegraph: first(a.telegraph), channel: a.channel ? first(a.channel.seconds) : 0, cooldown: a.cooldown || 0, mana: a.cost ? a.cost.mana : 0,
  };
}

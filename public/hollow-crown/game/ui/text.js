// UI copy for the HUD and the menus (package G5). Names and numbers come from BIBLE 3, 4, 14 and 16.
// The pixel fonts have capitals only, so everything here is drawn upper case (see `up`).
// Lines are short on purpose: the portrait phone UI is 195 UI px wide (about 30 letters).

export const up = (s) => String(s).toUpperCase();

export const FACTIONS = {
  emberhold: { id: 'emberhold', name: 'Emberhold', style: 'ember', team: 0, line: ['Lamp-folk of the south-west.', 'Fire lives inside all they build.'], color: '#e8a15a' },
  veilwood: { id: 'veilwood', name: 'Veilwood', style: 'veil', team: 1, line: ['Moth-kin and root-spirits.', 'Their light glows from within.'], color: '#5ff2e0' },
};
export const FACTION_OF_TEAM = ['emberhold', 'veilwood'];
export const styleOf = (faction) => (FACTIONS[faction] ? FACTIONS[faction].style : 'plain');

// Ability names and one short line each (BIBLE 4). key: '<hero>.<slot>' as in content/abilities.js.
export const ABILITY_TEXT = {
  'brannoc.q': ['Shovelful of Coals', 'Coals burn and slow'], 'brannoc.w': ['Bellows Blast', 'Cone push of 2.5 tiles'],
  'brannoc.e': ['Banked Heat', 'Hits store heat, then burst'], 'brannoc.r': ['Furnace Drop', 'Leap, stun, burning ground'],
  'brannoc.trait': ['Heavy Frame', 'No knockback, less tower harm'],
  'sela.q': ['Fuse Bolt', 'Bolt sticks, then pops'], 'sela.w': ['Flare', 'Light and reveal an area'],
  'sela.e': ['Quick Step', 'Dash, next shot hits harder'], 'sela.r': ['Wickstorm', 'Ten bolts in a cone'],
  'sela.trait': ['Candlehat', 'Sees 9 tiles at night'],
  'oriel.q': ['Lens Beam', 'Hurts foes, heals friends'], 'oriel.w': ['Glass Bulwark', 'Shield an ally in glass'],
  'oriel.e': ['Molten Bead', 'Hot glass roots foes'], 'oriel.r': ['Prism Dome', 'Dome heals, stops shots'],
  'oriel.trait': ['Warm Breath', 'Healed allies move faster'],
  'mirrow.q': ['Dust Veil', 'Foes miss, she hides'], 'mirrow.w': ['Hook Rend', 'Two slashes and a bleed'],
  'mirrow.e': ['Moth Flit', 'Blink, farther at night'], 'mirrow.r': ['Lampsnuffer', 'Dive, blind and silence'],
  'mirrow.trait': ['Night-born', 'Faster and fiercer at night'],
  'gorrum.q': ['Root Snare', 'Root and drag a hero'], 'gorrum.w': ['Stonefall Slam', 'Slam and slow around him'],
  'gorrum.e': ['Overgrowth', 'Toggle: regen, but slower'], 'gorrum.r': ['Elder Rising', 'Grow huge, cleave'],
  'gorrum.trait': ['Deep Roots', 'Regen when standing still'],
  'wren.q': ['Resonant Shard', 'Pierces and marks foes'], 'wren.w': ['Echo Note', 'Stuns marked foes'],
  'wren.e': ['Shatterward', 'Shell, then a slowing burst'], 'wren.r': ['Grand Chord', 'Three pulses, last stuns'],
  'wren.trait': ['Resonance', 'Every 4th cast refunds mana'],
};
export const abilityName = (id) => (ABILITY_TEXT[id] ? ABILITY_TEXT[id][0] : id);
export const abilityLine = (id) => (ABILITY_TEXT[id] ? ABILITY_TEXT[id][1] : '');

export const ROLE_NAME = { tank: 'Tank', carry: 'Ranged carry', support: 'Support', assassin: 'Assassin', bruiser: 'Bruiser', mage: 'Mage' };
export const DIFFICULTY = ['easy', 'normal', 'hard'];

// Short item lines for the shop (BIBLE 14). The full text lives in content/items.js.
export const ITEM_TEXT = {
  'mending-draught': '300 HP over 10 s', 'watcher-seed': 'Vision 11 for 180 s', 'copper-knife': '+12 damage',
  'quilted-vest': '+4 armor', 'wick-charm': '+150 mana, +1 regen', 'bramble-band': '+200 HP', 'roadwalker-boots': '+0.6 speed',
  cinderedge: '+30 damage, burn', briarcoat: '+6 armor, +300 HP', 'moonlit-lens': '+300 mana, +15% power',
  'gale-striders': '+1.2 speed, +25% atk', 'heartwood-totem': '+250 HP, heal allies',
};

export const BANNER_TEXT = {
  'first-blood': 'First blood', tower: 'A tower falls', boss: 'Cindermaw is slain', guardian: 'Mirefin is slain',
  night: 'Night falls', dawn: 'Dawn breaks', finishing: 'The Crowns weaken', victory: 'Victory', defeat: 'Defeat',
};

// Loading tips (BIBLE 16 step 4).
export const TIPS = [
  'Last hits give gold. Strike when a creep is low.',
  'Night shrinks vision to 7 tiles. Lamps help.',
  'Cindermaw wakes at 6:00 in the Cinder Hollow.',
  'Mirefin guards the Wellstone Ford from 3:00.',
  'Hold Fast shields your towers for a short time.',
  'Buy only near your fountain. Sell back at half.',
  'From 13:00 the Crownstones lose armor.',
];

// How to play pages (BIBLE 16 step 5, ARCHITECTURE 7). Each page: title, lines.
export const HOWTO = [
  { title: 'The goal', lines: ['Break the enemy Crownstone.', 'Towers guard three lanes.', 'Creeps march every 25 s.', 'At 20:00 more buildings wins.'] },
  { title: 'Mouse and keys', lines: ['Right click: move or attack', 'Q W E R: abilities', 'Ctrl + key: level up', '1 to 6: items, B: shop', 'Tab: score, Space: center'] },
  { title: 'Touch', lines: ['Left thumb: move stick', 'Tap a skill: auto aim', 'Drag a skill: aim, let go', 'Drag to CANCEL to stop'] },
  { title: 'Gamepad', lines: ['Left stick: move', 'X Y B RB: abilities', 'Right stick: aim', 'A: attack, Start: pause'] },
  { title: 'Day and night', lines: ['A day is 5 minutes.', 'Night falls at 2:30.', 'Vision 13 by day, 7 by night.', 'Torches light the lanes.'] },
];

// Settings (BIBLE 16): key, label, kind, options.
export const SETTINGS = [
  { key: 'master', label: 'Master volume', kind: 'slider' },
  { key: 'music', label: 'Music', kind: 'slider' },
  { key: 'effects', label: 'Effects', kind: 'slider' },
  { key: 'edgePan', label: 'Edge pan', kind: 'toggle' },
  { key: 'quickCast', label: 'Quick cast', kind: 'toggle' },
  { key: 'damageNumbers', label: 'Damage numbers', kind: 'toggle' },
  { key: 'graphics', label: 'Graphics', kind: 'choice', options: ['low', 'medium', 'high'] },
  { key: 'pixelSize', label: 'Pixel size', kind: 'choice', options: ['small', 'medium', 'large'] },
  { key: 'lights', label: 'Lights', kind: 'choice', options: [64, 128, 256] },
  { key: 'shadows', label: 'Shadows', kind: 'toggle' },
  { key: 'reducedMotion', label: 'Reduced motion', kind: 'toggle' },
  { key: 'keys', label: 'Keys', kind: 'page' }, // opens the key remap page (desktop keyboards)
];

// Key remap page (E9 createActions remap API): action, label. Escape is fixed (cancel, then pause).
export const KEY_ACTIONS = [
  ['Q', 'Ability Q'], ['W', 'Ability W'], ['E', 'Ability E'], ['R', 'Ability R'],
  ['item1', 'Item 1'], ['item2', 'Item 2'], ['item3', 'Item 3'], ['item4', 'Item 4'], ['item5', 'Item 5'], ['item6', 'Item 6'],
  ['attackMove', 'Attack move'], ['stop', 'Stop'], ['hold', 'Hold'], ['holdFast', 'Hold Fast'], ['shop', 'Shop'],
  ['scoreboard', 'Scores'], ['center', 'Center camera'], ['cameraLock', 'Lock camera'],
];
// KeyboardEvent.code -> a short pixel-font name.
export function keyName(code) {
  if (!code) return '-';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return 'NUM' + code.slice(6);
  if (/^F\d+$/.test(code)) return code;
  const n = { Space: 'SPACE', Tab: 'TAB', ShiftLeft: 'SHIFT', ShiftRight: 'RSHIFT', ControlLeft: 'CTRL', ControlRight: 'RCTRL', AltLeft: 'ALT', AltRight: 'RALT',
    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Backquote: 'GRAVE', Minus: '-', Equal: '=', BracketLeft: 'LBRKT', BracketRight: 'RBRKT',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: 'BSLASH', CapsLock: 'CAPS', Enter: 'ENTER', Backspace: 'BKSP' }[code];
  return n || code.toUpperCase().slice(0, 6);
}

export const TITLE_MENU = [['play', 'Play'], ['howto', 'How to play'], ['settings', 'Settings']];

// Clock text m:ss from seconds.
export function clock(t) {
  const s = Math.max(0, Math.floor(t));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

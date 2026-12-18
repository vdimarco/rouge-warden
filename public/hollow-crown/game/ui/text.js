// UI copy for the HUD and the menus (package G5). Names and numbers come from BIBLE 3, 4, 14 and 16.
// The pixel fonts have capitals only, so everything here is drawn upper case (see `up`).
// Lines are short on purpose: the portrait phone UI is 195 UI px wide (about 30 letters).

export const up = (s) => String(s).toUpperCase();
import { DEFAULT_KEYMAP } from '../../engine/input/actions.js';
import { ECONOMY } from '../content/economy.js';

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
  // R5 wave 1 (P5A heroes, names from the P5A report; added at R5 integration).
  'pell.q': ['Flue Dash', 'Hit a line, dash down it'], 'pell.w': ['Soot Cloud', 'Burst that soots and slows'],
  'pell.e': ['Rooftop Hop', 'A short blink'], 'pell.r': ['Chimney Fall', 'Leap, root, hit the weak'],
  'pell.trait': ['Clean Sweep', 'A kill cuts Hop and gives mana'],
  'hesper.q': ['Slag Pour', 'A pool that burns and slows'], 'hesper.w': ['Kiln Ring', 'Ground glows, then roots'],
  'hesper.e': ['Firebreak', 'A spark wall that silences'], 'hesper.r': ['Foundry Floor', 'A wide field that burns'],
  'hesper.trait': ['Slag Skin', 'Armor; her hits slow'],
  'fenna.q': ['Mending Thread', 'Heal an ally over time'], 'fenna.w': ['Snare Silk', 'A line that roots'],
  'fenna.e': ['Cocoon', 'Pause and protect, then heal'], 'fenna.r': ['Shroud Weave', 'Heal and guard allies near'],
  'fenna.trait': ['Silk Sense', 'More vision and mana regen'],
  'ossery.q': ['Seed Lob', 'A seed that bursts'], 'ossery.w': ['Burr Field', 'Burrs that prick and slow'],
  'ossery.e': ['Dig In', 'Slow self for range and damage'], 'ossery.r': ['Thornfall', 'Five volleys on a marked area'],
  'ossery.trait': ['Long Stalk', '+1 attack range'],
  // R6 wave 2 (P6A heroes, names from BIBLE 4.12 to 4.17; added at R6 integration).
  'corran.q': ['Toll Strike', 'Wide swing that slows'], 'corran.w': ['Anvil Ward', 'Shield that rings when broken'],
  'corran.e': ['Bell Rush', 'Dash, then a stunning ring'], 'corran.r': ['Great Peal', 'Stun and slow all near'],
  'corran.trait': ['Ringing Iron', 'Hits dent armor by 2'],
  'ysolde.q': ['Cinder Script', 'A line that burns one foe'], 'ysolde.w': ['Hush Seal', 'Ground glows, then silences'],
  'ysolde.e': ['Ember Mark', 'A hero takes more damage'], 'ysolde.r': ['Burning Page', 'An area burns three times'],
  'ysolde.trait': ['Kindled Ink', '+10% spell damage'],
  'dace.q': ['Boiler Shell', 'A shell that bursts and pushes'], 'dace.w': ['Steam Vent', 'A cloud that scalds, foes miss'],
  'dace.e': ['Pressure Jump', 'Leap, slow where he lands'], 'dace.r': ['Long Kettle', 'A far heavy shell, then slow'],
  'dace.trait': ['Scald Shot', 'Attacks splash round the target'],
  'hollin.q': ['Root Line', 'Roots race down a line'], 'hollin.w': ['Bark Skin', 'Shield and armor on an ally'],
  'hollin.e': ['Shell Spin', 'A spin that hurts and slows'], 'hollin.r': ['Grove Hold', 'Root every foe in an area'],
  'hollin.trait': ['Thick Bark', 'Attackers take 16 a hit'],
  'quill.q': ['Thorn Volley', 'A fan of thorns'], 'quill.w': ["Hunter's Focus", 'Faster attacks for 4 s'],
  'quill.e': ['Vault', 'A quick leap-step'], 'quill.r': ['Heartwood Arrow', 'A long arrow that stuns a hero'],
  'quill.trait': ['Barbed Tips', 'Attacks make foes bleed'],
  'lisle.q': ['Mist Bank', 'Mist slows, foes miss'], 'lisle.w': ['Undertow', 'Drag foes toward her'],
  'lisle.e': ['Drift', 'Cleanse an ally, more speed'], 'lisle.r': ['Drowned Hollow', 'Fog that silences and slows'],
  'lisle.trait': ['Damp Cloak', '+6% move speed'],
};
export const abilityName = (id) => (ABILITY_TEXT[id] ? ABILITY_TEXT[id][0] : id);
export const abilityLine = (id) => (ABILITY_TEXT[id] ? ABILITY_TEXT[id][1] : '');

export const ROLE_NAME = { tank: 'Tank', carry: 'Ranged carry', support: 'Support', assassin: 'Assassin', bruiser: 'Bruiser', mage: 'Mage', controller: 'Zone control', siege: 'Ranged siege' };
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
  // Kill moments (R4 P4E, M-MOMENTS): original callouts, not words from another game.
  double: 'Two lamps out', triple: 'Three lamps out', quad: 'The lane goes dark', shutdown: 'Flame snuffed',
  wipe: 'Hearth gone cold',
  streak3: '3 kill streak', streak5: '5 kill streak', streak7: '7 kill streak',
  rival: 'Rival nearby', revenge: 'Revenge',
};
// The sound each kill-moment banner plays (audio/index.js moment()).
export const MOMENT_SOUND = { double: 'double', triple: 'triple', quad: 'triple', shutdown: 'shutdown', wipe: 'wipe',
  streak3: 'streak3', streak5: 'streak5', streak7: 'streak7', rival: 'rival', revenge: 'revenge' };

// Status strip labels (R4 P4E, M-INFO): short words for the chips. null: never shown (item marks and
// hidden helpers); a status not listed is shown with a short form of its id when it is timed.
export const STATUS_TEXT = {
  stun: 'STUN', root: 'ROOT', slow: 'SLOW', 'brannoc.burn': 'BURN', 'cinderedge-burn': 'BURN', 'mirrow.bleed': 'BLEED',
  'heavy-frame': null, 'banked-heat': null, 'heat-ready': 'HEAT', candlehat: null, 'sela.fuse': 'FUSE', 'sela.flared': 'LIT',
  'sela.quick-step': 'STEP', 'warm-breath': null, 'warm-breath-speed': 'HASTE', 'oriel.bulwark': 'SHIELD', 'night-born': null,
  'night-born-on': 'NIGHT', 'mirrow.blind': 'BLIND', 'mirrow.veiled': 'VEIL', 'mirrow.snuffed': 'SILENT', 'deep-roots': null,
  'deep-roots-on': 'ROOTED', 'gorrum.overgrowth': 'GROWTH', 'gorrum.elder': 'ELDER', resonance: null, 'wren.resonating': 'MARK',
  'wren.shatterward': 'SHELL', mending: 'MEND', swiftwater: 'SWIFT', 'regents-ember': 'EMBER', 'ember-creep': null,
  'second-wick': 'WICK', wellglow: 'GLOW', 'hold-fast': 'HOLD', enrage: 'ENRAGE', 'lampmoth.dust': null, 'cindermaw.maul': null,
  // R5 wave 1 heroes and items (added at R5 integration).
  'clean-sweep': null, 'pell.sooted': 'SOOT', 'slag-skin': null, 'hesper.choked': 'SILENT', 'silk-sense': null,
  'fenna.thread': 'MEND', 'fenna.cocoon': 'COCOON', 'fenna.shroud': 'GUARD', 'long-stalk': null, 'ossery.dug': 'DUG IN',
  ashen: 'ASHEN', rust: 'RUST', 'tidecall-ward': 'WARD', bastion: 'BASTION',
  // R6 wave 2 heroes (P6A). Passives that never change are hidden (null).
  'ringing-iron': null, 'corran.dented': 'DENTED', 'corran.anvil': 'ANVIL', 'kindled-ink': null,
  'ysolde.burn': 'BURN', 'ysolde.hushed': 'SILENT', 'ysolde.marked': 'MARK', 'scald-shot': null,
  'dace.scalded': 'SCALD', 'thick-bark': null, 'hollin.bark': 'BARK', 'barbed-tips': null,
  'quill.barbed': 'BARB', 'quill.focus': 'FOCUS', 'damp-cloak': null, 'lisle.fogged': 'FOG',
  'lisle.drift': 'DRIFT', 'lisle.drowned': 'SILENT',
};

// Loading tips (BIBLE 16 step 4).
export const TIPS = [
  'Gold bar tip? Strike the creep for a last hit.',
  'Night shrinks vision to 7 tiles. Lamps help.',
  `Cindermaw wakes at ${clock(ECONOMY.boss.first)} in the Cinder Hollow.`,
  `Mirefin guards the Wellstone Ford from ${clock(ECONOMY.mirefin.first)}.`,
  'Hold Fast shields your towers for a short time.',
  'Shop at your fountain, at a waystone or while down.',
  `From ${clock(ECONOMY.finish.from)} the Crownstones lose armor.`,
];

// How to play pages (BIBLE 16 step 5, ARCHITECTURE 7). Each page: title, lines.
// The Mouse and Keys pages are made from the key map (P3A), so they name the keys the game really uses;
// setHowtoKeys(keymap) rewrites them after a remap. Times come from the economy table.
const keyOf = (map, action) => keyName((map[action] || DEFAULT_KEYMAP[action] || [])[0]);
export function mouseLines(map = DEFAULT_KEYMAP) {
  return ['Right click: move or attack', 'Left click: select or move', 'Shift + click: queue orders',
    `${keyOf(map, 'attackMove')} + click: attack move`, 'Esc or right click: cancel'];
}
export function keyLines(map = DEFAULT_KEYMAP) {
  const qwer = ['Q', 'W', 'E', 'R'].map((a) => keyOf(map, a)).join(' ');
  return [`${qwer}: abilities`, `${keyOf(map, 'learn')} then ${qwer}: level up`,
    `1 to 6: items, ${keyOf(map, 'shop')}: shop`, `${keyOf(map, 'recall')}: recall home`,
    `${keyOf(map, 'scoreboard')}: score, ${keyOf(map, 'center')}: center`];
}
export const HOWTO = [
  { title: 'The goal', lines: ['Break the enemy Crownstone.', 'Towers guard three lanes.', `Waves march every ${ECONOMY.waves.every} s.`, `At ${clock(ECONOMY.hardStop)} the team with more buildings wins.`] },
  { title: 'Mouse', lines: mouseLines() },
  { title: 'Keys', lines: keyLines() },
  { title: 'Touch', lines: ['Tap to walk. Drag anywhere to steer.', 'Tap a new skill to learn it. Tap + to upgrade.', 'Tap to cast or drag to aim. Release to cast.', 'Slide to CANCEL to stop.', 'Tap an item to use it. Hold for details.'] },
  { title: 'Gamepad', lines: ['Left stick: move', 'X Y B RB: abilities', 'Right stick: aim', 'A: attack, Start: pause'] },
  { title: 'Gamepad shortcuts', lines: ['LT + ability to level up', 'LB + X Y B A RB RT for items', 'Up for shop, down to recall', 'Left for Hold Fast, right to center'] },
  { title: 'Push a lane', lines: ['In 3v3, pick a lane. Your allies cover the other two.', 'Escort your wave to hit buildings harder.', `Waves grow fastest with everyone in play. Trips home of up to ${ECONOMY.waves.fieldGrace}s count.`] },
  { title: 'Crown surge', lines: [`From ${clock(ECONOMY.surge.from)}, each wave checks team net worth plus ${ECONOMY.surge.killValue} per hero kill.`, 'The leaders get stronger waves and can attack the enemy Crownstone directly. The lead can change.'] },
  { title: 'River fights', lines: ['Watch for the marked well every two minutes.', 'Hold the ring alone for 8 seconds to earn gold, XP and Wellglow.', 'Enemy heroes in the ring block the capture.'] },
  { title: 'Rivals', lines: ['The last hero to defeat you wears a ! when in sight.', 'Take them down for revenge.', 'Stay alive for streaks at 3, 5 and 7 kills.'] },
  { title: 'Day and night', lines: ['A day is 5 minutes.', 'Night falls at 2:30.', 'Vision 13 by day, 7 by night.', 'Torches light the lanes.'] },
];

export function setHowtoKeys(map) {
  HOWTO[1].lines = mouseLines(map);
  HOWTO[2].lines = keyLines(map);
}

// Settings (BIBLE 16): key, label, kind, options.
export const SETTINGS = [
  { key: 'master', label: 'Master volume', kind: 'slider' },
  { key: 'music', label: 'Music', kind: 'slider' },
  { key: 'effects', label: 'Effects', kind: 'slider' },
  { key: 'edgePan', label: 'Edge pan', kind: 'toggle' },
  { key: 'quickCast', label: 'Quick cast', kind: 'toggle' },
  { key: 'damageNumbers', label: 'Damage numbers', kind: 'toggle' },
  { key: 'graphics', label: 'Graphics', kind: 'choice', options: ['low', 'medium', 'high'] },
  { key: 'pixelSize', label: 'Pixel size', kind: 'choice', options: ['high', 'fine', 'small', 'medium', 'large'] },
  { key: 'lights', label: 'Lights', kind: 'choice', options: [64, 128, 256] },
  { key: 'shadows', label: 'Shadows', kind: 'toggle' },
  { key: 'reducedMotion', label: 'Reduced motion', kind: 'toggle' },
  { key: 'keys', label: 'Keys', kind: 'page' }, // opens the key remap page (desktop keyboards)
];

// Key remap page (E9 createActions remap API): action, label. Escape is fixed (cancel, then pause).
export const KEY_ACTIONS = [
  ['Q', 'Ability Q'], ['W', 'Ability W'], ['E', 'Ability E'], ['R', 'Ability R'],
  ['item1', 'Item 1'], ['item2', 'Item 2'], ['item3', 'Item 3'], ['item4', 'Item 4'], ['item5', 'Item 5'], ['item6', 'Item 6'],
  ['learn', 'Level up'], ['recall', 'Recall'],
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

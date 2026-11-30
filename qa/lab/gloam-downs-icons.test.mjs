// Gloam Downs' item icons (openspec/changes/gloam-downs-walk-icons, "Icons"): every item id in the item tables has its own symbol in
// icons.js's sprite; each symbol is drawn in the ink-and-lamp look (an ink outline, a fill or a coloured line cased in ink, no line under 1.2 grid units); the page's
// places that show items draw them with icon(); and the off-hands and abilities say how to use them for each input.
// Run: node qa/lab/gloam-downs-icons.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const DIR = new URL('../../public/lab/gloam-downs/', import.meta.url);
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };

const I = await import(new URL('icons.js', DIR));
const { BLADES, OFFHANDS, TIERS, TRAITS } = await import(new URL('gear.js', DIR));
const { ABILITIES, PANES, LAMP_KEYS, COLOURS, PRIZES } = await import(new URL('growth.js', DIR));
const { WICKS, UPGRADES, UNLOCKS, EMBER } = await import(new URL('run.js', DIR));
const { RELICS } = await import(new URL('relics.js', DIR));
const H = await import(new URL('hud-gear.js', DIR));

// the item tables, by the kind their icons are filed under
const TABLES = {
  blade: BLADES.map(x => x.id), offhand: OFFHANDS.map(x => x.id), ability: ABILITIES.map(x => x.id), pane: PANES.map(x => x.id),
  wick: WICKS.map(x => x.id), ware: UPGRADES.map(x => x.id), unlock: UNLOCKS.map(x => x.id), key: LAMP_KEYS.map(x => x.id),
  relic: RELICS.map(x => x.id), colour: COLOURS.map(x => x.id), tier: TIERS.map(x => x.id), trait: TRAITS.map(x => x.id),
  ember: EMBER.map((_, i) => String(i)), thing: [...new Set(['glim', 'wisp', 'flask', 'cache', 'pattern', ...PRIZES])]
};
{ // every item has its own symbol
  const missing = [], ids = [];
  for (const [kind, list] of Object.entries(TABLES)) for (const id of list) {
    const sid = I.iconId(kind, id);
    ids.push(sid);
    if (!I.SYMBOLS[sid] || !I.SPRITE.includes(`<symbol id="${sid}" viewBox="0 0 24 24">`)) missing.push(sid);
  }
  assert.deepEqual(missing, [], `items with no icon: ${missing.join(', ')}`);
  assert.equal(new Set(ids).size, ids.length, 'one symbol per item');
  // and no symbol for an item that is not there
  const extra = Object.keys(I.SYMBOLS).filter(s => !ids.includes(s));
  assert.deepEqual(extra, [], `symbols for no item: ${extra}`);
  pass('every item in the tables has its own symbol in the sprite', Object.fromEntries(Object.entries(TABLES).map(([k, v]) => [k, v.length])));
}
{ // the look: an ink outline, a fill or a coloured line cased in ink, no hairline, two icons never the same
  const bodies = new Map();
  for (const [sid, body] of Object.entries(I.SYMBOLS)) {
    assert(body.startsWith('<g fill="none" stroke="#17110c" stroke-width="1.6"'), `${sid}: drawn in the ink outline`);
    assert(/fill="(?!none)[^"]+"/.test(body) || /stroke="(?!#17110c)[^"]+"/.test(body), `${sid}: has a filled shape or a coloured line`);
    assert(!bodies.has(body), `${sid} is drawn the same as ${bodies.get(body)}`);
    bodies.set(body, sid);
  }
  assert(I.ICON_STATS.minLine >= 1.2, `the thinnest line is ${I.ICON_STATS.minLine} units (1.2 or more)`);
  // each item's icon in its colour family
  assert.match(I.icon('offhand', 'buckler'), /color:#8fd6a0/);
  assert.match(I.icon('blade', 'twin'), /color:#a99cff/);
  assert.match(I.icon('ability', 'bomb'), /color:#ff9a4a/);
  assert.match(I.icon('ware', 'mantle'), /<use href="#ic-ware-mantle"\/>/);
  assert.equal(I.icon('ability', 'nope'), '');
  pass('each icon has the ink outline and a fill, no line under 1.2 units, its own drawing and its colour', { symbols: bodies.size, minLine: I.ICON_STATS.minLine });
}
{ // the marks and lists draw the item's own icon
  assert.match(H.gearMark({ kind: 'offhand', id: 'buckler' }), /#ic-offhand-buckler/);
  assert.match(H.gearMark({ kind: 'ware', id: 'belt' }), /#ic-ware-belt/);
  assert.match(H.gearMark({ kind: 'spark', id: 'ward' }), /#ic-colour-ward/);
  const v = { slots: [
    { kind: 'blade', label: 'Blade', x: { id: 'hook', tier: 'bright', traits: ['smoulder'] } },
    { kind: 'offhand', label: 'Off-hand', x: { id: 'buckler', tier: 'plain', traits: [] } },
    { kind: 'ability', label: 'Ability 1', x: { id: 'bomb', tier: 'plain', traits: [] } },
    { kind: 'ability', label: 'Ability 2', x: { id: 'rime', tier: 'plain', traits: [] } }
  ], panes: [], wicks: 0 };
  const html = H.gearListHTML(H.gearList(v, 'keys'));
  for (const id of ['blade-hook', 'offhand-buckler', 'ability-bomb', 'ability-rime', 'tier-bright', 'trait-smoulder']) assert(html.includes(`#ic-${id}`), `the Gear list draws ${id}`);
  pass('the marks, the HUD tiles and the pause card\'s Gear list draw each item\'s own icon');
}
{ // how to use the off-hand and the abilities, for the input in use
  assert.deepEqual(H.useOf('offhand', 'buckler', 0, 'keys'), { key: 'V', text: 'raise just before a blow to parry' });
  assert.equal(H.useOf('offhand', 'buckler', 0, 'pad').key, 'RB');
  assert.equal(H.useOf('offhand', 'buckler', 0, 'touch').key, 'PARRY');
  assert.deepEqual([0, 1].map(s => H.useOf('ability', 'bomb', s, 'keys').key), ['F', 'G']);
  assert.deepEqual([0, 1].map(s => H.useOf('ability', 'bomb', s, 'pad').key), ['LB', 'LT']);
  assert.equal(H.useOf('ability', 'bomb', 0, 'touch').key, 'BOMB');
  for (const o of OFFHANDS) assert(H.OFF_USE[o.id] && H.OFF_USE[o.id].length <= 48, `${o.id}: a short use line`);
  for (const a of ABILITIES) assert(H.AB_USE[a.id] && H.AB_USE[a.id].length <= 48, `${a.id}: a short use line`);
  const rows = H.gearList({ slots: [{ kind: 'offhand', label: 'Off-hand', x: { id: 'buckler', tier: 'plain', traits: [] } }], panes: [], wicks: 0 }, 'keys');
  assert.match(H.gearListHTML(rows), /<kbd>V<\/kbd> raise just before a blow to parry/);
  pass('each off-hand and ability says its key or button and what it does, for keys, a pad and touch');
}
{ // a run toast names its item by its icon
  const t = s => I.toastIcon(s).match(/#ic-[\w-]+/)?.[0] || null;
  assert.equal(t('<b>Lantern bomb</b> in slot 1'), '#ic-ability-bomb');
  assert.equal(t('<b>Sling</b> taken'), '#ic-offhand-sling');
  assert.equal(t('<b>✦</b> Ember trail · the roll leaves fire'), '#ic-relic-trail');
  assert.equal(t('A key: <b>Crow step</b>. Jump again in the air.'), '#ic-key-leap');
  assert.equal(t('A cache · +20 glim'), '#ic-thing-glim');
  assert.equal(t('<b>The Hollow</b> wakes'), null);
  pass('a pick-up toast shows the item\'s icon');
}
{ // the page draws items through icon(): the old line icons of the touch buttons are gone, and main.js puts the sprite in
  const html = fs.readFileSync(new URL('index.html', DIR), 'utf8'), main = fs.readFileSync(new URL('main.js', DIR), 'utf8');
  assert(!/<symbol id="ic-(bomb|buckler)"/.test(html), 'no old item symbols in index.html');
  assert(/mountIcons\(\)/.test(main), 'main.js mounts the sprite');
  for (const id of ['ic-attack', 'ic-roll', 'ic-jump', 'ic-heal', 'ic-off']) assert(html.includes(`<symbol id="${id}"`), `${id} kept for the controls`);
  pass('the controls keep their icons; the items use the one sprite');
}
console.log(`${n} passed`);

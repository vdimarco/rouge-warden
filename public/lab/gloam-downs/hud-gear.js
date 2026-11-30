// Gloam Downs: the gear on the page (gloam-downs-hub design.md "The HUD by category" and "The cards by category"). The gear row in the
// HUD (Blade, Off-hand, Ability 1, Ability 2, a small tile for each open pane slot, and the wick count), the category mark that every
// card row and station row starts with (gearMark), the marks on the touch buttons, and the compare toast over a ground item. Each tile
// shows its category glyph, a colour edge with the colour's corner shape, and its tier mark (none, one pip, two pips), so it reads on a
// grey screen too. gear.css lays it out at the six layouts. The tiles are not buttons; the label names every slot for a screen reader.
import { BLADES, OFFHANDS, GEAR_GLYPHS, COLOUR_SHAPES, tierOf, traitsOf, traitOf, tierRow, traitNames, bladeOf, offhandOf, bladeHit } from './gear.js';
import { ABILITIES, PANES, COLOURS } from './growth.js';
import { WICKS, paneSlots } from './run.js';
import { HITS } from './moves.js';
import { icon, hasIcon } from './icons.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// the category glyphs, drawn small in SVG (a 16 by 16 box, in the tile's text colour)
export const GLYPH_SVG = {
  blade: '<path d="M12.5 1.5 14.5 3.5 6 12 4 10Z"/><path d="M3 9.5 6.5 13 5.5 14 4.6 13.1 2.6 15.1 0.9 13.4 2.9 11.4 2 10.5Z"/>',
  shield: '<path d="M8 1.2 14 3.2V8c0 3.4-2.6 5.8-6 6.9C4.6 13.8 2 11.4 2 8V3.2Z"/>',
  flame: '<path d="M8 1c.6 2.4 4.6 4.4 4.6 8.4A4.6 4.6 0 0 1 3.4 9.4C3.4 7 5 5.7 5.6 4.1 6.3 5.4 6.6 6.4 7 7 7.6 5.2 8.4 3.4 8 1Z"/>',
  square: '<path d="M2 2h12v12H2Z M8 2v12 M2 8h12" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  wick: '<path d="M7 6h2v9H7Z"/><path d="M8 0.8c.5 1.4 2.2 2.4 2.2 4A2.2 2.2 0 0 1 5.8 4.8C5.8 3.6 7.4 2.6 8 0.8Z"/>'
};
// the colours' corner shapes (a Flame triangle, a Ward square, a Gloam diamond)
const CORNER_SVG = {
  triangle: '<path d="M0 0H8L0 8Z"/>',
  square: '<path d="M0 0H6V6H0Z"/>',
  diamond: '<path d="M4 0 8 4 4 8 0 4Z"/>'
};
export const CATEGORY_WORDS = { blade: 'Blade', offhand: 'Off-hand', ability: 'Ability', pane: 'Pane', wick: 'Wick', relic: 'Relic', spark: 'Spark', ware: 'Ware', unlock: 'Unlock', key: 'Key' };
const GLYPH_OF = { blade: 'blade', offhand: 'shield', ability: 'flame', pane: 'square', wick: 'wick', relic: 'flame', spark: 'flame', ware: 'flame', unlock: 'wick', key: 'square' };
const svg = (body, box = 16) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false">${body}</svg>`;
// an item's own icon (icons.js), else its category glyph. A spark is a colour's icon
const ICON_KIND = { spark: 'colour' };
export const itemIcon = (kind, id, colour = null) => (id != null && hasIcon(ICON_KIND[kind] || kind, String(id)) ? icon(ICON_KIND[kind] || kind, id, { colour }) : svg(GLYPH_SVG[GLYPH_OF[kind] || 'flame']));
export const colourOf = (kind, id) => (kind === 'blade' ? bladeOf(id) : kind === 'offhand' ? offhandOf(id) : kind === 'ability' ? ABILITIES.find(a => a.id === id) : kind === 'pane' ? PANES.find(p => p.id === id) : kind === 'wick' ? WICKS.find(w => w.id === id) : null)?.colour || null;
export const nameOf = (kind, id) => (kind === 'blade' ? bladeOf(id) : kind === 'offhand' ? offhandOf(id) : kind === 'ability' ? ABILITIES.find(a => a.id === id) : kind === 'pane' ? PANES.find(p => p.id === id) : kind === 'wick' ? WICKS.find(w => w.id === id) : null)?.name || id;
const TIERED = ['blade', 'offhand', 'ability'];

/* the mark a row or a tile starts with: its category glyph, the colour edge (a class for the rim, and the colour's shape in a corner),
   and the tier mark when its category has tiers. item: { kind, id, tier?, colour? }. o.word adds the category word after it. -> HTML */
export function gearMark(item, o = {}) {
  if (!item) return '';
  const kind = item.kind || 'ability', colour = item.colour ?? colourOf(kind, item.id), tier = TIERED.includes(kind) ? tierOf(item) : null;
  const pips = tier ? tierRow(tier).pips : 0, shape = colour ? COLOUR_SHAPES[colour] : null;
  const cls = ['gm', `k-${kind}`, colour ? `c-${colour}` : 'c-none', tier ? `t-${tier}` : ''].filter(Boolean).join(' ');
  return `<i class="${cls}" aria-hidden="true">${itemIcon(kind, item.id, colour)}${shape ? `<s class="cs">${svg(CORNER_SVG[shape], 8)}</s>` : ''}${pips ? `<u class="pips">${'<i></i>'.repeat(pips)}</u>` : ''}</i>${o.word ? `<span class="gm-word">${CATEGORY_WORDS[kind] || kind}</span>` : ''}`;
}
// one line a trait: "+ Smouldering: its hits burn 2 s"
export const traitLines = item => traitsOf(item).map(t => `+ ${traitOf(t).name}: ${traitOf(t).text}`);
// an item as it reads: "Hook blade, bright, Smouldering"
export const readName = (kind, x) => (x ? [nameOf(kind, x.id), ...(TIERED.includes(kind) ? [tierOf(x)] : []), ...traitNames(x)].join(', ') : 'empty');
// the main number of an item for the compare toast: a blade's first cut, an off-hand's or an ability's damage, else nothing
export function mainNumber(kind, x) {
  if (!x) return null;
  const p = tierRow(tierOf(x)).power;
  if (kind === 'blade') return Math.round((bladeHit(x, 0, i => HITS[i]) || HITS[0]).dmg);
  const row = kind === 'offhand' ? offhandOf(x.id) : ABILITIES.find(a => a.id === x.id);
  return row?.dmg ? Math.round(row.dmg * p) : null;
}

/* ---------------- the gear row ----------------
   gearRow(el, R): fills #gear from the runner (R.gear and R.abilities) or, with no runner, from rs.run. The tiles' order: Blade, Off-hand,
   Ability 1, Ability 2, then one small tile for each open pane slot, then the wick count. Only what changed is written, and the label
   at most once a second */
const last = new WeakMap();
export function gearView(R, rs = R?.rs) {
  const run = rs?.run;
  if (!run) return null;
  const g = R?.gear?.view?.(), ab = R?.abilities?.view?.() || (run.abilities || [null, null]).map(a => (a ? { ...a, left: 0, share: 0 } : null));
  const off = g?.offhand ?? (run.offhand ? { ...run.offhand, left: 0, share: 0 } : null);
  const panes = Array.from({ length: paneSlots(rs) }, (_, i) => rs.panes?.[i] || null);
  return {
    slots: [
      { kind: 'blade', label: 'Blade', x: run.blade || null },
      { kind: 'offhand', label: 'Off-hand', x: off, left: off?.left || 0, share: off?.share || 0 },
      { kind: 'ability', label: 'Ability 1', x: ab[0], left: ab[0]?.left || 0, share: ab[0]?.share || 0 },
      { kind: 'ability', label: 'Ability 2', x: ab[1], left: ab[1]?.left || 0, share: ab[1]?.share || 0 }
    ],
    panes, wicks: (run.wicks || []).length
  };
}
function tile(t, small = false) {
  const x = t.x, cool = t.left > 0;
  if (!x) return `<i class="gt empty k-${t.kind}${small ? ' small' : ''}">${svg(GLYPH_SVG[GLYPH_OF[t.kind]])}</i>`;
  const colour = colourOf(t.kind, x.id), tier = TIERED.includes(t.kind) ? tierOf(x) : null, pips = tier ? tierRow(tier).pips : 0;
  return `<i class="gt k-${t.kind} c-${colour || 'none'}${tier ? ` t-${tier}` : ''}${cool ? ' cool' : ''}${small ? ' small' : ''}" style="--cd:${(t.share || 0).toFixed(3)}">`
    + `${itemIcon(t.kind, x.id, colour)}${colour ? `<s class="cs">${svg(CORNER_SVG[COLOUR_SHAPES[colour]], 8)}</s>` : ''}${pips ? `<u class="pips">${'<i></i>'.repeat(pips)}</u>` : ''}`
    + `${cool ? `<b class="sec">${Math.ceil(t.left)}</b>` : ''}${t.key ? `<kbd>${t.key}</kbd>` : ''}</i>`;
}
export function gearLabel(v) {
  if (!v) return 'No gear';
  const parts = v.slots.map(t => `${t.label}: ${t.x ? readName(t.kind, t.x) + (t.left > 0 ? `, ready in ${Math.ceil(t.left)} seconds` : '') : 'empty'}`);
  const panes = v.panes.map(p => (p ? nameOf('pane', p) : 'empty'));
  return `${parts.join('. ')}. Panes: ${panes.join(', ') || 'none'}. Wicks: ${v.wicks}.`;
}
/* keys: the labels of the two ability inputs ('F', 'G'; 'LB', 'LT' on a pad), shown on the ability tiles, and of the off-hand ('V';
   'RB'), shown on its tile; none on a touch screen, whose buttons carry the marks */
export function gearRow(el, R, rs = R?.rs, now = Date.now(), keys = null) {
  if (!el) return null;
  const v = gearView(R, rs);
  el.hidden = !v;
  if (!v) return null;
  if (keys) { v.slots[2].key = keys[0]; v.slots[3].key = keys[1]; if (keys[2] && v.slots[1].x) v.slots[1].key = keys[2]; }
  const html = v.slots.map(t => tile(t)).join('') + `<i class="gpanes">${v.panes.map(p => tile({ kind: 'pane', x: p ? { id: p } : null }, true)).join('')}</i>`
    + `<i class="gt wick small">${svg(GLYPH_SVG.wick)}<b>${v.wicks}</b></i>`;
  if (el.innerHTML !== html) el.innerHTML = html;
  const L = last.get(el) || { at: -1e9, text: '' }, text = gearLabel(v);
  // the label changes on a swap at once, and with the cooldowns at most once a second
  const changed = text.replace(/ready in \d+/g, 'ready in n') !== L.text.replace(/ready in \d+/g, 'ready in n');
  if (text !== L.text && (changed || now - L.at >= 1000)) { el.setAttribute('aria-label', text); last.set(el, { at: now, text }); }
  markButtons(v);
  return v;
}
// the touch buttons Off-hand, Ability 1 and Ability 2 show the same glyph, colour edge and tier mark (data attributes gear.css draws)
function markButtons(v) {
  if (typeof document === 'undefined') return;
  const map = [['bOff', v.slots[1]], ['bAb1', v.slots[2]], ['bAb2', v.slots[3]]];
  for (const [id, t] of map) {
    const b = document.getElementById(id);
    if (!b) continue;
    const colour = t.x ? colourOf(t.kind, t.x.id) : '', tier = t.x ? tierOf(t.x) : '';
    if (b.dataset.colour !== colour) b.dataset.colour = colour;
    if (b.dataset.tier !== tier) b.dataset.tier = tier;
    let m = b.querySelector(':scope > .bm');
    // first in the button: the page writes the button's label into its last child
    if (!m) { m = document.createElement('span'); m.className = 'bm'; m.setAttribute('aria-hidden', 'true'); b.insertBefore(m, b.firstChild); }
    const html = t.x ? `${svg(GLYPH_SVG[GLYPH_OF[t.kind]])}${colour ? `<s class="cs">${svg(CORNER_SVG[COLOUR_SHAPES[colour]], 8)}</s>` : ''}${tierRow(tier).pips ? `<u class="pips">${'<i></i>'.repeat(tierRow(tier).pips)}</u>` : ''}` : '';
    if (m.innerHTML !== html) m.innerHTML = html;
    // the off-hand's button: its own icon (index.html's sprite) over its short name (the abilities' are main.js updateAbilities')
    if (id === 'bOff') {
      const u = b.querySelector('svg.ic use'), href = t.x ? `#ic-offhand-${t.x.id}` : '#ic-off', word = t.x ? OFF_SHORT[t.x.id] || 'OFF' : 'OFF';
      if (u && u.getAttribute('href') !== href) u.setAttribute('href', href);
      // the item's own icon in its colours; the plain shield in the button's ink
      u?.parentNode.classList.toggle('item', !!t.x);
      if (u) u.parentNode.style.color = t.x ? `var(--g-${colour || 'flame'})` : '';
      if (b.lastChild && b.lastChild.textContent !== word) b.lastChild.textContent = word;
      b.setAttribute('aria-label', t.x ? `Off-hand: ${nameOf('offhand', t.x.id)}` : 'Off-hand');
    }
  }
}
// the off-hands' short names, on their touch button
export const OFF_SHORT = { buckler: 'PARRY', cuff: 'CUFF', sling: 'SLING', pot: 'POT', chain: 'CHAIN', shade: 'SHADE' };

/* ---------------- the compare toast ----------------
   On a ground blade, off-hand or ability lamp: the held item over the found one, each with its tier, traits and main number, and how to
   swap. In a narrow window (360 px or less) it is two lines with no numbers. gear.css keeps it clear of the touch buttons */
export function compareToast(el, R, narrow = typeof innerWidth === 'number' ? innerWidth <= 360 : false, input = 'keys') {
  if (!el) return null;
  const c = R?.gear?.compare?.() || null;
  el.hidden = !c;
  if (!c) { if (el.innerHTML) el.innerHTML = ''; return null; }
  const word = CATEGORY_WORDS[c.kind], num = x => { const v = narrow ? null : mainNumber(c.kind, x); return v ? ` <em>${v}</em>` : ''; };
  // in a narrow window the held item is its name alone
  const held = c.held ? `${word}: ${esc(narrow ? nameOf(c.kind, c.held.id) : readName(c.kind, c.held))}` : `${word}: none`;
  const foundTraits = traitNames(c.found);
  const found = `${word}: ${esc([nameOf(c.kind, c.found.id), tierOf(c.found), ...foundTraits].join(', '))}`;
  // in a narrow window how to swap goes on the first line, so the toast stays two lines
  const how = `<span class="how">${esc(swapHow(c, input))}</span>`;
  const html = `<p class="held">${gearMark({ kind: c.kind, ...(c.held || { id: c.found.id }) })}${held}${num(c.held)}${narrow ? ` ${how}` : ''}</p>`
    + `<p class="found">${gearMark({ kind: c.kind, ...c.found })}${found}${num(c.found)}${narrow ? '' : ` ${how}`}</p>`;
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.toggle('narrow', !!narrow);
  return { ...c, text: el.textContent };
}
// for ?test and the hub's cards: every category word with its glyph
export const CATEGORY_GLYPHS = Object.fromEntries(Object.keys(CATEGORY_WORDS).map(k => [k, GLYPH_OF[k]]));
export const COLOUR_HUES = Object.fromEntries(COLOURS.map(c => [c.id, c.hue]));
export const GEAR_ITEMS = { blade: BLADES.map(b => b.id), offhand: OFFHANDS.map(o => o.id) };

/* ---------------- the pause card's Gear list ----------------
   gearList(v): each slot of the gear view (gearView) as a row: its slot, name, tier, traits (a line each, with what it does) and what
   the item does with its main numbers. A blade: its string, its first cut's damage and reach (and the Bell maul's slam); an off-hand or
   an ability: its rule, damage and cooldown. An empty slot is a row too. No DOM, so the Node checks read it */
const sec = n => `${+n.toFixed(1)} s`;
const cap = t => (t ? `${t[0].toUpperCase()}${t.slice(1)}.` : '');
export function gearList(v, input = null) {
  if (!v) return [];
  return v.slots.map(t => {
    const x = t.x, row = { kind: t.kind, slot: t.label, empty: !x };
    if (!x) return { ...row, name: 'none', tier: null, traits: [], nums: [], does: t.kind === 'offhand' ? 'Pick one at the off-hand stand, or take one found in a run.' : 'Nothing in this slot.' };
    const tier = tierOf(x), p = tierRow(tier).power, nums = [];
    let does;
    if (t.kind === 'blade') {
      const B = bladeOf(x.id), h = bladeHit(x, 0, i => HITS[i]) || HITS[0];
      does = cap(B?.text);
      nums.push(`first cut ${Math.round(h.dmg)}`, `reach ${+h.reach.toFixed(1)} m`);
      if (B?.slam) nums.push(`slam ${Math.round(B.slam.dmg * p)} in ${B.slam.r} m`);
    } else {
      const o = t.kind === 'offhand' ? offhandOf(x.id) : ABILITIES.find(a => a.id === x.id);
      does = cap(o?.text);
      if (o?.dmg) nums.push(`${Math.round(o.dmg * p)} damage`);
      if (o?.cool) nums.push(`cooldown ${sec(o.cool * (traitsOf(x).includes('quick') ? 1 - traitOf('quick').cool : 1))}`);
    }
    const use = input ? useOf(t.kind, x.id, t.kind === 'ability' ? (t.label.endsWith('2') ? 1 : 0) : 0, input) : null;
    return { ...row, id: x.id, name: nameOf(t.kind, x.id), tier, traits: traitLines(x), traitIds: traitsOf(x), does, nums, use };
  });
}
// the rows as HTML: each a button, so keys and a pad reach it and a screen reader reads the whole row; a press folds or opens its details
export function gearListHTML(rows) {
  return rows.map((r, i) => {
    const mark = r.empty ? `<i class="gm empty k-${r.kind}" aria-hidden="true">${svg(GLYPH_SVG[GLYPH_OF[r.kind]])}</i>` : gearMark({ kind: r.kind, id: r.id, tier: r.tier });
    const read = [`${r.slot}: ${r.name}`, r.tier, r.use ? `${r.use.key}${r.use.touch ? ' button' : ''}: ${r.use.text}` : '', ...r.traits, r.does, ...r.nums].filter(Boolean).join('. ');
    return `<li><button type="button" class="gearItem${r.empty ? ' empty' : ''}" data-i="${i}" aria-expanded="true" aria-label="${esc(read)}">`
      + `<span class="gl-head">${mark}<span class="gl-slot">${esc(r.slot)}</span> <b>${esc(r.name)}</b>${r.tier ? ` <em class="gl-tier t-${r.tier}">${icon('tier', r.tier)}${esc(r.tier)}</em>` : ''}</span>`
      + `<span class="gl-more">${r.use ? useHtml(r.use, 'gl-use') : ''}${r.traits.map((l, k) => `<span class="gl-trait">${r.traitIds?.[k] ? icon('trait', r.traitIds[k]) : ''}${esc(l)}</span>`).join('')}<span class="gl-does">${esc(r.does)}${r.nums.length ? `<span class="gl-nums">${esc(cap(r.nums.join(' · ')).slice(0, -1))}</span>` : ''}</span></span>`
      + `</button></li>`;
  }).join('');
}

/* ---------------- how to use an off-hand or an ability ----------------
   The key or button of the input in use and a short line on what it does: "V: tap as a blow comes: staggers the foe; late, still blocks". input: 'keys',
   'drag', 'pad' or 'touch' (main.js controlsKind); slot: the ability's slot (0 or 1) */
export const OFF_USE = {
  buckler: 'tap as a blow comes: staggers the foe; late, still blocks', cuff: 'bash a light foe away', sling: 'throw a stone at the nearest foe ahead',
  pot: 'throw a pot that bursts in fire', chain: 'pull yourself to a foe and Mark it', shade: 'blind the foes in front of you'
};
export const AB_USE = {
  bomb: 'throw a lantern that bursts', step: 'step quick and safe', snare: 'hold a foe in a snare', moth: 'send a wisp to fight beside you',
  crook: 'pull a foe to you', rime: 'slow the foes in front', flare: 'stun the foes near you', pitch: 'pour a pool of burning pitch',
  guard: 'turn the next blow aside', lash: 'burn a line through foes', fan: 'throw a fan of shards', slick: 'pour oil that slows, and burns when lit',
  tacks: 'scatter tacks round you', toll: 'ring out and stun light foes', shell: 'raise a shell that bursts in fire', post: 'set a lamp that heals; use again to blink to it',
  shutter: 'go unseen for 2 s', swarm: 'send moths at burning foes', blink: 'blink through foes and Mark them'
};
// the touch buttons' short names of the abilities (main.js shows them on the round buttons)
export const AB_SHORT = { bomb: 'BOMB', step: 'STEP', snare: 'SNARE', moth: 'MOTH', crook: 'CROOK', rime: 'RIME', flare: 'FLARE', pitch: 'PITCH', guard: 'GUARD',
  lash: 'LASH', fan: 'FAN', slick: 'SLICK', tacks: 'TACKS', toll: 'TOLL', shell: 'SHELL', post: 'POST', shutter: 'SHUT', swarm: 'SWARM', blink: 'BLINK' };
const OFF_KEY = { keys: 'V', drag: 'V', pad: 'RB' }, AB_KEY = { keys: ['F', 'G'], drag: ['F', 'G'], pad: ['LB', 'LT'] };
export function useOf(kind, id, slot = 0, input = 'keys') {
  const touch = input === 'touch';
  if (kind === 'offhand' && OFF_USE[id]) return { key: touch ? OFF_SHORT[id] || 'OFF' : OFF_KEY[input] || 'V', text: OFF_USE[id], touch };
  if (kind === 'ability' && AB_USE[id]) return { key: touch ? AB_SHORT[id] || 'ABILITY' : (AB_KEY[input] || AB_KEY.keys)[slot ? 1 : 0], text: AB_USE[id], touch };
  return null;
}
// on touch the key is a button's word, so the line says it is a button: "PARRY button: tap as a blow comes..."
export const useHtml = (u, cls = 'use') => (u ? `<span class="${cls}"><kbd>${esc(u.key)}</kbd>${u.touch ? ' button:' : ''} ${esc(u.text)}</span>` : '');
// how to swap for a found off-hand, in the input in use: "Hold V to swap", "Hold RB to swap", or the held off-hand's button word on touch
export function swapHow(c, input = 'keys') {
  if (!c || c.kind !== 'offhand' || !/Off-hand/.test(c.how || '')) return c?.how || '';
  const key = input === 'touch' ? (c.held && OFF_SHORT[c.held.id]) || 'OFF' : OFF_KEY[input] || 'V';
  return c.how.replace('Off-hand', key);
}

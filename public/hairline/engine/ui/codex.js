// Codex logic: tags, the verified check, text layout. Pure. The screen is in screens.js.
import { caps, wrapText } from './font.js';
import { C } from './draw.js';
export { CODEX } from './codex-data.js';

export const TAG_NAME = Object.freeze({ S: 'SOURCED', B: 'TEXTBOOK, NOT RE-CHECKED', D: 'DERIVED', L: 'GAME LICENSE', U: 'UNVERIFIED' });
const hasU = (tag) => String(tag || '').split('/').includes('U');

// 'unverified': the entry's own fact has a U tag. 'partial': a number in it has. 'license': a game license.
// 'verified': no U anywhere (sourced, textbook or derived).
export function entryStatus(e) {
  if (hasU(e.tag)) return 'unverified';
  if ((e.numbers || []).some((n) => hasU(n.tag))) return 'partial';
  return e.tag === 'L' ? 'license' : 'verified';
}
export const isUnverified = (numberOrEntry) => hasU(numberOrEntry.tag);

// Join two entry lists by id. An entry of `extra` replaces the one with the same id; new ids go to the end.
export function mergeCodex(base, extra) {
  const out = base.slice(), at = new Map(out.map((e, i) => [e.id, i]));
  for (const e of extra || []) { if (at.has(e.id)) out[at.get(e.id)] = e; else { at.set(e.id, out.length); out.push(e); } }
  return out;
}

// Check the shape of a list. Returns a list of problems (empty when fine).
export function checkCodex(entries) {
  const bad = [], seen = new Set();
  for (const e of entries) {
    if (!/^c_[a-z0-9_]{1,36}$/.test(e.id || '')) bad.push(`${e.id}: bad id`);
    if (seen.has(e.id)) bad.push(`${e.id}: twice`);
    seen.add(e.id);
    if (!e.title || !e.text || !e.source) bad.push(`${e.id}: needs title, text and source`);
    if (!/^[SBDLU](\/[SBDLU])*$/.test(e.tag || '')) bad.push(`${e.id}: bad tag ${e.tag}`);
    for (const n of e.numbers || []) {
      if (!n.label || !n.value) bad.push(`${e.id}: a number needs label and value`);
      if (!/^[SBDLU](\/[SBDLU])*$/.test(n.tag || '')) bad.push(`${e.id}: ${n.label}: bad tag ${n.tag}`);
    }
  }
  return bad;
}

// Lay an entry out as lines for a text column of `width` px at scale sc. Done once per entry and scale.
// A line is { text, color, indent }. Unverified numbers are red and say so.
export function layoutEntry(e, width, sc = 1) {
  const lines = [], status = entryStatus(e);
  const add = (text, color, indent = 0) => { for (const t of wrapText(caps(text), width - indent, sc)) lines.push({ text: t, color, indent }); };
  const gap = () => lines.push({ text: '', color: C.text, indent: 0 });
  if (status === 'unverified') { add('UNVERIFIED. No source has been read for this fact. It is not shown as a fact.', C.red); gap(); }
  else if (status === 'partial') { add('One number below is unverified. It is marked.', C.amber); gap(); }
  else if (status === 'license') { add('Game license: a chosen value, not physics.', C.violet); gap(); }
  add(e.text, C.text);
  if (e.numbers && e.numbers.length) {
    gap();
    for (const n of e.numbers) {
      const u = hasU(n.tag);
      add(`${n.label}: ${n.value} [${n.tag}]${u ? ' UNVERIFIED' : ''}`, u ? C.red : C.cyan);
    }
  }
  gap();
  add('Source: ' + e.source, C.dim);
  add('Tags: ' + e.tag.split('/').map((t) => `${t} ${TAG_NAME[t]}`).join('. ') + '.', C.dim);
  return { id: e.id, status, title: caps(e.title), group: e.group || '', tag: e.tag, lines };
}

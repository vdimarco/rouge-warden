// Room editor. Paint tiles, place entities, lights and doors, validate, save hairline.room/1 JSON.
// window.__editor = { room, validate(), setTile(x,y,ch), addDoor(x,y,id,to,requires) } for tests.
import { validateRoom, ENTITY_TYPES } from '../lib/room-validate.js';

const LEGEND = { '.': 'empty', '#': 'solid', '=': 'oneway', '/': 'slope_r', '\\': 'slope_l', '^': 'hazard', '~': 'liquid' };
const COLORS = { '.': '#0c1c26', '#': '#6b3216', '=': '#d9772c', '/': '#a2501f', '\\': '#a2501f', '^': '#ff5a2a', '~': '#1596b8' };
const $ = (id) => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const T = 20; // screen px per tile
const E = { room: null, tool: '#', marks: [] };

function blank(id, view, w, h) {
  const row = '.'.repeat(w);
  return { schema: 'hairline.room/1', id, view, biome: 'B1', size: [w, h], tileSize: view === 'plan' ? 8 : 16, tiles: Array.from({ length: h }, () => row), legend: { ...LEGEND }, entities: [], lights: [], doors: [], variants: [], graph: { enter: [], exit: [], links: [] } };
}

function setTile(x, y, ch) {
  const r = E.room; const [w, h] = r.size;
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const row = r.tiles[y]; r.tiles[y] = row.slice(0, x) + ch + row.slice(x + 1);
}

// Place a door at tile x,y. The edge is the nearest one. A tile away from the edge keeps its x,y so the validator can mark it.
function addDoor(x, y, id, to = null, requires = null) {
  const r = E.room; const [w, h] = r.size;
  const dl = x, dr = w - 1 - x, dt = y, db = h - 1 - y, m = Math.min(dl, dr, dt, db);
  const edge = m === dl ? 'left' : m === dr ? 'right' : m === dt ? 'top' : 'bottom';
  const at = edge === 'left' || edge === 'right' ? y : x;
  const d = { id, edge, at, to, requires };
  if (m > 0) { d.x = x; d.y = y; }
  r.doors.push(d);
  r.graph.enter.push(id);
  return d;
}

function validate() {
  const res = validateRoom(E.room);
  E.marks = res.issues.filter((i) => i.x !== undefined || i.door || i.entity);
  const el = $('issues');
  el.innerHTML = (res.ok ? '<div class="ok">OK: no errors</div>' : '') + res.issues.map((i) => `<div class="${i.severity === 'error' ? 'err' : 'wrn'}">${i.severity === 'error' ? 'ERROR' : 'warn'} ${i.code}: ${i.msg}</div>`).join('');
  $('status').textContent = `${res.errors.length} errors, ${res.warnings.length} warnings`;
  draw();
  return res;
}

function doorPos(d) {
  const [w, h] = E.room.size;
  if (d.x !== undefined && d.y !== undefined) return [d.x, d.y];
  return d.edge === 'left' ? [0, d.at] : d.edge === 'right' ? [w - 1, d.at] : d.edge === 'top' ? [d.at, 0] : [d.at, h - 1];
}

function draw() {
  const r = E.room; if (!r) return;
  const [w, h] = r.size;
  cv.width = w * T; cv.height = h * T;
  r.tiles.forEach((row, y) => [...row].forEach((c, x) => { g.fillStyle = COLORS[c] || '#f0f'; g.fillRect(x * T, y * T, T, T); if (c !== '.') { g.fillStyle = '#0006'; g.fillRect(x * T, y * T + T - 2, T, 2); } }));
  g.strokeStyle = '#ffffff10'; g.lineWidth = 1;
  for (let x = 0; x <= w; x++) { g.beginPath(); g.moveTo(x * T + 0.5, 0); g.lineTo(x * T + 0.5, h * T); g.stroke(); }
  for (let y = 0; y <= h; y++) { g.beginPath(); g.moveTo(0, y * T + 0.5); g.lineTo(w * T, y * T + 0.5); g.stroke(); }
  for (const l of r.lights) { g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(l.x * T, l.y * T, 5, 0, 7); g.fill(); }
  const ENT = { spawn: '#7bff9a', enemy: '#ff4d4d', pickup: '#3fe0ff', port: '#b49cff', checkpoint: '#ffffff', prop: '#c9b79a' };
  for (const e of r.entities) { g.fillStyle = ENT[e.type] || '#fff'; g.fillRect(e.x * T + 4, e.y * T + 4, T - 8, T - 8); }
  for (const d of r.doors) { const [x, y] = doorPos(d); g.strokeStyle = '#ffb23d'; g.lineWidth = 3; g.strokeRect(x * T + 2, y * T + 2, T - 4, T - 4); g.fillStyle = '#ffb23d'; g.fillText(d.id, x * T + 2, y * T + 12); }
  // Failures on the canvas.
  g.strokeStyle = '#ff2a2a'; g.lineWidth = 2;
  for (const m of E.marks) {
    let x = m.x, y = m.y;
    if (m.door && x === undefined) { const d = r.doors.find((q) => q.id === m.door); if (d) [x, y] = doorPos(d); }
    if (m.entity && x === undefined) { const e = r.entities.find((q) => (q.id || q.type) === m.entity); if (e) { x = e.x; y = e.y; } }
    if (x === undefined) continue;
    g.beginPath(); g.moveTo(x * T - 2, y * T - 2); g.lineTo(x * T + T + 2, y * T + T + 2); g.moveTo(x * T + T + 2, y * T - 2); g.lineTo(x * T - 2, y * T + T + 2); g.stroke();
  }
}

// Tools: a tile char, or entity:<type>, light, door.
function buildTools() {
  const span = $('tools'); span.innerHTML = '';
  const add = (label, tool) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { E.tool = tool; [...span.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); }; span.appendChild(b); if (tool === E.tool) b.classList.add('on'); };
  for (const [c, name] of Object.entries(LEGEND)) add(`${c} ${name}`, c);
  for (const t of ENTITY_TYPES) add(t, 'entity:' + t);
  add('light', 'light'); add('door', 'door'); add('erase obj', 'erase');
}

function tileFromEvent(ev) { const b = cv.getBoundingClientRect(); return [Math.floor((ev.clientX - b.left) / T), Math.floor((ev.clientY - b.top) / T)]; }
let painting = false;
function apply(ev) {
  const [x, y] = tileFromEvent(ev); const r = E.room;
  if (E.tool.length === 1) { setTile(x, y, E.tool); draw(); return; }
  if (ev.type !== 'mousedown') return;
  if (E.tool.startsWith('entity:')) { const type = E.tool.slice(7); r.entities.push({ type, id: `${type}${r.entities.length}`, x, y, args: {} }); }
  else if (E.tool === 'light') r.lights.push({ x: x + 0.5, y: y + 0.5, z: 0, color: '#ffd08a', radius: 80, intensity: 1, shadow: false, kind: 'point' });
  else if (E.tool === 'door') addDoor(x, y, `d${r.doors.length}`);
  else if (E.tool === 'erase') {
    r.entities = r.entities.filter((e) => !(Math.floor(e.x) === x && Math.floor(e.y) === y));
    r.lights = r.lights.filter((l) => !(Math.floor(l.x) === x && Math.floor(l.y) === y));
    r.doors = r.doors.filter((d) => { const [dx, dy] = doorPos(d); return !(dx === x && dy === y); });
  }
  draw();
}
cv.addEventListener('mousedown', (e) => { painting = true; apply(e); });
cv.addEventListener('mousemove', (e) => { if (painting) apply(e); });
addEventListener('mouseup', () => { painting = false; });

function newRoom() { E.room = blank($('rid').value, $('view').value, Number($('w').value), Number($('h').value)); E.marks = []; validate(); }
function setRoom(json) { E.room = json; $('rid').value = json.id; $('view').value = json.view === 'plan' ? 'plan' : 'side'; $('w').value = json.size[0]; $('h').value = json.size[1]; validate(); }

$('new').onclick = newRoom;
$('validate').onclick = validate;
$('load').onclick = () => $('file').click();
$('file').onchange = async (e) => { const f = e.target.files[0]; if (f) setRoom(JSON.parse(await f.text())); };
$('save').onclick = () => {
  E.room.id = $('rid').value;
  const txt = JSON.stringify(E.room, null, 1);
  localStorage.setItem('hairline.room.' + E.room.id, txt);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = E.room.id + '.json'; a.click();
};

buildTools(); newRoom();
window.__editor = { get room() { return E.room; }, validate, setTile, addDoor, setRoom, draw };

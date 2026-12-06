// Rootfall in the browser: screens, the game loop, input from mouse, keys, touch and gamepads, the HUD and sound.
import { Game, makePicks, defaultPicks, isStructure } from "./sim.js";
import { Renderer } from "./render.js";
import { Sound } from "./audio.js";
import { HEROES, HERO_BY_ID, ITEMS, ITEM_BY_ID, TEAMS, TICK, XP_TABLE, MAX_LEVEL, R_LEVELS, rankVal, DIFFICULTY } from "./data.js";
import { drawHero, drawItemIcon, drawAbilityIcon } from "./art.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const TEST = params.has("test");
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const sound = new Sound();
const canvas = $("#world");
const coarse = matchMedia("(pointer: coarse)").matches;
const LOW = params.has("low") || (coarse && (navigator.hardwareConcurrency || 4) <= 4);

let game = null, renderer = null, attract = null;
let mode = "loading", paused = false, overAt = 0;
let device = coarse ? "touch" : "mouse";
let camLock = true;
const choice = { hero: "wren", team: 0, diff: "normal" };
try { Object.assign(choice, JSON.parse(localStorage.getItem("rootfall.choice") || "{}")); } catch (e) { /* storage off */ }
if (!HERO_BY_ID[choice.hero]) choice.hero = "wren";

// ------------------------------------------------------------------ layout
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2);
  if (renderer) renderer.resize(innerWidth, innerHeight, dpr);
  const mini = $("#mini"), r = mini.getBoundingClientRect();
  mini.width = Math.round(r.width * dpr); mini.height = Math.round(r.height * dpr);
}
addEventListener("resize", resize);

function setDevice(d) {
  if (d === device && document.body.classList.contains(d === "touch" ? "touch" : "no-touch")) return;
  device = d;
  document.body.classList.toggle("touch", d === "touch");
  document.body.classList.toggle("no-touch", d !== "touch");
  // on touch the skill buttons stand in a ring around Attack
  const abs = $$(".ab"), host = d === "touch" ? $("#cluster") : $("#abs");
  for (const b of abs) host.appendChild(b);
  fillControls();
  requestAnimationFrame(resize);
}

// ------------------------------------------------------------------ screens
const SCREENS = ["loading", "title", "setup", "how", "pause", "end"];
let howFrom = "title";
function show(name) {
  for (const s of SCREENS) $("#" + s).hidden = s !== name;
  $("#hud").hidden = !(name === "match" || name === "pause" || name === "end");
  mode = name;
  if (name !== "match") { closePanel(); }
  const first = name === "match" ? null : $(`#${name} button:not([hidden])`);
  if (first && device !== "touch") first.focus({ preventScroll: true });
}

function toast(text, ms = 2200) {
  const t = $("#toast"); t.textContent = text; t.classList.add("on");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), ms);
}

const CONTROLS = {
  mouse: ["Mouse and keyboard", [["Right-click", "move, or attack what is under the pointer"], ["Q W E R", "aim, release to cast at the pointer"], ["Ctrl + Q W E R", "learn the skill"], ["A, then click", "attack-move"], ["S / H", "stop / hold"], ["1 – 6", "use an item"], ["B / T", "shop / recall"], ["Tab", "scoreboard"], ["Space / Y", "center / lock the camera"], ["Wheel", "zoom"], ["Esc", "pause"]]],
  touch: ["Touch", [["Left stick", "move"], ["Attack", "hit the nearest enemy"], ["Tap a skill", "cast at the nearest enemy"], ["Drag a skill", "aim, release to cast"], ["+ over a skill", "learn it"], ["Tap an enemy", "attack it"], ["Tap the minimap", "walk there"]]],
  pad: ["Gamepad", [["Left stick", "move"], ["Right stick", "aim"], ["A", "attack the nearest enemy"], ["X Y B RB", "cast Q W E R"], ["LT + skill button", "learn the skill"], ["LB / RT", "recall / drink a flask"], ["D-pad up", "shop"], ["D-pad down", "center the camera"], ["View", "scoreboard"], ["Menu", "pause"]]],
};
function fillControls() {
  const html = Object.entries(CONTROLS).map(([k, [name, rows]]) => `<div class="${k === device ? "cur" : ""}"><h4>${name}${k === device ? " (now)" : ""}</h4>${rows.map(([a, b]) => `<p><kbd>${a}</kbd> ${b}</p>`).join("")}</div>`).join("");
  $("#controlsHelp").innerHTML = html; $("#pauseControls").innerHTML = html;
}

// ------------------------------------------------------------------ setup screen
function buildSetup() {
  const box = $("#heroes"); box.innerHTML = "";
  for (const h of HEROES) {
    const b = document.createElement("button"); b.className = "hcard"; b.dataset.hero = h.id;
    b.innerHTML = `<canvas width="192" height="192"></canvas><b>${h.name}</b><small>${h.role}</small>`;
    const c = b.querySelector("canvas").getContext("2d"); c.scale(2, 2); drawHero(c, h.id, choice.team, 48, 84, 1.0, { time: 0 });
    b.addEventListener("click", () => { choice.hero = h.id; sound.play("select"); paintSetup(); });
    b.addEventListener("focus", () => { if (device !== "mouse") { choice.hero = h.id; paintSetup(); } });
    box.appendChild(b);
  }
  for (const b of $$("[data-side]")) b.addEventListener("click", () => { choice.team = +b.dataset.side; sound.play("select"); paintSetup(true); });
  for (const b of $$("[data-diff]")) b.addEventListener("click", () => { choice.diff = b.dataset.diff; sound.play("select"); paintSetup(); });
  paintSetup(true);
}
function paintSetup(redraw) {
  for (const b of $$(".hcard")) {
    b.classList.toggle("on", b.dataset.hero === choice.hero);
    if (redraw) { const c = b.querySelector("canvas").getContext("2d"); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 96, 96); drawHero(c, b.dataset.hero, choice.team, 48, 84, 1.0, { time: 0 }); }
  }
  for (const b of $$("[data-side]")) b.classList.toggle("on", +b.dataset.side === choice.team);
  for (const b of $$("[data-diff]")) b.classList.toggle("on", b.dataset.diff === choice.diff);
  const h = HERO_BY_ID[choice.hero];
  $("#heroInfo").innerHTML = `<h4>${h.name}, ${h.title} · ${h.role} · ${h.melee ? "melee" : "ranged"}</h4><ul>${h.abilities.map((a) => `<li><b>${a.key}</b><strong>${a.name}</strong>: ${a.text}</li>`).join("")}</ul>`;
  try { localStorage.setItem("rootfall.choice", JSON.stringify(choice)); } catch (e) { /* storage off */ }
}

// ------------------------------------------------------------------ match
function startMatch() {
  const seed = (Math.random() * 1e9) | 0;
  game = new Game({ seed, picks: makePicks(choice.hero, choice.team, seed), difficulty: choice.diff, player: 0 });
  renderer = new Renderer(canvas, game, { team: choice.team, low: LOW });
  resize();
  const h = game.playerHero; renderer.cam.x = h.x; renderer.cam.y = h.y;
  buildHud(); paused = false; overAt = 0; acc = 0;
  show("match"); resize(); sound.start(); sound.playSong("match");
  toast(`You are ${h.def.name}. Fell the ${TEAMS[1 - h.team].name}'s Heartwood.`, 3500);
}

function startAttract() {
  const seed = (Math.random() * 1e9) | 0;
  attract = new Game({ seed, picks: defaultPicks(seed), difficulty: "normal", player: -1 });
  game = attract;
  renderer = new Renderer(canvas, game, { team: 0, low: LOW });
  renderer.attract = { t: 0, id: 0 };
  // start the demo a few minutes in, so the lanes are busy
  for (let i = 0; i < 30 * 150; i++) game.step();
  game.events.length = 0;
  resize();
}

// ------------------------------------------------------------------ HUD
let itemsKey = "", hudTick = 0;
function buildHud() {
  const h = game.playerHero, abs = $("#abs"); abs.innerHTML = ""; $("#cluster").querySelectorAll(".ab").forEach((b) => b.remove());
  h.def.abilities.forEach((ab, slot) => {
    const b = document.createElement("button"); b.className = "ab"; b.dataset.slot = slot; b.setAttribute("aria-label", `${ab.name} (${ab.key})`); b.title = `${ab.name} (${ab.key}): ${ab.text}`;
    b.innerHTML = `<canvas width="96" height="96"></canvas><span class="key">${ab.key}</span><span class="cd"></span><span class="pips">${"<i></i>".repeat(slot === 3 ? 3 : 4)}</span><span class="up" role="button" aria-label="Learn ${ab.name}" hidden>+</span>`;
    drawAbilityIcon(b.querySelector("canvas").getContext("2d"), h.def, slot, 96);
    b.querySelector(".up").addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); learn(slot); });
    b.addEventListener("pointerdown", (e) => abilityDown(e, slot));
    abs.appendChild(b);
  });
  if (device === "touch") for (const b of $$(".ab")) $("#cluster").appendChild(b);
  const items = $("#items"); items.innerHTML = "";
  for (let i = 0; i < 6; i++) {
    const b = document.createElement("button"); b.className = "it"; b.dataset.slot = i; b.innerHTML = `<canvas width="80" height="80"></canvas><span class="key">${i + 1}</span>`;
    b.addEventListener("click", () => useItem(i)); items.appendChild(b);
  }
  itemsKey = "";
  const pc = $("#portrait").getContext("2d"); pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, 96, 96); drawHero(pc, h.def.id, h.team, 48, 90, 1.15, {});
  buildShop();
}
function learn(slot) { if (game.levelSkill(game.playerHero, slot)) sound.play("select"); else sound.play("error"); }
function useItem(i) {
  const h = game.playerHero, id = h.items[i]; if (!id) return;
  const [x, y] = pointerWorld();
  if (game.useItem(h, i, x, y)) sound.play("select"); else sound.play("error");
}

function updateHud() {
  const g = game, h = g.playerHero;
  $("#sE").textContent = g.score[0]; $("#sT").textContent = g.score[1];
  $("#clock").textContent = fmt(g.t);
  const hp = $("#hpM"), mp = $("#mpM");
  hp.querySelector("i").style.width = (100 * h.hp / h.maxHp).toFixed(1) + "%"; hp.querySelector("b").textContent = `${Math.ceil(h.hp)} / ${Math.round(h.maxHp)}`;
  mp.querySelector("i").style.width = (100 * h.mana / Math.max(1, h.maxMana)).toFixed(1) + "%"; mp.querySelector("b").textContent = `${Math.floor(h.mana)} / ${Math.round(h.maxMana)}`;
  $("#lvl").textContent = h.level;
  const lo = XP_TABLE[h.level - 1], hi = XP_TABLE[h.level] ?? lo;
  $("#xpRing").style.setProperty("--xp", h.level >= MAX_LEVEL ? "100%" : `${(100 * (h.xp - lo) / (hi - lo)).toFixed(0)}%`);
  for (const b of $$(".ab")) {
    const slot = +b.dataset.slot, ab = h.def.abilities[slot], rank = h.ranks[slot], cd = h.cds[slot], full = rankVal(ab.cd, Math.max(1, rank));
    b.classList.toggle("locked", rank === 0);
    b.classList.toggle("nomana", rank > 0 && h.mana < rankVal(ab.mana, rank));
    const c = b.querySelector(".cd"); c.style.setProperty("--cd", cd > 0 ? `${(100 * cd / full).toFixed(1)}%` : "0%"); c.textContent = cd > 0 ? Math.ceil(cd) : "";
    b.querySelectorAll(".pips i").forEach((p, i) => p.classList.toggle("on", i < rank));
    const cap = slot === 3 ? R_LEVELS.filter((l) => h.level >= l).length : Math.min(4, Math.ceil(h.level / 2));
    b.querySelector(".up").hidden = !(h.points > 0 && rank < cap);
  }
  $("#gold").textContent = Math.floor(h.gold);
  const key = h.items.join(",");
  if (key !== itemsKey) {
    itemsKey = key;
    $$("#items .it").forEach((b, i) => { const c = b.querySelector("canvas").getContext("2d"); c.clearRect(0, 0, 80, 80); if (h.items[i]) drawItemIcon(c, ITEM_BY_ID[h.items[i]].icon, 80); b.title = h.items[i] ? ITEM_BY_ID[h.items[i]].name : "Empty"; b.setAttribute("aria-label", `Item ${i + 1}: ${b.title}`); });
    paintShop();
  }
  $("#recallBtn").disabled = h.recallCd > 0 || !h.alive;
  $("#recallBtn").textContent = h.recallCd > 0 ? `Recall ${Math.ceil(h.recallCd)}` : h.recall ? "Recalling" : "Recall";
  $("#dead").hidden = h.alive;
  if (!h.alive) $("#respawn").textContent = Math.ceil(h.respawn);
  if (!$("#shop").hidden && (hudTick++ % 15 === 0)) paintShop();
  if (!$("#board").hidden && (hudTick % 30 === 0)) paintBoard();
}

// ------------------------------------------------------------------ shop and scoreboard
function buildShop() {
  const grid = $("#shopGrid"); grid.innerHTML = "";
  for (const it of ITEMS) {
    const b = document.createElement("button"); b.className = "si"; b.dataset.item = it.id; b.title = it.text;
    b.innerHTML = `<canvas width="80" height="80"></canvas><b>${it.name}</b><small>${it.cost} gold · ${it.text}</small>`;
    drawItemIcon(b.querySelector("canvas").getContext("2d"), it.icon, 80);
    b.addEventListener("click", () => buy(it.id)); grid.appendChild(b);
  }
  const bag = $("#shopBag"); bag.innerHTML = "";
  for (let i = 0; i < 6; i++) { const b = document.createElement("button"); b.className = "it"; b.dataset.slot = i; b.innerHTML = `<canvas width="96" height="96"></canvas>`; b.addEventListener("click", () => sell(i)); bag.appendChild(b); }
}
function paintShop() {
  if (!game || !game.playerHero) return;
  const h = game.playerHero;
  $("#shopGold").textContent = `${Math.floor(h.gold)} gold`;
  for (const b of $$(".si")) b.classList.toggle("poor", ITEM_BY_ID[b.dataset.item].cost > h.gold);
  $$("#shopBag .it").forEach((b, i) => { const c = b.querySelector("canvas").getContext("2d"); c.clearRect(0, 0, 96, 96); if (h.items[i]) drawItemIcon(c, ITEM_BY_ID[h.items[i]].icon, 96); b.title = h.items[i] ? `Sell ${ITEM_BY_ID[h.items[i]].name} for ${Math.floor(ITEM_BY_ID[h.items[i]].cost / 2)}` : "Empty"; b.setAttribute("aria-label", b.title); });
  if (!game.atFountain(h) && h.alive) $("#shopNote").textContent = "Return to your fountain to buy or sell. Press T to recall.";
  else if ($("#shopNote").dataset.msg !== "1") $("#shopNote").textContent = "";
}
function shopMsg(t) { const n = $("#shopNote"); n.textContent = t; n.dataset.msg = "1"; clearTimeout(shopMsg.h); shopMsg.h = setTimeout(() => { n.dataset.msg = ""; paintShop(); }, 1800); }
function buy(id) {
  const r = game.buy(game.playerHero, id);
  if (r === true) { sound.play("buy"); shopMsg(`Bought ${ITEM_BY_ID[id].name}.`); }
  else { sound.play("error"); shopMsg(r === "far" ? "Return to your fountain to buy. Press T to recall." : r === "gold" ? "Not enough gold." : r === "full" ? "Your satchel is full. Sell an item first." : "You can't buy that."); }
  paintShop();
}
function sell(i) {
  const h = game.playerHero, id = h.items[i]; if (!id) return;
  const r = game.sell(h, i);
  if (r === true) { sound.play("buy"); shopMsg(`Sold ${ITEM_BY_ID[id].name}.`); } else { sound.play("error"); shopMsg("Return to your fountain to sell."); }
  paintShop();
}
function openPanel(id) { closePanel(); $("#" + id).hidden = false; if (id === "shop") paintShop(); if (id === "board") paintBoard(); sound.play("ui"); if (device !== "touch") $(`#${id} button`)?.focus({ preventScroll: true }); }
function closePanel() { $("#shop").hidden = true; $("#board").hidden = true; }
function togglePanel(id) { if ($("#" + id).hidden) openPanel(id); else { closePanel(); sound.play("back"); } }
for (const b of $$("[data-close]")) b.addEventListener("click", () => { closePanel(); sound.play("back"); });

function statsTable(g) {
  const me = g.playerHero;
  const rows = [0, 1].map((team) => `<tr><th colspan="7" class="${team ? "tT" : "tE"}">${TEAMS[team].name}${me && me.team === team ? " (you)" : ""}</th></tr>` + g.teamHeroes[team].map((h) => `<tr class="${h.player ? "me" : ""}"><td>${h.def.name}</td><td>${h.level}</td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td>${h.lh} / ${h.dn}</td><td>${Math.round(h.goldEarned)}</td><td>${Math.round(h.dmgDealt)}</td><td>${h.items.filter(Boolean).map((i) => ITEM_BY_ID[i].name).join(", ")}</td></tr>`).join("")).join("");
  return `<table><thead><tr><th>Hero</th><th>Lvl</th><th>K / D / A</th><th>LH / DN</th><th>Gold</th><th>Damage</th><th>Items</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function paintBoard() { $("#boardBody").innerHTML = statsTable(game); }

// ------------------------------------------------------------------ pointer, camera and orders
const mouse = { sx: innerWidth / 2, sy: innerHeight / 2, right: false, rightT: 0, inside: false };
function pointerWorld() { return renderer ? renderer.toWorld(mouse.sx, mouse.sy) : [0, 0]; }
let aim = null, aMove = false, moveMark = null;

function unitAt(x, y, wantEnemy = true) {
  const h = game.playerHero; let best = null, bd = Infinity;
  for (const u of game.units) {
    if (!u.alive || u.kind === "fountain" || (u.team === h.team && wantEnemy && !(u.kind === "creep" && u.hp < u.maxHp * 0.5))) continue;
    if (u.team !== h.team && !u.seen[h.team]) continue;
    // units are drawn standing up, so their body is above their feet
    const d = Math.hypot(u.x - x, u.y - 30 - y) - u.r - 26 + (u.kind === "hero" ? -14 : 0);
    if (d < 0 && d < bd) { bd = d; best = u; }
  }
  return best;
}
function command(x, y, attackMove) {
  const h = game.playerHero; if (!h.alive) return;
  const u = unitAt(x, y);
  if (u && u.team !== h.team || (u && u.kind === "creep")) { if (game.order(h, { type: "attack", id: u.id })) { moveMark = { x: u.x, y: u.y, t: renderer.time, attack: true }; sound.play("move"); } return; }
  game.order(h, { type: attackMove ? "amove" : "move", x, y }); moveMark = { x, y, t: renderer.time, attack: !!attackMove }; sound.play("move", { gap: 0.15 });
}

function autoTarget(slot) {
  const h = game.playerHero, ab = h.def.abilities[slot];
  if (ab.kind === "nova" || ab.kind === "buff") return [h.x, h.y, 0];
  if (ab.kind === "ally") { const a = game.teamHeroes[h.team].filter((x) => x.alive && Math.hypot(x.x - h.x, x.y - h.y) < ab.range).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] || h; return [a.x, a.y, 0]; }
  const range = (ab.range || 600) + 120;
  let best = null, bd = Infinity;
  for (const u of game.units) {
    if (!u.alive || u.team === h.team || !u.seen[h.team] || isStructure(u) || u.kind === "ward") continue;
    const d = Math.hypot(u.x - h.x, u.y - h.y) - (u.kind === "hero" ? 400 : 0);
    if (d < bd && Math.hypot(u.x - h.x, u.y - h.y) < range) { bd = d; best = u; }
  }
  if (best) return [best.x, best.y, best.id];
  if (ab.kind === "dash" || ab.kind === "blink" || ab.kind === "line" || ab.kind === "cone") return [h.x + Math.cos(h.facing) * (ab.range || 400), h.y + Math.sin(h.facing) * (ab.range || 400), 0];
  return null;
}
function cast(slot, x, y, id) {
  const h = game.playerHero, ab = h.def.abilities[slot];
  if (!h.alive) return;
  if (h.ranks[slot] === 0) { toast(h.points > 0 ? `Learn ${ab.name} first: press + or Ctrl+${ab.key}` : `${ab.name} is not learned yet`, 1400); sound.play("error"); return; }
  if (h.cds[slot] > 0) { sound.play("error"); return; }
  if (h.mana < rankVal(ab.mana, h.ranks[slot])) { toast("Not enough mana", 1000); sound.play("error"); return; }
  if (x === undefined) { const t = autoTarget(slot); if (!t) { toast("No target in range", 1000); sound.play("error"); return; } [x, y, id] = t; }
  if (!id && (ab.kind === "unit" || ab.kind === "mark" || ab.kind === "leap")) { const u = unitAt(x, y); if (u && u.team !== h.team) id = u.id; }
  if (!game.order(h, { type: "cast", slot, x, y, id })) { sound.play("error"); toast("No target there", 1000); }
}
function aimInfo() {
  if (!aim || !game || !game.playerHero) return null;
  const h = game.playerHero, ab = h.def.abilities[aim.slot];
  let tx, ty;
  if (aim.touch) { const d = Math.hypot(aim.dx, aim.dy); if (d < 18) { const t = autoTarget(aim.slot); if (t) [tx, ty] = t; else [tx, ty] = [h.x, h.y]; } else { const r = ab.range || 400; const k = Math.min(1, d / 90); tx = h.x + aim.dx / d * r * (ab.kind === "line" ? 1 : k); ty = h.y + aim.dy / d * r * (ab.kind === "line" ? 1 : k); } }
  else if (aim.pad) { [tx, ty] = aim.pt; }
  else [tx, ty] = pointerWorld();
  return { kind: ab.kind === "circle" || ab.kind === "field" ? "circle" : ab.kind, x: h.x, y: h.y, tx, ty, range: ab.kind === "nova" ? 0 : (ab.range || 0), width: ab.width, angle: ab.angle, radius: ab.radius };
}

// mouse on the world
canvas.addEventListener("pointermove", (e) => { mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.inside = true; });
canvas.addEventListener("pointerleave", () => { mouse.inside = false; });
document.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  mouse.sx = e.clientX; mouse.sy = e.clientY;
  if (e.pointerType === "touch") { setDevice("touch"); if (mode === "match") touchTap(e); return; }
  setDevice("mouse"); sound.start();
  if (mode !== "match" || !game.playerHero) return;
  const [x, y] = pointerWorld();
  if (e.button === 2) {
    if (aim) { aim = null; return; }
    command(x, y, false); mouse.right = true; mouse.rightT = 0; return;
  }
  if (e.button === 0) {
    if (aim && aim.armed) { cast(aim.slot, x, y); aim = null; return; }
    if (aMove) { command(x, y, true); aMove = false; canvas.style.cursor = ""; return; }
  }
});
addEventListener("pointerup", (e) => { if (e.button === 2) mouse.right = false; });
canvas.addEventListener("wheel", (e) => { if (!renderer) return; e.preventDefault(); renderer.zoomMul = Math.max(0.7, Math.min(1.35, renderer.zoomMul * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });

// touch on the world: tap an enemy to attack it, or the ground to walk there
function touchTap(e) {
  const h = game.playerHero; if (!h || !h.alive) return;
  const [x, y] = renderer.toWorld(e.clientX, e.clientY);
  const u = unitAt(x, y);
  if (u && u.team !== h.team) { game.order(h, { type: "attack", id: u.id }); moveMark = { x: u.x, y: u.y, t: renderer.time, attack: true }; }
  else { game.order(h, { type: "move", x, y }); moveMark = { x, y, t: renderer.time }; }
}

// minimap
const miniEl = $("#mini");
let miniDrag = false;
function miniWorld(e) { const r = miniEl.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 4000, (e.clientY - r.top) / r.height * 4000]; }
miniEl.addEventListener("pointerdown", (e) => {
  e.stopPropagation(); if (mode !== "match") return;
  const [x, y] = miniWorld(e);
  if (e.pointerType === "touch") { setDevice("touch"); game.order(game.playerHero, { type: "move", x, y }); moveMark = { x, y, t: renderer.time }; return; }
  if (e.button === 2) { command(x, y, false); return; }
  camLock = false; renderer.cam.x = x; renderer.cam.y = y; miniDrag = true; miniEl.setPointerCapture(e.pointerId); paintLock();
});
miniEl.addEventListener("pointermove", (e) => { if (miniDrag) { const [x, y] = miniWorld(e); renderer.cam.x = x; renderer.cam.y = y; } });
miniEl.addEventListener("pointerup", () => { miniDrag = false; });

// skill buttons
function abilityDown(e, slot) {
  e.preventDefault(); e.stopPropagation();
  if (mode !== "match") return;
  sound.start();
  if (e.pointerType === "touch") {
    setDevice("touch");
    const b = e.currentTarget; b.setPointerCapture(e.pointerId);
    aim = { slot, touch: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    const move = (ev) => { if (ev.pointerId !== aim?.id) return; aim.dx = ev.clientX - aim.x0; aim.dy = ev.clientY - aim.y0; };
    const up = (ev) => {
      if (!aim || ev.pointerId !== aim.id) return;
      b.removeEventListener("pointermove", move); b.removeEventListener("pointerup", up); b.removeEventListener("pointercancel", up);
      const a = aimInfo(), d = Math.hypot(aim.dx, aim.dy); aim = null;
      if (ev.type === "pointercancel") return;
      if (d < 18) cast(slot); else cast(slot, a.tx, a.ty);
    };
    b.addEventListener("pointermove", move); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
    return;
  }
  setDevice("mouse");
  if (e.ctrlKey || e.altKey) { learn(slot); return; }
  const ab = game.playerHero.def.abilities[slot];
  if (ab.kind === "nova" || ab.kind === "buff") { cast(slot); return; }
  aim = { slot, armed: true };
}

$("#atkBtn").addEventListener("pointerdown", (e) => {
  e.preventDefault(); sound.start(); setDevice(e.pointerType === "touch" ? "touch" : device);
  attackNearest();
});
function attackNearest() {
  const h = game.playerHero; if (!h || !h.alive) return;
  let best = null, bd = Infinity;
  for (const u of game.units) {
    if (!u.alive || u.team === h.team || !u.seen[h.team] || u.kind === "fountain" || (isStructure(u) && game.protectedNow(u))) continue;
    const d = Math.hypot(u.x - h.x, u.y - h.y), score = d - (u.kind === "hero" && d < h.range + 300 ? 500 : 0) - (u.kind === "creep" && u.hp < h.dmg * 1.2 ? 150 : 0);
    if (d < 1000 && score < bd) { bd = score; best = u; }
  }
  if (best) { game.order(h, { type: "attack", id: best.id }); moveMark = { x: best.x, y: best.y, t: renderer.time, attack: true }; }
  else sound.play("error");
}

// touch stick
const stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0, sent: 0, on: false };
const stickEl = $("#stick");
$("#stickZone").addEventListener("pointerdown", (e) => {
  if (mode !== "match") return; e.preventDefault(); setDevice("touch"); sound.start();
  stick.id = e.pointerId; stick.x0 = e.clientX; stick.y0 = e.clientY; stick.dx = stick.dy = 0; stick.on = true;
  stickEl.style.left = e.clientX + "px"; stickEl.style.top = e.clientY + "px"; stickEl.classList.add("on");
  e.currentTarget.setPointerCapture(e.pointerId);
});
$("#stickZone").addEventListener("pointermove", (e) => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0; const d = Math.hypot(dx, dy); if (d > 55) { dx = dx / d * 55; dy = dy / d * 55; }
  stick.dx = dx / 55; stick.dy = dy / 55; stickEl.querySelector("i").style.transform = `translate(${dx}px, ${dy}px)`;
});
const stickUp = (e) => {
  if (e.pointerId !== stick.id) return;
  stick.id = null; stick.on = false; stickEl.classList.remove("on"); stickEl.querySelector("i").style.transform = ""; stickEl.style.left = ""; stickEl.style.top = "";
  if (game && game.playerHero && game.playerHero.order && game.playerHero.order.dir) game.order(game.playerHero, { type: "stop" });
};
$("#stickZone").addEventListener("pointerup", stickUp); $("#stickZone").addEventListener("pointercancel", stickUp);

// buttons in the HUD
$("#shopBtn").addEventListener("click", () => togglePanel("shop"));
$("#boardBtn").addEventListener("click", () => togglePanel("board"));
$("#recallBtn").addEventListener("click", () => { if (game.order(game.playerHero, { type: "recall" })) sound.play("recall"); else sound.play("error"); });
$("#pauseBtn").addEventListener("click", () => pause(true));

// ------------------------------------------------------------------ keyboard
const keys = new Set();
const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
addEventListener("keydown", (e) => {
  if (e.key === "Tab") e.preventDefault();
  if (device === "touch" && !e.repeat) setDevice("mouse");
  sound.start();
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const menuMode = mode !== "match" || !$("#shop").hidden;
  if (menuMode && mode !== "loading") {
    if (e.repeat) { e.preventDefault(); return; }
    if (DIRS[e.key]) { e.preventDefault(); navStart(e.key, DIRS[e.key]); return; }
    if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); back(); return; }
    if (mode === "title" && (e.key === "Enter" || e.key === " ") && document.activeElement === document.body) { e.preventDefault(); $("#playBtn").click(); return; }
    if (mode === "match" && (k === "b")) { togglePanel("shop"); return; }
    return;
  }
  if (mode !== "match") return;
  const h = game.playerHero;
  if (e.repeat && !"qwer".includes(k)) { if (DIRS[e.key]) e.preventDefault(); return; }
  keys.add(k);
  const slot = "qwer".indexOf(k);
  if (slot >= 0 && k.length === 1) {
    e.preventDefault();
    if (e.ctrlKey || e.altKey) { if (!e.repeat) learn(slot); return; }
    if (!e.repeat) { const ab = h.def.abilities[slot]; if (ab.kind === "nova" || ab.kind === "buff") { cast(slot); aim = null; } else aim = { slot, key: k }; }
    return;
  }
  if (/^[1-6]$/.test(k)) { useItem(+k - 1); return; }
  switch (k) {
    case "Escape": if (aim) aim = null; else if (aMove) { aMove = false; canvas.style.cursor = ""; } else if (!$("#board").hidden) closePanel(); else pause(true); break;
    case "a": aMove = true; canvas.style.cursor = "cell"; break;
    case "s": game.order(h, { type: "stop" }); break;
    case "h": game.order(h, { type: "hold" }); break;
    case "b": togglePanel("shop"); break;
    case "t": if (game.order(h, { type: "recall" })) sound.play("recall"); else sound.play("error"); break;
    case "Tab": openPanel("board"); break;
    case " ": e.preventDefault(); renderer.cam.x = h.x; renderer.cam.y = h.y; break;
    case "y": camLock = !camLock; paintLock(); toast(camLock ? "Camera locked" : "Camera free", 900); break;
    case "+": case "=": renderer.zoomMul = Math.min(1.35, renderer.zoomMul * 1.1); break;
    case "-": renderer.zoomMul = Math.max(0.7, renderer.zoomMul / 1.1); break;
    default: if (DIRS[e.key]) { e.preventDefault(); camLock = false; paintLock(); }
  }
});
addEventListener("keyup", (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  keys.delete(k);
  if (DIRS[e.key]) navStop(e.key);
  if (mode !== "match") return;
  if (k === "Tab") closePanel();
  if (aim && aim.key === k) { const [x, y] = pointerWorld(); const s = aim.slot; aim = null; cast(s, x, y); }
});
addEventListener("blur", () => { keys.clear(); nav.key = null; mouse.right = false; });

// ------------------------------------------------------------------ menus: focus moves to the nearest button in the pressed direction
const nav = { key: null, dir: null, t: 0 };
function layer() {
  if (mode === "match" && !$("#shop").hidden) return $("#shop");
  if (mode === "match" && !$("#board").hidden) return $("#board");
  return $("#" + mode);
}
function focusables() { const l = layer(); return l ? [...l.querySelectorAll("button, input")].filter((b) => !b.disabled && b.getClientRects().length && !b.closest("[hidden]")) : []; }
function navMove([dx, dy]) {
  const list = focusables(); if (!list.length) return;
  const cur = list.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { list[0].focus(); sound.play("ui"); return; }
  if (cur.type === "range" && dx) { cur.value = Math.max(0, Math.min(1, +cur.value + dx * 0.05)); cur.dispatchEvent(new Event("input")); return; }
  const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
  let best = null, bs = Infinity;
  for (const b of list) {
    if (b === cur) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
    const along = x * dx + y * dy, across = Math.abs(x * dy - y * dx);
    if (along <= 4) continue;
    const s = along + across * 2.2; if (s < bs) { bs = s; best = b; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: "nearest" }); sound.play("ui"); }
}
// a held direction repeats after 0.42 s, then every 0.12 s
function navStart(key, dir) { nav.key = key; nav.dir = dir; nav.t = 0.42; navMove(dir); }
function navStop(key) { if (nav.key === key) nav.key = null; }
function navTick(dt) { if (!nav.key) return; nav.t -= dt; if (nav.t <= 0) { nav.t += 0.12; navMove(nav.dir); } }
function back() {
  sound.play("back");
  if (mode === "match") { closePanel(); return; }
  if (mode === "setup") show("title");
  else if (mode === "how") show(howFrom);
  else if (mode === "pause") pause(false);
}

// ------------------------------------------------------------------ gamepad
const pad = { prev: [], stickSent: 0, moving: false, lnav: null };
function pollPad(dt) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p && p.connected);
  if (!gp) return;
  const b = gp.buttons.map((x) => x.pressed || x.value > 0.5), prev = pad.prev; pad.prev = b;
  const pressed = (i) => b[i] && !prev[i];
  const any = b.some(Boolean) || gp.axes.some((a) => Math.abs(a) > 0.4);
  if (any && device !== "pad") setDevice("pad");
  if (any) sound.start();
  const lx = gp.axes[0] || 0, ly = gp.axes[1] || 0, rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
  const menuMode = mode !== "match" || !$("#shop").hidden || !$("#board").hidden;
  if (menuMode) {
    // menus: d-pad or left stick, with the same repeat as the keys
    let dir = null; if (b[12] || ly < -0.6) dir = "u"; else if (b[13] || ly > 0.6) dir = "d"; else if (b[14] || lx < -0.6) dir = "l"; else if (b[15] || lx > 0.6) dir = "r";
    const vec = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
    if (dir !== pad.lnav) { pad.lnav = dir; if (dir) navStart("pad" + dir, vec[dir]); else if (nav.key && nav.key.startsWith("pad")) nav.key = null; }
    if (pressed(0)) { const f = document.activeElement; if (f && f !== document.body) f.click(); else if (mode === "title") $("#playBtn").click(); }
    if (pressed(1)) back();
    if (pressed(9) && mode === "pause") pause(false);
    if (pressed(12) && mode === "match") {}
    if (mode === "match" && (pressed(8) || (pressed(1)))) closePanel();
    return;
  }
  if (mode !== "match") return;
  const h = game.playerHero;
  // move with the left stick
  const m = Math.hypot(lx, ly);
  if (m > 0.25) { pad.stickSent -= dt; if (pad.stickSent <= 0 && h.alive) { pad.stickSent = 0.1; game.order(h, { type: "dir", dx: lx / m, dy: ly / m }); pad.moving = true; } }
  else if (pad.moving) { pad.moving = false; if (h.order && h.order.dir) game.order(h, { type: "stop" }); }
  // aim with the right stick
  const rm = Math.hypot(rx, ry);
  const castPad = (slot) => {
    if (b[6]) { learn(slot); return; }
    const ab = h.def.abilities[slot];
    if (rm > 0.35 && ab.kind !== "nova" && ab.kind !== "buff") { const r = ab.range || 500, k = ab.kind === "line" ? 1 : Math.min(1, rm); cast(slot, h.x + rx / rm * r * k, h.y + ry / rm * r * k); }
    else cast(slot);
  };
  aim = rm > 0.35 ? { slot: aim?.slot ?? 0, pad: true, pt: [h.x + rx / rm * 500, h.y + ry / rm * 500] } : (aim && aim.pad ? null : aim);
  if (pressed(0)) attackNearest();
  if (pressed(2)) castPad(0); if (pressed(3)) castPad(1); if (pressed(1)) castPad(2); if (pressed(5)) castPad(3);
  if (pressed(4)) { if (game.order(h, { type: "recall" })) sound.play("recall"); }
  if (pressed(7)) { const f = h.items.indexOf("flask"); if (f >= 0) useItem(f); }
  if (pressed(12)) togglePanel("shop");
  if (pressed(13)) { camLock = true; paintLock(); }
  if (pressed(8)) togglePanel("board");
  if (pressed(9)) pause(true);
}
addEventListener("gamepadconnected", () => { setDevice("pad"); toast("Gamepad connected", 1200); });

// ------------------------------------------------------------------ pause and end
function pause(on) {
  if (on) { if (mode !== "match") return; paused = true; aim = null; show("pause"); paintLock(); sound.play("ui"); }
  else { paused = false; show("match"); resize(); sound.play("back"); }
}
function paintLock() { $("#lockBtn").textContent = camLock ? "Camera: locked to your hero" : "Camera: free"; }
$("#resumeBtn").addEventListener("click", () => pause(false));
$("#lockBtn").addEventListener("click", () => { camLock = !camLock; paintLock(); sound.play("select"); });
$("#controlsBtn").addEventListener("click", () => { $("#pauseControls").hidden = !$("#pauseControls").hidden; sound.play("select"); });
$("#quitBtn").addEventListener("click", () => { paused = false; toTitle(); });
for (const s of $$("[data-vol]")) { s.value = sound.vol[s.dataset.vol]; s.addEventListener("input", () => { sound.vol[s.dataset.vol] = +s.value; sound.apply(); }); }

function endMatch() {
  const g = game, win = g.over.winner === g.playerHero.team;
  $("#endTitle").textContent = win ? "Victory" : "Defeat";
  $("#endSub").textContent = `${win ? "The " + TEAMS[1 - g.playerHero.team].name + "'s Heartwood has fallen." : "Your Heartwood has fallen."} Match time ${fmt(g.t)} · ${DIFFICULTY[g.difficulty].name} bots`;
  $("#endBody").innerHTML = statsTable(g);
  show("end"); sound.playSong("end");
}
$("#againBtn").addEventListener("click", () => { sound.play("select"); startMatch(); });
$("#heroAgainBtn").addEventListener("click", () => { sound.play("select"); toSetup(); });
$("#titleBtn").addEventListener("click", () => { sound.play("back"); toTitle(); });

function toTitle() { startAttract(); show("title"); sound.playSong("title"); }
function toSetup() { if (game !== attract) startAttract(); show("setup"); paintSetup(true); }
$("#playBtn").addEventListener("click", () => { sound.start(); sound.playSong("title"); sound.play("select"); toSetup(); });
$("#howBtn").addEventListener("click", () => { sound.start(); sound.play("select"); howFrom = "title"; show("how"); });
$("#howBack").addEventListener("click", () => back());
$("#backBtn").addEventListener("click", () => back());
$("#startBtn").addEventListener("click", () => { sound.start(); sound.play("select"); startMatch(); });
$("#title").addEventListener("pointerdown", (e) => { sound.start(); sound.playSong("title"); if (e.target === $("#title") || e.target.classList.contains("hint") || e.target.classList.contains("logo")) $("#playBtn").click(); });

// ------------------------------------------------------------------ events become sound, feed and toasts
const CAST_SOUND = { ember: "fire", ash: "fire", wildfire: "fire", flicker: "blink", thorn: "nature", root: "nature", overgrowth: "nature", mend: "heal", spore: "nature", lantern: "nature", bloom: "heal", arrow: "wind", feather: "wind", hawk: "wind", gale: "wind", rush: "stone", grind: "stone", chaff: "stone", landslide: "stone", bark: "stone", dart: "dusk", veil: "dusk", pounce: "dusk", mark: "dusk" };
let firstBlood = false;
function feedLine(html, team) {
  const d = document.createElement("div"); d.className = team === 0 ? "e" : team === 1 ? "t" : ""; d.innerHTML = html;
  const f = $("#feed"); f.appendChild(d); while (f.children.length > 5) f.firstChild.remove();
  setTimeout(() => d.remove(), 8000);
}
function heroName(id) { const u = game.byId.get(id); return u && u.kind === "hero" ? `<span class="${u.team ? "tT" : "tE"}">${u.def.name}</span>` : ""; }
function handleEvents(events) {
  const g = game, live = mode === "match" || mode === "pause" || mode === "end";
  if (renderer) renderer.consume(events);
  if (!live) { events.length = 0; return; }
  const me = g.playerHero, cx = renderer.cam.x, cy = renderer.cam.y;
  const vol = (e) => { if (e.id === me.id || e.src === me.id) return 1; if (e.x === undefined) return 0.6; return Math.max(0, 1 - Math.hypot(e.x - cx, e.y - cy) / 1500); };
  for (const e of events) {
    switch (e.t) {
      case "attack": { const u = g.byId.get(e.id); if (!u) break; if (e.kind === "tower") sound.play("tower", { vol: vol(e) }); else if (e.melee) sound.play("swing", { vol: vol(e) * (e.kind === "hero" ? 1 : 0.4), key: e.kind }); else sound.play("shot", { vol: vol(e) * (e.kind === "hero" ? 1 : 0.35), key: e.kind }); break; }
      case "hit": if (e.attack) sound.play("hit", { vol: vol(e) * (e.id === me.id || e.src === me.id ? 1 : 0.35) }); else if (e.type === "magic" && e.amt > 20) sound.play("magic", { vol: vol(e) * 0.5 }); if (e.id === me.id || e.src === me.id) { const u = g.byId.get(e.id), s = g.byId.get(e.src); if (u && s && u.kind === "hero" && s.kind === "hero") sound.setHeat(1); } break;
      case "cast": sound.play(CAST_SOUND[e.fx] || "magic", { vol: vol(e), key: e.fx }); if (Math.hypot(e.x - cx, e.y - cy) < 1200) sound.setHeat(0.7); break;
      case "burst": sound.play("burst", { vol: vol(e) }); break;
      case "blink": sound.play("blink", { vol: vol({ ...e, x: e.x, y: e.y }) }); break;
      case "death": if (e.kind === "creep" || e.kind === "neutral") sound.play("creepDeath", { vol: vol(e) * 0.6 }); else if (e.kind === "hero") sound.play("death", { vol: Math.max(0.4, vol(e)) }); break;
      case "gold": if (e.id === me.id && (e.reason === "lh" || e.reason === "kill" || e.reason === "assist")) sound.play("gold"); break;
      case "level": if (e.id === me.id) { sound.play("level"); if (R_LEVELS.includes(e.level)) toast(`Level ${e.level}: ${me.def.abilities[3].name} can grow`, 1800); } break;
      case "heal": sound.play("heal", { vol: vol(e) * 0.7 }); break;
      case "nomana": if (e.id === me.id) toast("Not enough mana", 900); break;
      case "kill": {
        const killer = g.byId.get(e.killer), victim = g.byId.get(e.victim);
        feedLine(killer ? `${heroName(e.killer)} felled ${heroName(e.victim)}` : `${heroName(e.victim)} fell`, e.team);
        if (!firstBlood) { firstBlood = true; toast("First fall!", 1600); }
        if (victim === me) { toast("You have fallen", 1800); sound.play("defeat", { vol: 0.5 }); }
        else if (killer === me) { sound.play("kill"); if (killer.streak >= 3) toast(`${killer.streak} in a row!`, 1500); }
        else if (killer && killer.team === me.team) sound.play("kill", { vol: 0.45 });
        break;
      }
      case "towerDown": { feedLine(`<span class="${e.team ? "tT" : "tE"}">${TEAMS[e.team].name}</span> felled a ${e.lane === "base" ? "Heartwood guard" : e.lane + (e.tier === 1 ? " outer" : " inner") + " tower"}`, e.team); sound.play("fall", { vol: 0.8 }); toast(e.team === me.team ? "Enemy tower down" : "We lost a tower", 1500); break; }
      case "stag": feedLine(`<span class="${e.team ? "tT" : "tE"}">${TEAMS[e.team].name}</span> slew the Old Stag`, e.team); toast(e.team === me.team ? "The Stag's Blessing is ours" : "The enemy took the Stag", 2000); sound.play("horn"); break;
      case "wave": if (e.n === 1) { toast("The first creeps march", 1500); sound.play("horn"); } break;
      case "recall": if (e.id === me.id) sound.play("recall"); break;
      case "respawn": if (e.id === me.id) { toast("Back on your feet", 1000); camLock = true; } break;
      case "over": overAt = performance.now() + 2600; sound.play(e.winner === me.team ? "victory" : "defeat"); toast(e.winner === me.team ? "Their Heartwood falls!" : "Our Heartwood falls…", 2600); break;
    }
  }
  events.length = 0;
}

// ------------------------------------------------------------------ the loop
let last = performance.now(), acc = 0, miniTick = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  pollPad(dt); navTick(dt);
  if (game && renderer && mode !== "loading") {
    const running = (mode === "match" && !paused) || mode === "title" || mode === "setup" || mode === "how" || mode === "end";
    if (running && !game.over) { acc += dt; let n = 0; while (acc >= TICK && n < 6) { game.step(); acc -= TICK; n++; } if (n === 6) acc = 0; }
    if (game === attract && game.over) startAttract();
    handleEvents(game.events);
    camera(dt);
    renderer.draw(Math.min(1, acc / TICK), mode === "pause" ? 0 : dt, { aim: aimInfo(), moveMark });
    if (game !== attract) {
      updateHud();
      if (++miniTick % 2 === 0) renderer.drawMini(miniEl, miniEl.width / renderer.dpr, renderer.dpr);
      if (overAt && now > overAt && mode === "match") { overAt = 0; endMatch(); }
      // hold the right button to keep walking toward the pointer
      if (mouse.right && mode === "match") { mouse.rightT += dt; if (mouse.rightT > 0.15) { mouse.rightT = 0; const [x, y] = pointerWorld(); const h = game.playerHero; if (!h.order || h.order.type !== "attack") game.order(h, { type: "move", x, y }); } }
      // the touch stick walks in its direction
      if (stick.on && mode === "match") { const m = Math.hypot(stick.dx, stick.dy); stick.sent -= dt; if (m > 0.25 && stick.sent <= 0) { stick.sent = 0.1; game.order(game.playerHero, { type: "dir", dx: stick.dx / m, dy: stick.dy / m }); } }
    }
  }
  requestAnimationFrame(frame);
}
function camera(dt) {
  const cam = renderer.cam;
  if (game === attract) {
    // the title follows a hero in the thick of it, and changes every 7 seconds
    const a = renderer.attract; a.t -= dt;
    let u = game.byId.get(a.id);
    if (a.t <= 0 || !u || !u.alive) { const alive = game.heroes.filter((h) => h.alive); u = alive[Math.floor(Math.random() * alive.length)]; a.id = u ? u.id : 0; a.t = 7; }
    if (u) { cam.x += (u.x - cam.x) * Math.min(1, dt * 1.2); cam.y += (u.y - cam.y) * Math.min(1, dt * 1.2); }
    return;
  }
  const h = game.playerHero;
  if (device === "touch" || device === "pad") camLock = true;
  if (camLock) { const tx = h.alive ? h.x : cam.x, ty = h.alive ? h.y : cam.y; cam.x += (tx - cam.x) * Math.min(1, dt * 8); cam.y += (ty - cam.y) * Math.min(1, dt * 8); return; }
  const sp = 1500 / renderer.zoomMul * dt;
  if (keys.has("ArrowLeft")) cam.x -= sp; if (keys.has("ArrowRight")) cam.x += sp; if (keys.has("ArrowUp")) cam.y -= sp; if (keys.has("ArrowDown")) cam.y += sp;
  if (keys.has(" ")) { cam.x = h.x; cam.y = h.y; }
  if (mouse.inside && device === "mouse" && mode === "match") {
    const e = 14;
    if (mouse.sx < e) cam.x -= sp; if (mouse.sx > innerWidth - e) cam.x += sp; if (mouse.sy < e) cam.y -= sp; if (mouse.sy > innerHeight - e) cam.y += sp;
  }
}

// ------------------------------------------------------------------ boot: warm up one piece at a time
async function boot() {
  setDevice(device); fillControls();
  const bar = $("#loadBar i"), text = $("#loadText");
  const stepTo = async (p, t) => { bar.style.width = p + "%"; text.textContent = t; await nextFrame(); await nextFrame(); };
  await stepTo(10, "Planting the groves…");
  try { await document.fonts.load("40px Bungee"); } catch (e) { /* no font */ }
  await stepTo(30, "Raising the standing stones…");
  const seed = (Math.random() * 1e9) | 0;
  attract = new Game({ seed, picks: defaultPicks(seed), difficulty: "normal", player: -1 }); game = attract;
  await stepTo(55, "Painting the lanes and the river…");
  renderer = new Renderer(canvas, game, { team: 0, low: LOW }); renderer.attract = { t: 0, id: 0 };
  resize();
  await stepTo(75, "Waking the creeps…");
  for (let i = 0; i < 30 * 150; i++) game.step(); game.events.length = 0;
  renderer.draw(0, 0, {});
  await stepTo(90, "Carving the heroes…");
  buildSetup();
  await stepTo(100, "Ready");
  show("title");
  if (coarse) $("#titleHint").textContent = "Tap to begin";
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (TEST && params.get("start")) { const [hero, team, diff] = params.get("start").split(","); Object.assign(choice, { hero: hero || "wren", team: +team || 0, diff: diff || "normal" }); startMatch(); }
}

// test hooks for the browser checks
if (TEST) {
  window.__rootfall = {
    get game() { return game; }, get renderer() { return renderer; }, get mode() { return mode; }, get device() { return device; }, get aim() { return aim; }, get sound() { return sound; },
    start(hero = "wren", team = 0, diff = "normal") { Object.assign(choice, { hero, team, diff }); startMatch(); },
    step(n) { for (let i = 0; i < n && !game.over; i++) game.step(); },
    setDevice, pause, toTitle, choice,
  };
}
boot();

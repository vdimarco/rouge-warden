// Checks that every game has a machine in the arcade: node qa/arcade/machines.mjs
// Serve public/ first (for example: cd public && python3 -m http.server 8765), or set ARCADE_URL to the address of the same tree.
// Needs Playwright (NODE_PATH=$(npm root -g)). The games are never loaded: the test stops each page change and reads where it was going.
// To use a Chromium other than Playwright's own (for example a preinstalled one), set CHROMIUM_PATH to its executable.
// To run only some of the browser parts, list them in PARTS, for example PARTS=focus,layout (the names are in PARTS below).
// Exit code 1 on failure.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath, pathToFileURL } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUB = path.join(ROOT, "public");
const BASE = (process.env.ARCADE_URL || "http://localhost:8765/").replace(/\/?$/, "/");
const GTA_URL = "/gta/";
const SHOTS = process.env.SHOTS || ""; // a folder for screenshots; none are taken without it
const PARTS = (process.env.PARTS || "gta,walk,layout,marquee,switcher,saves,firstbreath,credits,focus,backlinks").split(","); // run only some of the browser parts while you work on the page
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const fails = [];
setTimeout(() => { console.log("  FAIL the run did not finish in 30 minutes"); process.exit(1); }, 30 * 60 * 1000).unref();
const check = (ok, msg) => { console.log((ok ? "  ok   " : "  FAIL ") + msg); if (!ok) fails.push(msg); lastCheck = Date.now(); lastMsg = msg; doing = ""; return ok; };
// The watchdog: when no check ends for STALL_MS (3 minutes), the run stops with the step it was in and prints its summary. A step
// with no time limit of its own (a page script, a browser that does not close) cannot hang the run in silence. step() names that step.
const STALL_MS = Number(process.env.STALL_MS) || 3 * 60 * 1000;
let lastCheck = Date.now(), lastMsg = "", doing = "";
const step = (what) => { doing = what; lastCheck = Date.now(); };
setInterval(() => {
  if (Date.now() - lastCheck < STALL_MS) return;
  check(false, `no check ended for ${Math.round(STALL_MS / 1000)} s. Stuck${doing ? " at: " + doing + "," : ""} after the check "${lastMsg || "(none yet)"}"`);
  finish();
}, 5000).unref();

/* ---------------- what is a game ---------------- */
// Folders of public/ that are not games, each with the reason.
const NOT_GAMES = {
  arcade: "the art on the machines, the game switcher, and the creature viewer (a tool)",
  icons: "the site's icons",
  fonts: "self-hosted faces for the arcade home (Press Start 2P, Monoton, Bungee)",
  lib: "shared libraries",
  corridor: "the walk-through view of the whole arcade, the default view of the home (openspec/changes/arcade-corridor-default)",
  ".well-known": "files that app stores read",
  x: "the Pay on Proof page that funds a job from an X mention (pop/README.md), not a game",
};
// Games that have no machine of their own, each with the reason. "coveredBy" names the machine that stands in for it.
const ALLOW = {
  breakthrough: { reason: "the older build of BREAKTHROUGH; its machine opens /breakthrough2/ and this page stays only as a copy (openspec/changes/breakthrough-cabinet-current)", coveredBy: "/breakthrough2/" },
  tennis: { reason: "Lawn Tennis stays on disk, but its Cottage cabinet and switcher entry are now Table Tennis at /pingpong/", coveredBy: "/pingpong/" },
};
// The lab keeps its toys in sub-folders, and each toy with a page is a game. Sub-folders that are not:
const LAB_NOT_GAMES = {
  kit: "the code the toys share; it has no page",
};

const games = []; // { url, dir }: every game page found
const dirs = fs.readdirSync(PUB, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
for (const d of dirs) {
  if (NOT_GAMES[d]) continue;
  const page = fs.existsSync(path.join(PUB, d, "index.html"));
  if (!check(page, `public/${d}/ has an index.html (a folder with no page must be listed in NOT_GAMES with a reason)`)) continue;
  games.push({ url: `/${d}/`, dir: d });
}
for (const d of fs.readdirSync(path.join(PUB, "lab"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
  if (LAB_NOT_GAMES[d]) continue;
  const page = fs.existsSync(path.join(PUB, "lab", d, "index.html"));
  if (!check(page, `public/lab/${d}/ has an index.html (a folder with no page must be listed in LAB_NOT_GAMES with a reason)`)) continue;
  games.push({ url: `/lab/${d}/`, dir: `lab/${d}` });
}
check(games.length >= 10, `found ${games.length} game pages in public/`);

// an allow-list entry must still point at a real folder and a real machine, or it hides nothing and rots
for (const [d, a] of Object.entries(ALLOW)) check(fs.existsSync(path.join(PUB, d, "index.html")), `allow-list: public/${d}/ still exists (${a.reason})`);

/* ---------------- the files ---------------- */
const html = read("public/index.html");
const sw = read("public/arcade/switch.js");
const machineUrls = [...html.matchAll(/<article class="cab[^"]*"[^>]*data-url="([^"]+)"/g)].map((m) => m[1]);
const switchUrls = [...sw.slice(sw.indexOf("const GAMES")).split("];")[0].matchAll(/"?url"?:\s*"([^"]+)"/g)].map((m) => m[1]);
// Lab-only games (labOnly: true): the home All Games list leaves them out, under the Lab tile (AGENTS.md, New games)
const labOnlyUrls = [...sw.slice(sw.indexOf("const GAMES")).split("];")[0].matchAll(/\{[^}]*url:\s*"([^"]+)"[^}]*labOnly:\s*true[^}]*\}/g)].map((m) => m[1]);
const switchIds = [...sw.slice(sw.indexOf("const GAMES")).split("];")[0].matchAll(/"?id"?:\s*"([^"]+)"/g)].map((m) => m[1]);
const switchArt = [...sw.slice(sw.indexOf("const GAMES")).split("];")[0].matchAll(/"?art"?:\s*"([^"]+)"/g)].map((m) => m[1]);

for (const g of games) {
  const allowed = ALLOW[g.dir];
  if (allowed) {
    check(machineUrls.includes(allowed.coveredBy), `${g.url} has no machine, and ${allowed.coveredBy} stands in for it`);
    continue;
  }
  check(machineUrls.includes(g.url), `${g.url} has a machine in public/index.html (.cab[data-url="${g.url}"])`);
  check(switchUrls.includes(g.url), `${g.url} is listed in public/arcade/switch.js GAMES`);
}
// the other way round: a machine or a switcher entry must point at a page that is there
for (const u of new Set([...machineUrls, ...switchUrls])) {
  const f = path.join(PUB, u.replace(/^\//, ""), "index.html");
  check(fs.existsSync(f), `${u} (machine or switcher entry) opens a real page`);
}
check(new Set(machineUrls).size === machineUrls.length, "no two machines open the same address");
check(new Set(switchIds).size === switchIds.length, "switch.js GAMES has no repeated id");
for (const u of machineUrls) check(switchUrls.includes(u), `machine ${u} is in switch.js, so every game menu can jump to it`);
for (const u of switchUrls) check(machineUrls.includes(u), `switch.js entry ${u} has a machine`);

// a machine and its switcher entry must be the same game: the same id and the same name. A swapped address or a game that was
// renamed on one side only fails here, and the walk below could not see it (it trusts each machine's own address).
{
  const gamesText = sw.slice(sw.indexOf("const GAMES")).split("];")[0];
  const entries = [...gamesText.matchAll(/\{\s*"?id"?:\s*"([^"]+)",\s*"?name"?:\s*"([^"]+)"[^\n]*?"?url"?:\s*"([^"]+)"/g)].map((m) => ({ id: m[1], name: m[2], url: m[3] }));
  const norm = (t) => t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").trim().toLowerCase();
  let matched = 0;
  for (const m of html.matchAll(/<article class="cab[^"]*"[^>]*?data-game="([^"]+)"[^>]*?data-url="([^"]+)"[\s\S]*?<div class="marquee">[\s\S]*?<b>([^<]*)<\/b>/g)) {
    matched++;
    const [, game, url, title] = m, e = entries.find((x) => x.url === url);
    if (!e) continue; // the check above already reports a missing entry
    check(e.id === game, `machine ${url} (data-game "${game}") and its switcher entry (id "${e.id}") have the same id`);
    check(norm(e.name) === norm(title), `machine ${url} is called "${title}" and its switcher entry is called "${e.name}"`);
  }
  check(matched === machineUrls.length, `the id and name check saw ${matched} of ${machineUrls.length} machines (an article needs data-game, then data-url, then a marquee <b>)`);
}

// the art: every picture in a machine and in the switcher exists, and the pictures this change added stay small
const imgs = [...html.matchAll(/<article class="cab[\s\S]*?<\/article>/g)].flatMap((m) => [...m[0].matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((x) => x[1]));
for (const src of new Set([...imgs, ...switchArt])) {
  const f = path.join(PUB, src.replace(/^\//, ""));
  check(fs.existsSync(f) && fs.statSync(f).size > 0, `picture ${src} exists`);
}
for (const f of fs.readdirSync(path.join(PUB, "arcade")).filter((n) => /^(lab|worlds|neon|echo|tellme|plunge|creek|tilt|rules|olympus|moonwell|breakthrough|follow-suit|river-rush)\.webp$/.test(n))) {
  const b = fs.readFileSync(path.join(PUB, "arcade", f));
  check(b.length < 60 * 1024 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP", `arcade/${f} is a WebP under 60 KB (${(b.length / 1024).toFixed(1)} KB)`);
}
// Ahead of the Light's and Light Years Home's screens are cut from real screenshots of the game in play: WebPs 480 px wide and under 60 KB
for (const id of ["ahead-of-the-light", "light-years-home"]) {
  const f = path.join(PUB, "arcade/key", id + ".webp");
  const b = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(32);
  const vp8x = b.toString("latin1", 12, 16) === "VP8X", w = vp8x ? 1 + b.readUIntLE(24, 3) : b.toString("latin1", 12, 16) === "VP8 " ? b.readUInt16LE(26) & 0x3fff : 1 + (b.readUInt32LE(21) & 0x3fff);
  check(b.length < 60 * 1024 && b.toString("latin1", 8, 12) === "WEBP" && w === 480, `arcade/key/${id}.webp is a WebP 480 px wide under 60 KB (${w} px, ${(b.length / 1024).toFixed(1)} KB)`);
}
// the painted art from Higgsfield (higgsfield/arcade-key-art.json): one WebP for each entry, each under 100 KB
for (const { id } of JSON.parse(read("higgsfield/arcade-key-art.json")).art) {
  const f = path.join(PUB, "arcade", "key", id + ".webp");
  const b = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(0);
  check(b.length > 0 && b.length < 100 * 1024 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP", `arcade/key/${id}.webp is a WebP under 100 KB (${(b.length / 1024).toFixed(1)} KB)`);
}
/* ---------------- Lake Brawl, Eleven Wells and Warden's Ledger in the Corridor (openspec/changes/arcade-corridor-default) ---------------- */
{
  const walk = read("public/corridor/index.html");
  const pieces = [...walk.slice(walk.indexOf("const PIECES = ["), walk.indexOf("const COUNT = PIECES.length;")).matchAll(/\{ n: '(\d\d)', title: "([^"]+)"[^\n]*kind: "([^"]+)"[^\n]*url: "([^"]+)"/g)].map((m) => ({ n: m[1], title: m[2], kind: m[3], url: m[4] }));
  const dates = JSON.parse(read("public/arcade/game-dates.json")).games;
  // each cabinet stands in its group, right after the cabinet named here. The newest of a group is its last:
  // the next cabinet, if there is one, starts another group
  const ADDED = [
    { id: "lake-brawl", title: "Lake Brawl", kind: "Cottage", art: "lake_brawl", after: "Table Tennis", last: true },
    { id: "ember-tide", title: "Ember Tide", kind: "Action", art: "ember_tide", after: "Ember Drift" },
    { id: "neon-revenant", title: "NEON REVENANT", kind: "Action", art: "neon_revenant", after: "Ember Tide" },
    { id: "hairline", title: "Hairline", kind: "Action", art: "hairline", after: "NEON REVENANT", last: true },
    { id: "hollow-crown", title: "Hollow Crown", kind: "Strategy", art: "hollow_crown", after: "Silent Depth", last: true },
    { id: "eleven-wells", title: "Eleven Wells", kind: "THE LAB", art: "eleven_wells", after: "Orbital Gardener" },
    { id: "ledger", title: "Warden's Ledger", kind: "THE LAB", art: "ledger", after: "Eleven Wells" },
    // a Lab toy lives under /lab/, so it names its route and its folder
    { id: "riftwalk", title: "Riftwalk", kind: "THE LAB", art: "riftwalk", after: "Warden's Ledger", url: "/lab/riftwalk/", path: "public/lab/riftwalk" },
    { id: "splat-isle", title: "Splat Isle", kind: "THE LAB", art: "splat_isle", after: "Riftwalk", url: "/lab/splat-isle/", path: "public/lab/splat-isle" },
    { id: "gloam-downs", title: "Gloam Downs", kind: "THE LAB", art: "gloam_downs", after: "Splat Isle", url: "/lab/gloam-downs/", path: "public/lab/gloam-downs" },
    { id: "neon-stack", title: "Neon Stack", kind: "THE LAB", art: "neon_stack", after: "Gloam Downs" },
    { id: "stacko", title: "Stacko", kind: "THE LAB", art: "stacko", after: "Neon Stack" },
    { id: "misdeal", title: "Misdeal", kind: "THE LAB", art: "misdeal", after: "Stacko" },
    { id: "flipside-duel", title: "Flipside Duel", kind: "THE LAB", art: "flipside_duel", after: "Misdeal", last: true },
  ];
  for (const g of ADDED) {
    const url = g.url || `/${g.id}/`, at = pieces.findIndex((p) => p.url === url), p = pieces[at], prev = pieces[at - 1], next = pieces[at + 1];
    check(at > 0 && p.title === g.title && p.kind === g.kind && prev.kind === g.kind && prev.title === g.after && (!g.last || !next || next.kind !== g.kind),
      `the Corridor's ${g.title} cabinet opens ${url} and stands in ${g.kind} after ${g.after}${g.last ? ", the last of its group" : ""} (${at >= 0 ? "number " + p.n + ", after " + prev.title : "missing"})`);
    check(new RegExp(`\\{ id: "${g.id}", name: "${g.title}", [^\\n]*url: "${url}"`).test(sw), `${g.title}'s Corridor cabinet has the title and route of its switcher entry`);
    // the screen: an inline WebP, 448 by 370
    const b = Buffer.from((walk.match(new RegExp(`^ +${g.art}: 'data:image/webp;base64,([^']+)',$`, "m")) || ["", ""])[1], "base64");
    const lossy = b.length > 30 && b.toString("latin1", 8, 16) === "WEBPVP8 ";
    const w = lossy ? b.readUInt16LE(26) & 0x3fff : 0, h = lossy ? b.readUInt16LE(28) & 0x3fff : 0;
    check(w === 448 && h === 370 && b.length < 60 * 1024, `the Corridor carries ${g.title}'s screen art, a 448 by 370 WebP under 60 KB (${w} by ${h}, ${(b.length / 1024).toFixed(1)} KB)`);
    check(walk.includes(`img: ART.${g.art}, url: "${url}"`), `${g.title}'s cabinet shows that art`);
    const d = dates[g.id];
    check(!!d && d.path === (g.path || `public/${g.id}`) && Number.isFinite(Date.parse(d.added)) && Number.isFinite(Date.parse(d.updated)), `game-dates.json has ${g.title}'s added and updated dates, for the Newest and Updated orders`);
    check(walk.includes(`"${url}":["${d ? d.added : ""}","${d ? d.updated : ""}"]`), `the Corridor's baked dates include ${url}`);
  }
  const n = pieces.length;
  check(n >= 40 && pieces.every((p, i) => Number(p.n) === i + 1), `the Corridor's ${n} cabinets are numbered 01 to ${String(n).padStart(2, "0")} with no gap`);
  const WORDS = { 38: "thirty-eight", 39: "thirty-nine", 40: "forty", 41: "forty-one", 42: "forty-two", 43: "forty-three", 44: "forty-four", 45: "forty-five", 46: "forty-six", 47: "forty-seven", 48: "forty-eight", 49: "forty-nine", 50: "fifty", 51: "fifty-one", 52: "fifty-two", 53: "fifty-three", 54: "fifty-four" };
  const written = {
    "--n": walk.includes(`style="--n: ${n}"`),
    "the aria label": walk.includes(`An arcade hall of ${n} games.`),
    "the role line": walk.includes(`Free browser arcade · ${n} games · Montréal`),
    "the index": walk.includes(`Index <sup>${n}</sup>`),
    "the counter": walk.includes(`/ ${n}</span>`),
    "the count in words": !WORDS[n] || walk.split(`${WORDS[n]} games, free entry`).length === 3,
    // two light slots for each cabinet: the marquee glow at i and the screen light at n + i. No slot is left dark.
    "uPP and uPC": walk.includes(`uniform vec3 uPP[${n * 2}];`) && walk.includes(`uniform vec3 uPC[${n * 2}];`) && walk.includes(`for (int i = 0; i < ${n * 2}; i++) {`),
    "lightPP and lightPC": walk.includes(`this.lightPP = new Float32Array(${n * 2} * 3)`) && walk.includes(`this.lightPC = new Float32Array(${n * 2} * 3)`),
    "the screen light offset": walk.split(`(${n} + i) * 3`).length === 5 && !walk.includes(`(${2 * n} + i) * 3`),
    "no dark slots": !/light(PP|PC)\.fill\(0/.test(walk),
  };
  const off = Object.keys(written).filter((k) => !written[k]);
  check(off.length === 0, `the Corridor's written counts and its ${n * 2} light slots match its ${n} cabinets${off.length ? " (wrong: " + off.join(", ") + ")" : ""}`);
}

/* ---------------- Frostwing in the Corridor and in the All Games dates (openspec/changes/add-frostwing) ---------------- */
{
  const walk = read("public/corridor/index.html");
  const pieces = [...walk.slice(walk.indexOf("const PIECES = ["), walk.indexOf("const COUNT = PIECES.length;")).matchAll(/\{ n: '(\d\d)', title: "([^"]+)"[^\n]*url: "([^"]+)"/g)].map((m) => ({ n: m[1], title: m[2], url: m[3] }));
  const at = pieces.findIndex((p) => p.url === "/frostwing/");
  check(at >= 0 && pieces[at].title === "Frostwing" && pieces[at - 1].url === "/first-breath/", `the Corridor has a Frostwing cabinet that opens /frostwing/, right after First Breath (${at >= 0 ? "number " + pieces[at].n : "missing"})`);
  check(pieces.every((p, i) => Number(p.n) === i + 1), `the Corridor's ${pieces.length} cabinets are numbered 01 to ${String(pieces.length).padStart(2, "0")} with no gap`);
  const n = pieces.length;
  check(walk.includes(`style="--n: ${n}"`) && walk.includes(`Index <sup>${n}</sup>`) && walk.includes(`/ ${n}</span>`) && walk.includes(`An arcade hall of ${n} games.`) && walk.includes(`uniform vec3 uPP[${n * 2}];`) && walk.includes(`new Float32Array(${n * 2} * 3)`),
    `the Corridor's written counts and its ${n * 2} light slots match its ${n} cabinets`);
  check(/frostwing: 'data:image\/webp;base64,/.test(walk), "the Corridor carries Frostwing's screen art");
  const dates = JSON.parse(read("public/arcade/game-dates.json")).games.frostwing;
  check(!!dates && dates.path === "public/frostwing" && Number.isFinite(Date.parse(dates.added)) && Number.isFinite(Date.parse(dates.updated)), "game-dates.json has Frostwing's added and updated dates, so All Games can rank it under New and Updated");
}

/* ---------------- First Breath's machine (openspec/changes/archive/2026-10-19-add-first-breath, design.md 10) ---------------- */
{
  const articleOf = (id) => (html.match(new RegExp(`<article class="cab ${id}"[\\s\\S]*?</article>`)) || [""])[0];
  const fb = articleOf("first-breath"), aotl = articleOf("ahead-of-the-light");
  // a whole copy of the Ahead of the Light article: with the names blanked out, the two are the same text
  const blank = (a) => a.replace(/^<article[^>]*>/, "<article>").replace(/<b>[^<]*<\/b><small>[^<]*<\/small>/, "<b></b><small></small>")
    .replace(/<img src="[^"]*" alt="[^"]*"/, '<img src="" alt=""').replace(/<p class="hi">[^<]*<\/p>/, '<p class="hi"></p>').replace(/aria-label="Drop a token into [^"]*"/g, 'aria-label="Drop a token into"');
  check(fb !== "" && blank(fb) === blank(aotl), "First Breath's article is a whole copy of the Ahead of the Light article (marquee, bezel, screen, .osd, panel with START, door with two slots, kick)");
  const want = [
    ['<article class="cab first-breath" data-game="first-breath" data-url="/first-breath/" aria-label="First Breath: a baby\'s journey to birth">', "the article's class, id, route and label"],
    ["<b>FIRST BREATH</b><small>BE BORN</small>", "the marquee"],
    ['<img src="arcade/key/first-breath.svg" alt="A cut-paper egg in cream rings and a cloud of paper dots on wine red, with a cream arc round it and a small marigold sperm coming in" loading="lazy" decoding="async">', "the screen image, its alt text, lazy and async"],
    ['<p class="hi">RACE · GUARD · CRY</p>', "the attract line"],
  ];
  for (const [t, what] of want) check(fb.includes(t), `First Breath's machine has ${what}: ${t}`);
  check((fb.match(/<button class="slot" type="button" aria-label="Drop a token into First Breath">/g) || []).length === 2 && (fb.match(/class="slot"/g) || []).length === 2, 'both coin slots of First Breath are labelled "Drop a token into First Breath"');
  const order = [...html.matchAll(/<article class="cab[^"]*"[^>]*data-game="([^"]+)"/g)].map((m) => m[1]);
  check(order.indexOf("first-breath") === order.indexOf("light-years-home") + 1, "the First Breath article stands right after the Light Years Home article in #row");
  check(html.includes(".cab.ahead-of-the-light { --c1: #0b0b14; --c2: #f08a2c; --glow: rgba(240, 138, 44, 0.45); }\n.cab.first-breath { --c1: #5e1c34; --c2: #ffc53d; --glow: rgba(255, 197, 61, 0.45); }"), ".cab.first-breath sets the wine board and the marigold accent (--c1 #5e1c34, --c2 #ffc53d, --glow rgba(255, 197, 61, 0.45)) next to the Ahead of the Light rule");
  check(/\{ id: "action", label: "Action", games: \["olympus", "crimson", "tidebreak", "moonwell", "primordia", "river-rush", "ahead-of-the-light", "light-years-home", "first-breath", "frostwing", "ember-drift", "ember-tide", "neon-revenant", "hairline"\]/.test(html), 'the Action group lists "first-breath", "frostwing" (openspec/changes/add-frostwing), "ember-drift" (openspec/changes/archive/2026-11-11-add-ember-drift), "ember-tide" (openspec/changes/archive/2026-11-17-add-ember-tide), "neon-revenant" (openspec/changes/add-neon-revenant) and then "hairline" (openspec/changes/hairline) at the end of its fourteen games');
  check(html.includes('localStorage.getItem("ember-tide-save-v1")'), "the arcade page reads Ember Tide's campaign save ember-tide-save-v1 for the cabinet line");
  check(html.includes('localStorage.getItem("ember-best")'), "the arcade page reads Ember Drift's best endless score ember-best for the cabinet line");
  check(html.includes('localStorage.getItem("first-breath.save.v1")'), "the arcade page reads First Breath's save first-breath.save.v1 for the cabinet line");
  const entry = '{ id: "first-breath", name: "First Breath", sub: "A baby\'s journey to birth", url: "/first-breath/", art: "/arcade/key/first-breath.svg", color: "#ffc53d" },';
  const gamesText = sw.slice(sw.indexOf("const GAMES")).split("];")[0], lines = gamesText.split("\n").map((l) => l.trim());
  check(lines.indexOf(entry) > 0 && lines[lines.indexOf(entry) - 1].startsWith('{ id: "ahead-of-the-light",'), "switch.js GAMES has the First Breath entry right after Ahead of the Light, with the marigold #ffc53d");
  // the screen: hand-drawn cut paper, small and self-contained (no script, no outside reference, no filter, no text)
  const f = path.join(PUB, "arcade/key/first-breath.svg"), b = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(0), t = b.toString("utf8");
  const refs = [...t.matchAll(/\b(?:xlink:)?href\s*=\s*["']([^"']*)["']|url\(\s*["']?([^"')]*)/g)].map((m) => m[1] ?? m[2]).filter((u) => !u.startsWith("#"));
  const bad = [
    !(b.length > 0 && b.length < 10 * 1024) && `${(b.length / 1024).toFixed(1)} KB`,
    !/^<svg\b[^>]*\sviewBox="0 0 480 396"/.test(t.trim()) && "the viewBox is not 0 0 480 396",
    /<script|\son[a-z]+\s*=|javascript:/i.test(t) && "a script",
    (refs.length > 0 || /https?:\/\/(?!www\.w3\.org\/(?:2000\/svg|1999\/xlink)")/.test(t) || /@import/.test(t)) && "an outside reference " + refs.join(" "),
    /<filter\b|\sfilter\s*=|filter\s*:/i.test(t) && "a filter",
    /<(?:text|image|foreignObject|iframe)\b/i.test(t) && "text or an embedded image",
    ...["#5e1c34", "#ffc49c", "#fff0dc", "#ffc53d", "#1a0610"].filter((c) => !t.toLowerCase().includes(c)).map((c) => "no " + c),
  ].filter(Boolean);
  check(bad.length === 0, `arcade/key/first-breath.svg is a self-contained SVG under 10 KB, viewBox 0 0 480 396, in the paper-cut palette, with no script, outside reference, filter or text (${(b.length / 1024).toFixed(2)} KB${bad.length ? "; " + bad.join("; ") : ""})`);
}
// the arcade page opens the same grid as ALL GAMES
check(/<button[^>]*class="all-games"[^>]*data-switch/.test(html) && html.includes('<script src="/arcade/switch.js"></script>'), "the arcade page has an ALL GAMES button that opens the game grid");
check(/<button[^>]*data-section="gta"[^>]*>GTA<\/button>/.test(html) && /id: "gta", label: "GTA", games: \["gta"\]/.test(html), "GTA has a collection button and its Montréal cabinet in the picker group");
check(/^\s*<script src="\/arcade\/quiet\.js"><\/script>/m.test(html.slice(html.indexOf("<head>"), html.indexOf("</head>"))) && html.indexOf("/arcade/quiet.js") < html.search(/<script(?![^>]*quiet)/), "quiet.js is the first script on the arcade page");

/* ---------------- the page ---------------- */
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch (e) { check(false, "Playwright is not found (set NODE_PATH=$(npm root -g))"); finish(); }
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

// a new page with the errors collected. The only thing allowed to fail to load is the Google font.
// init: a function run in the page before its own scripts (after the store is filled), for a page whose storage misbehaves
async function open(browser, { width, height, store = {}, mobile = width < 800, machines = true, init = null }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage();
  const errors = [], moves = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  page.on("response", (r) => { if (r.status() >= 400 && !/fonts\.g/.test(r.url())) errors.push(r.status() + " " + r.url()); });
  await page.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ body: "", contentType: "text/css" }));
  // This static routing suite has no Vercel API; use valid empty activity without hiding unexpected responses.
  await page.route(new URL("/api/arcade-leaderboard", BASE).href, (r) => r.fulfill({ json: { source: "posthog", days: 30, updatedAt: "2026-10-10T00:00:00Z", games: {} } }));
  // a page change to a game is stopped and noted; the arcade stays where it is
  await page.route((u) => u.origin === new URL(BASE).origin && u.pathname !== new URL(BASE).pathname && /\/$/.test(u.pathname), (r) => {
    if (r.request().isNavigationRequest()) { const u = new URL(r.request().url()); moves.push(u.pathname + u.hash); r.abort("aborted"); } else r.continue();
  });
  await page.addInitScript((store) => { try { localStorage.clear(); for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v); } catch (e) { /* storage off */ } }, { "arcade.tokens": "99", "arcade.sound": "false", ...store });
  if (init) await page.addInitScript(init);
  // ?machines is Old arcade: the machines, without All Games over them. The list is ?view=classic; a bare / opens the corridor.
  await page.goto(machines ? BASE + "?machines" : BASE + "?view=classic");
  await page.waitForSelector(machines ? ".cab.on" : ".scoreboard .board-launch");
  await page.waitForTimeout(600);
  return { ctx, page, errors, moves };
}
// the row slides for about half a second after a pick: wait until every move on the page has ended and two frames have been drawn
// (a slow computer draws few frames, so a position read in between would be old)
async function settle(page) {
  await within(page.evaluate(async () => {
    await Promise.all(document.getAnimations().filter((a) => isFinite(a.effect.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {})));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }), 15000, "the page did not settle: an animation did not end, or no frame was drawn").catch(async (e) => {
    // name what is still moving, so the message says where to look
    const left = await within(page.evaluate(() => document.getAnimations().filter((a) => a.playState !== "finished" && isFinite(a.effect.getComputedTiming().endTime))
      .map((a) => `${a.animationName || a.transitionProperty || "script"} on ${a.effect.target?.id ? "#" + a.effect.target.id : a.effect.target?.className || a.effect.target?.tagName} (${a.playState})`).join(", ") || "none"), 5000, "").catch(() => "the page does not answer");
    throw new Error(`${e.message}; unfinished animations: ${left}`);
  });
}
// a step that can wait forever (a mouse move, a page script) fails with this message instead. Mouse moves and page scripts have no
// Playwright time limit of their own.
function within(step, ms, what) {
  let timer;
  return Promise.race([step, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} (stuck for ${ms / 1000} s)`)), ms); })]).finally(() => clearTimeout(timer));
}
// the row shows the hall (one cabinet per group) or one group's machines; a selection is counted among the cabinets on show
const SHOWN = ".cab:not([hidden])";
const sel = (page) => page.evaluate((q) => [...document.querySelectorAll(q)].findIndex((c) => c.classList.contains("on")), SHOWN);
// open a group the way its address does
async function enter(page, id) { await page.evaluate((id) => { location.hash = id; }, id); await page.waitForFunction((id) => location.hash === "#" + id && !document.querySelector("#backBtn").hidden, id); await settle(page); }

if (chromium) {
  let browser = await chromium.launch({ args: ARGS, executablePath: process.env.CHROMIUM_PATH || undefined });
  // a fresh browser for each part: a headless browser with a software GPU slows down over a long run and can stop answering mouse moves
  const relaunch = async () => { step("closing the browser"); await within(browser.close(), 15000, "").catch(() => {}); step("starting a browser"); browser = await chromium.launch({ args: ARGS, executablePath: process.env.CHROMIUM_PATH || undefined }); };
  // a stuck step outside the layout part (see within) ends the browser checks with its message, and the summary still prints
  try {

  /* ----- the Montréal cabinet: collection, artwork, pointer and keyboard launch ----- */
  for (const vp of PARTS.includes("gta") ? [{ width: 390, height: 844 }, { width: 1280, height: 720 }] : []) {
    const tag = `${vp.width}x${vp.height}`;
    const { ctx, page, errors, moves } = await open(browser, { ...vp, machines: false });
    check(page.url() === BASE + "?view=classic" && await page.title() === "Cottage Arcade" && await page.locator(".sign h1").innerText() === "COTTAGE ARCADE", `${tag}: the arcade identity and heading render before choosing GTA`);
    const defaultTile = page.locator(`.scoreboard .board-launch[href="${GTA_URL}"]`);
    check(await page.locator(".scoreboard").isVisible() && await defaultTile.locator("b").textContent() === "GTA Montréal", `${tag}: the default scoreboard contains the GTA Montréal launch link`);
    await defaultTile.click();
    const until = Date.now() + 6000;
    while (!moves.length && Date.now() < until) await page.waitForTimeout(50);
    check(moves.length === 1 && moves[0] === GTA_URL, `${tag}: clicking GTA in the default scoreboard launches its same-origin title page`);
    await page.locator(".scoreboard .machines-link").click();
    check(!await page.locator(".scoreboard").isVisible(), `${tag}: Old arcade exposes the cabinets`);
    await page.locator('[data-section="gta"]').click();
    await settle(page);
    const cabinet = await page.locator('.cab.gta').evaluate((c) => {
      const r = c.getBoundingClientRect(), img = c.querySelector("img");
      return { selected: c.classList.contains("on"), loaded: img.complete && img.naturalWidth > 0, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, group: document.querySelector("#machinePicker option:checked").parentElement.label };
    });
    check(cabinet.selected && cabinet.loaded && cabinet.inside && cabinet.group === "GTA", `${tag}: GTA selects the Montréal cabinet, its icon loads, and it fits the viewport in the GTA picker group`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `gta-${tag}-cabinet.png`) });
    for (const method of ["cabinet click", "5 + Enter", "All Games + Enter"]) {
      moves.length = 0;
      await page.evaluate(() => document.activeElement?.blur());
      if (method === "cabinet click") await page.locator('.cab.gta .marquee').click();
      else if (method === "5 + Enter") {
        await page.keyboard.press("5");
        await page.waitForFunction(() => document.querySelector('.cab.gta .credit').textContent === "CREDIT 1");
        await page.keyboard.press("Enter");
      } else {
        await page.locator("[data-switch]").click();
        const tile = page.locator(`.gsw .board-launch[href="${GTA_URL}"]`);
        await tile.focus();
        check(await tile.locator("b").textContent() === "GTA Montréal", `${tag}: All Games names the same Montréal game`);
        await page.keyboard.press("Enter");
      }
      const until = Date.now() + 6000;
      while (!moves.length && Date.now() < until) await page.waitForTimeout(50);
      check(moves.length === 1 && moves[0] === GTA_URL, `${tag}: ${method} launches the same-origin GTA Montréal title page`);
      await page.evaluate(() => { document.querySelectorAll(".boot").forEach((b) => b.remove()); GameSwitch.close(); });
    }
    check(errors.length === 0, `${tag}: Montréal cabinet causes no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- walk to every machine, put a token in, start it, and see where it goes ----- */
  // four ways to play, so each machine is tried in more than one way across the two sizes
  const METHODS = ["drag a token, press START", "key 5, key 1", "key 5, Enter", "tap a slot, press START"];
  for (const vp of PARTS.includes("walk") ? [{ width: 390, height: 844 }, { width: 1280, height: 720 }] : []) {
    const tag = `${vp.width}x${vp.height}`;
    const { ctx, page, errors, moves } = await open(browser, vp);
    const names = await page.$$eval(".cab[data-game]", (cs) => cs.map((c) => ({ game: c.dataset.game, url: c.dataset.url, name: c.querySelector(".marquee b").textContent })));
    check(names.length === machineUrls.length, `${tag}: the page has ${names.length} machines (the file has ${machineUrls.length})`);
    const opts = await page.$$eval("#machinePicker option", (os) => os.map((o) => o.value).filter((v) => v !== "hall").sort());
    check(opts.length === names.length && opts.join() === names.map((m) => m.game).sort().join(), `${tag}: the machine picker lists every machine once`);
    const groups = await page.$$eval(".cab[data-opens]", (cs) => cs.map((c) => c.dataset.opens));
    check(await sel(page) === 0 && groups.length > 1, `${tag}: the arcade opens on the hall of ${groups.length} groups, the first selected`);
    // walk the hall with the arrows; in each group, step through its machines with the next arrow, then go back
    const reached = [];
    let i = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      if (!check(await sel(page) === gi, `${tag}: the arrows in the hall reach the ${groups[gi]} group`)) break;
      await page.keyboard.press("1");
      await settle(page);
      const members = await page.$$eval(".cab[data-game]:not([hidden])", (cs) => cs.map((c) => c.dataset.game));
      check(members.length > 0 && !(await page.$(".cab[data-opens]:not([hidden])")), `${tag}: playing the ${groups[gi]} cabinet opens its ${members.length} machines`);
      for (let k = 0; k < members.length; k++, i++) {
        const m = names.find((x) => x.game === members[k]);
        const at = await sel(page);
        if (at !== k) { check(false, `${tag}: arrow ${k} in ${groups[gi]} selects ${m.game} (selected ${at})`); break; }
        const method = (i + (vp.width === 390 ? 0 : 1)) % METHODS.length;
        const tokens0 = Number(await page.textContent("#count"));
        const credit = () => page.evaluate((g) => { const c = document.querySelector('.cab[data-game="' + g + '"]'); return c.querySelector(".credit").textContent + "|" + c.querySelector(".press").textContent; }, m.game);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        if (method === 0) {
          const a = await page.locator(".stack .token").last().boundingBox();
          const b = await page.locator(".cab.on .slot i").first().boundingBox();
          await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
          await page.mouse.down();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
          await page.mouse.up();
        } else if (method === 3) await page.locator(".cab.on .slot").first().click();
        else await page.keyboard.press("5");
        try { await page.waitForFunction((g) => /CREDIT 1/.test(document.querySelector('.cab[data-game="' + g + '"] .credit').textContent), m.game, { timeout: 4000 }); } catch (e) { /* reported below */ }
        const c1 = await credit();
        const tokens1 = Number(await page.textContent("#count"));
        const lit = await page.evaluate((g) => document.querySelector('.cab[data-game="' + g + '"]').classList.contains("credit"), m.game);
        const ok1 = c1 === "CREDIT 1|PRESS START" && tokens1 === tokens0 - 1 && lit;
        if (SHOTS && k === members.length - 1) await page.screenshot({ path: path.join(SHOTS, `machines-${tag}-${m.game}-credit.png`) });
        moves.length = 0;
        if (method === 1) await page.keyboard.press("1");
        else if (method === 2) await page.keyboard.press("Enter");
        else await page.locator(".cab.on .start").click();
        try { await page.waitForFunction(() => document.querySelector(".boot"), null, { timeout: 2000 }); } catch (e) { /* the power-on may be too quick to catch */ }
        const t0 = Date.now();
        while (!moves.length && Date.now() - t0 < 6000) await page.waitForTimeout(50);
        const credit0 = await credit();
        check(ok1 && moves.length === 1 && moves[0].replace(/#.*$/, "") === m.url && credit0 === "CREDIT 0|INSERT COIN",
          `${tag}: ${m.name} (${METHODS[method]}): the token goes in (${c1}, tokens ${tokens0} to ${tokens1}), START goes to ${m.url} (went to ${moves.join(",") || "nowhere"})`);
        reached.push(m.url);
        await page.evaluate(() => document.querySelectorAll(".boot").forEach((b) => b.remove()));
        await page.locator("#nextBtn").click();
        await page.waitForTimeout(60);
        await settle(page);
      }
      check(await sel(page) === 0, `${tag}: in ${groups[gi]} the next arrow after the last machine comes back to the first`);
      await page.keyboard.press("Escape");
      await settle(page);
      check(await sel(page) === gi && !!(await page.$(`.cab.on[data-opens="${groups[gi]}"]`)), `${tag}: Escape goes back to the hall with ${groups[gi]} selected`);
      await page.locator("#nextBtn").click();
      await page.waitForTimeout(60);
      await settle(page);
    }
    // every game with a machine was reached by the arrows
    for (const g of games) if (!ALLOW[g.dir]) check(reached.includes(g.url), `${tag}: the arrows reach the machine for ${g.url}`);
    check(errors.length === 0, `${tag}: no page errors${errors.length ? ":\n    " + errors.join("\n    ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- the last machine by keyboard and by swipe, and the layout at the sizes people use ----- */
  const SIZES = [[360, 740], [390, 844], [430, 932], [375, 667], [768, 1024], [1280, 720], [1920, 1080]];
  for (const [width, height] of PARTS.includes("layout") ? SIZES : []) {
    // Each swipe-heavy size gets a fresh software GPU, as do the larger test parts.
    await relaunch();
    const { ctx, page, errors } = await open(browser, { width, height });
    // a step that is stuck fails this size with a message, and the next size still runs
    let tag = `${width}x${height}`;
    try {
    // the hall first, then the group with the most machines
    const biggest = await page.$$eval(".cab[data-opens]", (cs) => cs.map((c) => [c.dataset.opens, Number(c.querySelector(".marquee small").textContent.match(/\d+/)[0])]).sort((a, b) => b[1] - a[1])[0][0]);
    for (const where of ["hall", biggest]) {
    if (where !== "hall") await enter(page, where);
    tag = `${width}x${height} ${where}`;
    const n = await page.$$eval(SHOWN, (cs) => cs.length);
    // the hall and each group open on their first cabinet
    check(await sel(page) === 0, `${tag}: opens on the first cabinet`);
    await page.keyboard.press("ArrowLeft"); await settle(page);
    check(await sel(page) === n - 1, `${tag}: the left key from the first machine wraps to the last (${n - 1})`);
    const box = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const cab = document.querySelector(".cab.on");
      return { cab: r(cab), stage: r(document.querySelector("#stage")), tray: r(document.querySelector(".tray")), sign: r(document.querySelector(".sign")), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
    });
    const inside = box.cab.l >= -1 && box.cab.r <= box.vw + 1;
    check(inside, `${tag}: the last machine sits inside the window (${Math.round(box.cab.l)} to ${Math.round(box.cab.r)} of ${box.vw})`);
    check(box.cab.b <= box.tray.t + 2 && box.cab.t >= box.sign.b - 2, `${tag}: the last machine is not under the sign or the token tray (machine ${Math.round(box.cab.t)} to ${Math.round(box.cab.b)}, sign ends ${Math.round(box.sign.b)}, tray starts ${Math.round(box.tray.t)})`);
    check(box.sw <= box.vw && box.sh <= box.vh, `${tag}: the page does not scroll (${box.sw}x${box.sh} in ${box.vw}x${box.vh})`);
    // the machines next to it do not overlap it
    const over = await page.evaluate(() => {
      const on = document.querySelector(".cab.on").getBoundingClientRect();
      return [...document.querySelectorAll(".cab:not(.on):not([hidden])")].filter((c) => { const b = c.getBoundingClientRect(); return b.right > on.left + 2 && b.left < on.right - 2; }).length;
    });
    check(over === 0, `${tag}: no machine overlaps the chosen one`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `machines-${tag}-last.png`) });
    // by swipe (a finger on a phone, the mouse on a computer) from the first machine to the last.
    // The hall's few cabinets fit side by side on a big screen, and there the mouse picks by pointing, not by swiping.
    if (await page.evaluate(() => document.querySelector("#stage").classList.contains("slide"))) {
      await page.keyboard.press("ArrowRight"); await settle(page);
      check(await sel(page) === 0, `${tag}: the right key goes back to the first machine`);
      const y = Math.round(box.stage.t + (box.stage.b - box.stage.t) * 0.25);
      // A swipe may start on a machine's screen picture. The browser's own drag of that picture would cancel the swipe, and it
      // left Playwright's mouse move waiting forever: count each drag the page lets start.
      step(`${tag}: counting picture drags in the page`);
      await within(page.evaluate(() => { window.__drags = 0; document.addEventListener("dragstart", (e) => { if (!e.defaultPrevented) window.__drags++; }); }), 15000, `${tag}: the page did not answer`);
      for (let k = 0; k < n + 1; k++) {
        step(`${tag}: swipe ${k + 1} of ${n + 1}`);
        await within((async () => {
          await page.mouse.move(width * 0.85, y);
          await page.mouse.down();
          await page.mouse.move(width * 0.15, y, { steps: 6 });
          await page.mouse.up();
        })(), 15000, `swipe ${k + 1} of ${n + 1} did not end`);
        await page.waitForTimeout(60);
      }
      check(await sel(page) === n - 1, `${tag}: ${n + 1} swipes left end on the last machine, and do not go past it (${await sel(page)})`);
      const drags = await page.evaluate(() => window.__drags);
      check(drags === 0, `${tag}: a swipe does not drag a machine's picture (${drags} drags started)`);
    }
    // the machine list under the machines (inside a group), and the scroll wheel
    if (where !== "hall") {
      const ids = await page.$$eval(".cab[data-game]:not([hidden])", (cs) => cs.map((c) => c.dataset.game));
      await page.selectOption("#machinePicker", ids[0]); await settle(page);
      const first = await sel(page);
      await page.selectOption("#machinePicker", ids[n - 1]); await settle(page);
      check(first === 0 && await sel(page) === n - 1, `${tag}: the machine list goes to the first machine and to the last`);
      // the way back, the machine list and the count under the machines stay whole inside the window
      const out = await page.evaluate(() => ["#backBtn", "#machinePicker", "#machineCount"].map((q) => [q, document.querySelector(q).getBoundingClientRect()]).filter(([, b]) => b.left < -1 || b.right > innerWidth + 1).map(([q, b]) => `${q} ${Math.round(b.left)} to ${Math.round(b.right)}`));
      check(out.length === 0, `${tag}: the back button, the machine list and the count are inside the window${out.length ? " (" + out.join(", ") + " of " + width + ")" : ""}`);
    }
    await page.keyboard.press("ArrowRight"); await settle(page);
    await within(page.mouse.move(width / 2, box.stage.t + 40), 15000, "the mouse move over the row did not end"); await settle(page);
    // pointing at a machine may choose it (where the row does not slide): count the flick from there
    const before = await sel(page);
    await within(page.mouse.wheel(0, 120), 15000, "the scroll wheel flick did not end"); await page.waitForTimeout(400); await settle(page);
    check(await sel(page) === (before + 1) % n, `${tag}: one flick of the scroll wheel moves one machine`);
    }
    check(errors.length === 0, `${width}x${height}: no page errors${errors.length ? ":\n    " + errors.join("\n    ") : ""}`);
    } catch (e) { check(false, `${tag}: ${e.message}`); }
    await within(ctx.close(), 15000, "the page did not close").catch(() => {});
  }

  await relaunch();
  /* ----- the two newest machines: the title and the sub line fit on the marquee, on a computer and on phones ----- */
  // The marquee is a box 13 % of the machine's height that hides what spills out, and its type stops shrinking at 12 px. At
  // 320 x 700 (or 375 x 667) the machine is about 122 x 265 and the box 112 x 34: room for the title on two lines and a sub
  // line of 8 characters. Wider, the title takes one line. In a shorter window (360 x 640 or 800 x 600: a machine about
  // 235 px tall, a box 99 x 30) the sub line is hidden and the title shows whole on two lines. Each size: the most title
  // lines, and whether the sub line shows.
  const MARQUEE = [[1280, 720, 1, true], [1280, 800, 1, true], [390, 844, 1, true], [360, 740, 2, true], [375, 667, 2, true], [320, 700, 2, true],
    [360, 640, 2, false], [800, 600, 2, false]];
  for (const [width, height, most, sub] of PARTS.includes("marquee") ? MARQUEE : []) {
    const tag = `${width}x${height}`;
    const { ctx, page, errors } = await open(browser, { width, height });
    await page.evaluate(() => document.fonts.ready);
    for (const id of ["light-years-home", "ahead-of-the-light", "first-breath", "frostwing", "ember-drift", "ember-tide", "neon-revenant", "hairline"]) {
      await page.selectOption("#machinePicker", id);
      await page.waitForFunction((id) => document.querySelector(".cab.on")?.dataset.game === id, id);
      await settle(page);
      const f = await page.evaluate((id) => {
        const m = document.querySelector(`.cab[data-game="${id}"] .marquee`), box = m.getBoundingClientRect(), block = m.firstElementChild.getBoundingClientRect();
        const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; };
        const t = lines(m.querySelector("b")), s = lines(m.querySelector("small"));
        const rows = (rs) => new Set(rs.map((r) => Math.round(r.top))).size;
        // a line wider than the box is cut at its sides; lines that stack taller than the box are cut at its top and bottom
        const sides = Math.max(0, ...[...t, ...s].map((r) => Math.max(box.left - r.left, r.right - box.right)));
        const ends = Math.max(0, box.top - block.top, block.bottom - box.bottom);
        // the machine itself: inside the window, below the sign and above the token tray
        const r = (q) => document.querySelector(q).getBoundingClientRect(), cab = r(".cab.on"), sign = r(".sign"), tray = r(".tray");
        const whole = cab.left >= -1 && cab.right <= innerWidth + 1 && cab.top >= sign.bottom - 2 && cab.bottom <= tray.top + 2;
        return { title: m.querySelector("b").textContent, sub: m.querySelector("small").textContent, titleRows: rows(t), subRows: rows(s), sides, ends, w: Math.round(box.width), h: Math.round(box.height),
          whole, at: `${Math.round(cab.left)} to ${Math.round(cab.right)} of ${innerWidth}, ${Math.round(cab.top)} to ${Math.round(cab.bottom)} between ${Math.round(sign.bottom)} and ${Math.round(tray.top)}` };
      }, id);
      check(f.whole, `${tag}: ${id}'s machine shows whole, not under the sign or the token tray (${f.at})`);
      const want = `${most === 1 ? "1 line" : "1 or 2 lines"}, ${sub ? "the sub line on 1" : "no sub line"}`;
      check(f.sides <= 0.5 && f.ends <= 0.5 && f.titleRows >= 1 && f.titleRows <= most && f.subRows === (sub ? 1 : 0), `${tag}: ${id}'s marquee (${f.w}x${f.h}) shows ${f.title} on ${f.titleRows} line${f.titleRows > 1 ? "s" : ""} and ${f.sub} on ${f.subRows} (want ${want}), and spills ${f.sides.toFixed(1)} px past its sides and ${f.ends.toFixed(1)} px past its top and bottom (want 0)`);
      if (SHOTS) await page.locator(`.cab[data-game="${id}"] .marquee`).screenshot({ path: path.join(SHOTS, `marquee-${tag}-${id}.png`) });
    }
    check(errors.length === 0, `${tag}: the marquees cause no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- the game switcher: all games, the right one marked, tiles you can tap, and the exits in reach ----- */
  for (const [width, height] of PARTS.includes("switcher") ? [[360, 740], [1280, 720]] : []) {
    const tag = `${width}x${height}`;
    const { ctx, page, errors } = await open(browser, { width, height });
    // the page answers to a game's address, so the switcher can work out where it is
    const here = { "/gta/": "GTA Montréal", "/lab/": "The Lab", "/lab/worlds/": "Small Worlds", "/lab/rules/": "House Rules", "/fall/": "Down the Drain", "/breakthrough2/": "Breakthrough", "/olympus/x": "Olympus", "/light-years-home/": "Light Years Home", "/ahead-of-the-light/": "Ahead of the Light" };
    for (const [p, name] of Object.entries(here)) {
      await page.evaluate(async (p) => { history.replaceState({}, "", p); GameSwitch.close(); await GameSwitch.open(); }, p);
      await page.waitForSelector(".gsw-game");
      const marked = await page.$$eval(".gsw-game.here b", (bs) => bs.map((b) => b.textContent));
      check(marked.length === 1 && marked[0] === name, `${tag}: on ${p} the switcher marks ${name} (marked: ${marked.join(", ") || "none"})`);
    }
    await page.evaluate(async () => { history.replaceState({}, "", "/"); GameSwitch.close(); await GameSwitch.open(); });
    await page.waitForTimeout(800);
    const info = await page.evaluate(() => {
      const box = document.querySelector(".gsw:not([hidden])"), tiles = [...box.querySelectorAll(".gsw-game")], links = tiles.map((t) => t.matches("a") ? t : t.querySelector("a.board-launch")), controls = box.querySelector(".gsw-row, .board-head").getBoundingClientRect();
      return { n: tiles.length, hrefs: links.map((a) => a.getAttribute("href")), small: links.filter((a) => { const r = a.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length, scrolls: box.scrollHeight > box.clientHeight, controlsIn: controls.top >= 0 && controls.bottom <= innerHeight + 1, vh: innerHeight };
    });
    // the home list shows every game but the Lab-only ones, which sit under the Lab tile
    const homeUrls = switchUrls.filter((u) => !labOnlyUrls.includes(u));
    check(info.n === homeUrls.length && homeUrls.every((u) => info.hrefs.includes(u) || u === "/wild/"), `${tag}: the switcher shows a tile for each of the ${homeUrls.length} games that are not Lab-only (${info.n})`);
    check(labOnlyUrls.length > 0 && !labOnlyUrls.some((u) => info.hrefs.includes(u)), `${tag}: the home switcher leaves out the ${labOnlyUrls.length} Lab-only games`);
    check(info.small === 0, `${tag}: every tile is at least 44 pixels each way`);
    check(info.controlsIn, `${tag}: switcher navigation controls stay in the window while the list is at the top`);
    check(info.scrolls || width > 800, `${tag}: a long list scrolls`);
    await page.evaluate(() => { const b = document.querySelector(".gsw"); b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(600);
    const end = await page.evaluate(() => { const box = document.querySelector(".gsw:not([hidden])"), last = [...box.querySelectorAll(".gsw-game")].pop().getBoundingClientRect(), controls = box.querySelector(".gsw-row, .board-head"), row = controls.getBoundingClientRect(); return { lastTop: last.top, lastBottom: last.bottom, controlsTop: row.top, controlsBottom: row.bottom, header: controls.matches(".board-head"), vh: innerHeight }; });
    check(end.controlsTop >= 0 && end.controlsBottom <= end.vh + 1 && (end.header ? end.lastTop >= end.controlsBottom - 1 && end.lastBottom <= end.vh + 1 : end.lastBottom <= end.controlsTop + 1), `${tag}: at the end of the list the last tile is clear of the navigation controls and inside the viewport`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `switcher-${tag}-end.png`) });
    check(errors.length === 0, `${tag}: the switcher causes no page errors${errors.length ? ":\n    " + errors.join("\n    ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- the high-score lines: a game's own save shows, and junk never throws ----- */
  const JUNK = ["not json", "null", "[]", "{}", "[1,2]", "-5", "0", "1e999", "\"x\"", "{\"best\":\"x\",\"ms\":[],\"runs\":{}}", "true"];
  const KEYS = ["primordia.best", "neon-best", "loon-echo-rescue-best", "tilt.voyage.best", "lab.stats.plunge", "lab.stats.creek", "lab.stats.rules", "lab.rules.clears", "small-worlds-best-threadwake", "small-worlds-best-heartship", "follow-suit:best-chain", "moonwell.best.v1", "ahead-of-the-light.meta.v1", "light-years-home.v3.save", "first-breath.save.v1"];
  const lines = (page) => page.$$eval(".cab[data-game]", (cs) => Object.fromEntries(cs.map((c) => [c.dataset.game, c.querySelector(".hi").textContent])));
  // First Breath's plain line, and a finished best run as core/save.js stores it (design.md 10)
  const FB_PLAIN = "RACE · GUARD · CRY";
  const FB_SAVE = { v: 1, best: { score: 61240, ms: 401000, done: true, assist: false, oneButton: false, grades: ["Good", "Great", "Glowing", "Great", "Good", "Great", "Glowing", "Great"] }, reached: 8, stages: {}, carryIn: {}, settings: {} };
  // the machines that wear a gold frame (Ahead of the Light's last log unlock)
  const framed = (page) => page.$$eval(".cab.gold", (cs) => cs.map((c) => c.dataset.game));
  // an Ahead of the Light meta save with this best run
  const aotl = (best, pages, more = {}) => ({ "ahead-of-the-light.meta.v1": JSON.stringify({ v: 1, pages, records: { best }, ...more }) });
  if (PARTS.includes("saves")) {
    const clean = await open(browser, { width: 390, height: 844 });
    const plain = await lines(clean.page);
    await clean.ctx.close();
    for (const junk of JUNK) {
      const { ctx, page, errors } = await open(browser, { width: 390, height: 844, store: Object.fromEntries(KEYS.map((k) => [k, junk])) });
      const got = await lines(page), gold = await framed(page);
      const same = Object.keys(plain).filter((g) => got[g] !== plain[g]);
      // "0", "-5" and the like are not scores; "1e999" is not a finite number; none may change a line or put on a frame
      check(errors.length === 0 && same.length === 0 && gold.length === 0, `junk save ${JSON.stringify(junk)}: no error, and the lines stay plain${same.length ? " (changed: " + same.map((g) => g + " -> " + got[g]).join("; ") + ")" : ""}${gold.length ? " (framed: " + gold.join(", ") + ")" : ""}${errors.length ? " " + errors.join("; ") : ""}`);
      await ctx.close();
    }
    const good = {
      "primordia.best": "4200", "neon-best": "12345", "loon-echo-rescue-best": "210", "tilt.voyage.best": "9800",
      "lab.stats.plunge": JSON.stringify({ ms: 5000, runs: 2, best: 1234.4 }), "lab.stats.creek": JSON.stringify({ ms: 9000, runs: 3, best: 4000 }),
      "lab.stats.rules": JSON.stringify({ ms: 100, runs: 1 }), "lab.rules.clears": JSON.stringify({ a1: 40, b2: 95 }),
      "small-worlds-best-threadwake": "120", "small-worlds-best-heartship": "80", "follow-suit:best-chain": "5432",
      "moonwell.best.v1": JSON.stringify({ score: 12345, island: 17 }),
      "ahead-of-the-light.meta.v1": JSON.stringify({ v: 1, pages: ["home", "first-home"], records: { best: { home: true, legNo: 7, years: 14.23, ship: "lantern" } } }),
      // Light Years Home: where the save is and its golds (a tern medal counts as a gold), from races and jumps
      "light-years-home.v3.save": JSON.stringify({ v: 1, zoneId: "coma", events: { "wall-sprint": { medal: "gold" }, "wall-loop": { medal: "silver" }, "coma-dash": { medal: "tern" } }, jumps: { "wall-coma": { medal: "gold" } } }),
      "first-breath.save.v1": JSON.stringify(FB_SAVE),
    };
    const { ctx, page, errors } = await open(browser, { width: 390, height: 844, store: good });
    const got = await lines(page);
    const want = { primordia: "BEST 4,200", neon: "BEST 12,345", echo: "BEST 210", tilt: "BEST 9,800", plunge: "BEST 1,234 M", creek: "RUNS 3", rules: "CLEARS 2", worlds: "WORLDS DONE 2/6", lab: "TOYS TRIED 4/4", "follow-suit": "BEST CHAIN 5,432", moonwell: "BEST 12,345 · ISLAND 17", "ahead-of-the-light": "FIRST HOME · 14.2 YR", "light-years-home": "COMA CITY · GOLDS 3", "first-breath": "BEST 61,240" };
    for (const [g, t] of Object.entries(want)) check(got[g] === t, `a real save shows on the ${g} machine: "${got[g]}" (want "${t}")`);
    // a save must change only its own machine's line
    const moved = Object.keys(plain).filter((g) => !(g in want) && got[g] !== plain[g]);
    check(moved.length === 0, `a real save changes no other machine's line${moved.length ? " (changed: " + moved.map((g) => g + " -> " + got[g]).join("; ") + ")" : ""}`);
    check(errors.length === 0, "real saves: no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
    await ctx.close();
    // Ahead of the Light's other two lines: home but not first, and the furthest leg of a run that never got home
    for (const [best, pages, t] of [[{ home: true, legNo: 7, years: 31.04 }, ["home"], "HOME IN 31.0 YR"], [{ home: false, legNo: 2, years: 9.5 }, [], "BEST: VIRGO"]]) {
      const o = await open(browser, { width: 390, height: 844, store: aotl(best, pages) });
      const line = (await lines(o.page))["ahead-of-the-light"];
      check(line === t && o.errors.length === 0, `Ahead of the Light's machine reads "${line}" (want "${t}")`);
      await o.ctx.close();
    }
    // Ahead of the Light's line fits its screen on a small phone, whichever line it is: a word wider than the screen is cut
    // on both sides. The machine's size follows the window's height, so 375 x 667 is as narrow a screen as 320 x 700.
    const AOTL_LINES = [...Array(8).keys()].map((legNo) => aotl({ home: false, legNo, years: 9.5 }, []))
      .concat([aotl({ home: true, legNo: 7, years: 31.04 }, ["home"]), aotl({ home: true, legNo: 7, years: 14.23 }, ["home", "first-home"])]);
    for (const [width, height] of [[320, 700], [375, 667]]) {
      const cut = [];
      for (const store of AOTL_LINES) {
        const o = await open(browser, { width, height, store });
        await o.page.selectOption("#machinePicker", "ahead-of-the-light");
        await o.page.waitForFunction(() => document.querySelector(".cab.on")?.dataset.game === "ahead-of-the-light");
        await settle(o.page);
        const f = await o.page.evaluate(() => {
          const c = document.querySelector('.cab[data-game="ahead-of-the-light"]'), hi = c.querySelector(".hi");
          const s = c.querySelector(".screen").getBoundingClientRect(), h = hi.getBoundingClientRect();
          return { text: hi.textContent, by: Math.max(0, s.left - h.left, h.right - s.right) };
        });
        if (f.by > 0.5 || o.errors.length) cut.push(`"${f.text}" by ${f.by.toFixed(1)} px${o.errors.length ? " " + o.errors.join("; ") : ""}`);
        await o.ctx.close();
      }
      check(cut.length === 0, `${width}x${height}: each of Ahead of the Light's ${AOTL_LINES.length} lines fits inside its screen${cut.length ? " (cut: " + cut.join("; ") + ")" : ""}`);
    }
    // the log's last unlock, at 84 pages, puts a gold frame round the screen; without it, or with unlocks that are not a list, there is none
    const UNLOCKED = ["reroll-2", "banish-1", "lucky-star", "reroll-3", "banish-2"];
    for (const [more, gold, what] of [[{ unlocks: [...UNLOCKED, "gold-frame"] }, true, "84 pages"], [{ unlocks: UNLOCKED }, false, "83 pages"], [{ unlocks: "gold-frame" }, false, "unlocks that are not a list"]]) {
      const o = await open(browser, { width: 390, height: 844, store: aotl({ home: false, legNo: 2, years: 9.5 }, [], more) });
      const f = await o.page.evaluate(() => { const c = document.querySelector('.cab[data-game="ahead-of-the-light"]'); return { gold: c.classList.contains("gold"), shadow: getComputedStyle(c.querySelector(".bezel")).boxShadow }; });
      const on = f.gold && /rgb\(255, 207, 74\)/.test(f.shadow), others = (await framed(o.page)).filter((g) => g !== "ahead-of-the-light");
      check(on === gold && others.length === 0 && o.errors.length === 0, `Ahead of the Light with ${what}: ${gold ? "a" : "no"} gold frame round its screen (class ${f.gold}, bezel ${f.shadow})`);
      await o.ctx.close();
    }
    // Light Years Home's other lines: the chapter done; a save in a zone the machine does not know, or of another version, leaves the plain line
    const LYH = "light-years-home.v3.save";
    for (const [save, t] of [
      [{ v: 1, zoneId: "virgo", chapterDone: true, events: { a: { medal: "gold" }, b: { medal: "gold" } }, jumps: { c: { medal: "tern" }, d: { medal: "bronze" } } }, "CHAPTER I DONE · GOLDS 3"],
      [{ v: 1, zoneId: "wall", events: [{ medal: "gold" }], jumps: { a: "gold", b: null, c: { medal: ["gold"] } } }, "THE WALL · GOLDS 0"],
      [{ v: 1, zoneId: "nowhere", events: { a: { medal: "gold" } } }, plain["light-years-home"]],
      [{ v: 2, zoneId: "coma", events: { a: { medal: "gold" } } }, plain["light-years-home"]],
      [{ v: 1, zoneId: "toString" }, plain["light-years-home"]],
    ]) {
      const o = await open(browser, { width: 390, height: 844, store: { [LYH]: JSON.stringify(save) } });
      const line = (await lines(o.page))["light-years-home"];
      check(line === t && o.errors.length === 0, `Light Years Home's machine reads "${line}" for ${JSON.stringify(save)} (want "${t}")${o.errors.length ? " " + o.errors.join("; ") : ""}`);
      await o.ctx.close();
    }
    // First Breath (design.md 10): only a finished best run with a score above 0 shows. The page applies cabinetLine() of
    // public/first-breath/core/save.js to the stored text, so each stored text is also run through that function here.
    let cabinetLine = null;
    try { ({ cabinetLine } = await import(pathToFileURL(path.join(PUB, "first-breath/core/save.js")).href)); } catch (e) { check(false, `first-breath/core/save.js imports in node, for cabinetLine() (${e.message})`); }
    const cases = [
      ["a finished best run", JSON.stringify(FB_SAVE), "BEST 61,240"],
      ["a score over a million", JSON.stringify({ v: 1, best: { score: 1234567, done: true }, reached: 8 }), "BEST 1,234,567"],
      ["a score with a fraction", JSON.stringify({ v: 1, best: { score: 61240.5, done: true } }), "BEST 61,240.5"],
      ["a run not finished that reached 6 stages", JSON.stringify({ v: 1, best: { score: 61240, done: false }, reached: 6 }), FB_PLAIN],
      ["no best run", JSON.stringify({ v: 1, best: null, reached: 6 }), FB_PLAIN],
      ["a score of 0", JSON.stringify({ v: 1, best: { score: 0, done: true } }), FB_PLAIN],
      ["a score below 0", JSON.stringify({ v: 1, best: { score: -5, done: true } }), FB_PLAIN],
      ["a score in a string", JSON.stringify({ v: 1, best: { score: "61240", done: true } }), FB_PLAIN],
      ["done in a string", JSON.stringify({ v: 1, best: { score: 61240, done: "true" } }), FB_PLAIN],
      ["no done", JSON.stringify({ v: 1, best: { score: 61240 } }), FB_PLAIN],
      ["a score too big to be finite", '{"v":1,"best":{"score":1e999,"done":true}}', FB_PLAIN],
      ["a save stored twice over as a JSON string", JSON.stringify(JSON.stringify(FB_SAVE)), FB_PLAIN],
      ["text that is not JSON", "{best:", FB_PLAIN],
    ];
    for (const [what, text, t] of cases) {
      const o = await open(browser, { width: 390, height: 844, store: { "first-breath.save.v1": text } });
      const line = (await lines(o.page))["first-breath"], mirror = cabinetLine ? cabinetLine(text) : t;
      check(line === t && mirror === t && o.errors.length === 0, `First Breath's machine with ${what} reads "${line}" (want "${t}"; cabinetLine() gives "${mirror}")${o.errors.length ? " " + o.errors.join("; ") : ""}`);
      await o.ctx.close();
    }
    // storage that throws when the save is read
    const o = await open(browser, { width: 390, height: 844, store: { "first-breath.save.v1": JSON.stringify(FB_SAVE) }, init: () => {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k) { if (k === "first-breath.save.v1") throw new DOMException("The operation is insecure.", "SecurityError"); return get.call(this, k); };
    } });
    const line = (await lines(o.page))["first-breath"];
    check(line === FB_PLAIN && o.errors.length === 0, `First Breath's machine reads its plain line when storage throws ("${line}")${o.errors.length ? " " + o.errors.join("; ") : ""}`);
    await o.ctx.close();
  }

  await relaunch();
  /* ----- First Breath (openspec/changes/archive/2026-10-19-add-first-breath, task 4.4b): the last machine of Action at the sizes AGENTS.md names ----- */
  // Frostwing (openspec/changes/add-frostwing) joined after First Breath, Ember Drift (openspec/changes/archive/2026-11-11-add-ember-drift) after Frostwing, and Ember Tide (openspec/changes/archive/2026-11-17-add-ember-tide) after Ember Drift, NEON REVENANT (openspec/changes/add-neon-revenant) after Ember Tide, and Hairline (openspec/changes/hairline) after NEON REVENANT, so it is now the last machine of the row
  const ACTION = ["olympus", "crimson", "tidebreak", "moonwell", "primordia", "river-rush", "ahead-of-the-light", "light-years-home", "first-breath", "frostwing", "ember-drift", "ember-tide", "neon-revenant", "hairline"];
  // the other groups as they stood before First Breath was added: adding it leaves them alone
  const OTHERS = {
    cottage: ["plungerd", "drain", "brawl", "wild", "fish", "vr", "pingpong", "lake-brawl"],
    ascii: ["ascii-front", "battle-tanks"],
    strategy: ["breakthrough", "follow-suit", "silent-depth", "hollow-crown"], // Hollow Crown joined at the end (the arcade-machine skill)
    gta: ["gta"],
    lab: ["lab", "worlds", "neon", "echo", "tellme", "plunge", "creek", "tilt", "rules", "afterlight", "lighthouse-keeper", "echoes-under-ice", "last-train-home", "firefly-courier", "mirage-runner", "orbital-gardener", "eleven-wells", "last-light", "ledger", "riftwalk", "splat-isle", "gloam-downs", "neon-stack", "stacko", "misdeal", "flipside-duel"],
  };
  // 320 x 700 as the small-phone checks above: at 320 x 568 every machine's screen is about 52 x 43 px, too small for any attract line
  for (const [width, height] of PARTS.includes("firstbreath") ? [[390, 844], [320, 700], [1280, 720]] : []) {
    await relaunch();
    const tag = `${width}x${height} First Breath`;
    let { ctx, page, errors, moves } = await open(browser, { width, height });
    const hall = await page.$$eval(SHOWN, (cs) => cs.map((c) => c.dataset.opens || c.dataset.game));
    check(hall.join() === "cottage,action,ascii,strategy,gta,lab", `${tag}: the hall still shows the six groups in order (${hall.join(", ")})`);
    await enter(page, "action");
    const members = await page.$$eval(SHOWN, (cs) => cs.map((c) => c.dataset.game));
    check(members.join() === ACTION.join(), `${tag}: Action shows its fourteen machines, First Breath, Frostwing, Ember Drift, Ember Tide, NEON REVENANT, then Hairline last (${members.join(", ")})`);
    // the left key from the first machine wraps to the last (Hairline); five more select First Breath
    for (let k = 0; k < 6; k++) { await page.keyboard.press("ArrowLeft"); await settle(page); }
    await page.waitForFunction(() => { const i = document.querySelector(".cab.on .screen img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
    const m = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
      const shown = [...document.querySelectorAll(".cab:not([hidden])")], cab = document.querySelector(".cab.on"), hi = cab.querySelector(".hi"), img = cab.querySelector(".screen img");
      const name = (el) => el.id ? "#" + el.id : el.matches(".slot, .start") ? "." + el.className.split(" ")[0] : el.textContent.replace(/\s+/g, " ").trim();
      const controls = [...cab.querySelectorAll(".slot"), cab.querySelector(".start"), document.querySelector("#prevBtn"), document.querySelector("#nextBtn"), ...document.querySelectorAll(".section-nav button, .section-nav a")]
        .map((el) => ({ name: name(el), shown: el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden", ...r(el) }));
      return { last: shown[shown.length - 1].dataset.game, on: cab.dataset.game, cab: r(cab), sign: r(document.querySelector(".sign")), tray: r(document.querySelector(".tray")), vw: innerWidth, vh: innerHeight,
        screen: r(cab.querySelector(".screen")), hi: r(hi), hiText: hi.textContent, controls, img: img.getAttribute("src"), loaded: img.complete && img.naturalWidth > 0 };
    });
    check(m.last === "hairline" && m.on === "first-breath", `${tag}: the last visible cabinet is Hairline, and the left key six times from the first machine selects First Breath (last ${m.last}, selected ${m.on})`);
    check(m.cab.l >= -1 && m.cab.r <= m.vw + 1 && m.cab.t >= -1 && m.cab.b <= m.vh + 1, `${tag}: the machine sits inside the window (${Math.round(m.cab.l)} to ${Math.round(m.cab.r)} of ${m.vw}, ${Math.round(m.cab.t)} to ${Math.round(m.cab.b)} of ${m.vh})`);
    check(m.cab.t >= m.sign.b - 2 && m.cab.b <= m.tray.t + 2, `${tag}: the machine is not under the sign or the token tray (machine ${Math.round(m.cab.t)} to ${Math.round(m.cab.b)}, sign ends ${Math.round(m.sign.b)}, tray starts ${Math.round(m.tray.t)})`);
    check(m.img === "arcade/key/first-breath.svg" && m.loaded, `${tag}: the cut-paper screen ${m.img} loads`);
    const small = m.controls.filter((c) => !c.shown || Math.min(c.w, c.h) < 44);
    check(m.controls.length >= 10 && small.length === 0, `${tag}: the coin slots, START, the row arrows, the collection controls and All Games are each at least 44 px on the shorter side (${m.controls.length} measured${small.length ? "; too small or hidden: " + small.map((c) => `${c.name} ${c.shown ? Math.round(c.w) + "x" + Math.round(c.h) : "hidden"}`).join(", ") : ""})`);
    const inside = m.hi.l >= m.screen.l - 0.5 && m.hi.r <= m.screen.r + 0.5 && m.hi.t >= m.screen.t - 0.5 && m.hi.b <= m.screen.b + 0.5;
    check(m.hiText === FB_PLAIN && inside, `${tag}: with no save the .hi line reads "${m.hiText}" and stays inside the cabinet's .screen (line ${Math.round(m.hi.w)}x${Math.round(m.hi.h)} at ${Math.round(m.hi.l - m.screen.l)},${Math.round(m.hi.t - m.screen.t)} in a screen of ${Math.round(m.screen.w)}x${Math.round(m.screen.h)})`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `home-${width}.png`) });
    // a tap on a coin slot, then START, goes to the game
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const tapped = await page.locator(".cab.on .slot").first().click({ timeout: 4000 }).then(() => true, () => false);
    if (!tapped) await page.keyboard.press("5");
    const credited = await page.waitForFunction(() => /CREDIT 1/.test(document.querySelector(".cab.on .credit").textContent), null, { timeout: 4000 }).then(() => true, () => false);
    check(tapped && credited, `${tag}: a tap on a coin slot drops a token into First Breath (tap ${tapped ? "landed" : "was blocked"}, credit ${credited ? "1" : "not shown"})`);
    moves.length = 0;
    const started = await page.locator(".cab.on .start").click({ timeout: 4000 }).then(() => true, () => false);
    const t0 = Date.now();
    while (!moves.length && Date.now() - t0 < 6000) await page.waitForTimeout(50);
    check(started && moves.length === 1 && moves[0].replace(/#.*$/, "") === "/first-breath/", `${tag}: START goes to /first-breath/ (went to ${moves.join(",") || "nowhere"}${started ? "" : "; START could not be clicked"})`);
    // START began a page change that the test stopped. A player never has a page change stopped, and after one the software GPU
    // sometimes drew no more frames for that tab, even for a new page loaded in it, so settle() waited for ever (3 of 15 runs).
    // Go on in a fresh browser, and keep the page errors seen so far.
    const seen = errors;
    await relaunch();
    ({ ctx, page, errors, moves } = await open(browser, { width, height }));
    errors.unshift(...seen);
    // the other groups keep their machines and their order
    for (const [g, want] of Object.entries(OTHERS)) {
      await enter(page, g);
      const got = await page.$$eval(SHOWN, (cs) => cs.map((c) => c.dataset.game));
      check(got.join() === want.join(), `${tag}: ${g} keeps its ${want.length} machines in order${got.join() === want.join() ? "" : " (now " + got.join(", ") + ")"}`);
    }
    // All Games finds First Breath by its subtitle and shows its screen art; on its own page the switcher marks it (spec: The switcher knows it)
    await page.evaluate(async () => { history.replaceState({}, "", "/"); GameSwitch.close(); await GameSwitch.open(); });
    await page.waitForSelector(".gsw:not([hidden]) .gsw-game");
    for (const q of ["baby", "birth"]) {
      await page.fill(".gsw:not([hidden]) input[type=search]", q);
      const found = await page.waitForFunction(() => {
        const a = [...document.querySelectorAll(".gsw:not([hidden]) .gsw-game:not([hidden]) a.board-launch")].find((x) => x.getAttribute("href") === "/first-breath/"), img = a && a.querySelector("img");
        return a && img.complete && img.naturalWidth > 0 ? a.querySelector("b").textContent : false;
      }, null, { timeout: 5000 }).then((h) => h.jsonValue(), () => null);
      check(found === "First Breath", `${tag}: All Games search for "${q}" finds First Breath, with its screen art (${found || "not found"})`);
    }
    // the switcher keeps its search text, so clear it before the switcher opens on the game's page
    await page.fill(".gsw:not([hidden]) input[type=search]", "");
    await page.evaluate(async () => { GameSwitch.close(); history.replaceState({}, "", "/first-breath/"); await GameSwitch.open(); });
    await page.waitForSelector(".gsw:not([hidden]) .gsw-game.here", { timeout: 5000 }).catch(() => {});
    const marked = await page.$$eval(".gsw:not([hidden]) .gsw-game.here b", (bs) => bs.map((b) => b.textContent));
    check(marked.length === 1 && marked[0] === "First Breath", `${tag}: on /first-breath/ the switcher marks First Breath as the game being played (marked: ${marked.join(", ") || "none"})`);
    await page.evaluate(() => { GameSwitch.close(); history.replaceState({}, "", "/"); });
    check(errors.length === 0, `${tag}: no page errors${errors.length ? ":\n    " + errors.join("\n    ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- Crimson Rogue's end card lists the games of the switcher: its buttons must stay in the window however long the list is ----- */
  for (const [width, height] of PARTS.includes("credits") ? [[360, 740], [390, 844], [1280, 720]] : []) {
    // not open(): that helper stops every page change to a game, and this part loads one
    const mobile = width < 800;
    const ctx = await browser.newContext({ viewport: { width, height }, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    await page.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ body: "", contentType: "text/css" }));
    // the game needs three.js from a CDN: serve the copy that is in the repo
    await page.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js", (r) => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(PUB, "crimson/lib/three.module.min.js")) }));
    await page.route("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/**", (r) => {
      const f = path.join(PUB, "crimson/lib/addons", r.request().url().split("/examples/jsm/")[1].split("?")[0]);
      if (fs.existsSync(f)) r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(f) }); else r.continue();
    });
    // ?nomusic leaves out the SoundCloud player of the background song (the credits music is a file of the game's own).
    // That player is a page from w.soundcloud.com, and its scripts can throw errors (an aborted request, createPattern on a
    // canvas of size 0) that this check would count as errors of the game, as in qa/crimson/playthrough.mjs
    await page.goto(BASE + "crimson/?nomusic", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    const res = await within(page.evaluate(async () => {
      const m = await import("/crimson/js/credits.js");
      let clk = 1000;
      m.rollCredits({ crew: [{ name: "Ann", perk: "" }, { name: "Bo", perk: "" }], pick: 0, stats: { time: 120, parries: 3, deaths: 0 }, touch: innerWidth < 800, now: () => clk, onAgain() {} });
      await new Promise((r) => setTimeout(r, 300));
      clk = 1000 + 1500 + 200000; // the roll has run to its end
      // the roll moves on the next frame drawn. With a software GPU the 3D game behind it can take seconds a frame, so wait for
      // frames, not for a fixed time
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise((r) => setTimeout(r, 300));
      const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
      return { tiles: document.querySelectorAll("#roll .game").length, again: box(document.querySelector("#creditsAgain")), arcade: box(document.querySelector("#roll .again a")), vh: innerHeight };
    }), 60000, `${width}x${height}: the Crimson Rogue credits drew no frame`);
    const tag = `${width}x${height}`;
    check(res.tiles >= 8, `${tag}: the end card of Crimson Rogue lists the other games (${res.tiles} tiles)`);
    check(res.again.top >= 0 && res.again.bottom <= res.vh, `${tag}: at the end of the credits the play-again button is in the window (${Math.round(res.again.top)} to ${Math.round(res.again.bottom)} of ${res.vh})`);
    check(res.arcade.top >= 0 && res.arcade.bottom <= res.vh, `${tag}: and so is the arcade link (${Math.round(res.arcade.top)} to ${Math.round(res.arcade.bottom)} of ${res.vh})`);
    check(errors.length === 0, `${tag}: no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- keyboard: tabbing through the machines keeps the focused control in the window ----- */
  for (const [width, height, where] of PARTS.includes("focus") ? [[390, 844, "hall"], [1280, 720, "hall"], [390, 844, "lab"], [1280, 720, "lab"]] : []) {
    const { ctx, page, errors } = await open(browser, { width, height });
    if (where !== "hall") await enter(page, where);
    await settle(page);
    let outside = 0, stops = 0, seen = new Set();
    for (let i = 0; i < 70; i++) {
      await page.keyboard.press("Tab");
      // the row slides to the new machine: wait until the slide ends. Two equal reads 100 ms apart do not prove that:
      // on a slow computer no frame is drawn in that time, the transition has not started, and the control is still outside.
      await settle(page);
      const r = await page.evaluate(() => { const a = document.activeElement, b = a.getBoundingClientRect(); const cab = a.closest(".cab"); return { left: b.left, right: b.right, vw: innerWidth, game: cab ? cab.dataset.game || cab.dataset.opens : "", on: cab ? cab.classList.contains("on") : true, scroll: document.querySelector(".room").scrollLeft }; });
      stops++;
      if (r.game) seen.add(r.game);
      if (r.left < -1 || r.right > r.vw + 1 || r.scroll !== 0 || !r.on) outside++;
    }
    check(outside === 0, `${width}x${height} ${where}: after each of ${stops} Tab presses the focused control is in the window, and its machine is the chosen one (${outside} not)`);
    check(seen.size >= 3, `${width}x${height} ${where}: Tab reached controls of ${seen.size} different machines`);
    check(errors.length === 0, `${width}x${height}: no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await ctx.close();
  }

  await relaunch();
  /* ----- Tell Me and BREAKTHROUGH show a link back to the arcade, also over their start and end cards ----- */
  if (PARTS.includes("backlinks")) {
    const plain = async (width, height) => {
      // not open(): that helper stops every page change to a game, and this part loads one
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 800, hasTouch: width < 800 });
      const page = await ctx.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
      await page.route("https://fonts.g*/**", (r) => r.fulfill({ body: "", contentType: "text/css" }));
      return { ctx, page, errors };
    };
    // is the middle of the link what a finger would hit?
    const hit = (page, sel) => page.evaluate((q) => { const a = document.querySelector(q); if (!a) return { ok: false, w: 0, h: 0, inside: false }; const r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: e === a || a.contains(e), w: r.width, h: r.height, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; }, sel);
    const back = [
      { game: "tellme", states: [["the start card", "#home", () => {}], ["the end card", "#home", () => { document.getElementById("start").hidden = true; document.getElementById("end").hidden = false; }]] },
      { game: "breakthrough2", states: [["the title card", "#title-home", () => {}], ["the ending card", "#end-home", () => { document.getElementById("title").hidden = true; document.getElementById("ending").hidden = false; }]] },
    ];
    for (const b of back) for (const [width, height] of [[360, 740], [1280, 720]]) {
      const { ctx, page, errors } = await plain(width, height);
      await page.goto(BASE + b.game + "/", { waitUntil: "load" });
      await page.waitForTimeout(1500);
      for (const [name, sel, prepare] of b.states) {
        await page.evaluate(prepare);
        const h = await hit(page, sel);
        check(h.ok && h.inside && h.w >= 44 && h.h >= 44, `${b.game} ${width}x${height}: over ${name} the arcade link can be tapped (${Math.round(h.w)}x${Math.round(h.h)}, hit ${h.ok}, in window ${h.inside})`);
      }
      const last = b.states[b.states.length - 1][1];
      // a link that something covers cannot be clicked: that is a failed check, not a crash
      const went = page.waitForURL((u) => u.pathname === "/", { timeout: 8000 }).then(() => true, () => false);
      await page.click(last, { timeout: 4000 }).catch(() => {});
      check(await went, `${b.game} ${width}x${height}: a tap on the arcade link goes to the arcade`);
      check(errors.length === 0, `${b.game} ${width}x${height}: no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
      await ctx.close();
    }
    // Breakthrough 2: the help button keeps its size on a narrow phone
    for (const width of [320, 360, 375]) {
      const { ctx, page } = await plain(width, 700);
      await page.goto(BASE + "breakthrough2/", { waitUntil: "load" });
      await page.waitForTimeout(1200);
      const h = await page.evaluate(() => { const r = document.getElementById("help").getBoundingClientRect(); return { w: r.width, right: r.right, vw: innerWidth }; });
      check(h.w >= 44 && h.right <= h.vw, `breakthrough2 ${width}px wide: the help button is ${Math.round(h.w)} wide and ends at ${Math.round(h.right)} of ${h.vw}`);
      await ctx.close();
    }
  }
  } catch (e) { check(false, `the browser checks stopped: ${e.message}`); }
  await within(browser.close(), 15000, "the browser did not close").catch(() => {});
}

function finish() {
  console.log(`\nmachines: ${fails.length ? fails.length + " failed" : "all passed"}`);
  process.exit(fails.length ? 1 : 0);
}
finish();

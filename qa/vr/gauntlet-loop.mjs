// VR_GPU=1 node qa/vr/gauntlet-loop.mjs
// Keep a known cohort, explore a new seed after a clean pass, and replay
// that same seed after failure. No player data or network service required.
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generate } from "../../public/vr/js/city.js";
import { VERSION } from "../../public/vr/js/config.js";
import { gauntletRound, gauntletPay } from "../../public/vr/js/jobs.js";
import { playGauntlet } from "./gauntlet-bot.mjs";

const seconds = 240;
export function checkFight(r) {
  const issues = [];
  if (!Number.isInteger(r.cleared) || r.cleared < 0 || r.cleared !== r.roundTimes.length ||
      !r.roundTimes.every(t => Number.isFinite(t) && t > 0)) issues.push("round history");
  if (!(r.seconds > 0 && r.seconds <= seconds + .1 && r.hp >= 0 && r.hp <= r.fight &&
        r.focus >= 0 && r.focus <= 1 && r.stats.perfect <= r.stats.dodges)) issues.push("combat state");
  if (r.end) {
    if (r.end.why !== "knockout" || r.hp !== 0 || r.stats.knockouts !== 1 ||
        r.end.type !== (r.cleared ? "done" : "failed") || r.end.reward !== gauntletPay(r.cleared)) issues.push("knockout or payout");
  } else if (r.seconds < seconds || !r.cleared || r.hp === 0) issues.push("incomplete fight");
  const required = r.roundTimes.reduce((sum, _, i) => {
    const wave = gauntletRound(i + 1);
    return sum + wave.goons + wave.brutes;
  }, 0);
  if (!(r.stats.kos >= required)) issues.push("credited an unfinished wave");
  return issues;
}

export function matrix(city, extraSeed) {
  const rows = [];
  const seeds = Array.from({length:16}, (_,i) => i+1);
  if (extraSeed) seeds.push(extraSeed);
  for (const seed of seeds) for (const react of [.18,.30,.43]) {
    const id = 'fight/' + seed + '/' + react;
    try {
      const r = playGauntlet({city, react, seed, seconds});
      const issues = checkFight(r);
      if (seed <= 16 && r.cleared < 3) issues.push("reference bot missed the brute round");
      rows.push({id, issues, rounds:r.cleared, combo:r.bestCombo, seconds:r.seconds, ...r.stats});
    } catch (e) { rows.push({id, issues:[e.message]}); }
  }
  return rows;
}

async function load(path) {
  try { return JSON.parse(await readFile(path,"utf8")); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
}
async function save(path, report) {
  await writeFile(path + ".tmp", JSON.stringify(report,null,2));
  await rename(path + ".tmp",path);
}

async function run() {
  const out = process.env.SHOTS || join(tmpdir(),"full-swing-gauntlet");
  await mkdir(out, {recursive:true});
  const lastGood = join(out,"last-good.json"), latest = join(out,"loop.json");
  const prior = await load(lastGood);
  const extraSeed = (prior?.extraSeed ?? 16) + 1;
  const cases = matrix(generate(), extraSeed);
  const report = {at:new Date().toISOString(), version:VERSION, extraSeed, ok:false, cases, changes:[], failures:[]};
  const env = {...process.env, SHOTS:out};
  // Clear previous reports so a crash cannot count yesterday's results.
  const anchors = join(out,"building-anchor-report.json");
  const walls = join(out,"wall-flow-report.json");
  const corners = join(out,"wall-corners-report.json");
  await Promise.all([anchors,walls,corners].map(path => rm(path, {force:true})));
  for (const suite of ["gauntlet","avenue","gauntlet-retry","building-anchor","city-flight","skyline","wall-flow","wall-pose","wall-corners","web-line"]) {
    const script = fileURLToPath(new URL("./" + suite + ".e2e.mjs",import.meta.url));
    const proc = spawnSync(process.execPath,[script],{env, stdio:"inherit",timeout:1500000});
    if (suite === "city-flight" || suite === "skyline" || suite === "web-line" || suite === "wall-pose") {
      cases.push({id:(suite === "wall-pose" ? "wall/" : "flight/") + suite, issues:proc.status === 0 ? [] :
        [proc.error?.message || proc.signal || "failed"]});
      continue;
    }
    if (proc.status !== 0) {
      report.failures.push(suite + ": " + (proc.error?.message || proc.signal || "failed"));
      if (suite !== "building-anchor" && suite !== "wall-flow" && suite !== "wall-corners") continue;
    }
    if (suite === "wall-corners") {
      const rows = (await load(corners))?.cases || [];
      for (const a of rows) cases.push({id:a.id, issues:a.ok ? [] : [a.error || "corner run"],
        entry:a.run?.entry, exit:a.run?.exit, carry:a.swing?.lowCarry, catch:a.swing?.catchCarry, target:a.swing?.target});
      if (rows.length !== 6) report.failures.push("missing corner runs");
    } else if (suite === "wall-flow") {
      const rows = (await load(walls))?.cases || [];
      for (const a of rows) cases.push({id:a.id, issues:a.ok ? [] : [a.error || "wall contact"],
        grips:a.grips, runs:a.runs, retained:a.retained, up:a.upAtContact, jump:a.jump});
      if (rows.length !== 12) report.failures.push("missing wall checks");
    } else if (suite === "building-anchor") {
      const rows = (await load(anchors))?.cases || [];
      for (const a of rows) cases.push({id:a.id, issues:a.ok === true ? [] : [a.error || "rope attachment"],
        frames:a.activeFrames, target:a.contact?.id, point:a.contact?.point, drift:a.drift, events:a.events});
      if (rows.length !== 10) report.failures.push("missing anchor checks");
    } else if (suite === "gauntlet") {
      const g = await load(join(out,"gauntlet-report.json"));
      for (const tag of ["desktop","phone"]) {
        const a = g?.layouts?.[tag];
        for (const round of [a,a?.retry]) {
          const retry = round !== a;
          const ok = round?.rounds?.length === (retry ? 1 : 3) && round.rounds.every(q => q.ok) &&
            round.end?.ok && a.ok && a.reload?.ok;
          cases.push({id:tag + (retry ? "/retry/" : "/initial/") + g?.seed, issues:ok ? [] : ["fight or reload"],
            steps:round?.rounds?.map(q => q.steps), payout:round?.end?.payout});
        }
      }
    } else if (suite === "avenue") {
      const chase = await load(join(out,"avenue-report.json"));
      for (const a of chase?.cases || []) cases.push({id:a.id, issues:a.ok ? [] : [a.error || "approach"],
        frames:a.chaseFrames, releases:a.outcome?.launched, taps:a.combat?.taps, reward:a.combat?.reward});
    } else {
      const live = await load(join(out,"retry-report.json"));
      for (const a of live?.attempts || []) cases.push({id:"touch/" + a.n, issues:live.ok && a.ok ? [] : ["touch retry"],
        hits:a.start.hits, losses:a.end.losses});
    }
  }
  // 51 seeded fights, 4 browser fights, 12 pursuits, 2 retries, 10 casts, 2 flight modes, 12 wall contacts, 6 corner runs, wall animation and strand rendering.
  if (cases.length !== 101 || new Set(cases.map(c => c.id)).size !== 101) report.failures.push("missing or duplicate playthroughs");
  const baseline = new Map(prior?.cases.map(c => [c.id,c]));
  for (const row of cases) {
    if (row.issues.length) report.failures.push(row.id + ": " + row.issues.join(", "));
    const before = baseline.get(row.id);
    if (before && JSON.stringify(before) !== JSON.stringify(row)) report.changes.push({id:row.id,before,after:row});
  }
  report.ok = !report.failures.length;
  await save(latest,report);
  if (report.ok) await save(lastGood,report);
  console.log(report.ok ? "PASS" : "FAIL", cases.length, "playthroughs, exploration seed", extraSeed,
    "changed cases", report.changes.map(c => c.id), "failures",report.failures,latest);
  if (!report.ok) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) await run();

// Tools: clip check (loop error, RIG.md check 7). Run: node qa/hairline/tools.clips.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { clipReport, loadLenient, curve, movedBones } from '../../games/hairline/tools/lib/clipcheck.js';
import { loadRig } from '../../public/hairline/engine/anim/rig.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const rigJson = () => JSON.parse(fs.readFileSync(new URL('./tools.rig.fixture.json', import.meta.url), 'utf8'));

t('the fixture rig loads when the bad loop is made non-looping', () => {
  const r = loadLenient(rigJson());
  assert.ok(r.rig, JSON.stringify(r.fatal));
  assert.equal(r.rig.clips.size, 3);
});

t('the engine loader throws on the 3 degree loop, the tool reports it', () => {
  assert.throws(() => loadRig(rigJson()), /check 7/);
  const rep = clipReport(rigJson());
  assert.equal(rep.pass, false);
  const bad = rep.clips.find((c) => c.id === 'bad_loop');
  assert.equal(bad.pass, false);
  assert.ok(Math.abs(bad.maxDeg - 3) < 0.01, 'max joint error ' + bad.maxDeg);
  assert.equal(bad.worstBone, 'armL');
  assert.match(bad.reason, /armL.*3\.00 degrees/);
});

t('a clean loop passes, a one shot clip is not checked', () => {
  const rep = clipReport(rigJson());
  assert.equal(rep.clips.find((c) => c.id === 'idle').pass, true);
  const sw = rep.clips.find((c) => c.id === 'swing');
  assert.equal(sw.pass, true);
  assert.equal(sw.loop, false);
  assert.ok(sw.maxDeg > 80); // a jump is fine when the clip does not loop
});

t('a loop error of exactly 1 degree passes and 1.5 fails', () => {
  const j = rigJson();
  j.clips = [{ id: 'a', frames: 4, fps: 12, loop: true, keys: [{ f: 0, b: { armL: 0 } }, { f: 4, b: { armL: 1 } }] }];
  assert.equal(clipReport(j).pass, true);
  j.clips[0].keys[1].b.armL = 1.5;
  assert.equal(clipReport(j).pass, false);
});

t('a rig error other than the loop is reported as fatal', () => {
  const j = rigJson();
  j.bones[1].parent = 'nobody';
  const rep = clipReport(j);
  assert.ok(rep.fatal);
  assert.equal(rep.fatal.check, 1);
  assert.equal(rep.pass, false);
});

t('curves and moved bones', () => {
  const rep = loadLenient(rigJson()).rig;
  const c = curve(rep, 'idle', 'armL', 'rz');
  assert.equal(c.length, 13);
  assert.equal(c[0], 0); assert.ok(Math.abs(c[6] - 20) < 1e-6); assert.ok(Math.abs(c[12]) < 1e-6);
  assert.deepEqual(movedBones(rep, 'idle').sort(), ['armL', 'torso']);
});

t('CLI exits 1 on a failing clip and prints FAIL with the number', () => {
  const f = new URL('./tools.rig.fixture.json', import.meta.url).pathname;
  const r = spawnSync('node', ['games/hairline/tools/clips/clip-check.mjs', f], { encoding: 'utf8', cwd: new URL('../..', import.meta.url).pathname });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /FAIL bad_loop/);
  assert.match(r.stdout, /max joint error 3\.00 deg/);
  assert.match(r.stdout, /PASS idle/);
  void execFileSync;
});

console.log(`${n} passed`);

#!/usr/bin/env node
// Motion reference pipeline: clean base image -> one image-to-video clip per action -> cycle sheet and webm.
// Usage (from anywhere): node games/hollow-crown/tools/motion/run.mjs <jobs.json> [unit] [action] [--fallback-base] [--no-gen]
//   --fallback-base  use the PIL cut-out (tools/motion/base.py) instead of nano-banana/edit for the first frame.
//   --no-gen         do not call fal; only process clips that already exist.
// Steps are skipped when their output exists, so a run can be repeated after a failure.
// Results are appended to <outDir>/cycles.json (unit, action, frames, first, last at 12 fps).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const [jobsFile, onlyUnit, onlyAction] = args.filter(a => !a.startsWith('--'));
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
const abs = p => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const raw = abs(jobs.rawDir);
const out = abs(jobs.outDir);
fs.mkdirSync(raw, { recursive: true });
fs.mkdirSync(out, { recursive: true });

function sh(cmd, argv) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || r.stdout || '').slice(-400)}`);
  return r.stdout;
}
const fal = (model, input, name) => sh(process.execPath, [abs('tools/fal.mjs'), model, '-j', JSON.stringify(input), raw, name]);
const found = prefix => fs.readdirSync(raw).filter(f => f.startsWith(prefix + '-')).sort().map(f => path.join(raw, f));

const cyclesPath = path.join(out, 'cycles.json');
const cycles = fs.existsSync(cyclesPath) ? JSON.parse(fs.readFileSync(cyclesPath, 'utf8')) : {};

for (const [unit, u] of Object.entries(jobs.units)) {
  if (onlyUnit && unit !== onlyUnit) continue;
  // 1. First frame. A picked base wins (<raw>/<unit>-base.png, copy the best candidate there after looking at it).
  let base = path.join(raw, `${unit}-base.png`);
  if (!fs.existsSync(base)) {
    if (flags.has('--fallback-base')) base = abs(u.fallbackBase);
    else if (flags.has('--no-gen')) { console.log(`${unit}: no base, skipped`); continue; }
    else {
      if (!found(`${unit}-basecand`).length) fal('fal-ai/nano-banana/edit', { prompt: u.basePrompt, image_urls: [`file:${abs(u.sheet)}`], num_images: 2 }, `${unit}-basecand`);
      console.log(`${unit}: base candidates made: ${found(`${unit}-basecand`).join(', ')}. Look at them, copy the best to ${base}, run again.`);
      continue;
    }
  }
  for (const [action, a] of Object.entries(u.actions)) {
    if (onlyAction && action !== onlyAction) continue;
    const name = `${unit}-${action}`;
    let clip = found(name).find(f => f.endsWith('.mp4'));
    if (!clip && !flags.has('--no-gen')) {
      fal('fal-ai/kling-video/v2.1/standard/image-to-video', { prompt: a.prompt + jobs.suffix, image_url: `file:${base}`, duration: '5', negative_prompt: 'camera movement, zoom, pan, background scenery, blur, text, extra limbs' }, name);
      clip = found(name).find(f => f.endsWith('.mp4'));
    }
    if (!clip) { console.log(`${name}: no clip`); continue; }
    // 2. Frames, cycle, sheet and webm. A forced range in the jobs file wins ("range": "a-b").
    const pargs = [abs('tools/motion/process.py'), clip, a.kind, out, name];
    if (a.range) pargs.push('--range', a.range);
    const res = JSON.parse(sh('python3', ['-I', ...pargs]).trim().split('\n').pop());
    cycles[name] = res;
    fs.writeFileSync(cyclesPath, JSON.stringify(cycles, null, 2) + '\n');
    console.log(`${name}: frames ${res.first}-${res.last} of ${res.frames}`);
  }
}

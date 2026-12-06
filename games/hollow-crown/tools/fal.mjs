#!/usr/bin/env node
// fal queue helper. The session proxy adds the credentials.
// Models seen working: fal-ai/nano-banana, fal-ai/nano-banana/edit (image_urls),
// fal-ai/flux-pro/kontext (image_url), fal-ai/flux-pro/v1.1-ultra, fal-ai/bytedance/seedream/v4/text-to-image,
// fal-ai/qwen-image, fal-ai/kling-video/v2.1/standard/image-to-video, fal-ai/veo3/fast/image-to-video.
// fal-ai/nano-banana-pro and fal-ai/flux/schnell refuse this account.
// Usage:
//   node fal.mjs <model> <input.json | -j '{...}'> <outdir> [name]
// Local file paths in any string field that start with "file:" are sent as data URIs.
// Every result media URL is downloaded into <outdir> as <name>-<n>.<ext>.
// A log line is appended to games/hollow-crown/refs/fal-log.jsonl.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
// Node's fetch uses the session proxy only with NODE_USE_ENV_PROXY=1. Re-run with it.
if (!process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ['--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status ?? 1);
}
import path from 'node:path';

const [model, inputArg, maybeJson, ...rest] = process.argv.slice(2);
if (!model || !inputArg) {
  console.error('usage: node fal.mjs <model> <input.json | -j JSON> <outdir> [name]');
  process.exit(2);
}
let input, outdir, name;
if (inputArg === '-j') { input = JSON.parse(maybeJson); [outdir, name] = rest; }
else { input = JSON.parse(fs.readFileSync(inputArg, 'utf8')); outdir = maybeJson; [name] = rest; }
outdir ||= '.';
name ||= model.replace(/[^a-z0-9]+/gi, '-');
fs.mkdirSync(outdir, { recursive: true });

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4' };
function inline(v) {
  if (typeof v === 'string' && v.startsWith('file:')) {
    const p = v.slice(5);
    return `data:${MIME[path.extname(p).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(p).toString('base64')}`;
  }
  if (Array.isArray(v)) return v.map(inline);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inline(x)]));
  return v;
}

const H = { 'Content-Type': 'application/json', Authorization: 'Key proxy' };
const sub = await fetch(`https://queue.fal.run/${model}`, { method: 'POST', headers: H, body: JSON.stringify(inline(input)) });
const s = await sub.json();
if (!s.status_url) { console.error('submit failed', sub.status, JSON.stringify(s).slice(0, 800)); process.exit(1); }
const t0 = Date.now();
for (;;) {
  await new Promise(r => setTimeout(r, 2500));
  const st = await (await fetch(s.status_url, { headers: H })).json();
  if (st.status === 'COMPLETED') break;
  if (st.status === 'FAILED' || st.error) { console.error('failed', JSON.stringify(st).slice(0, 800)); process.exit(1); }
  if (Date.now() - t0 > 15 * 60e3) { console.error('timeout', s.request_id); process.exit(1); }
}
const res = await (await fetch(s.response_url, { headers: H })).json();
if (res.detail) { console.error('error', JSON.stringify(res).slice(0, 1200)); process.exit(1); }
const urls = [];
(function walk(o) {
  if (!o || typeof o !== 'object') return;
  if (typeof o.url === 'string' && /^https?:/.test(o.url)) urls.push(o.url);
  for (const v of Object.values(o)) walk(v);
})(res);
const files = [];
for (const [i, u] of [...new Set(urls)].entries()) {
  const ext = (u.split('?')[0].match(/\.[a-z0-9]{2,4}$/i) || ['.bin'])[0];
  const f = path.join(outdir, `${name}-${i}${ext}`);
  fs.writeFileSync(f, Buffer.from(await (await fetch(u)).arrayBuffer()));
  files.push(f);
}
const logf = new URL('../refs/fal-log.jsonl', import.meta.url);
fs.appendFileSync(logf, JSON.stringify({ t: new Date().toISOString(), model, name, prompt: input.prompt, files, seed: res.seed }) + '\n');
console.log(JSON.stringify({ files, seed: res.seed, secs: Math.round((Date.now() - t0) / 1000) }));

import { createRequire } from 'node:module';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:8765/hollow-crown/?test');
await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready);
const r = await p.evaluate(() => { const hc = window.__hc; hc.scene('lane-dusk'); const ef = hc.step(1); return { endFrame: { lights: ef.lights, draws: ef.draws, gpuMs: ef.gpuMs, cpuMs: ef.cpuMs }, stats: hc.stats(), report: hc.report() }; });
console.log(JSON.stringify(r));
// events/commands growth: issue 1000 commands
const g = await p.evaluate(() => { const hc = window.__hc; for (let i = 0; i < 5000; i++) hc.command({ type: 'move', x: 1, z: 1 }); return { commands: hc.commands().length, events: hc.events(0).length }; });
console.log(JSON.stringify(g));
await b.close();

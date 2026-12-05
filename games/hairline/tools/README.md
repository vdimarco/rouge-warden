# Hairline tools

Serve the pages: `node games/hairline/tools/serve.mjs [port]` (default 8766). Pages: `/tools/viewer/`, `/tools/compare/`, `/tools/clips/`, `/tools/rooms/editor.html`.
The server maps `/engine/` to `public/hairline/engine/`, `/tools/` to this folder, `/refs/` to `games/hairline/refs/`.

| Tool | Run |
|---|---|
| Asset viewer | `/tools/viewer/index.html?rig=/engine/content/rigs/hero_side.json` (mouse moves the cyan light; keys: none) |
| Compare | `NODE_PATH=qa/browser/node_modules node games/hairline/tools/compare/compare.mjs --ref games/hairline/refs/locked/anchor.jpg --render x.png --out DIR` |
| Compare, draw a rig | same, with `--rig rig.json [--clip id --frame n --view side\|top\|3d --palette B1]` |
| Clip viewer | `/tools/clips/clips.html?rig=URL` |
| Clip check | `node games/hairline/tools/clips/clip-check.mjs rig.json` |
| Room editor | `/tools/rooms/editor.html` |
| Room validator | `node games/hairline/tools/rooms/validate-room.mjs room.json` |
| Level validator | `node games/hairline/tools/level/validate-level.mjs level.json` or `--build module.mjs --lot ID --slot N` |
| Perf HUD | `import { createPerfHud } from '.../tools/hud/perf-hud.js'` |
| Bot | `NODE_PATH=qa/browser/node_modules node games/hairline/tools/bot/bot.mjs --seeds 20` |

Tests: `node qa/hairline/tools.{mask,room,level,clips,bot}.test.mjs` and `NODE_PATH=qa/browser/node_modules node qa/hairline/tools.e2e.mjs`.

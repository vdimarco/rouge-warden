# G2c unblock: running `compare.mjs structures`

Researcher note, 2026-12-06. Scope: the G2c done-when "`compare.mjs structures`: IoU at least 0.85 on locked images; Watches 55 to 70 px, Crownstone about 90 px".
No code was changed. Everything below is in files owned by E4 (`games/hollow-crown/tools/model/*`, `tools/model.js`, `tools/model.html`; BUILD_PLAN E4 "Owns"). G2c cannot make these edits. The lead should give them to E4, or to GI if E4 is closed.

## 1. Why the command cannot run (read from the code)

1. No groups. `compare.mjs` takes `proof`, `all` or one id. `structures` matches no id, so it throws `no recipe "structures"`.
2. No game list. For `all` and for one id it reads `public/hollow-crown/game/content/models/index.json`. That file does not exist. The real lists are the ES modules `models/{heroes,units,structures}/index.js` (`IDS`, `RECIPES`). They are pure data and import in node.
3. A list alone is not enough. The viewer (`tools/model.js`) reads only part of the `ref` format that G2c uses:
   - `ref.views[view]` is read as a bare rect `[x, y, w, h]`. G2c writes objects such as `{ rect, ignore, keep, yaw, pitch, bg, tol }` (Gate, Keep, Spire). `refCrop` would destructure an object as a rect and crop nothing useful.
   - `yawOf` reads `ref.yaw[view]`. G2c writes a number (`yaw: 12`). `12['threeQuarter']` is undefined, so the viewer falls back to the default yaw. The render angle is wrong, so IoU drops.
   - `ref.keep` (rects, ellipses, polygons that limit the reference mask), `ref.locked: false` (sheet under `/_refs/`, not `/_refs/locked/`; IoU reported, not judged), `ref.stageViews` (66, 33, 0 views built with `{ stage }`), `ref.renderBg` and `ref.pool` are not read at all.
   - `SCREEN_HEIGHT.structure` is `[55, 70]` for every structure. The Crownstone target is about 90 px, and Gates, fountains and shops have no target. A Crownstone at 90 px would show "off".
4. So adding `structures` to the list now would give a run with wrong numbers, not a pass. The e2e gets 0.852 to 0.894 because it reads all of the fields above (`qa/hollow-crown/structures-models.e2e.mjs` lines 156 to 200).
   G2a and G2b hit the same wall (HISTORY: G2a `heroes`, G2b `units`). Fix it once for all three groups.

## 2. How others solve it

- Per-test comparison settings live with the test case, not in the runner. Unity's Graphics Test Framework keeps thresholds in an `ImageComparisonSettings` object per test, and names the reference image after the test (`ReferenceImageNamingStrategyType` on `[GraphicsTest]`). The runner stays generic. For us: the recipe's `ref` block is that settings object, and `compare.mjs` should read every field of it. Source: Unity Graphics Test Framework docs, ImageComparisonSettings (https://docs.unity3d.com/Packages/com.unity.testframework.graphics@8.5/api/UnityEngine.TestTools.Graphics.ImageComparisonSettings.html) and "customize a test" (https://docs.unity3d.com/Packages/com.unity.testframework.graphics@9.0/manual/build-customization/customize-a-test.html).
- Masked regions are a standard part of image checks. Playwright's `toHaveScreenshot({ mask, maxDiffPixelRatio })` paints masked areas before it diffs. Our `ignore` (paint with the background) and `keep` (only count pixels inside) are the same idea. They belong in the shared measure code, not in one package's test. Source: Playwright SnapshotAssertions (https://playwright.dev/docs/api/class-snapshotassertions).
- One measure, many entry points. Unity runs the same comparison from the editor, from player builds and from CI. Here the e2e and `compare.mjs` should call one `measureView`, so the tool and the package test cannot disagree. Our own precedent: `tools/anim/sync.mjs` writes `game/content/anim/index.json` from the files on disk (ARCHITECTURE 4, line 427). A model list can be made the same way, so nobody keeps it by hand.
- IoU is the Jaccard index of two masks, as in the PASCAL VOC rule (Everingham et al. 2010, IJCV 88). It depends on crop, angle and masks. That is why the yaw and `keep` fields must reach the tool.

## 3. Concrete steps (for E4, about half a day)

1. Groups in `compare.mjs`:
   - `which` in `heroes | units | structures`: `await import(pathToFileURL(ROOT + '/public/hollow-crown/game/content/models/' + group + '/index.js'))`.
   - Map `IDS` to `{ id, url: '/hollow-crown/game/content/models/' + group + '/' + id + '.js' }`.
   - `all` = proof + the three groups. One id searches all groups.
   - Keep `models/index.json` optional (the viewer's recipe picker). If wanted, write it with a small `tools/model/index.mjs` from the three `index.js` files, like `anim/sync.mjs`. Do not keep it by hand.
2. One view-spec reader in `tools/model.js`, used by `measureView`, `viewList` and `yawOf`:
   ```
   normView(ref, spec) -> { rect: Array.isArray(spec) ? spec : spec.rect,
     file: spec.file || ref.file, ignore: spec.ignore || ref.ignore, keep: spec.keep || null,
     yaw: spec.yaw ?? (typeof ref.yaw === 'number' ? ref.yaw : ref.yaw?.[view]) ?? DEFAULT_YAW[view],
     pitch: spec.pitch ?? ref.pitch ?? 10, bg: spec.bg || ref.bg, tol: spec.tol || ref.tol || 18 }
   ```
   Bare rects and `yaw` maps (proof, heroes, units) keep working.
3. Move the `keep` mask test (rect, `{ e }` ellipse, `{ p }` polygon with `inPoly`) from `structures-models.e2e.mjs` into `tools/model.js` as an export. Apply it to the reference mask after `objectMask`.
4. `ref.locked === false`: load from `/_refs/` + file. Report IoU, and leave it out of `pass` (fit and outline still count). This matches the e2e and BUILD_PLAN "IoU at least 0.85 on locked images".
5. `ref.stageViews`: for each stage in `STAGES` with a view, rebuild with `buildRecipe(recipe, { stage })`, measure, and save `<id>-stage<n>.png`.
6. Height target per recipe: `recipe.screenHeight` (`[min, max]`) wins over `SCREEN_HEIGHT[kind]`. G2c then sets `[85, 95]` on the Crownstones, and `null` on Gates, fountains and shops. Print "no target" when it is null.
7. Make the e2e use the shared code: `structures-models.e2e.mjs` (G2c) can call `__model.load(url)` + `__model.compare()` for the IoU part once steps 2 to 5 land. Keep its own node checks (beam, pods, passage, lift, pool rings).
8. Check: `node games/hollow-crown/tools/model/compare.mjs structures` should print the same IoU as the e2e within 0.005 per view (the same crops, angles and masks). Run `compare.mjs proof`, `heroes` and `units` too, and expect no change on proof.

## 4. Until E4 lands

- Report the done-when as "not run (tool gap E4)". Give the e2e numbers as the same measure, with the same functions (`objectMask`, `silhouetteIoU`, `paletteFit`, `outlineShare` from `tools/model.js`). G2c already did this. The critic can read `log/shots/g2c/metrics.json`.
- Lead option: change the G2c done-when to "`structures-models.e2e.mjs` IoU at least 0.85 on locked views". Then add back `compare.mjs structures` as a cross-check after step 8.
- G2c needs no change now. After step 6 it adds `screenHeight` to the two Crownstone recipes. After step 7 it can drop its copy of the mask code.

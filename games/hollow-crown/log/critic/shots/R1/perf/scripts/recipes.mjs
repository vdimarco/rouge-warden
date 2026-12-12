// CR-perf R1: triangle count and build time of every recipe at lod 0 and 1, against ARCHITECTURE 4.1 caps (hero 6k, creep 2k, structure 12k).
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { buildRecipe, validateRecipe } = await import(new URL('engine/mesh/index.js', R));
const out = [];
for (const g of ['heroes', 'units', 'structures', 'props']) {
  const { RECIPES } = await import(new URL(`game/content/models/${g}/index.js`, R));
  for (const [id, rec] of Object.entries(RECIPES)) {
    const row = { g, id };
    for (const lod of [0, 1]) {
      const a = performance.now(); let m; try { m = buildRecipe(rec, { seed: 1, lod }); } catch (e) { row['err' + lod] = e.message; continue; }
      const ms = performance.now() - a;
      const mesh = m.mesh; const tris = mesh.indices ? mesh.indices.length / 3 : (mesh.index ? mesh.index.length / 3 : (mesh.tris ?? mesh.triangles ?? NaN));
      row['tris' + lod] = Math.round(tris); row['ms' + lod] = +ms.toFixed(1);
    }
    let errs = []; try { errs = validateRecipe(rec); } catch (e) { errs = [e.message]; } row.valErr = errs.filter((e) => /triang/i.test(e)).join('; ');
    out.push(row);
  }
}
const cap = { heroes: 6000, units: 2000, structures: 12000 };
const units = new Set(['kilnguard', 'sparkslinger', 'bellows-ram', 'barkling', 'sporecaster', 'geode-beetle']);
for (const r of out) console.log([r.g, r.id, r.tris0, r.tris1, r.ms0, r.ms1, r.valErr || '', r.err0 || ''].join('\t'));
const sum = (k) => out.reduce((a, r) => a + (r[k] || 0), 0);
console.log('total build ms lod0', sum('ms0').toFixed(0), 'lod1', sum('ms1').toFixed(0));

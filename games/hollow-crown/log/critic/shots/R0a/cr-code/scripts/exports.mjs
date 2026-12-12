const root = process.argv[2];
const out = {};
for (const d of ['core','gl','render','light','mesh','anim','nav','level','sim','ai','audio','input','ui','debug']) {
  try { const m = await import(root + '/engine/' + d + '/index.js'); out[d] = Object.keys(m).sort(); }
  catch (e) { out[d] = 'ERR ' + e.message.split('\n')[0]; }
}
console.log(JSON.stringify(out));

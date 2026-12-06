// Rootfall pixel sprites. Each sprite is drawn by hand on a small grid in the Endesga 32 palette
// (lospec.com/palette-list/endesga-32), with light from the top-left. The outline is not drawn here:
// build() adds a one-pixel #181425 outline around every shape, darker than any color inside it.
// A sprite has layers, drawn in order; a layer is a grid of letters and an offset. "." is empty.
// Frames (idle, walk, attack) move whole rows of pixels by one pixel, so no frame needs a new drawing.

export const PAL = {
  r: "#be4a2f", a: "#d77643", c: "#ead4aa", t: "#e4a672", B: "#b86f50", b: "#733e39", k: "#3e2731",
  R: "#a22633", e: "#e43b44", o: "#f77622", y: "#feae34", Y: "#fee761", G: "#63c74d", g: "#3e8948",
  d: "#265c42", D: "#193c3e", u: "#124e89", U: "#0099db", C: "#2ce8f5", w: "#ffffff", l: "#c0cbdc",
  m: "#8b9bb4", n: "#5a6988", v: "#3a4466", V: "#262b44", X: "#181425", p: "#68386c", P: "#b55088",
  q: "#f6757a", s: "#e8b796", h: "#c28569",
};
export const OUTLINE = "#181425";

// legRow: the first row of the legs; split: the column between the legs. Both in the final grid.
export const HEROES = {
  bramble: {
    legRow: 25, split: 11, layers: [[0, 0, [
      "..G.G..........G.G......",
      "...bb..........bb.......",
      "..Gbb..........bbG......",
      "....bb........bb........",
      ".....bbBBBBBBbbb........",
      "......BBBBBBBbb.........",
      "......BkkkkkkBb.........",
      "......BYykBYykb.........",
      "......BBBBBBBbb.........",
      "......BBkkkkbbb.........",
      "....GGGGGGGGGgggg.......",
      "...GGGGGGGyGGggggg......",
      "..dGGggggggggggggd......",
      "..dgBBBBBbbbbbbbgd......",
      "..dgBBBBbbbbbbbbgd......",
      "..dgBBkBbbbbbkbbgd......",
      "..dgBBkBbbbbbkbbgd......",
      "..dgBBBBbbbbbbbbgd......",
      "..dgBBBkbbbbbbbbgd......",
      "..dgBBBkbbbbbkbbgd......",
      "..ddBBBBbbbbbkbbdd......",
      "...dBBBBbbbbbbbbd.......",
      "...ddBBBbbbbbbbdd.......",
      "....dBBbbbbbbbbd........",
      ".....BBbb..Bbbb.........",
      ".....BBbb..Bbbb.........",
      ".....BBbb..Bbbb.........",
      ".....BBbb..Bbbb.........",
      "....BBbbb..Bbbbb........",
      "...BBbbbb..BBbbbb.......",
      "..Bb.b.bb..Bb.b.bb......",
    ]], [12, 12, [
      "...kkkkk...",
      ".kkBBkBbkk.",
      ".kBBBkBbbk.",
      "kBBBBkBbbbk",
      "kBBBBkBbbbk",
      "kBBBBkBbbbk",
      "kBBBBkBbbbk",
      "kBBBBkBbbbk",
      ".kBBBkBbbk.",
      ".kkBBkBbkk.",
      "...kkkkk...",
    ]]],
  },
  wren: {
    legRow: 21, split: 9, layers: [[0, 0, [
      "..cc....................",
      "...cc.cc................",
      "..b.ccc.................",
      "..bBBBBBB...............",
      "..bBttttBBb.............",
      "..BtttttBbbbk...........",
      "..BtssssBbkk............",
      "..BtsksssBb.............",
      "..BtssssBbb.............",
      "...BtsssBb..............",
      "..tttGGGtbbb............",
      ".ttGGGGGGgtbb......B....",
      ".tGGGGGGGgtbb.......B...",
      ".tGGGGGGGgtbbb......b...",
      ".tGkkkykkgtbbbs.....b...",
      ".tbGGGGGGgtbbsss....b...",
      ".tbGGGGGGg.tbbs.....b...",
      ".ttGGGGGGg.tbb......b...",
      "..tGGggggg..tb......b...",
      "..tVVVVVVV..tb.....b....",
      "...VVVVVVV........B.....",
      "...VVV.VVV..............",
      "...VVV.VVV..............",
      "...VVV.VVV..............",
      "...bbb.bbb..............",
      "...bbb.bbb..............",
      "..bbbb.bbbb.............",
    ]], [13, 11, [
      "......",
      "......",
      "....cc",
      "..cc..",
      "cc....",
    ]]],
  },
  cinder: {
    legRow: 30, split: 10, layers: [[0, 0, [
      "................y.......",
      "...........k...yYy......",
      "..........kkk..oyo......",
      "........kkkkkk..o.......",
      ".......YYYYYYY..b.......",
      "......YYyyyyyYY.b.......",
      "......YyyoYyyYc.b.......",
      "......YyoYYoyyc.b.......",
      "......YyoYYoyyc.b.......",
      "......YYyooyyYc.b.......",
      ".......YYyyyYc..b.......",
      "........kkkkk...b.......",
      "....aarrrrrrrRRtb.......",
      "...aarrrrrrrrrRttt......",
      "...arrrrrrrrrrRRtb......",
      "...arrrrrrrrrrRRb.......",
      "...arrkkkykkkkRRb.......",
      "...arrrrryrrrrRRb.......",
      "..aarrrrryrrrrRRRb......",
      "..arrrrrryrrrrRRRb......",
      "..arrrrrryrrrrRRRb......",
      "..arrrrrryrrrrRRRb......",
      ".aarrrrrryrrrrRRRRb.....",
      ".arrrrrrryrrrrRRRRb.....",
      ".arrrrrrryrrrrRRRRb.....",
      ".yyyyyyyyyyyyyyyyyb.....",
      "..YyyyyyyyyyyyyyyRb.....",
      "....kk......kk....b.....",
    ]]],
  },
  moss: {
    legRow: 99, split: 10, layers: [[0, 0, [
      ".....dddddd.............",
      "...ddggggggdd......bb...",
      "..dgGGgggggggd....b..b..",
      "...dddddddddd.....b..k..",
      "....GGGGGGgg......b.kkk.",
      "..GGGGGGGGGggg....b.YGY.",
      ".GGqGGGGGGGgggg...b.GGG.",
      ".GGGGGGGGGGgqgg...b.kkk.",
      "GGGGkGGGkGGgggg..b......",
      "GGGGGGGGGGGggggd.b......",
      "GqqGGkkkGGggqqgdgb......",
      "GGGGGGGGGGGgggggGb......",
      "GGyGGGGGGGqGggggdb......",
      "GGGGGGGGGGGgggggdb......",
      "GGGGqGGGGGGgggyggdb.....",
      "GGGGGGGGGyGgggggdd.b....",
      ".GGGGGGGGGgggggggd.b....",
      ".dGGGGqGGgggqgggdd.b....",
      "..ddgggggggggggdd..b....",
      "....dddddddddddd...b....",
    ]]],
  },
  grist: {
    legRow: 22, split: 10, layers: [[8, 0, [
      "....lllll.....",
      "..llllmmmmm...",
      ".lllmmmmmmmn..",
      ".llmmmmmmmmnn.",
      "llmmmmmmmmmmnn",
      "lmmmmmnnmmmmnn",
      "lmmmmnVVnmmmnn",
      "lmmmmnVVnmmmnn",
      "lmmmmmnnmmmmnn",
      ".mmmmmmmmmmnn.",
      ".nmmmmmmmmnnn.",
      "..nnmmmmmnnn..",
      "....nnnnnn....",
    ]], [0, 0, [
      "........",
      "......wwwww.............",
      ".....wwwwwwlw...........",
      ".....ssssssss...........",
      ".....sksssksh...........",
      ".....sssssssh...........",
      ".....sbbbbbsh...........",
      "......ssssshh...........",
      "..ssbbbbbbbbbbbss.......",
      ".sssbBccccccbbbsss......",
      ".sssbBccccccbbbsss......",
      ".sssbBccccccbbbhhs......",
      ".sshbBccccccbbbhhs......",
      ".ss.bBccccccbbb.hss.....",
      ".ss.bBccccccbbb.hss.....",
      "sss.bBccccccbbb.hss.....",
      "sshh.bccccccbb..hhs.....",
      ".ss..kkkkkkkkkk..ss.....",
      ".....kkkkkkkkkk.........",
      ".....kkkk..kkkk.........",
      ".....kkkk..kkkk.........",
      ".....kkkk..kkkk.........",
      ".....kkkk..kkkk.........",
      "....bbbbb..bbbbb........",
      "....bbbbb..bbbbb........",
    ]]],
  },
  vesper: {
    legRow: 24, split: 11, layers: [[0, 7, [
      "..nnnn..........nnnn....",
      ".nmmmpp........ppmmmn...",
      "nmmcmppp......pppmcmmn..",
      "nmcVcppppp..pppppcVcmn..",
      "nmmcmppppp..pppppmcmmn..",
      "nmpppppppp..ppppppppmn..",
      ".nppccccpp..ppccccppn...",
      "..npppppVp..pVpppppn....",
      "...nppccVp..pVccppn.....",
      "....nVVVVV..VVVVVn......",
    ]], [0, 0, [
      ".......ll...ll..........",
      "........l...l...........",
      ".........l.l............",
      ".........l.l............",
      ".........lll............",
      "........lllll...........",
      "........llppl...........",
      "........lllll...........",
      ".........lll............",
      ".......uvVVVvu..........",
      "......uuVppVvuu.........",
      "......uuVVVVvuu.........",
      "......uupVVpvuu.........",
      "......uuVVVVvuu....w....",
      "......uupVVpvuu...wl....",
      "......uuVVVVvuul.wl.....",
      "......uuVppVvullwl......",
      "......uuVVVVvuu.l.......",
      ".....uuuVVVVvuuu........",
      ".....uuuVVVVvuuu........",
      ".....uuuVVVVvuuu........",
      "....uuuuVV.Vvuuuu.......",
      "....uuuuVV.VVuuuu.......",
      "........VV.VV...........",
      "........VV.VV...........",
      ".......VVV.VVV..........",
    ]]],
  },
};

// grid -> { w, h, px: Uint8 color index per cell, colors } with the outline added
export function compose(def, frame = "idle", f = 0) {
  let W = 0, H = 0;
  for (const [dx, dy, rows] of def.layers) { H = Math.max(H, dy + rows.length); for (const r of rows) W = Math.max(W, dx + r.length); }
  W += 2; H += 2; // one pixel of room for the outline on each side
  const cells = new Array(W * H).fill(null);
  for (const [dx, dy, rows] of def.layers) rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch !== "." && PAL[ch]) cells[(y + dy + 1) * W + x + dx + 1] = PAL[ch]; } });
  // frames: whole-pixel moves of the body and the legs
  const leg = (def.legRow || 99) + 1, split = (def.split || 0) + 1;
  const moved = new Array(W * H).fill(null);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H && c) moved[y * W + x] = c; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = cells[y * W + x]; if (!c) continue;
    let ny = y, nx = x;
    const isLeg = y >= leg;
    if (frame === "idle" && f === 1 && !isLeg) ny = y + 1;                     // breathe: the body sinks a pixel
    if (frame === "walk") {
      if (!isLeg && (f === 1 || f === 3)) ny = y - 1;                                   // the body rises on the passing frames
      if (isLeg && f === 1 && x < split) ny = y - 1;                                    // left foot lifts
      if (isLeg && f === 3 && x >= split) ny = y - 1;                                   // right foot lifts
    }
    if (frame === "attack" && !isLeg) nx = x + (f === 0 ? -1 : 2);                      // wind up back, then lunge forward
    put(nx, ny, c);
    if (frame === "idle" && f === 1 && !isLeg && y === leg - 1) put(x, y + 1, c);       // keep the waist joined to the legs
  }
  // the outline: every empty cell that touches a filled cell (4 ways)
  const out = moved.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (moved[y * W + x]) continue;
    if ((x > 0 && moved[y * W + x - 1]) || (x < W - 1 && moved[y * W + x + 1]) || (y > 0 && moved[(y - 1) * W + x]) || (y < H - 1 && moved[(y + 1) * W + x])) out[y * W + x] = OUTLINE;
  }
  return { w: W, h: H, cells: out };
}

export const FRAMES = { idle: 2, walk: 4, attack: 2 };

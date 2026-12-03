// Real sizes for the descent. Source: games/hairline/docs/SCALE.md. Do not invent numbers here.
// All lengths are in nm. One game pixel is "s" nm. The screen is 480 x 270 px.

export const SCREEN = Object.freeze({ w: 480, h: 270 });

// SCALE.md section 1 and 2.
export const SCALE = Object.freeze({
  hairNm: 70000,          // human hair width, 70 um
  pitchNm: 30,            // minimum metal pitch (Intel 4), 30 nm
  gatePitchNm: 50,        // contacted gate pitch (Intel 4), 50 nm
  finWidthNm: 8,          // fin width (Intel 14 nm)
  finPitchNm: 42,         // fin pitch (Intel 14 nm)
  finHeightNm: 42,        // fin height (Intel 14 nm)
  gateLenNm: 15,          // gate length used by the game
  hfo2Nm: 2,              // HfO2 skin, game value
  siCellNm: 0.543,        // silicon lattice constant
  siBondNm: 0.235,        // nearest Si-Si bond
  padNm: 25000,           // gold bond wire, 25 um
  // SCALE.md section 2: the printed ratios. The tests check the arithmetic against these.
  stated: Object.freeze({ hairPerPitch: 2300, hairPerCell: 129000, gateInCells: 28 }),
});

// SCALE.md section 3. nm per game pixel for each tier, and the carrier size (AUDIT A2: 2.0 um, 100 nm, 10 nm).
export const TIERS = Object.freeze({
  A: { view: 'side',    nmPerPx: 100,    heroNm: 2000 },
  B: { view: 'plan',    nmPerPx: 5,      heroNm: 100 },
  C: { view: 'solid',   nmPerPx: 200 / 480, heroNm: 10 },    // 200 nm across 480 px
  D: { view: 'lattice', nmPerPx: 0.05,   heroNm: 1.6 },
});

export function derived() {
  return {
    hairPerPitch: SCALE.hairNm / SCALE.pitchNm,
    hairPerCell: SCALE.hairNm / SCALE.siCellNm,
    gateInCells: SCALE.gateLenNm / SCALE.siCellNm,
  };
}

// Format a count with commas. Big numbers lose small digits. Small numbers keep one decimal.
export function fmtCount(n) {
  if (n >= 1000) return commas(Math.round(n / 10) * 10);
  if (n >= 10) return String(Math.round(n));
  return (Math.round(n * 10) / 10).toFixed(1);
}
function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

// Format a length in nm as "70 um", "100 nm", "0.5 nm".
export function fmtLength(nm) {
  if (nm >= 1000) return trim(nm / 1000) + ' um';
  return trim(nm) + ' nm';
}
function trim(v) {
  const r = v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
  return String(r);
}

// Pick a 1-2-5 ruler length (nm) so that the bar is between minPx and maxPx long.
export function niceBar(s, minPx = 56, maxPx = 160) {
  const target = Math.sqrt(minPx * maxPx) * s;
  const dec = Math.pow(10, Math.floor(Math.log10(target)));
  let best = dec, bestErr = Infinity;
  for (const m of [1, 2, 5, 10]) {
    const v = dec * m, px = v / s;
    if (px < minPx || px > maxPx) continue;
    const err = Math.abs(Math.log(v / target));
    if (err < bestErr) { bestErr = err; best = v; }
  }
  return { nm: best, px: best / s };
}

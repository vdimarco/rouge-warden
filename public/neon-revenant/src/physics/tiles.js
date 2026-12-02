// physics/tiles.js (lane H)
// Collision layer for one room: one byte per tile (contracts.TILE). Out of bounds is SOLID.
// World px, y down. Rect arguments are (left, top, width, height), right and bottom exclusive.

import { TILE as T } from '../contracts.js';
import { TILE as TS } from '../config.js';

const INV = 1 / TS;

/**
 * @typedef {object} Tiles
 * @property {number} w  width in tiles
 * @property {number} h  height in tiles
 * @property {number} pxW
 * @property {number} pxH
 * @property {Uint8Array} data  the collision bytes (row major), shared with the caller
 * @property {number} hitT   set by rayDDA: ray parameter 0..1 of the hit (1 on a miss)
 * @property {number} hitTx  set by rayDDA: tile x of the cell that was hit (-1 on a miss)
 * @property {number} hitTy
 */

/**
 * @param {number} w tiles
 * @param {number} h tiles
 * @param {Uint8Array} collision row-major bytes, length w * h (kept by reference)
 * @returns {Tiles}
 */
export function createTiles(w, h, collision) {
  if (!(collision instanceof Uint8Array) || collision.length < w * h) {
    throw new Error('createTiles: collision must be a Uint8Array of w * h bytes');
  }
  const data = collision;

  /** Blocks movement from every side. */
  function solidCell(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
    const c = data[ty * w + tx];
    return c === T.SOLID || c === T.BREAKABLE;
  }

  /** One-way top: a ONEWAY slab, or the top cell of a ladder column (G5). */
  function onewayCell(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return false;
    const c = data[ty * w + tx];
    if (c === T.ONEWAY) return true;
    if (c === T.LADDER) return ty === 0 || data[(ty - 1) * w + tx] !== T.LADDER;
    return false;
  }

  const tiles = {
    w, h, pxW: w * TS, pxH: h * TS, data,
    hitT: 1, hitTx: -1, hitTy: -1,

    /** Collision byte of tile (tx, ty). Out of bounds is SOLID. */
    at(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return T.SOLID;
      return data[ty * w + tx];
    },

    /** Collision byte under world pixel (px, py). */
    atPx(px, py) {
      return tiles.at(Math.floor(px * INV), Math.floor(py * INV));
    },

    set(tx, ty, v) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return;
      data[ty * w + tx] = v;
    },

    /** True when tile (tx, ty) blocks from every side (SOLID, BREAKABLE, out of bounds). */
    solidCell,
    /** True when tile (tx, ty) has a one-way top (ONEWAY, or the top of a ladder column). */
    onewayCell,

    solidAt(px, py) {
      return solidCell(Math.floor(px * INV), Math.floor(py * INV));
    },

    rectHitsSolid(x, y, rw, rh) {
      if (rw <= 0 || rh <= 0) return false;
      const tx0 = Math.floor(x * INV), tx1 = Math.ceil((x + rw) * INV) - 1;
      const ty0 = Math.floor(y * INV), ty1 = Math.ceil((y + rh) * INV) - 1;
      if (tx0 < 0 || ty0 < 0 || tx1 >= w || ty1 >= h) return true;
      for (let ty = ty0; ty <= ty1; ty++) {
        const row = ty * w;
        for (let tx = tx0; tx <= tx1; tx++) {
          const c = data[row + tx];
          if (c === T.SOLID || c === T.BREAKABLE) return true;
        }
      }
      return false;
    },

    /** True when the rect overlaps at least one cell whose byte equals `type` (ladder, water, hazard...). */
    rectHitsType(x, y, rw, rh, type) {
      if (rw <= 0 || rh <= 0) return false;
      let tx0 = Math.floor(x * INV), tx1 = Math.ceil((x + rw) * INV) - 1;
      let ty0 = Math.floor(y * INV), ty1 = Math.ceil((y + rh) * INV) - 1;
      if (type === T.SOLID && (tx0 < 0 || ty0 < 0 || tx1 >= w || ty1 >= h)) return true;
      if (tx0 < 0) tx0 = 0;
      if (ty0 < 0) ty0 = 0;
      if (tx1 >= w) tx1 = w - 1;
      if (ty1 >= h) ty1 = h - 1;
      for (let ty = ty0; ty <= ty1; ty++) {
        const row = ty * w;
        for (let tx = tx0; tx <= tx1; tx++) if (data[row + tx] === type) return true;
      }
      return false;
    },

    /**
     * How far the rect can move along x before it enters a solid cell.
     * Returns a signed distance between 0 and dx. The rect must be free where it starts.
     */
    sweepX(x, y, rw, rh, dx) {
      if (dx === 0) return 0;
      const ty0 = Math.floor(y * INV), ty1 = Math.ceil((y + rh) * INV) - 1;
      if (dx > 0) {
        const edge = x + rw;
        const txEnd = Math.ceil((edge + dx) * INV) - 1;
        for (let tx = Math.ceil(edge * INV); tx <= txEnd; tx++) {
          for (let ty = ty0; ty <= ty1; ty++) if (solidCell(tx, ty)) return tx * TS - edge;
        }
      } else {
        const txEnd = Math.floor((x + dx) * INV);
        for (let tx = Math.ceil(x * INV) - 1; tx >= txEnd; tx--) {
          for (let ty = ty0; ty <= ty1; ty++) if (solidCell(tx, ty)) return (tx + 1) * TS - x;
        }
      }
      return dx;
    },

    /**
     * How far the rect can move along y. On a downward move one-way tops also stop it, but only
     * rows the bottom edge was at or above before the move, and only when `feetWereAbove` is true
     * (pass false to drop through or to ignore one-ways).
     */
    sweepY(x, y, rw, rh, dy, feetWereAbove) {
      if (dy === 0) return 0;
      const tx0 = Math.floor(x * INV), tx1 = Math.ceil((x + rw) * INV) - 1;
      if (dy > 0) {
        const edge = y + rh;
        const tyEnd = Math.ceil((edge + dy) * INV) - 1;
        for (let ty = Math.ceil(edge * INV); ty <= tyEnd; ty++) {
          for (let tx = tx0; tx <= tx1; tx++) {
            if (solidCell(tx, ty) || (feetWereAbove && onewayCell(tx, ty))) return ty * TS - edge;
          }
        }
      } else {
        const tyEnd = Math.floor((y + dy) * INV);
        for (let ty = Math.ceil(y * INV) - 1; ty >= tyEnd; ty--) {
          for (let tx = tx0; tx <= tx1; tx++) if (solidCell(tx, ty)) return (ty + 1) * TS - y;
        }
      }
      return dy;
    },

    /**
     * Amanatides-Woo grid walk from (x0, y0) to (x1, y1). Stops at the first solid cell.
     * out = hit x, hit y, nx, ny. The normal follows the contract: x right, y UP
     * (a ray travelling down the screen that lands on a floor gets ny = +1).
     * A start inside a solid cell hits at once with normal (0, 0).
     * On a miss out = x1, y1, 0, 0. One-way slabs, ladders, hazards and water do not stop the ray.
     * Also sets tiles.hitT, tiles.hitTx, tiles.hitTy.
     */
    rayDDA(x0, y0, x1, y1, out) {
      let tx = Math.floor(x0 * INV), ty = Math.floor(y0 * INV);
      if (solidCell(tx, ty)) {
        out[0] = x0; out[1] = y0; out[2] = 0; out[3] = 0;
        tiles.hitT = 0; tiles.hitTx = tx; tiles.hitTy = ty;
        return true;
      }
      const dx = x1 - x0, dy = y1 - y0;
      const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
      const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
      const tDeltaX = stepX !== 0 ? TS / Math.abs(dx) : Infinity;
      const tDeltaY = stepY !== 0 ? TS / Math.abs(dy) : Infinity;
      let tMaxX = stepX > 0 ? ((tx + 1) * TS - x0) / dx : stepX < 0 ? (tx * TS - x0) / dx : Infinity;
      let tMaxY = stepY > 0 ? ((ty + 1) * TS - y0) / dy : stepY < 0 ? (ty * TS - y0) / dy : Infinity;
      // Out of bounds is solid, so the walk always ends; the guard only covers NaN input.
      for (let guard = w + h + 8; guard > 0; guard--) {
        let t, side;
        if (tMaxX < tMaxY) {
          t = tMaxX; if (!(t <= 1)) break;
          tx += stepX; tMaxX += tDeltaX; side = 0;
        } else {
          t = tMaxY; if (!(t <= 1)) break;
          ty += stepY; tMaxY += tDeltaY; side = 1;
        }
        if (solidCell(tx, ty)) {
          out[0] = x0 + dx * t; out[1] = y0 + dy * t;
          if (side === 0) { out[2] = -stepX; out[3] = 0; } else { out[2] = 0; out[3] = stepY; }
          tiles.hitT = t; tiles.hitTx = tx; tiles.hitTy = ty;
          return true;
        }
      }
      out[0] = x1; out[1] = y1; out[2] = 0; out[3] = 0;
      tiles.hitT = 1; tiles.hitTx = -1; tiles.hitTy = -1;
      return false;
    },
  };
  return tiles;
}

// Unit marks (R4 P4A, M-SIZE): two marks that let a player find a hero and tell the sides apart.
// - Team outline: a unit's own 1 px outline (the unit outline pixels of the composite) takes a dark color of
//   its team, viewer-relative (ally steel teal, enemy crimson; the player's hero keeps ink). Colors are
//   palette colors present in every place palette, so the frame keeps its color count.
// - Hidden hero: where a building, prop or tree hides part of a hero, the inner edge of the hidden part of
//   its silhouette is drawn as a 1 px dashed line: the bar color of its team (self yellow, ally green, enemy
//   red) on every other pixel and ink between, so it reads on light and dark occluders.
//   The heroes are drawn again into their own id and depth target (the G-buffer's vertex shader, read only);
//   a pixel is hidden where the scene depth is nearer than the hero's and the scene there is not a unit.
//   On Low (R4 P4A fix, perf) there is no second hero draw: each hero is a capsule (its feet, height and
//   half width on the low-res grid, the depth of its body's front), and the capsule's edge is the line.
// Sources: the "see-through silhouette" of action RPGs and MOBAs drawn with a second depth-tested pass of the
// occluded character (the ZTest Greater method in the Unity ShaderLab docs, "Pass: depth testing"; Diablo III's
// occluded-hero outline). Here it is a 1 px edge on the pixel grid, not a fill, so the occluder still reads.
// Team rims: the team-colored selection outline of top-down strategy games (StarCraft, Warcraft III); here it
// replaces the unit's ink outline with a dark team color, never a second line.
import { program, target, tex2D, track } from '../gl/index.js';
import { hex } from '../core/color.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';
import { HERO_VS, HERO_FS, MARKS_VS, MARKS_FS, MAX_HERO_PROXY } from './shaders/unitmarks.glsl.js';
import { MAX_CLEAN_RECTS } from './shaders/composite.glsl.js';

// Team outline colors (ally, enemy, self) and hidden-hero colors (no team, ally, enemy, self).
// null for self: the player's hero keeps its ink outline (its own ring and yellow bar mark it).
export const TEAM_RIM = { ally: '#2f6a8a', enemy: '#7a1f24', self: null };
// Darker step of each team line (track U, 2026-12-14; palette colours in every place palette): taken where the
// team colour would be lighter than the unit's inside or the ground just outside (render.e2e outline rule,
// LOCKED "Outlines": a line is never lighter than what it separates). Ally navy, enemy dark terracotta.
export const TEAM_RIM_DARK = { ally: '#1f3a5a', enemy: '#5a2e22' };
export const HIDDEN_LINE = { none: '#fff1c9', ally: '#5fd85f', enemy: '#ff4b4b', self: '#ffe066' };

export function createUnitMarks(gl) {
  let heroProg, marksProg, vao, heroT = null, teamTex = null;
  const team = new Uint8Array(256 * 4);
  const rects = new Float32Array(MAX_CLEAN_RECTS * 4);
  const rim = new Float32Array(9), rimD = new Float32Array(6), hid = new Float32Array(12);
  const pb = new Float32Array(MAX_HERO_PROXY * 4), pi = new Float32Array(MAX_HERO_PROXY * 4);
  let pn = 0, proxy = false;
  const put = (arr, k, c) => { const v = hex(c); arr[k * 3] = v[0]; arr[k * 3 + 1] = v[1]; arr[k * 3 + 2] = v[2]; };
  ['ally', 'enemy'].forEach((n, k) => { put(rim, k, TEAM_RIM[n]); put(rimD, k, TEAM_RIM_DARK[n]); });
  ['none', 'ally', 'enemy', 'self'].forEach((n, k) => put(hid, k, HIDDEN_LINE[n]));
  const bindTex = (unit, name, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(marksProg.u[name], unit);
  };
  const M = {
    heroes: 0,
    build() {
      heroProg = program(gl, HERO_VS, HERO_FS, { name: 'hero-id' });
      heroProg.block('Frame', FRAME_BINDING);
      marksProg = program(gl, MARKS_VS, MARKS_FS, { name: 'unit-marks' });
      marksProg.block('Frame', FRAME_BINDING);
      vao = track(gl, 'vao', gl.createVertexArray());
      teamTex = tex2D(gl, { w: 256, h: 1, format: 'rgba8', data: team, filter: 'nearest', wrap: 'clamp' });
      heroT = null;
    },
    resize(w, h) {
      if (heroT && !gl.isContextLost()) {
        for (const c of heroT.color) gl.deleteTexture(c.tex);
        if (heroT.depth) gl.deleteTexture(heroT.depth.tex);
        gl.deleteFramebuffer(heroT.fb);
      }
      heroT = target(gl, { w, h, color: ['rgba8'], depth: 24 });
    },
    // U: the renderer's unit table (n, id, team, flags). heroFlag: the hero flag bit.
    setTeams(U, heroFlag) {
      team.fill(0);
      for (let j = 0; j < U.n; j++) {
        const o = U.id[j] * 4;
        team[o] = U.team[j];
        if (U.flags[j] & heroFlag) team[o + 1] = 1;
      }
      teamTex.upload(team);
    },
    isHero: (id) => team[id * 4 + 1] === 1,
    // Low: heroes as capsules. list: [cx, feetY, radius, height, depth, team, id] per hero (low-res px).
    setProxies(list, n) {
      proxy = true; pn = Math.min(n, MAX_HERO_PROXY); M.heroes = pn;
      for (let k = 0; k < pn; k++) {
        const o = k * 7;
        pb[k * 4] = list[o]; pb[k * 4 + 1] = list[o + 1]; pb[k * 4 + 2] = list[o + 2]; pb[k * 4 + 3] = list[o + 3];
        pi[k * 4] = list[o + 4]; pi[k * 4 + 1] = list[o + 5]; pi[k * 4 + 2] = list[o + 6]; pi[k * 4 + 3] = 0;
      }
    },
    // Draw the groups in ids (the hero meshes) into the hero target. gb: the G-buffer pass (drawGroups).
    drawHeroes(gb, groups, ids, viewProj, bonesTex, stats) {
      proxy = false;
      heroT.bind();
      heroT.clear([0, 0, 0, 0]);
      M.heroes = ids.length;
      if (!ids.length) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gb.drawGroups(heroProg, groups, ids, viewProj, bonesTex, stats, false, true, 0, false);
      gl.disable(gl.DEPTH_TEST);
    },
    // dst: framebuffer over the final color only. t: { normal, depth, edges, lit } textures (lit: the lit colour the
    // composite read); boxes as the unit cleanup's.
    draw(dst, t, boxes, n, o, stats) {
      if (!n || (!o.rims && !o.hidden && !o.halo)) return;
      dst.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(marksProg.prog);
      bindTex(0, 'uNrm', t.normal); bindTex(1, 'uDepthTex', t.depth); bindTex(2, 'uEdge', t.edges);
      bindTex(3, 'uTeam', teamTex.tex); bindTex(4, 'uHeroId', heroT.color[0].tex); bindTex(5, 'uHeroDepth', heroT.depth.tex);
      bindTex(6, 'uLit', t.lit || t.normal);
      bindTex(7, 'uIdx', t.idx || t.normal); bindTex(8, 'uPalCol', t.pal || t.normal);
      rects.set(boxes.subarray(0, n * 4));
      gl.uniform4fv(marksProg.u.uRects, rects);
      gl.uniform2f(marksProg.u.uSize, dst.w, dst.h);
      gl.uniform3fv(marksProg.u.uRim, rim);
      gl.uniform3fv(marksProg.u.uRimD, rimD);
      gl.uniform1i(marksProg.u.uHasLit, t.lit ? 1 : 0);
      gl.uniform1i(marksProg.u.uHasIdx, t.idx && t.pal ? 1 : 0);
      gl.uniform3fv(marksProg.u.uHid, hid);
      gl.uniform3i(marksProg.u.uOn, o.rims ? 1 : 0, o.hidden && M.heroes ? (proxy ? 2 : 1) : 0, o.halo ? 1 : 0);
      if (proxy && pn) { gl.uniform4fv(marksProg.u.uHB, pb); gl.uniform4fv(marksProg.u.uHI, pi); }
      gl.uniform1i(marksProg.u.uHN, proxy ? pn : 0);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, n * 6);
      gl.bindVertexArray(null);
      if (stats) stats.draws++;
    },
    get heroTarget() { return heroT; },
  };
  return M;
}

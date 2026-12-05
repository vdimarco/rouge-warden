// Three-quarter hero for the solid view (round 5). Pure code: runs in node.
//
// The solid view is a 2:1 dimetric picture (screen x = x - z, screen y = (x + z) / 2 - up). Round 4 drew the hero
// as a flat front elevation, so it had no top and no side and did not sit in that world. Here the hero is built
// from boxes that are square to the world axes, and each box is drawn as the three faces the camera sees:
// the top, the +z face (left on the screen) and the +x face (right on the screen). So the head shows its top,
// its face and one side, as in refs/locked/transistor3d.jpg and the left figure of refs/locked/hero_sheet.jpg.
//
// Four facings. The hero looks along a world axis:
//   0 = +x (to the lower right on the screen, the visor is on the right face)
//   1 = +z (to the lower left, the visor is on the left face)
//   2 = -x (to the upper left, we see the back and the left side)
//   3 = -z (to the upper right, we see the back and the right side)
// Facings 0 and 1 show the visor. The view starts in facing 0.
//
// The body is given in the hero's own frame: f (forward), r (to its right hand), u (up), in px, feet centre at 0.
// The rig hero_3d (anim/data/rig_hero_3d.js) still owns the bones, the clips, the chains and the boxes. This file
// reads a pose of that rig as a few numbers (readHero3D) and draws its own boxes:
//   footL, footR   -z is the stride (px ahead), y above the hip drop is the lift
//   foreArmL/R     the end of the fore arm, -z = how far the hand is ahead
//   hip            y - 7 is the bob. The pitch of its matrix is the tumble of the roll (a quarter turn is one pose)
// Source: box characters of isometric pixel games (each box drawn as three flat faces, one tone per face). No
// single sheet was adapted. The design is refs/locked/hero_sheet.jpg. The projection is the one of views/solid.js.
//
// No per-frame garbage: the records, their point arrays and the light records are made once and reused.
// A caller must not keep a record across two build calls.

const BODY = Object.freeze(['outline', 'noglow', 'noshadow']);
const FLAT = Object.freeze(['noglow', 'noshadow']);

// Forward and right unit vectors (world x, z) of the four facings. Right is forward turned a quarter clockwise
// seen from above, so a hero that looks at the camera has its right hand on the left of the screen.
const FX = [1, 0, -1, 0], FZ = [0, 1, 0, -1];
const RX = [0, -1, 0, 1], RZ = [1, 0, -1, 0];

export const HERO3D_FACINGS = 4;
// Sizes in px (round 6). w: the widest part on the screen (the head). The head box is 14 across, 10 deep and 10
// high: on the screen its top face is 12 px high and its side faces 10, so the head is 16 px high at its two
// outer corners and 22 at the middle column. Under it 15 px of torso and legs show (the torso is 10 high, a leg 8
// with its sole). `tall` is the figure on the screen without the antenna, from the far corner of the head top to
// the near corner of the soles. `antenna` is the height of the top of the pipe over the feet centre.
export const HERO3D_SIZE = Object.freeze({ w: 24, head: [14, 10, 10], torso: [10, 6, 10], leg: 8, top: 28, antenna: 36, tall: 37, body: 15 });

// The facing for a move on the floor (world vx, vz in px/s). Keeps `prev` under `min` px/s and on a diagonal
// that has prev as one of its two axes; other diagonals are settled below.
export function hero3dFacing(vx, vz, prev = 0, min = 12) {
  const ax = Math.abs(vx), az = Math.abs(vz);
  if (ax < min && az < min) return prev;
  const fx = vx > 0 ? 0 : 2, fz = vz > 0 ? 1 : 3;
  if (ax > az * 1.25) return fx;
  if (az > ax * 1.25) return fz;
  // A diagonal on the floor. The keys follow the screen (game/hero.js keyAxes), so a straight move on the screen
  // is a diagonal here: right is (+x, -z), down (+x, +z). Keep prev when it is one of the two. Else face the
  // camera (facing 0 or 1) when one of the two does. Else (down, up) turn by one step from prev.
  if (prev === fx || prev === fz) return prev;
  const fFront = fx === 0 || fx === 1, zFront = fz === 0 || fz === 1;
  if (fFront !== zFront) return fFront ? fx : fz;
  return ((fz - prev + 4) % 4 === 1 || (prev - fz + 4) % 4 === 1) ? fz : fx;
}

// Where to put the centre of a poly record so the renderer draws its points where they are.
// The renderer snaps the centre of every shape by the parity of its size: a centre on whole px for an even size,
// on half px for an odd size. The size of a poly is twice its largest point distance from the centre, rounded.
// So a poly whose centre is on whole px but whose size is odd is drawn half a px off: its edges then run through
// pixel centres, and two faces that share an edge leave holes along it. This picks a centre near the middle of
// the bounds that the snap leaves alone. xs, ys: the points (screen px). Result in out.x, out.y. No allocation.
const OFFS = [0, 0, 1, 0, 0, 1, -1, 0, 0, -1, 1, 1, -1, -1, 1, -1, -1, 1, 2, 0, 0, 2, -2, 0, 0, -2, 2, 1, 1, 2, -2, -1, -1, -2];
export function polyCentre(xs, ys, n, out) {
  let mnx = xs[0], mxx = xs[0], mny = ys[0], mxy = ys[0];
  for (let i = 1; i < n; i++) { if (xs[i] < mnx) mnx = xs[i]; if (xs[i] > mxx) mxx = xs[i]; if (ys[i] < mny) mny = ys[i]; if (ys[i] > mxy) mxy = ys[i]; }
  const bx = Math.round((mnx + mxx) / 2), by = Math.round((mny + mxy) / 2);
  for (let k = 0; k < OFFS.length; k += 2) for (let half = 0; half < 1; half += 0.5) {
    const cx = bx + OFFS[k] + half, cy = by + OFFS[k + 1] + half;
    let m = 1;
    for (let i = 0; i < n; i++) { const d = Math.hypot(xs[i] - cx, ys[i] - cy); if (d > m) m = d; }
    const f = m * 2 + 0.5, fl = Math.floor(f), fr = f - fl;
    if (fr < 0.03 || fr > 0.97) continue;            // too near a change of parity for the float maths of the shader
    if ((fl % 2 === 1) === (half === 0.5)) { out.x = cx; out.y = cy; return out; }
  }
  out.x = bx; out.y = by;
  return out;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (d) => { let a = d % 360; if (a < 0) a += 360; return a; };
const Q0 = { sL: 0, sR: 0, liftL: 0, liftR: 0, aL: 0, aR: 0, bob: 0, quarter: 0, crouch: 0, tumble: 0, phase: 0, lean: 0 };

// The pose numbers the draw uses (whole px). `out` is reused.
export function readHero3D(pose, out = Q0) {
  const b = pose.bones;
  const hip = b.hip, m = hip.m;
  const th = m ? Math.atan2(-m[5], m[4]) * 180 / Math.PI : 0;      // pitch of the hip: 0 standing, negative in a forward roll
  const a = wrap(-th);
  out.tumble = a;
  out.quarter = Math.floor((a + 45) / 90) % 4;
  // Where the turn is inside its quarter: -0.5 (the box stands on its rear edge) to 0.5 (on its front edge).
  let ph = (a - out.quarter * 90) / 90; if (ph > 2) ph -= 4;
  out.phase = ph;
  out.crouch = out.quarter === 0 && a > 8 && a < 352 ? 2 : 0;
  const drop = out.quarter === 0 && !out.crouch ? hip.y - 7 : 0;
  out.bob = clamp(Math.round(drop), -2, 2);
  out.sL = clamp(Math.round(-b.footL.z), -3, 3); out.sR = clamp(Math.round(-b.footR.z), -3, 3);
  out.liftL = clamp(Math.round(b.footL.y - drop), 0, 2); out.liftR = clamp(Math.round(b.footR.y - drop), 0, 2);
  const hand = (w) => (w.m ? -(w.z - 5 * w.m[7]) : -w.z);
  out.aL = clamp(Math.round(hand(b.foreArmL)), -3, 3); out.aR = clamp(Math.round(hand(b.foreArmR)), -3, 3);
  // The lean of the body: the head is ahead of the hip in an attack (2 px) and behind it when hurt (-2 px).
  out.lean = out.quarter === 0 && !out.crouch && b.head ? clamp(Math.round(-b.head.z), -2, 2) + 0 : 0;   // + 0: never -0
  return out;
}

// Colours. `line` is the outline. `edge` is the highlight on the near edges of the top of the head. `brown` is the
// trim (soles, cuffs, the base of the torso, the rivets of the back panel). `pipeD` is the shade side of the copper
// pipe. `flash` is the white of a hit frame, `off` the visor when it is dark (stun). The defaults are shared
// colours, so the hero can be drawn in any biome. A biome that has browns passes them (the solid view passes B1
// browns, as views/side.js does for the side rig).
export const HERO3D_COLORS = Object.freeze({
  line: '#1a1220', edge: '#ffffff', top: '#fff3c8', lit: '#f2e6d0', shade: '#c9b79a', dark: '#6e5f52', brown: '#6e5f52',
  bezel: '#1a1220', visor: '#5ff3ff', core: '#e8ffff', pipe: '#d9772c', pipeD: '#6e5f52', tip: '#ffb23d', tipCore: '#fff3c8',
  flash: '#ffffff', off: '#6e5f52',
});

export function createHero3D(colors = {}) {
  const C = { ...HERO3D_COLORS, ...colors };
  // One flat ramp per colour: the first entry is the outline colour, the others are the colour itself, so the
  // face keeps its tone in any light. Form comes from which tone a face has, not from the light pass or a dither.
  const ramp = (c) => Object.freeze([C.line, c, c, c]);
  // A tone set is [top, +z face (left on the screen, lit), +x face (right on the screen, in shade)].
  const T = {
    shell: [ramp(C.top), ramp(C.lit), ramp(C.shade)],
    under: [ramp(C.lit), ramp(C.shade), ramp(C.dark)],       // in the shade of the head: one tone down
    brown: [ramp(C.brown), ramp(C.brown), ramp(C.brown)],
    dark: [ramp(C.dark), ramp(C.dark), ramp(C.dark)],
    bezel: [ramp(C.bezel), ramp(C.bezel), ramp(C.bezel)],
    visor: [ramp(C.visor), ramp(C.visor), ramp(C.visor)],
    core: [ramp(C.core), ramp(C.core), ramp(C.core)],
    pipe: [ramp(C.pipe), ramp(C.pipe), ramp(C.pipeD)],
    edge: [ramp(C.edge), ramp(C.edge), ramp(C.edge)],
    tip: [ramp(C.tipCore), ramp(C.tip), ramp(C.tip)],
    off: [ramp(C.off), ramp(C.off), ramp(C.off)],
  };
  const WHITE = ramp(C.flash);
  const E_VISOR = Object.freeze({ color: C.visor, k: 1 });
  const E_CORE = Object.freeze({ color: C.core, k: 1 });
  const E_TIP = Object.freeze({ color: C.tip, k: 0.7 });

  // Record pool.
  const pool = [], out = [];
  let used = 0;
  // Draw state of one build call.
  let ox = 0, oy = 0, zBase = 0, fc = 0, sq = 1, sqx = 1, flash = false, stun = false, time = 0;
  let partId = '', partMask = BODY, partEmis = null;

  function rec() {
    let r = pool[used];
    if (!r) { r = pool[used] = { type: 'poly', x: 0, y: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0], ramp: null, step: 128, normalMode: 'flat', z: 0, mask: BODY, id: '', face: '', emissive: null }; }
    used++;
    out.push(r);
    return r;
  }
  // A quad from four world points (x, z, up) relative to the feet. Its centre is set by polyCentre.
  // Every record of the hero has the same z. So the renderer draws them in the order they are made (a later
  // record wins), and the outline pass draws one line round the whole figure and none inside it.
  // In a hit frame (flash) every face is white and nothing glows.
  const qx = [0, 0, 0, 0], qy = [0, 0, 0, 0], qc = { x: 0, y: 0 };
  function quad(face, tone) {
    polyCentre(qx, qy, 4, qc);
    const r = rec();
    r.x = ox + qc.x; r.y = oy + qc.y;
    for (let i = 0; i < 4; i++) { r.pts[i * 2] = qx[i] - qc.x; r.pts[i * 2 + 1] = qy[i] - qc.y; }
    r.ramp = flash ? WHITE : tone; r.z = zBase; r.mask = partMask; r.id = partId; r.face = face; r.emissive = flash ? null : partEmis;
    return r;
  }
  const pt = (i, x, z, u) => { qx[i] = (x - z) * sqx; qy[i] = (x + z) / 2 - u * sq; };
  // A rectangle in screen px relative to the feet (y down): the antenna and the stun marks are flat, so a 2 px
  // pipe is 2 px in every facing.
  function rect(x0, y0, x1, y1, tone) {
    qx[0] = x0 * sqx; qy[0] = y0 * sq; qx[1] = x1 * sqx; qy[1] = y0 * sq; qx[2] = x1 * sqx; qy[2] = y1 * sq; qx[3] = x0 * sqx; qy[3] = y1 * sq;
    return quad('flat', tone);
  }

  // Local box (f0..f1, r0..r1) to world extents. Result in wx0, wx1, wz0, wz1.
  let wx0 = 0, wx1 = 0, wz0 = 0, wz1 = 0;
  function extents(f0, f1, r0, r1) {
    const ax = f0 * FX[fc] + r0 * RX[fc], bx = f1 * FX[fc] + r1 * RX[fc];
    const az = f0 * FZ[fc] + r0 * RZ[fc], bz = f1 * FZ[fc] + r1 * RZ[fc];
    wx0 = Math.min(ax, bx); wx1 = Math.max(ax, bx); wz0 = Math.min(az, bz); wz1 = Math.max(az, bz);
  }
  const part = (id, mask = BODY, emis = null) => { partId = id; partMask = mask; partEmis = emis; };

  // A box as its three seen faces. tones = [top, left, right].
  function box(f0, f1, r0, r1, u0, u1, tones) {
    if (u1 <= u0) return;
    extents(f0, f1, r0, r1);
    pt(0, wx0, wz0, u1); pt(1, wx1, wz0, u1); pt(2, wx1, wz1, u1); pt(3, wx0, wz1, u1); quad('top', tones[0]);
    pt(0, wx0, wz1, u1); pt(1, wx1, wz1, u1); pt(2, wx1, wz1, u0); pt(3, wx0, wz1, u0); quad('left', tones[1]);
    pt(0, wx1, wz0, u1); pt(1, wx1, wz1, u1); pt(2, wx1, wz1, u0); pt(3, wx1, wz0, u0); quad('right', tones[2]);
  }
  // A flat patch on a side of the body. `side` is the way that side looks, in the hero's frame: 0 forward,
  // 1 right, 2 back, 3 left. `plane` is the distance of that side from the body axis. a0..a1 run along the side
  // (r for the front and the back, f for the two flanks), u0..u1 up. Nothing is drawn when the camera does not
  // see that side. Returns true when it was drawn.
  function patch(side, plane, a0, a1, u0, u1, tones) {
    const k = (fc + side) & 3;                      // the world way of that side: 0 +x, 1 +z, 2 -x, 3 -z
    if (k > 1 || u1 <= u0 || a1 <= a0) return false;
    if (side === 0 || side === 2) { const p = side === 0 ? plane : -plane; extents(p, p, a0, a1); } else { const p = side === 1 ? plane : -plane; extents(a0, a1, p, p); }
    if (k === 0) { pt(0, wx1, wz0, u1); pt(1, wx1, wz1, u1); pt(2, wx1, wz1, u0); pt(3, wx1, wz0, u0); quad('right', tones[2]); } else { pt(0, wx0, wz1, u1); pt(1, wx1, wz1, u1); pt(2, wx1, wz1, u0); pt(3, wx0, wz1, u0); quad('left', tones[1]); }
    return true;
  }
  // The same patch on all four sides of a box f0..f1, r0..r1 (a band round it). Only the two seen sides are drawn.
  function band(f0, f1, r0, r1, u0, u1, tones) {
    patch(0, f1, r0, r1, u0, u1, tones); patch(2, -f0, r0, r1, u0, u1, tones);
    patch(1, r1, f0, f1, u0, u1, tones); patch(3, -r0, f0, f1, u0, u1, tones);
  }
  // A flat patch on a level face at height u.
  function patchTop(f0, f1, r0, r1, u, tones) {
    if (f1 <= f0 || r1 <= r0) return;
    extents(f0, f1, r0, r1);
    pt(0, wx0, wz0, u); pt(1, wx1, wz0, u); pt(2, wx1, wz1, u); pt(3, wx0, wz1, u); quad('top', tones[0]);
  }
  // Depth of a point of the body toward the camera, in px (x + z).
  const depth = (f, r) => f * (FX[fc] + FZ[fc]) + r * (RX[fc] + RZ[fc]);

  // ------------------------------------------------------------------------------------------- the standing hero
  // Heights (px): sole 0 to 1, leg to 8, torso 8 to 18, head 18 to 28, the antenna pipe to 36.
  // Order of the parts, far to near: the far arm, the far leg, the near leg, the torso, the near arm, the head
  // (it hangs over all of them), the antenna.
  // Each limb is drawn from the floor up: a box covers the top face of the box under it.
  // The legs are two blocks, 3 px each, 2 px apart. `far` is the leg away from the camera: we look into the gap
  // at its inner face, which is in the dark tone, so the gap reads as a dark line between two legs.
  function leg(id, rc, stride, lift, up, far) {
    part('sole' + id);
    box(stride - 2, stride + 2, rc - 1.5, rc + 1.5, lift, lift + 1, T.brown);
    part('leg' + id);
    box(stride - 2, stride + 2, rc - 1.5, rc + 1.5, lift + 1, 8 + up, T.shell);
    if (far) { part('legGap', FLAT); patch(rc < 0 ? 1 : 3, 1.5 - Math.abs(rc) + 0, stride - 2, stride + 2, lift, 8 + up, T.dark); }
  }
  // An arm: a sleeve in the shade tone (it hangs under the head), a brown cuff band and a gripper hand. It is
  // 2 px thick and stands 1 px clear of the torso, 1 px outside the flank of the head.
  function arm(id, rc, swing, up, ln) {
    const h1 = Math.round(swing / 2) + ln;
    part('hand' + id);
    box(swing + ln - 1, swing + ln + 1, rc - 1, rc + 1, 8 + up, 10 + up, T.shell);
    part('cuff' + id);
    box(h1 - 1, h1 + 1, rc - 1, rc + 1, 10 + up, 11 + up, T.brown);
    part('fore' + id);
    box(h1 - 1, h1 + 1, rc - 1, rc + 1, 11 + up, 14 + up, T.under);
    part('arm' + id);
    box(ln - 1, ln + 1, rc - 1, rc + 1, 14 + up, 18 + up, T.under);
  }
  function stand(q) {
    const up = q.bob - q.crouch;
    const ln = q.lean, lt = Math.round(q.lean / 2);  // the head leans `lean` px, the torso half of it
    const nearR = depth(0, 1) > 0;                   // the right hand side is the one toward the camera
    if (nearR) { arm('L', -7, q.aL, up, lt); leg('L', -2.5, q.sL, q.liftL, up, true); leg('R', 2.5, q.sR, q.liftR, up, false); } else { arm('R', 7, q.aR, up, lt); leg('R', 2.5, q.sR, q.liftR, up, true); leg('L', -2.5, q.sL, q.liftL, up, false); }
    // Torso: a box with a brown base row, a chest slot in front, and on the back a panel with a dark port and
    // four rivets (hero_sheet.jpg, back view).
    part('torsoBase');
    box(lt - 3, lt + 3, -5, 5, 8 + up, 9 + up, T.brown);
    part('torso');
    box(lt - 3, lt + 3, -5, 5, 9 + up, 18 + up, T.shell);
    part('slot', FLAT);
    patch(0, lt + 3, -2, 2, 13 + up, 14 + up, T.bezel);
    part('port', FLAT);
    patch(2, 3 - lt, -2, 2, 10 + up, 12 + up, T.bezel);
    part('portLip', FLAT);
    patch(2, 3 - lt, -2, 2, 12 + up, 13 + up, T.dark);
    part('rivet', FLAT);
    for (let i = 0; i < 4; i++) { const r0 = i & 1 ? 3 : -4, u0 = (i & 2 ? 15 : 10) + up; patch(2, 3 - lt, r0, r0 + 1, u0, u0 + 1, T.brown); }
    if (nearR) arm('R', 7, q.aR, up, lt); else arm('L', -7, q.aL, up, lt);
    head(up, ln);
    antenna(28 + up, ln);
    if (stun) marks(28 + up, ln);
  }
  function head(up, ln) {
    const u0 = 18 + up, u1 = 28 + up, f0 = ln - 5, f1 = ln + 5;
    part('head');
    box(f0, f1, -7, 7, u0, u1, T.shell);
    part('headEdge', FLAT);                          // a 1 px highlight along the two near edges of the top face
    extents(f0, f1, -7, 7);
    { const a0 = wx0, a1 = wx1, b0 = wz0, b1 = wz1;
      pt(0, a0, b1 - 1, u1); pt(1, a1, b1 - 1, u1); pt(2, a1, b1, u1); pt(3, a0, b1, u1); quad('top', T.edge[0]);
      pt(0, a1 - 1, b0, u1); pt(1, a1, b0, u1); pt(2, a1, b1, u1); pt(3, a1 - 1, b1, u1); quad('top', T.edge[0]); }
    part('headBase', FLAT);                          // a darker row along the lower edge of the head
    band(f0, f1, -7, 7, u0, u0 + 1, T.under);
    // The visor panel fills most of the face: a dark bezel, the cyan panel, a brighter core bar. In a stun the
    // panel is dark for 8 ticks of every 16.
    const dark = stun && ((time >> 3) & 1) === 0;
    part('bezel', FLAT);
    patch(0, f1, -6, 6, u0 + 1, u1 - 1, T.bezel);
    part('visor', FLAT, dark ? null : E_VISOR);
    patch(0, f1, -5, 5, u0 + 2, u1 - 2, dark ? T.off : T.visor);
    if (!dark) { part('visorCore', FLAT, E_CORE); patch(0, f1, -3, 3, u0 + 4, u1 - 4, T.core); }
    // One ear slot on each flank, two vent slots on the back.
    part('earR', FLAT); patch(1, 7, ln, ln + 1, u0 + 4, u0 + 7, T.bezel);
    part('earL', FLAT); patch(3, 7, ln, ln + 1, u0 + 4, u0 + 7, T.bezel);
    part('ventL', FLAT); patch(2, -f0, -4, -3, u0 + 4, u0 + 7, T.bezel);
    part('ventR', FLAT); patch(2, -f0, 3, 4, u0 + 4, u0 + 7, T.bezel);
  }
  // The antenna stands on the top face (hero_sheet.jpg): a dark collar, a 2 px copper pipe 4 px up, a bend, 4 px
  // forward, and the amber tip as the last 2 by 2 px. It is drawn flat on the screen, so the pipe is 2 px wide in
  // every facing. "Forward" on the screen is 2 px sideways for each px down (toward the camera) or up (away).
  function antenna(u, ln) {
    const dx = FX[fc] - FZ[fc], dy = FX[fc] + FZ[fc] > 0 ? 1 : -1;   // one step of the bend: 2 px sideways, 1 px down or up
    const cx = ln * dx, cy = -u + (ln * (FX[fc] + FZ[fc])) / 2 | 0;
    part('collar');
    rect(cx - 2, cy - 2, cx + 2, cy, T.dark[0]);
    part('antenna');
    rect(cx - 1, cy - 6, cx + 1, cy - 2, T.pipe[0]);
    rect(cx, cy - 6, cx + 1, cy - 2, T.pipe[2]);     // the shade side of the pipe
    part('antennaArm');
    rect(cx - 1, cy - 8, cx + 1, cy - 6, T.pipe[0]);                                          // the elbow
    rect(cx - 1 + 2 * dx, cy - 8 + dy, cx + 1 + 2 * dx, cy - 6 + dy, T.pipe[0]);
    part('tip', BODY, E_TIP);
    rect(cx - 1 + 4 * dx, cy - 8 + 2 * dy, cx + 1 + 4 * dx, cy - 6 + 2 * dy, T.tip[1]);
  }
  // Stun: two small marks circle over the head.
  function marks(u, ln) {
    const cx = ln * (FX[fc] - FZ[fc]), y = -u - 13, k = (time >> 2) & 3;
    const ax = [-9, -3, 7, 1][k], ay = [0, 2, 0, -2][k];
    part('stunMark', FLAT, E_TIP);
    rect(cx + ax, y + ay, cx + ax + 2, y + ay + 2, T.tip[1]);
    rect(cx - ax - 2, y - ay, cx - ax, y - ay + 2, T.tip[1]);
  }

  // -------------------------------------------------------------------------------------------- the roll
  // The hero tucks into a ball: one box 12 x 14 x 12 on the floor that turns about the hero's right axis. A
  // quarter turn is one pose: what was the top comes to the front, then goes under.
  //   quarter 1: the back is up, the top is in front.   2: the feet are up, the back is in front.
  //   quarter 3: the face is up, the feet are in front.
  // Inside a quarter (phase -0.5 to 0.5) the marks of every side slide the way the surface moves, 12 px a quarter,
  // and are cut at the edge of their side. So the visor comes over the rear edge, crosses the top and goes down
  // the front: the roll reads as a turn, and the visor shows once a turn in every facing. The box also rises by
  // up to 2 px while it stands on an edge.
  const UPSIDE = ['top', 'back', 'feet', 'face'], FRONT = ['face', 'top', 'back', 'feet'], REAR = ['back', 'feet', 'face', 'top'];
  // One side of the ball. `put(r0, r1, v0, v1, tones, emis)` draws a patch: r across, v along the other axis of
  // that side (-6 to 6).
  function ballSide(kind, put) {
    if (kind === 'face') { put(-6, 6, -4, 4, T.bezel, null); put(-5, 5, -3, 3, T.visor, E_VISOR); put(-3, 3, -1, 1, T.core, E_CORE); } else if (kind === 'back') { put(-4, -3, -2, 1, T.bezel, null); put(3, 4, -2, 1, T.bezel, null); put(-2, 2, 3, 5, T.dark, null); } else if (kind === 'top') { put(-2, 2, -2, 2, T.dark, null); put(-1, 1, -1, 1, T.tip, E_TIP); } else { put(-5, -1, -3, 3, T.brown, null); put(1, 5, -3, 3, T.brown, null); }
  }
  let ballU = 0, slide = 0;
  const cl = (v) => (v < -6 ? -6 : v > 6 ? 6 : v);
  // The top of the ball moves forward, its front moves down, its rear moves up.
  const putUp = (r0, r1, v0, v1, tones, emis) => { part('ball', FLAT, emis); patchTop(cl(v0 + slide), cl(v1 + slide), r0, r1, ballU + 12, tones); };
  const putFront = (r0, r1, v0, v1, tones, emis) => { part('ball', FLAT, emis); patch(0, 6, r0, r1, ballU + 6 + cl(v0 - slide), ballU + 6 + cl(v1 - slide), tones); };
  const putRear = (r0, r1, v0, v1, tones, emis) => { part('ball', FLAT, emis); patch(2, 6, r0, r1, ballU + 6 + cl(v0 + slide), ballU + 6 + cl(v1 + slide), tones); };
  // The ear slot of a flank turns with the box: 3 px from the centre, a quarter turn further each quarter.
  const EAR_F = [0, 3, 0, -3], EAR_U = [3, 0, -3, 0];
  function ball(q) {
    slide = Math.round(q.phase * 12);
    ballU = Math.round(4 * Math.abs(q.phase));        // on an edge the box is higher
    const nearR = depth(0, 1) > 0;
    // The hands hold the ball: a block on each flank. The far one first.
    if (nearR) { part('handL'); box(-2, 2, -9, -7, ballU + 3, ballU + 6, T.under); } else { part('handR'); box(-2, 2, 7, 9, ballU + 3, ballU + 6, T.under); }
    part('head');
    box(-6, 6, -7, 7, ballU, ballU + 12, T.shell);
    ballSide(UPSIDE[q.quarter], putUp);
    ballSide(FRONT[q.quarter], putFront);
    ballSide(REAR[q.quarter], putRear);
    const ef = EAR_F[q.quarter], eu = ballU + 6 + EAR_U[q.quarter];
    part('earR', FLAT); patch(1, 7, ef - 1, ef + 1, eu - 1, eu + 1, T.bezel);
    part('earL', FLAT); patch(3, 7, ef - 1, ef + 1, eu - 1, eu + 1, T.bezel);
    if (nearR) { part('handR'); box(-2, 2, 7, 9, ballU + 3, ballU + 6, T.under); } else { part('handL'); box(-2, 2, -9, -7, ballU + 3, ballU + 6, T.under); }
  }

  const hero = {};
  // ShapeRecord[] of the hero for a pose of the rig hero_3d. origin = the feet centre on the screen (px).
  // opts: { facing 0..3, zBase, squash: {x, y}, flash, stun, time }. flash: every face is white (a hit frame).
  // stun: the visor blinks dark and two marks circle over the head; time (ticks) drives both.
  // The array and its records are reused by the next call.
  hero.build = (pose, origin, opts = {}) => {
    const q = readHero3D(pose);
    used = 0; out.length = 0;
    ox = Math.round(origin.x); oy = Math.round(origin.y);
    zBase = opts.zBase ?? 100; fc = (opts.facing ?? 0) & 3;
    sq = opts.squash ? opts.squash.y : 1; sqx = opts.squash ? opts.squash.x : 1;
    flash = !!opts.flash; stun = !!opts.stun; time = opts.time | 0;
    if (q.quarter === 0) stand(q); else ball(q);
    return out;
  };
  // The two lights of the hero: the visor lights the floor ahead, the tip glows. Small, so neither draws a round pool.
  const lights = [
    { kind: 'point', id: 'visor', x: 0, y: 0, z: 14, color: C.visor, radius: 18, intensity: 0.45, shadow: false },
    { kind: 'point', id: 'tip', x: 0, y: 0, z: 34, color: C.tip, radius: 12, intensity: 0.5, shadow: false },
  ];
  hero.lights = (pose, origin, opts = {}) => {
    const f = (opts.facing ?? 0) & 3;
    const x = Math.round(origin.x), y = Math.round(origin.y);
    const vx = 12 * FX[f], vz = 12 * FZ[f];
    lights[0].x = x + vx - vz; lights[0].y = y + (vx + vz) / 2;
    lights[1].x = x + 4 * (FX[f] - FZ[f]); lights[1].y = y - 35 + 2 * (FX[f] + FZ[f]);
    return lights;
  };
  hero.colors = C;
  return hero;
}

// Screen bounds of a build result relative to the origin: { x0, y0, x1, y1 } in px (for tests and tools).
export function hero3dBounds(shapes, origin, o = { x0: 0, y0: 0, x1: 0, y1: 0 }) {
  o.x0 = o.y0 = Infinity; o.x1 = o.y1 = -Infinity;
  for (const s of shapes) for (let i = 0; i < s.pts.length; i += 2) {
    const x = s.x + s.pts[i] - origin.x, y = s.y + s.pts[i + 1] - origin.y;
    if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y;
  }
  return o;
}

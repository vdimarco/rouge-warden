// The state of the Lantern wells and Beacon stones in the world (P5C, R5 carry-over). The props are
// static (content/map/objective-props.js); this adds, each frame, a light and a ground ring in the
// state's colour, so a lit well and a taken stone read from across the screen:
//   well, dark          a dim grey dotted ring at the capture radius, no light
//   well, lit           a gold ring, a gold pool of light (radius 4.5) that breathes slowly
//   stone, not open yet a dim grey dotted ring
//   stone, open         a pale bone ring, a small pale light on the crystal
//   stone, taken        a ring and a light in the holder's colour (Emberhold orange, Veilwood teal)
//   featured well       a lantern over the beam, empty before lighting, crossed blades when contested
//   either, being taken an inner ring for the viewer's own channel (fill 0..1)
// Interface for the main.js owner (one line in render(), after fx.update fills the sink):
//   objectiveMarks.update(state.objectives, simSeconds, sink, viewerTeam, reducedMotion)
// with objectiveMarks = createObjectiveMarks({ heightAt, pen: fx.player.pen }) made once,
// state = st.match.rules.state(), and sink = { lights, decals } (the arrays the view draws).
// update() pushes into sink.lights and sink.decals and allocates nothing after the first frame.
// objectives: rules.state().objectives or rules.objectiveInfo(k) records
//   { kind: 'well' | 'beacon', x, z, lit, owner, open, fill: [f0, f1], featured, warning, contestNow }.
import { hex } from '../../engine/core/index.js';
import { OBJECTIVES } from '../content/objectives.js';

export const MARK_COLORS = Object.freeze({
  dark: '#5d605c', gold: '#ffd27a', bone: '#bdb6a8', team: Object.freeze(['#e8a15a', '#5ff2e0']), ink: '#0b0e24',
});
export const RADIUS = Object.freeze({ well: OBJECTIVES.well.radius, beacon: OBJECTIVES.beacon.radius });

// Held pixel sprites use the same depth test and fog as ability marks. The
// open lantern fills with fire at activation. The crossed blades deliberately
// give no information about the number or identity of the other players.
const LANTERN = [
  '.....###.....',
  '....#ggg#....',
  '....#g#g#....',
  '..###ggg###..',
  '.#gggwwwggg#.',
  '.##aaaaaaa##.',
  '..#g##f##g#..',
  '..#g#ff##g#..',
  '..#g#fwf#g#..',
  '..#gfwwffg#..',
  '..#gffwffg#..',
  '..#gafffag#..',
  '.##aaaaaaa##.',
  '.#gggwwwggg#.',
  '..###aaa###..',
  '.....#g#.....',
  '......#......',
];
const BLADES = [
  '####.....####',
  '#wwg#...#wtt#',
  '#wggg#.#wttt#',
  '#agggg#wtttt#',
  '.#agggwtttt#.',
  '..#agwtttt#..',
  '...#wtttt#...',
  '...#ttttg#...',
  '..#ttttggg#..',
  '#.#ttt#ggg#.#',
  '#g#tt#.#gg#g#',
  '.#gg#...#gg#.',
  '.#agg#.#gga#.',
  '#g#.#...#.#g#',
  '##.........##',
];
const FIRE = { '#': MARK_COLORS.ink, g: MARK_COLORS.gold, a: '#c8703f', f: '#ffb02e', w: '#fff1c9', t: MARK_COLORS.team[1] };
const UNLIT = { ...FIRE, g: MARK_COLORS.bone, f: '#192737', w: '#284157' };
function drawSignal(pen, x, y, z, state) {
  pen.sprite(x, y, z, state === 2 ? BLADES : LANTERN, state === 0 ? UNLIT : FIRE, state === 1 ? 'w' : '');
}

export function createObjectiveMarks({ heightAt = () => 0, pen = null } = {}) {
  const C = {
    dark: hex(MARK_COLORS.dark), gold: hex(MARK_COLORS.gold), bone: hex(MARK_COLORS.bone),
    team: MARK_COLORS.team.map(hex), ink: hex(MARK_COLORS.ink),
  };
  const signals = [{}, {}, {}]; // unlit, lit and contested sprites at the current zoom
  const pool = []; // per objective: { light, ink, ring, fill }
  const rec = (k) => pool[k] || (pool[k] = {
    signal: { x: 0, z: 0, up: 0, w: 0, h: 0 },
    light: { x: 0, y: 0, z: 0, color: C.gold, intensity: 1, radius: 4, steps: 3, flicker: 0, pulse: 0, torch: false, seed: 900 + k },
    ink: { shape: 'ring', x: 0, y: 0, z: 0, flatPlane: false, r: 1, color: C.ink, alpha: 0.9 },
    ring: { shape: 'ring', x: 0, y: 0, z: 0, flatPlane: false, r: 1, color: C.gold, alpha: 1, dotted: false },
    fill: { shape: 'ring', x: 0, y: 0, z: 0, flatPlane: false, r: 1, color: C.gold, alpha: 1 },
  });
  const marks = {
    signals: [], // bounds of the visible sprites for HUD avoidance
    // -> the number of lights it added (for checks)
    update(objectives, t, sink, viewerTeam, reducedMotion = false) {
      marks.signals.length = 0;
      if (!objectives || !sink) return 0;
      let lights = 0;
      for (let k = 0; k < objectives.length; k++) {
        const o = objectives[k];
        if (!o) continue;
        const m = rec(k), R = RADIUS[o.kind], y = heightAt(o.x, o.z);
        const well = o.kind === 'well';
        const contested = well && o.lit && o.contestNow;
        const warning = well && o.featured && o.warning;
        const owner = well ? -1 : o.owner ?? -1;
        const open = well ? !!o.lit : o.open !== false;
        let ringColor = C.dark, dotted = true, light = null;
        if (well && o.lit) { ringColor = contested ? C.bone : C.gold; dotted = false; light = C.gold; }
        else if (warning) ringColor = C.gold;
        else if (!well && owner >= 0) { ringColor = C.team[owner]; dotted = false; light = C.team[owner]; }
        else if (!well && open) { ringColor = C.bone; dotted = false; light = C.bone; }
        m.ink.x = m.ring.x = o.x; m.ink.z = m.ring.z = o.z;
        // Match the radius on the heroes' walking plane across the river.
        m.ink.flatPlane = m.ring.flatPlane = m.fill.flatPlane = well;
        m.ink.y = m.ring.y = m.fill.y = y;
        m.ring.r = R; m.ink.r = R + 0.14; m.ring.color = ringColor; m.ring.dotted = dotted;
        m.ring.alpha = dotted ? 0.7 : 1;
        if (!dotted) sink.decals.push(m.ink);
        sink.decals.push(m.ring);
        if (pen && well && (o.featured || contested) && pen.inView(o.x, o.z, R, 9)) {
          // Skill cues and weather spend first. Skip the whole glyph rather
          // than drawing part of it when the particle pool is almost full.
          const state = contested ? 2 : warning ? 0 : 1;
          if (pen.room - pen.count >= 150 && (!pen.budget || pen.budget() >= 150)) {
            // Rise above the hero nameplates during a channel or fight.
            const lift = contested || o.fill?.[viewerTeam] > 0 ? 8.4 : 3.7;
            pen.cached(signals[state], pen.spriteStep, o.x, y + lift, o.z, drawSignal, state);
            const sprite = contested ? BLADES : LANTERN, b = m.signal;
            b.x = o.x; b.z = o.z; b.up = lift;
            b.w = sprite[0].length; b.h = sprite.length;
            marks.signals.push(b);
          }
        }
        // Never show a hidden opponent's solo channel through the fog.
        const f = o.fill || null;
        if (f && f[viewerTeam] > 0.02) {
          const team = viewerTeam;
          m.fill.x = o.x; m.fill.z = o.z; m.fill.r = Math.max(0.3, R * Math.min(1, f[team])); m.fill.color = C.team[team];
          sink.decals.push(m.fill);
        }
        if (light) {
          const L = m.light;
          L.x = o.x; L.z = o.z; L.color = light;
          if (well) { L.y = y + 1.8; L.radius = 4.5; L.intensity = 1.25 + (reducedMotion ? 0 : 0.15 * Math.sin((t || 0) * 2.1)); L.steps = 3; }
          else { L.y = y + 3; L.radius = owner >= 0 ? 4 : 2.5; L.intensity = owner >= 0 ? 1.2 : 0.8; L.steps = 3; }
          sink.lights.push(L);
          lights++;
        }
      }
      return lights;
    },
  };
  return marks;
}

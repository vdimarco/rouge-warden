// The state of the Lantern wells and Beacon stones in the world (P5C, R5 carry-over). The props are
// static (content/map/objective-props.js); this adds, each frame, a light and a ground ring in the
// state's colour, so a lit well and a taken stone read from across the screen:
//   well, dark          a dim grey dotted ring at the capture radius, no light
//   well, lit           a gold ring, a gold pool of light (radius 4.5) that breathes slowly
//   stone, not open yet a dim grey dotted ring
//   stone, open         a pale bone ring, a small pale light on the crystal
//   stone, taken        a ring and a light in the holder's colour (Emberhold orange, Veilwood teal)
//   either, being taken an inner ring in the taker's colour that grows with the channel (fill 0..1)
// Interface for the main.js owner (one line in render(), after fx.update fills the sink):
//   objectiveMarks.update(state.objectives, simSeconds, sink)
// with objectiveMarks = createObjectiveMarks({ heightAt: (x, z) => map.heightAt(x, z) }) made once,
// state = st.match.rules.state(), and sink = { lights, decals } (the arrays the view draws).
// update() pushes into sink.lights and sink.decals and allocates nothing after the first frame.
// objectives: rules.state().objectives or rules.objectiveInfo(k) records
//   { kind: 'well' | 'beacon', x, z, lit, owner, open, fill: [f0, f1] }.
import { hex } from '../../engine/core/index.js';

export const MARK_COLORS = Object.freeze({
  dark: '#5d605c', gold: '#ffd27a', bone: '#bdb6a8', team: Object.freeze(['#e8a15a', '#5ff2e0']), ink: '#0b0e24',
});
export const RADIUS = Object.freeze({ well: 2.5, beacon: 3 }); // content/objectives.js capture radii

export function createObjectiveMarks({ heightAt = () => 0 } = {}) {
  const C = {
    dark: hex(MARK_COLORS.dark), gold: hex(MARK_COLORS.gold), bone: hex(MARK_COLORS.bone),
    team: MARK_COLORS.team.map(hex), ink: hex(MARK_COLORS.ink),
  };
  const pool = []; // per objective: { light, ink, ring, fill }
  const rec = (k) => pool[k] || (pool[k] = {
    light: { x: 0, y: 0, z: 0, color: C.gold, intensity: 1, radius: 4, steps: 3, flicker: 0, pulse: 0, torch: false, seed: 900 + k },
    ink: { shape: 'ring', x: 0, z: 0, r: 1, color: C.ink, alpha: 0.9 },
    ring: { shape: 'ring', x: 0, z: 0, r: 1, color: C.gold, alpha: 1, dotted: false },
    fill: { shape: 'ring', x: 0, z: 0, r: 1, color: C.gold, alpha: 1 },
  });
  const marks = {
    // -> the number of lights it added (for checks)
    update(objectives, t, sink) {
      if (!objectives || !sink) return 0;
      let lights = 0;
      for (let k = 0; k < objectives.length; k++) {
        const o = objectives[k];
        if (!o) continue;
        const m = rec(k), R = RADIUS[o.kind] || 2.5, y = heightAt(o.x, o.z);
        const well = o.kind === 'well';
        const owner = well ? -1 : o.owner ?? -1;
        const open = well ? !!o.lit : o.open !== false;
        let ringColor = C.dark, dotted = true, light = null;
        if (well && o.lit) { ringColor = C.gold; dotted = false; light = C.gold; }
        else if (!well && owner >= 0) { ringColor = C.team[owner]; dotted = false; light = C.team[owner]; }
        else if (!well && open) { ringColor = C.bone; dotted = false; light = C.bone; }
        m.ink.x = m.ring.x = o.x; m.ink.z = m.ring.z = o.z;
        m.ring.r = R; m.ink.r = R + 0.14; m.ring.color = ringColor; m.ring.dotted = dotted;
        m.ring.alpha = dotted ? 0.7 : 1;
        if (!dotted) sink.decals.push(m.ink);
        sink.decals.push(m.ring);
        // channel progress: the leading team's fill as an inner ring
        const f = o.fill || null;
        if (f && (f[0] > 0.02 || f[1] > 0.02)) {
          const team = f[1] > f[0] ? 1 : 0;
          m.fill.x = o.x; m.fill.z = o.z; m.fill.r = Math.max(0.3, R * Math.min(1, f[team])); m.fill.color = C.team[team];
          sink.decals.push(m.fill);
        }
        if (light) {
          const L = m.light;
          L.x = o.x; L.z = o.z; L.color = light;
          if (well) { L.y = y + 1.8; L.radius = 4.5; L.intensity = 1.25 + 0.15 * Math.sin((t || 0) * 2.1); L.steps = 3; }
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

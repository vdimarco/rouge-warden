// Lamp post (props-ruins, A-01): an iron post with a lantern head. The level light sits at y 1.5.
// R4 P4F (M-LAMPS): the head was one glowing box, a 3 to 4 px disc at the default zoom. Now the post carries
// an iron cup with a dim amber wick and, on it, a small near-white flame core (0.16 tiles, 1 to 2 px) under
// a narrow cap that leaves it open to the camera (a wide hood hid it from the 50 degree view), so a lamp
// reads as a lantern with a light in it. Prior art: pixelcore scenes.md, "a lamp body": a small emissive
// core inside a darker body, the light pool doing the rest.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'lamp-post', kind: 'prop', displayHeight: 1.9, materials: { iron: 'metal', glass: 'glass', stone: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'foot', op: 'box', size: [0.4, 0.2, 0.4], at: [0, 0.1, 0], material: 'stone', color: '#48464c' },
    { name: 'post', op: 'cylinder', r: 0.06, h: 1.4, seg: 5, at: [0, 0.9, 0], material: 'iron', color: '#232e43' },
    { name: 'cup', op: 'box', size: [0.3, 0.08, 0.3], at: [0, 1.6, 0], material: 'iron', color: '#232e43' },
    { name: 'wick', op: 'box', size: [0.2, 0.06, 0.2], at: [0, 1.67, 0], material: 'glass', color: '#9c4a2f', emissive: 0.5 },
    { name: 'core', op: 'box', size: [0.16, 0.16, 0.16], at: [0, 1.78, 0], material: 'glass', color: '#fff1c9', emissive: 1 },
    { name: 'cap', op: 'box', size: [0.12, 0.04, 0.12], at: [0, 1.9, 0], material: 'iron', color: '#232e43' },
  ],
};

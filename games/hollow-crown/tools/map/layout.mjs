// Ardenmere layout as data (BIBLE 8), package G1. Positions in tiles: world x east, z south
// (BIBLE (x, y) = world (x, z)). Emberhold side only where a feature is mirrored; mirror(p) gives the
// Veilwood copy at (128 - x, 128 - z). build-map.mjs paints the layers from this.
export const SIZE = 128;
export const CENTER = [64, 64];
export const mirror = (p) => [SIZE - p[0], SIZE - p[1]];
export const mirrorPath = (pts) => pts.map(mirror);

// BIBLE 8.2 positions, Emberhold side.
export const POS = {
  crownstone: [14, 114],
  spires: [[19, 107], [22, 112]],
  fountain: [4, 124],
  shop: [10, 124],
  towers: {
    'old-causeway': { watch: [9, 60], keep: [9, 84], gate: [12, 98] },
    crownscar: { watch: [48, 80], keep: [37, 91], gate: [27, 101] },
    reedmarch: { watch: [68, 119], keep: [44, 119], gate: [30, 116] },
  },
  camps: { small: [[24, 48], [80, 104]], medium: [[58, 98]], large: [[34, 72]] },
  lair: [36, 36],
  ford: [92, 92],
  crownfall: [64, 64],
};

// Base plateau: +2 tiles (height level 4) out to PLATEAU, a blocked rim to RIM, ramps where the lanes
// cross the rim, graded down to RAMP_END.
export const BASE = { center: [13, 115], plateau: 13, rim: 15.5, rampEnd: 19, region: 16 };

// Lanes, team 0 base to team 1 base. Old Causeway: west leg then north leg (BIBLE 8.1).
const causeway = [[12, 103], [9, 92], [9, 18], [13, 13], [18, 9], [92, 9], [103, 12]];
export const LANES = [
  { id: 'old-causeway', width: 7, points: causeway },
  { id: 'crownscar', width: 8, points: [[18, 110], [64, 64], [110, 18]] },
  { id: 'reedmarch', width: 7, points: mirrorPath(causeway).reverse() },
];
// Margin of blocked cells round the map edge (cliffs and open ground outside the playfield).
export const MARGIN = 2;
// Lane verge: ground beside the band that takes the lane's look (blocked unless a jungle path crosses).
export const VERGE = 1.5;

// The Silverrun, north-west corner to south-east corner, through the lair, the centre and the ford.
export const RIVER = { points: [[-2, -2], [20, 22], [36, 36], [50, 48], [64, 64], [78, 80], [92, 92], [108, 106], [130, 130]], half: 3.5 };

// Lair and ford: open floor to FLOOR, a blocked rim to RIM (the river and the secret paths pass it).
export const BOWL = { floor: 5, rim: 7 };
// Crownfall: open plaza to PLAZA, region to REGION. The ring arches over the middle lane (user request): its plane runs along the river, with its
// two legs on the ground (blocked), each in rubble brush.
export const CROWN = { plaza: 9, region: 11, ringRadius: 7, legs: [[59.05, 59.05], [68.95, 68.95]], legBlock: 0.9, legBrush: 2.2,
  pockets: [[64, 71.5], [64, 56.5]], pocketR: 1.8 };

// Jungle paths (BIBLE 8.4): 4 tiles wide (half 2), Emberhold jungles; Veilwood ones are the mirror.
// Ashfern Wood (west, between the Old Causeway west leg, the Crownscar and the river).
// Kilnmoor Ruins (south, between the Crownscar, the Reedmarch south leg and the river).
// Each: 2 ends on each neighbor lane, 1 end in the river.
export const PATH_HALF = 2;
export const JUNGLE_PATHS = {
  'ashfern-wood': [
    [[12, 30], [20, 38], [24, 48]],           // from the Old Causeway (north entrance)
    [[12, 76], [24, 74], [34, 72]],           // from the Old Causeway (south entrance)
    [[24, 48], [32, 56], [34, 72]],
    [[34, 72], [40, 82]],                     // to the Crownscar (lower)
    [[32, 56], [44, 62], [50, 72]],           // to the Crownscar (upper)
    [[32, 56], [42, 53], [49, 48]],           // to the river
  ],
  'kilnmoor-ruins': [
    [[44, 92], [52, 96], [58, 98]],           // from the Crownscar (lower)
    [[57, 77], [62, 85], [68, 90]],           // from the Crownscar (upper)
    [[50, 118], [54, 108], [58, 98]],         // from the Reedmarch (west)
    [[86, 118], [84, 110], [80, 104]],        // from the Reedmarch (east)
    [[58, 98], [68, 90], [80, 104]],
    [[68, 90], [74, 84], [78, 80]],           // to the river
  ],
};
// Camp clearings (radius by size), off the paths.
export const CAMP_R = { small: 3.5, medium: 4, large: 4.5 };
// Brush at junctions (radius 1.8), Emberhold jungles.
export const JUNGLE_BRUSH = [[20, 38], [32, 56], [44, 62], [24, 74], [52, 96], [68, 90], [84, 110], [54, 108]];
// Brush pockets at the lane edges (radius 1.5), Emberhold half; the mirror covers the other half.
export const LANE_BRUSH = [[6.5, 72], [6.5, 40], [56, 121.5], [84, 121.5], [100, 121.5], [36.5, 86.5], [44.5, 78.5]];

// Secret paths (BIBLE 8.5): 2 tiles wide (half 1), brushed. Emberhold ones; the mirrors are Veilwood's.
// The Hollow Stair: Ashfern small camp up the rim into the Cinder Hollow from the south-west.
// The Reed Tunnel: Kilnmoor small camp through the reeds into Wellstone Ford from the south-west.
export const SECRET_HALF = 1;
export const SECRETS = [
  { id: 'hollow-stair', mirror: 'reed-tunnel-veilwood', points: [[27, 46], [31, 43.5], [33, 41.5], [34.5, 39.5]] },
  { id: 'reed-tunnel-emberhold', mirror: 'moth-run', points: [[83, 101], [85.5, 97.5], [87.5, 95], [88.5, 94]] },
];

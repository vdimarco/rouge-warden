// Rig data hot_carrier (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "hot_carrier",
 "view": "3d",
 "axes": "right-handed; x right, y up, z toward viewer; trail along +z in rest; origin at ball centre",
 "size": [
  10,
  10,
  24
 ],
 "palette": {
  "OUT": "#6a1a6a",
  "H_1": "#6a1a6a",
  "H_2": "#ff7a2a",
  "H_3": "#ffc46a",
  "H_4": "#fff0c0",
  "FLASH": "#ffffff"
 },
 "params": [
  {
   "id": "flare",
   "def": 0,
   "min": 0,
   "max": 1
  },
  {
   "id": "tailLen",
   "def": 1,
   "min": 0.3,
   "max": 1
  }
 ],
 "bones": [
  {
   "id": "root",
   "parent": null,
   "pos": [
    0,
    0,
    0
   ],
   "len": 0
  },
  {
   "id": "ball",
   "parent": "root",
   "pos": [
    0,
    0,
    0
   ],
   "len": 5,
   "dir": [
    0,
    0,
    -1
   ]
  },
  {
   "id": "core",
   "parent": "ball",
   "pos": [
    0,
    0,
    0
   ],
   "len": 2.5,
   "dir": [
    0,
    0,
    -1
   ]
  },
  {
   "id": "tail",
   "parent": "ball",
   "pos": [
    0,
    0,
    5
   ],
   "len": 14,
   "dir": [
    0,
    0,
    1
   ],
   "ik": "fabrik"
  }
 ],
 "parts": [
  {
   "id": "tail",
   "bone": "tail",
   "prim": {
    "t": "trail",
    "n": 7,
    "r0": 4,
    "r1": 0.5
   },
   "mat": {
    "ramp": [
     "H_1",
     "H_2",
     "H_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "emissive": {
    "slot": "H_3",
    "k": 0.8
   },
   "outline": "none",
   "paramScale": "tailLen"
  },
  {
   "id": "ball",
   "bone": "ball",
   "prim": {
    "t": "sphere",
    "r": 5
   },
   "mat": {
    "ramp": [
     "H_2",
     "H_3",
     "H_4"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 2
   },
   "emissive": {
    "slot": "H_3",
    "k": 1.0,
    "light": {
     "color": "H_2",
     "radius": 24,
     "k": 0.8,
     "shadow": true
    }
   },
   "outline": "none",
   "zb": 20
  },
  {
   "id": "core",
   "bone": "core",
   "prim": {
    "t": "sphere",
    "r": 2.5
   },
   "mat": {
    "ramp": [
     "H_4"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "H_4",
    "k": 1.4
   },
   "outline": "none",
   "zb": 22
  }
 ],
 "chains": [
  {
   "id": "tailChain",
   "kind": "verlet",
   "root": "tail",
   "n": 7,
   "stick": 2,
   "iters": 6,
   "damp": 0.97,
   "gravity": 0,
   "parts": [
    "tail"
   ],
   "stiff": 0.02,
   "restDir": [
    0,
    -1
   ]
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "ball",
    "shape": "sphere",
    "bone": "ball",
    "at": [
     0,
     0,
     0
    ],
    "r": 5,
    "state": "always"
   }
  ],
  "hit": [
   {
    "id": "touch",
    "shape": "sphere",
    "bone": "ball",
    "at": [
     0,
     0,
     0
    ],
    "r": 5.5,
    "state": "always",
    "dmg": 1
   }
  ]
 },
 "clips": [],
 "biomes": [
  "B3"
 ],
 "role": "enemy",
 "variants": {
  "B1": {
   "OUT": "#ff5a2a",
   "H_1": "#ff5a2a",
   "H_2": "#d9772c",
   "H_3": "#f2a24a",
   "H_4": "#ffd08a"
  }
 }
};

// Rig data killer_particle (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "killer_particle",
 "view": "side",
 "axes": "x right, y up, origin at body centre",
 "size": [
  12,
  12
 ],
 "palette": {
  "OUT": "#2a3238",
  "ST_D": "#2a3238",
  "ST_M": "#4a555c",
  "ST_L": "#7d8a90",
  "ST_H": "#b6c2c6",
  "HOT": "#ff5a2a",
  "GLINT": "#ff8fb0",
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
   "id": "squash",
   "def": 1,
   "min": 0.7,
   "max": 1.3
  }
 ],
 "bones": [
  {
   "id": "root",
   "parent": null,
   "pos": [
    0,
    0
   ],
   "len": 0
  },
  {
   "id": "body",
   "parent": "root",
   "pos": [
    0,
    0
   ],
   "len": 6,
   "dir": [
    1,
    0
   ]
  },
  {
   "id": "glintA",
   "parent": "body",
   "pos": [
    0,
    0
   ],
   "len": 3,
   "dir": [
    1,
    1
   ],
   "lim": [
    -360,
    360
   ]
  },
  {
   "id": "glintB",
   "parent": "body",
   "pos": [
    0,
    0
   ],
   "len": 2,
   "dir": [
    -1,
    1
   ],
   "lim": [
    -360,
    360
   ]
  }
 ],
 "parts": [
  {
   "id": "spikes",
   "bone": "body",
   "prim": {
    "t": "spikes",
    "n": 8,
    "r0": 3.5,
    "len": 2,
    "lenFlare": 3,
    "w": 2,
    "seed": 11
   },
   "z": 1,
   "mat": {
    "ramp": [
     "ST_D",
     "ST_L",
     "ST_H",
     "HOT"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "HOT",
    "k": 0.5
   },
   "outline": "inherit",
   "paramScale": "flare"
  },
  {
   "id": "core",
   "bone": "body",
   "prim": {
    "t": "sdfunion",
    "k": 1.5,
    "items": [
     {
      "t": "ellipse",
      "r": [
       4,
       4
      ]
     },
     {
      "t": "ellipse",
      "r": [
       2.5,
       2.5
      ],
      "at": [
       1.5,
       1
      ]
     }
    ]
   },
   "z": 2,
   "mat": {
    "ramp": [
     "ST_D",
     "ST_L",
     "ST_H",
     "ST_H"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 2
   },
   "outline": "inherit"
  },
  {
   "id": "underGlow",
   "bone": "body",
   "prim": {
    "t": "ellipse",
    "r": [
     2.5,
     1
    ]
   },
   "at": [
    0,
    -2.5
   ],
   "z": 3,
   "mat": {
    "ramp": [
     "GLINT"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "GLINT",
    "k": 0.6
   },
   "outline": "none"
  },
  {
   "id": "glintA",
   "bone": "glintA",
   "prim": {
    "t": "rbox",
    "size": [
     1,
     1
    ],
    "r": 0
   },
   "at": [
    2.5,
    0
   ],
   "z": 4,
   "mat": {
    "ramp": [
     "GLINT"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "GLINT",
    "k": 0.6
   },
   "outline": "none"
  },
  {
   "id": "glintB",
   "bone": "glintB",
   "prim": {
    "t": "rbox",
    "size": [
     1,
     1
    ],
    "r": 0
   },
   "at": [
    1.5,
    0
   ],
   "z": 5,
   "mat": {
    "ramp": [
     "ST_H"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "ST_H",
    "k": 0.6
   },
   "outline": "none"
  }
 ],
 "chains": [
  {
   "id": "squashSpring",
   "kind": "spring",
   "root": "body",
   "n": 1,
   "stick": 0,
   "k": 300,
   "zeta": 0.5
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "body",
    "shape": "circle",
    "bone": "body",
    "at": [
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
    "shape": "circle",
    "bone": "body",
    "at": [
     0,
     0
    ],
    "r": 6,
    "state": "charge",
    "dmg": 1
   }
  ]
 },
 "clips": [],
 "biomes": [
  "B1"
 ],
 "role": "enemy"
};

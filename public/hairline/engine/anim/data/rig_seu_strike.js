// Rig data seu_strike (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "seu_strike",
 "view": "top",
 "axes": "screen-aligned plan view; x right, y down, z up; no facings",
 "size": [
  24,
  24
 ],
 "palette": {
  "OUT": "#2a1458",
  "V_1": "#2a1458",
  "V_2": "#4a2a9a",
  "V_3": "#7a52e0",
  "V_4": "#b49cff",
  "W": "#e0e8f6",
  "FLASH": "#ffffff"
 },
 "params": [
  {
   "id": "strike",
   "def": 0,
   "min": 0,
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
   "id": "ring",
   "parent": "root",
   "pos": [
    0,
    0,
    1
   ],
   "len": 6,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    -360,
    360
   ]
  },
  {
   "id": "core",
   "parent": "root",
   "pos": [
    0,
    0,
    2
   ],
   "len": 2,
   "dir": [
    1,
    0,
    0
   ]
  },
  {
   "id": "ray0",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray1",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    0.71,
    0.71,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray2",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    0,
    1,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray3",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    -0.71,
    0.71,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray4",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    -1,
    0,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray5",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    -0.71,
    -0.71,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray6",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    0,
    -1,
    0
   ],
   "lim": [
    -10,
    10
   ]
  },
  {
   "id": "ray7",
   "parent": "ring",
   "pos": [
    0,
    0,
    0
   ],
   "len": 4,
   "dir": [
    0.71,
    -0.71,
    0
   ],
   "lim": [
    -10,
    10
   ]
  }
 ],
 "parts": [
  {
   "id": "rim",
   "bone": "ring",
   "prim": {
    "t": "ring",
    "r": 11.5,
    "w": 1
   },
   "z": 1,
   "mat": {
    "ramp": [
     "V_2",
     "V_3"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "none"
  },
  {
   "id": "rays",
   "bone": "ring",
   "prim": {
    "t": "capsule",
    "a": [
     7.5,
     0
    ],
    "b": [
     11,
     0
    ],
    "r": 0.5,
    "perBone": "ray*",
    "bLenStrike": 12
   },
   "z": 2,
   "mat": {
    "ramp": [
     "V_3",
     "V_4"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "V_4",
    "k": 0.8
   },
   "outline": "inherit"
  },
  {
   "id": "ring",
   "bone": "ring",
   "prim": {
    "t": "ring",
    "r": 6,
    "w": 2
   },
   "z": 3,
   "mat": {
    "ramp": [
     "V_1",
     "V_2",
     "V_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "emissive": {
    "slot": "V_3",
    "k": 0.4
   },
   "outline": "inherit"
  },
  {
   "id": "core",
   "bone": "core",
   "prim": {
    "t": "ellipse",
    "r": [
     2,
     2
    ]
   },
   "z": 4,
   "mat": {
    "ramp": [
     "V_4",
     "W"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "W",
    "k": 1.2,
    "light": {
     "color": "V_4",
     "radius": 14,
     "k": 0.6,
     "shadow": false
    }
   },
   "outline": "none"
  }
 ],
 "chains": [],
 "boxes": {
  "hurt": [
   {
    "id": "body",
    "shape": "circle",
    "bone": "root",
    "at": [
     0,
     0
    ],
    "r": 7,
    "state": "always"
   }
  ],
  "hit": []
 },
 "clips": [],
 "biomes": [
  "B2"
 ],
 "role": "enemy"
 ,"variants": {
  "B1": {
   "OUT": "#3a1d10",
   "V_1": "#3a1d10",
   "V_2": "#6b3216",
   "V_3": "#a2501f",
   "V_4": "#ff8fb0",
   "W": "#fff3c8"
  }
 }
};

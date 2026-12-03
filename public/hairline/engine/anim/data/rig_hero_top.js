// Rig data hero_top (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "hero_top",
 "view": "top",
 "axes": "aim-local: +x forward, +y right, z up; rig turned to 8 facings",
 "size": [
  12,
  14
 ],
 "facings": 8,
 "palette": {
  "OUT": "#1a1220",
  "SHELL_L": "#f2e6d0",
  "SHELL_M": "#c9b79a",
  "SHELL_D": "#6e5f52",
  "VISOR": "#5ff3ff",
  "VISOR_C": "#e8ffff",
  "ANT": "#ffb23d",
  "ANT_C": "#fff3c8",
  "FLASH": "#ffffff"
 },
 "params": [
  {
   "id": "armed",
   "def": 0,
   "min": 0,
   "max": 1
  },
  {
   "id": "leanPx",
   "def": 0.33,
   "min": 0,
   "max": 0.5
  },
  {
   "id": "shadowScale",
   "def": 1,
   "min": 0.5,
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
   "id": "hip",
   "parent": "root",
   "pos": [
    0,
    0,
    0
   ],
   "len": 0
  },
  {
   "id": "torso",
   "parent": "hip",
   "pos": [
    0,
    0,
    3
   ],
   "len": 0,
   "lim": [
    -30,
    30
   ]
  },
  {
   "id": "head",
   "parent": "torso",
   "pos": [
    0.5,
    0,
    3
   ],
   "len": 0,
   "lim": [
    -45,
    45
   ]
  },
  {
   "id": "antenna",
   "parent": "head",
   "pos": [
    0,
    0,
    2
   ],
   "len": 2,
   "dir": [
    0,
    0,
    1
   ]
  },
  {
   "id": "pack",
   "parent": "torso",
   "pos": [
    -3.5,
    0,
    1
   ],
   "len": 0,
   "lim": [
    -6,
    6
   ]
  },
  {
   "id": "footFL",
   "parent": "root",
   "pos": [
    5,
    -5,
    0
   ],
   "len": 0,
   "lim": [
    0,
    1
   ]
  },
  {
   "id": "footFR",
   "parent": "root",
   "pos": [
    5,
    5,
    0
   ],
   "len": 0,
   "lim": [
    0,
    1
   ]
  },
  {
   "id": "footBL",
   "parent": "root",
   "pos": [
    -5,
    -5,
    0
   ],
   "len": 0,
   "lim": [
    0,
    1
   ]
  },
  {
   "id": "footBR",
   "parent": "root",
   "pos": [
    -5,
    5,
    0
   ],
   "len": 0,
   "lim": [
    0,
    1
   ]
  },
  {
   "id": "upperArmL",
   "parent": "torso",
   "pos": [
    1,
    -5,
    1
   ],
   "len": 3,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    -170,
    170
   ]
  },
  {
   "id": "foreArmL",
   "parent": "upperArmL",
   "pos": [
    3,
    0,
    0
   ],
   "len": 3,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    0,
    140
   ]
  },
  {
   "id": "upperArmR",
   "parent": "torso",
   "pos": [
    1,
    5,
    1
   ],
   "len": 3,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    -170,
    170
   ]
  },
  {
   "id": "foreArmR",
   "parent": "upperArmR",
   "pos": [
    3,
    0,
    0
   ],
   "len": 3,
   "dir": [
    1,
    0,
    0
   ],
   "lim": [
    0,
    140
   ],
   "mount": "weaponMount"
  }
 ],
 "parts": [
  {
   "id": "padFL",
   "bone": "footFL",
   "prim": {
    "t": "rbox",
    "size": [
     2,
     2
    ],
    "r": 0.5
   },
   "z": 0,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "inherit"
  },
  {
   "id": "padFR",
   "bone": "footFR",
   "prim": {
    "t": "rbox",
    "size": [
     2,
     2
    ],
    "r": 0.5
   },
   "z": 1,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "inherit"
  },
  {
   "id": "padBL",
   "bone": "footBL",
   "prim": {
    "t": "rbox",
    "size": [
     2,
     2
    ],
    "r": 0.5
   },
   "z": 2,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "inherit"
  },
  {
   "id": "padBR",
   "bone": "footBR",
   "prim": {
    "t": "rbox",
    "size": [
     2,
     2
    ],
    "r": 0.5
   },
   "z": 3,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "inherit"
  },
  {
   "id": "torso",
   "bone": "torso",
   "prim": {
    "t": "rbox",
    "size": [
     10,
     10
    ],
    "r": 2
   },
   "z": 4,
   "mat": {
    "ramp": [
     "SHELL_D",
     "SHELL_M",
     "SHELL_L"
    ]
   },
   "bevel": {
    "mode": "edge",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "pack",
   "bone": "pack",
   "prim": {
    "t": "rbox",
    "size": [
     4,
     8
    ],
    "r": 1
   },
   "z": 5,
   "mat": {
    "ramp": [
     "SHELL_D",
     "SHELL_M"
    ]
   },
   "bevel": {
    "mode": "edge",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "armL",
   "bone": "upperArmL",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     6,
     0
    ],
    "r": 1
   },
   "z": 6,
   "mat": {
    "ramp": [
     "SHELL_D",
     "SHELL_M"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit",
   "when": "armed"
  },
  {
   "id": "armR",
   "bone": "upperArmR",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     6,
     0
    ],
    "r": 1
   },
   "z": 7,
   "mat": {
    "ramp": [
     "SHELL_D",
     "SHELL_M",
     "SHELL_L"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit",
   "when": "armed"
  },
  {
   "id": "head",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     8,
     8
    ],
    "r": 2
   },
   "z": 8,
   "mat": {
    "ramp": [
     "SHELL_D",
     "SHELL_M",
     "SHELL_L"
    ]
   },
   "bevel": {
    "mode": "edge",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "visor",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     2,
     6
    ],
    "r": 0.5
   },
   "at": [
    3,
    0
   ],
   "z": 9,
   "mat": {
    "ramp": [
     "VISOR"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "VISOR",
    "k": 1.0,
    "light": {
     "color": "VISOR",
     "radius": 8,
     "k": 0.4,
     "shadow": false
    }
   },
   "outline": "none"
  },
  {
   "id": "visorCore",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     1,
     2
    ],
    "r": 0
   },
   "at": [
    3.5,
    0
   ],
   "z": 10,
   "mat": {
    "ramp": [
     "VISOR_C"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "VISOR_C",
    "k": 1.5
   },
   "outline": "none"
  },
  {
   "id": "tip",
   "bone": "antenna",
   "prim": {
    "t": "ellipse",
    "r": [
     1,
     1
    ]
   },
   "z": 11,
   "mat": {
    "ramp": [
     "ANT",
     "ANT_C"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "ANT",
    "k": 1.0,
    "light": {
     "color": "ANT",
     "radius": 6,
     "k": 0.5,
     "shadow": false
    }
   },
   "outline": "none"
  }
 ],
 "chains": [
  {
   "id": "tipLag",
   "kind": "spring",
   "root": "antenna",
   "n": 1,
   "stick": 0,
   "k": 200,
   "zeta": 0.6
  },
  {
   "id": "packLag",
   "kind": "spring",
   "root": "pack",
   "n": 1,
   "stick": 0,
   "k": 200,
   "zeta": 0.6,
   "drive": "accel",
   "gain": 0.004,
   "range": 6
  }
 ],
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
    "r": 4,
    "state": "always"
   }
  ],
  "hit": []
 },
 "clips": [],
 "biomes": [],
 "role": "hero",
 "outlinePrepend": true
};

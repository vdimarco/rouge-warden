// Rig data hero_side (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "hero_side",
 "view": "side",
 "axes": "x forward, y up, origin at feet centre",
 "size": [
  12,
  24
 ],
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
   "id": "squashX",
   "def": 1,
   "min": 0.6,
   "max": 1.4
  },
  {
   "id": "squashY",
   "def": 1,
   "min": 0.6,
   "max": 1.4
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
   "id": "hip",
   "parent": "root",
   "pos": [
    0,
    5
   ],
   "len": 0
  },
  {
   "id": "torso",
   "parent": "hip",
   "pos": [
    0,
    0
   ],
   "len": 7,
   "dir": [
    0,
    1
   ],
   "lim": [
    -12,
    12
   ]
  },
  {
   "id": "head",
   "parent": "torso",
   "pos": [
    0,
    7
   ],
   "len": 8,
   "dir": [
    0,
    1
   ],
   "lim": [
    -15,
    15
   ]
  },
  {
   "id": "antenna",
   "parent": "head",
   "pos": [
    0,
    8
   ],
   "len": 4,
   "dir": [
    0,
    1
   ],
   "lim": [
    -40,
    40
   ]
  },
  {
   "id": "pack",
   "parent": "torso",
   "pos": [
    -4,
    3
   ],
   "len": 8,
   "dir": [
    0,
    1
   ],
   "lim": [
    -6,
    6
   ]
  },
  {
   "id": "thighNear",
   "parent": "hip",
   "pos": [
    -2,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1
   ],
   "lim": [
    -50,
    50
   ],
   "ik": "two-bone",
   "bend": 1
  },
  {
   "id": "shinNear",
   "parent": "thighNear",
   "pos": [
    0,
    -2
   ],
   "len": 2,
   "dir": [
    0,
    -1
   ],
   "lim": [
    -80,
    0
   ]
  },
  {
   "id": "footNear",
   "parent": "shinNear",
   "pos": [
    0,
    -2
   ],
   "len": 3,
   "dir": [
    1,
    0
   ],
   "lim": [
    -35,
    35
   ]
  },
  {
   "id": "thighFar",
   "parent": "hip",
   "pos": [
    2,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1
   ],
   "lim": [
    -50,
    50
   ],
   "ik": "two-bone",
   "bend": 1
  },
  {
   "id": "shinFar",
   "parent": "thighFar",
   "pos": [
    0,
    -2
   ],
   "len": 2,
   "dir": [
    0,
    -1
   ],
   "lim": [
    -80,
    0
   ]
  },
  {
   "id": "footFar",
   "parent": "shinFar",
   "pos": [
    0,
    -2
   ],
   "len": 3,
   "dir": [
    1,
    0
   ],
   "lim": [
    -35,
    35
   ]
  },
  {
   "id": "upperArmL",
   "parent": "torso",
   "pos": [
    1,
    6
   ],
   "len": 3,
   "dir": [
    0,
    -1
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
    0,
    -3
   ],
   "len": 3,
   "dir": [
    0,
    -1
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
    -1,
    6
   ],
   "len": 3,
   "dir": [
    0,
    -1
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
    0,
    -3
   ],
   "len": 3,
   "dir": [
    0,
    -1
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
   "id": "padFar",
   "bone": "footFar",
   "prim": {
    "t": "ellipse",
    "r": [
     1,
     0.5
    ],
    "copies": [
     [
      0.5,
      -0.5
     ],
     [
      2.5,
      -0.5
     ]
    ]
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
   "id": "shinFar",
   "bone": "shinFar",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -2
    ],
    "r": 0.75
   },
   "z": 4,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "thighFar",
   "bone": "thighFar",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -2
    ],
    "r": 1
   },
   "z": 6,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "armFar",
   "bone": "upperArmR",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -3
    ],
    "r": 1
   },
   "z": 8,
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
   "at": [
    0,
    4
   ],
   "z": 10,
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
   "id": "torso",
   "bone": "torso",
   "prim": {
    "t": "rbox",
    "size": [
     11,
     7
    ],
    "r": 1.5
   },
   "at": [
    0,
    3.5
   ],
   "z": 12,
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
   "id": "padNear",
   "bone": "footNear",
   "prim": {
    "t": "ellipse",
    "r": [
     1,
     0.5
    ],
    "copies": [
     [
      0.5,
      -0.5
     ],
     [
      2.5,
      -0.5
     ]
    ]
   },
   "z": 14,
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
   "id": "shinNear",
   "bone": "shinNear",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -2
    ],
    "r": 0.75
   },
   "z": 16,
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
   "outline": "inherit"
  },
  {
   "id": "thighNear",
   "bone": "thighNear",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -2
    ],
    "r": 1
   },
   "z": 18,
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
   "outline": "inherit"
  },
  {
   "id": "head",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     12,
     8
    ],
    "r": 2
   },
   "at": [
    0,
    4
   ],
   "z": 20,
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
   "id": "seam",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     11,
     1
    ],
    "r": 0
   },
   "at": [
    0,
    0.5
   ],
   "z": 22,
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "none"
  },
  {
   "id": "visor",
   "bone": "head",
   "prim": {
    "t": "rbox",
    "size": [
     6,
     2
    ],
    "r": 0.5
   },
   "at": [
    2.5,
    4.5
   ],
   "z": 24,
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
     2,
     1
    ],
    "r": 0
   },
   "at": [
    4.5,
    4.5
   ],
   "z": 26,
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
   "id": "antenna",
   "bone": "antenna",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     2
    ],
    "r": 0.5
   },
   "z": 28,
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
   "id": "tip",
   "bone": "antenna",
   "prim": {
    "t": "ellipse",
    "r": [
     1,
     1
    ]
   },
   "at": [
    0,
    3
   ],
   "z": 30,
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
  },
  {
   "id": "armNear",
   "bone": "upperArmL",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -3
    ],
    "r": 1
   },
   "z": 32,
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
   "id": "foreFar",
   "bone": "foreArmR",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -3
    ],
    "r": 1
   },
   "z": 9,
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
   "id": "foreNear",
   "bone": "foreArmL",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     -3
    ],
    "r": 1
   },
   "z": 33,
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
  }
 ],
 "chains": [
  {
   "id": "antennaChain",
   "kind": "verlet",
   "root": "antenna",
   "n": 4,
   "stick": 1,
   "iters": 4,
   "damp": 0.985,
   "gravity": 0.4,
   "parts": [
    "antenna",
    "tip"
   ],
   "stiff": 0.15,
   "zeta": 0.6,
   "inertia": 0.4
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
  },
  {
   "id": "headLag",
   "kind": "spring",
   "root": "head",
   "n": 1,
   "stick": 0,
   "k": 200,
   "zeta": 0.6
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "stand",
    "shape": "rect",
    "bone": "root",
    "at": [
     0,
     9
    ],
    "size": [
     12,
     18
    ],
    "state": "always"
   },
   {
    "id": "low",
    "shape": "rect",
    "bone": "root",
    "at": [
     0,
     5
    ],
    "size": [
     12,
     10
    ],
    "state": "roll"
   }
  ],
  "hit": []
 },
 "clips": [],
 "biomes": [],
 "role": "hero",
 "outlinePrepend": true
};

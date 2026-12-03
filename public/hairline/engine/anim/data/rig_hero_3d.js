// Rig data hero_3d (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "hero_3d",
 "view": "3d",
 "axes": "right-handed; x right, y up, z toward viewer; model faces -z; origin at feet centre",
 "size": [
  14,
  24,
  8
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
    5,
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
    0
   ],
   "len": 7,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "x": [
     -12,
     12
    ],
    "y": [
     -30,
     30
    ],
    "z": [
     -12,
     12
    ]
   }
  },
  {
   "id": "head",
   "parent": "torso",
   "pos": [
    0,
    7,
    0
   ],
   "len": 8,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "x": [
     -15,
     15
    ],
    "y": [
     -60,
     60
    ],
    "z": [
     -10,
     10
    ]
   }
  },
  {
   "id": "antenna",
   "parent": "head",
   "pos": [
    0,
    8,
    0
   ],
   "len": 4,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "x": [
     -40,
     40
    ],
    "z": [
     -40,
     40
    ]
   }
  },
  {
   "id": "pack",
   "parent": "torso",
   "pos": [
    0,
    3,
    5.5
   ],
   "len": 8,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "x": [
     -6,
     6
    ]
   }
  },
  {
   "id": "thighL",
   "parent": "hip",
   "pos": [
    -2.5,
    0,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -50,
     50
    ],
    "y": [
     -20,
     20
    ],
    "z": [
     -15,
     15
    ]
   },
   "ik": "two-bone",
   "bend": 1
  },
  {
   "id": "shinL",
   "parent": "thighL",
   "pos": [
    0,
    -2,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -80,
     0
    ]
   }
  },
  {
   "id": "footL",
   "parent": "shinL",
   "pos": [
    0,
    -2,
    0
   ],
   "len": 3,
   "dir": [
    0,
    0,
    -1
   ],
   "lim3": {
    "x": [
     -35,
     35
    ]
   }
  },
  {
   "id": "thighR",
   "parent": "hip",
   "pos": [
    2.5,
    0,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -50,
     50
    ],
    "y": [
     -20,
     20
    ],
    "z": [
     -15,
     15
    ]
   },
   "ik": "two-bone",
   "bend": 1
  },
  {
   "id": "shinR",
   "parent": "thighR",
   "pos": [
    0,
    -2,
    0
   ],
   "len": 2,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -80,
     0
    ]
   }
  },
  {
   "id": "footR",
   "parent": "shinR",
   "pos": [
    0,
    -2,
    0
   ],
   "len": 3,
   "dir": [
    0,
    0,
    -1
   ],
   "lim3": {
    "x": [
     -35,
     35
    ]
   }
  },
  {
   "id": "shoulderL",
   "parent": "torso",
   "pos": [
    -6,
    6,
    0
   ],
   "len": 0
  },
  {
   "id": "upperArmL",
   "parent": "shoulderL",
   "pos": [
    0,
    0,
    0
   ],
   "len": 3,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -170,
     170
    ],
    "z": [
     -90,
     90
    ]
   }
  },
  {
   "id": "foreArmL",
   "parent": "upperArmL",
   "pos": [
    0,
    -3,
    0
   ],
   "len": 3,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     0,
     140
    ]
   }
  },
  {
   "id": "shoulderR",
   "parent": "torso",
   "pos": [
    6,
    6,
    0
   ],
   "len": 0
  },
  {
   "id": "upperArmR",
   "parent": "shoulderR",
   "pos": [
    0,
    0,
    0
   ],
   "len": 3,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     -170,
     170
    ],
    "z": [
     -90,
     90
    ]
   }
  },
  {
   "id": "foreArmR",
   "parent": "upperArmR",
   "pos": [
    0,
    -3,
    0
   ],
   "len": 3,
   "dir": [
    0,
    -1,
    0
   ],
   "lim3": {
    "x": [
     0,
     140
    ]
   },
   "mount": "weaponMount"
  }
 ],
 "parts": [
  {
   "id": "padsL",
   "bone": "footL",
   "prim": {
    "t": "box3",
    "size": [
     2,
     1,
     2
    ],
    "r": 0.4,
    "copies": [
     [
      0,
      -0.5,
      -0.5
     ],
     [
      0,
      -0.5,
      -2.5
     ]
    ]
   },
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 0.5
   },
   "outline": "inherit"
  },
  {
   "id": "padsR",
   "bone": "footR",
   "prim": {
    "t": "box3",
    "size": [
     2,
     1,
     2
    ],
    "r": 0.4,
    "copies": [
     [
      0,
      -0.5,
      -0.5
     ],
     [
      0,
      -0.5,
      -2.5
     ]
    ]
   },
   "mat": {
    "ramp": [
     "SHELL_D"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 0.5
   },
   "outline": "inherit"
  },
  {
   "id": "shinL",
   "bone": "shinL",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -2,
     0
    ],
    "r": 0.75
   },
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
   "id": "shinR",
   "bone": "shinR",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -2,
     0
    ],
    "r": 0.75
   },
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
   "id": "thighL",
   "bone": "thighL",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -2,
     0
    ],
    "r": 1
   },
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
   "id": "thighR",
   "bone": "thighR",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -2,
     0
    ],
    "r": 1
   },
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
   "id": "torso",
   "bone": "torso",
   "prim": {
    "t": "box3",
    "size": [
     10,
     7,
     8
    ],
    "r": 1
   },
   "at": [
    0,
    3.5,
    0
   ],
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
   "outline": "inherit"
  },
  {
   "id": "sleeveL",
   "bone": "shoulderL",
   "prim": {
    "t": "box3",
    "size": [
     1,
     4,
     4
    ],
    "r": 0.5
   },
   "at": [
    -0.5,
    -1,
    0
   ],
   "mat": {
    "ramp": [
     "SHELL_M"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 0.5
   },
   "outline": "inherit"
  },
  {
   "id": "sleeveR",
   "bone": "shoulderR",
   "prim": {
    "t": "box3",
    "size": [
     1,
     4,
     4
    ],
    "r": 0.5
   },
   "at": [
    0.5,
    -1,
    0
   ],
   "mat": {
    "ramp": [
     "SHELL_M"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 0.5
   },
   "outline": "inherit"
  },
  {
   "id": "pack",
   "bone": "pack",
   "prim": {
    "t": "box3",
    "size": [
     6,
     8,
     3
    ],
    "r": 1
   },
   "at": [
    0,
    4,
    0
   ],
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
    "t": "box3",
    "size": [
     10,
     8,
     8
    ],
    "r": 2
   },
   "at": [
    0,
    4,
    0
   ],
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
   "outline": "inherit"
  },
  {
   "id": "visor",
   "bone": "head",
   "prim": {
    "t": "box3",
    "size": [
     6,
     2,
     1
    ],
    "r": 0.3
   },
   "at": [
    0,
    4.5,
    -4
   ],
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
    "t": "box3",
    "size": [
     2,
     1,
     1
    ],
    "r": 0
   },
   "at": [
    1,
    4.5,
    -4.2
   ],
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
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     2,
     0
    ],
    "r": 0.5
   },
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
    "t": "sphere",
    "r": 1
   },
   "at": [
    0,
    3,
    0
   ],
   "mat": {
    "ramp": [
     "ANT",
     "ANT_C"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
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
   "id": "armL",
   "bone": "upperArmL",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -3,
     0
    ],
    "r": 1
   },
   "mat": {
    "ramp": [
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
   "id": "armR",
   "bone": "upperArmR",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -3,
     0
    ],
    "r": 1
   },
   "mat": {
    "ramp": [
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
   "id": "foreL",
   "bone": "foreArmL",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -3,
     0
    ],
    "r": 1
   },
   "mat": {
    "ramp": [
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
   "id": "foreR",
   "bone": "foreArmR",
   "prim": {
    "t": "capsule3",
    "a": [
     0,
     0,
     0
    ],
    "b": [
     0,
     -3,
     0
    ],
    "r": 1
   },
   "mat": {
    "ramp": [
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
   "range": 6,
   "ch": "rx"
  },
  {
   "id": "headLag",
   "kind": "spring",
   "root": "head",
   "n": 1,
   "stick": 0,
   "k": 200,
   "zeta": 0.6,
   "ch": "ry"
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "stand",
    "shape": "capsule",
    "bone": "root",
    "at": [
     0,
     2,
     0
    ],
    "size": [
     16
    ],
    "r": 4,
    "state": "always"
   },
   {
    "id": "low",
    "shape": "capsule",
    "bone": "root",
    "at": [
     0,
     2,
     0
    ],
    "size": [
     8
    ],
    "r": 4,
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

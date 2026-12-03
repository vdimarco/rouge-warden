// Rig data latchup (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "latchup",
 "view": "3d",
 "axes": "right-handed; x right, y up, z toward viewer; origin at arena floor centre under the tower",
 "size": [
  104,
  132,
  104
 ],
 "palette": {
  "OUT": "#5a5240",
  "G_1": "#5a5240",
  "G_2": "#8e8466",
  "G_3": "#c8bc90",
  "S_1": "#2c3a70",
  "S_2": "#4c64a8",
  "S_3": "#7f9ad8",
  "S_4": "#bcd0f5",
  "L_1": "#6a1a6a",
  "L_2": "#c03ab0",
  "L_3": "#ff8ae8",
  "HOT": "#fff0c0",
  "TEAL": "#1d6a72",
  "FLASH": "#ffffff"
 },
 "params": [
  {
   "id": "latch",
   "def": 0,
   "min": 0,
   "max": 1
  },
  {
   "id": "gain",
   "def": 0,
   "min": 0,
   "max": 1
  },
  {
   "id": "exposed",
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
   "id": "base",
   "parent": "root",
   "pos": [
    0,
    0,
    0
   ],
   "len": 6,
   "dir": [
    0,
    1,
    0
   ]
  },
  {
   "id": "slab1",
   "parent": "root",
   "pos": [
    0,
    8,
    0
   ],
   "len": 26,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "y": [
     -100000,
     100000
    ]
   }
  },
  {
   "id": "slab2",
   "parent": "root",
   "pos": [
    0,
    36,
    0
   ],
   "len": 26,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "y": [
     -100000,
     100000
    ]
   }
  },
  {
   "id": "slab3",
   "parent": "root",
   "pos": [
    0,
    64,
    0
   ],
   "len": 26,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "y": [
     -100000,
     100000
    ]
   }
  },
  {
   "id": "slab4",
   "parent": "root",
   "pos": [
    0,
    92,
    0
   ],
   "len": 26,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "y": [
     -100000,
     100000
    ]
   }
  },
  {
   "id": "cap",
   "parent": "root",
   "pos": [
    0,
    120,
    0
   ],
   "len": 12,
   "dir": [
    0,
    1,
    0
   ],
   "lim3": {
    "y": [
     -45,
     45
    ]
   }
  },
  {
   "id": "core",
   "parent": "root",
   "pos": [
    0,
    6,
    0
   ],
   "len": 120,
   "dir": [
    0,
    1,
    0
   ]
  },
  {
   "id": "gainRing",
   "parent": "root",
   "pos": [
    0,
    70,
    0
   ],
   "len": 0
  }
 ],
 "parts": [
  {
   "id": "base",
   "bone": "base",
   "prim": {
    "t": "box3",
    "size": [
     104,
     6,
     104
    ],
    "r": 1
   },
   "at": [
    0,
    3,
    0
   ],
   "mat": {
    "ramp": [
     "G_1",
     "G_2",
     "G_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "core",
   "bone": "core",
   "prim": {
    "t": "cyl",
    "r": 8,
    "h": 120
   },
   "at": [
    0,
    60,
    0
   ],
   "mat": {
    "ramp": [
     "L_1",
     "L_2",
     "L_3",
     "HOT"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 2
   },
   "emissive": {
    "slot": "L_3",
    "k": 0.2,
    "kLatch": 1.6,
    "light": {
     "color": "L_3",
     "radius": 80,
     "k": 0.7,
     "shadow": true
    }
   },
   "outline": "none",
   "paramScale": "latch"
  },
  {
   "id": "slab1",
   "bone": "slab1",
   "prim": {
    "t": "box3",
    "size": [
     96,
     26,
     96
    ],
    "r": 2
   },
   "at": [
    0,
    13,
    0
   ],
   "mat": {
    "ramp": [
     "G_1",
     "G_2",
     "G_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1.5
   },
   "outline": "inherit"
  },
  {
   "id": "slab2",
   "bone": "slab2",
   "prim": {
    "t": "box3",
    "size": [
     88,
     26,
     88
    ],
    "r": 2
   },
   "at": [
    0,
    13,
    0
   ],
   "mat": {
    "ramp": [
     "S_1",
     "S_2",
     "S_3",
     "S_4"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1.5
   },
   "outline": "inherit"
  },
  {
   "id": "slab3",
   "bone": "slab3",
   "prim": {
    "t": "box3",
    "size": [
     80,
     26,
     80
    ],
    "r": 2
   },
   "at": [
    0,
    13,
    0
   ],
   "mat": {
    "ramp": [
     "G_2",
     "G_3"
    ],
    "shift": 1
   },
   "bevel": {
    "mode": "sdf",
    "px": 1.5
   },
   "outline": "inherit"
  },
  {
   "id": "slab4",
   "bone": "slab4",
   "prim": {
    "t": "box3",
    "size": [
     72,
     26,
     72
    ],
    "r": 2
   },
   "at": [
    0,
    13,
    0
   ],
   "mat": {
    "ramp": [
     "S_1",
     "S_2",
     "S_3"
    ],
    "shift": -1
   },
   "bevel": {
    "mode": "sdf",
    "px": 1.5
   },
   "outline": "inherit"
  },
  {
   "id": "vents",
   "bone": "slab1",
   "prim": {
    "t": "sdfunion",
    "k": 0,
    "items": [
     {
      "t": "box3",
      "size": [
       3,
       6,
       3
      ],
      "at": [
       48,
       13,
       0
      ]
     },
     {
      "t": "box3",
      "size": [
       3,
       6,
       3
      ],
      "at": [
       -48,
       13,
       0
      ]
     },
     {
      "t": "box3",
      "size": [
       3,
       6,
       3
      ],
      "at": [
       0,
       13,
       48
      ]
     },
     {
      "t": "box3",
      "size": [
       3,
       6,
       3
      ],
      "at": [
       0,
       13,
       -48
      ]
     }
    ],
    "op": "subtract",
    "repeatBones": [
     "slab1",
     "slab2",
     "slab3",
     "slab4"
    ]
   },
   "mat": {
    "ramp": [
     "L_1",
     "L_3"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "L_3",
    "k": 0.3,
    "kLatch": 1.2
   },
   "outline": "none"
  },
  {
   "id": "cap",
   "bone": "cap",
   "prim": {
    "t": "box3",
    "size": [
     32,
     12,
     32
    ],
    "r": 2
   },
   "at": [
    0,
    6,
    0
   ],
   "mat": {
    "ramp": [
     "G_1",
     "G_2",
     "G_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "outline": "inherit"
  },
  {
   "id": "capPort",
   "bone": "cap",
   "prim": {
    "t": "box3",
    "size": [
     6,
     1,
     3
    ],
    "r": 0
   },
   "at": [
    0,
    12,
    0
   ],
   "mat": {
    "ramp": [
     "L_3"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "L_3",
    "k": 1.0
   },
   "outline": "none"
  },
  {
   "id": "gainRing",
   "bone": "gainRing",
   "prim": {
    "t": "torus",
    "R": 60,
    "r": 1.5
   },
   "mat": {
    "ramp": [
     "TEAL",
     "L_2",
     "L_3"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1
   },
   "emissive": {
    "slot": "L_3",
    "k": 0.6
   },
   "outline": "none",
   "paramScale": "gain"
  }
 ],
 "chains": [
  {
   "id": "slabYaw1",
   "kind": "spring",
   "root": "slab1",
   "n": 1,
   "stick": 0,
   "k": 40,
   "zeta": 1.0
  },
  {
   "id": "slabYaw2",
   "kind": "spring",
   "root": "slab2",
   "n": 1,
   "stick": 0,
   "k": 40,
   "zeta": 1.0
  },
  {
   "id": "slabYaw3",
   "kind": "spring",
   "root": "slab3",
   "n": 1,
   "stick": 0,
   "k": 40,
   "zeta": 1.0
  },
  {
   "id": "slabYaw4",
   "kind": "spring",
   "root": "slab4",
   "n": 1,
   "stick": 0,
   "k": 40,
   "zeta": 1.0
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "core",
    "shape": "cyl",
    "bone": "core",
    "at": [
     0,
     60,
     0
    ],
    "r": 8,
    "size": [
     120
    ],
    "state": "exposed",
    "dmg": 1.0
   },
   {
    "id": "armour",
    "shape": "cyl",
    "bone": "root",
    "at": [
     0,
     66,
     0
    ],
    "r": 44,
    "size": [
     124
    ],
    "state": "always",
    "dmg": 0.25
   }
  ],
  "hit": [
   {
    "id": "column",
    "shape": "cyl",
    "bone": "core",
    "at": [
     0,
     60,
     0
    ],
    "r": 14,
    "size": [
     120
    ],
    "state": "latched",
    "dmg": 1,
    "parry": false
   },
   {
    "id": "sweep",
    "shape": "rect",
    "bone": "slab2",
    "at": [
     44,
     13,
     0
    ],
    "size": [
     96,
     10,
     24
    ],
    "state": "well_sweep",
    "dmg": 1
   }
  ]
 },
 "clips": [],
 "biomes": [
  "B3"
 ],
 "role": "boss"
 ,"variants": {
  "B1": {
   "OUT": "#3a1d10",
   "G_1": "#6b3216",
   "G_2": "#a2501f",
   "G_3": "#d9772c",
   "S_1": "#12303a",
   "S_2": "#1a4350",
   "S_3": "#1f5a66",
   "S_4": "#2b7b86",
   "L_1": "#ff5a2a",
   "L_2": "#f2a24a",
   "L_3": "#ffd08a",
   "HOT": "#fff3c8",
   "TEAL": "#1f5a66"
  }
 }
};

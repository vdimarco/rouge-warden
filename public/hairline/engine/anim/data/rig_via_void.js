// Rig data via_void (hairline.rig/1). From games/hairline/docs/RIG.md. Clips are in clips_*.js.
// Edits made by anim: see "Decisions by anim" in API.md.
export default {
 "schema": "hairline.rig/1",
 "id": "via_void",
 "view": "side",
 "axes": "x right, y up, origin at hole centre on the wire surface",
 "size": [
  24,
  24
 ],
 "palette": {
  "OUT": "#3a1d10",
  "CU_1": "#3a1d10",
  "CU_2": "#6b3216",
  "CU_3": "#a2501f",
  "CU_4": "#d9772c",
  "CU_5": "#f2a24a",
  "CU_6": "#ffd08a",
  "VOID": "#04080c",
  "FLASH": "#ffffff"
 },
 "params": [
  {
   "id": "grow",
   "def": 0.35,
   "min": 0.35,
   "max": 1
  },
  {
   "id": "open",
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
    0
   ],
   "len": 0
  },
  {
   "id": "ring",
   "parent": "root",
   "pos": [
    0,
    0
   ],
   "len": 12,
   "dir": [
    1,
    0
   ],
   "lim": [
    -30,
    30
   ]
  },
  {
   "id": "core",
   "parent": "root",
   "pos": [
    0,
    0
   ],
   "len": 8,
   "dir": [
    1,
    0
   ],
   "mount": "mouth"
  },
  {
   "id": "tendril0",
   "parent": "ring",
   "pos": [
    0,
    12
   ],
   "len": 5,
   "dir": [
    0,
    1
   ],
   "lim": [
    -20,
    20
   ]
  },
  {
   "id": "tendril1",
   "parent": "ring",
   "pos": [
    10,
    6
   ],
   "len": 5,
   "dir": [
    0.87,
    0.5
   ],
   "lim": [
    -20,
    20
   ]
  },
  {
   "id": "tendril2",
   "parent": "ring",
   "pos": [
    -10,
    6
   ],
   "len": 5,
   "dir": [
    -0.87,
    0.5
   ],
   "lim": [
    -20,
    20
   ]
  },
  {
   "id": "tendril3",
   "parent": "ring",
   "pos": [
    12,
    0
   ],
   "len": 5,
   "dir": [
    1,
    0
   ],
   "lim": [
    -20,
    20
   ]
  },
  {
   "id": "tendril4",
   "parent": "ring",
   "pos": [
    -12,
    0
   ],
   "len": 5,
   "dir": [
    -1,
    0
   ],
   "lim": [
    -20,
    20
   ]
  },
  {
   "id": "tendril5",
   "parent": "ring",
   "pos": [
    0,
    -12
   ],
   "len": 5,
   "dir": [
    0,
    -1
   ],
   "lim": [
    -20,
    20
   ]
  }
 ],
 "parts": [
  {
   "id": "tendrils",
   "bone": "ring",
   "prim": {
    "t": "capsule",
    "a": [
     0,
     0
    ],
    "b": [
     0,
     5
    ],
    "r": 0.5,
    "perBone": "tendril*"
   },
   "z": 1,
   "mat": {
    "ramp": [
     "CU_3",
     "CU_5"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "emissive": {
    "slot": "CU_6",
    "k": 0.4
   },
   "outline": "inherit"
  },
  {
   "id": "ring",
   "bone": "ring",
   "prim": {
    "t": "ring",
    "r": 12,
    "w": 3
   },
   "z": 2,
   "mat": {
    "ramp": [
     "CU_2",
     "CU_3",
     "CU_4",
     "CU_5"
    ]
   },
   "bevel": {
    "mode": "sdf",
    "px": 1.5
   },
   "emissive": {
    "slot": "CU_6",
    "k": 0.5
   },
   "outline": "inherit",
   "paramScale": "grow"
  },
  {
   "id": "core",
   "bone": "core",
   "prim": {
    "t": "ellipse",
    "r": [
     8,
     8
    ]
   },
   "z": 3,
   "mat": {
    "ramp": [
     "VOID",
     "CU_1"
    ]
   },
   "bevel": {
    "mode": "flat"
   },
   "outline": "none",
   "paramScale": "grow"
  }
 ],
 "chains": [
  {
   "id": "tendrilSway",
   "kind": "spring",
   "root": "ring",
   "n": 6,
   "stick": 0,
   "k": 120,
   "zeta": 0.7
  }
 ],
 "boxes": {
  "hurt": [
   {
    "id": "hole",
    "shape": "circle",
    "bone": "core",
    "at": [
     0,
     0
    ],
    "r": 9,
    "state": "always",
    "scaleParam": "grow",
    "rMin": 3
   }
  ],
  "hit": []
 },
 "clips": [],
 "biomes": [
  "B1"
 ],
 "role": "enemy"
};

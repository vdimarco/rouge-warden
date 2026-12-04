// config.js: every tuning constant. Director-owned (lane TD). Read-only for all other lanes.
// Source: docs/research/SYNTHESIS.md section 4, with the "Gap fixes" (G1 to G18) applied.
// A comment "Gn" marks a value that a gap fix changed. "REF-CHECK" marks a value that is
// re-derived when main-ref/PIXELGAME.jpg is on disk.
// Units: px, s, px/s, px/s^2, ticks (t = 1/60 s). World y is down.

import { ACTION, ACTION_COUNT } from './contracts.js';

const F = Object.freeze;

// ---------------------------------------------------------------------------
// Display and render
// ---------------------------------------------------------------------------

export const INTERNAL_W = 480;          // REF-CHECK
export const INTERNAL_H = 270;          // REF-CHECK
export const LOW_W = 576;               // G7: every low-res target is 576x352
export const LOW_H = 352;               // G7
export const PAD_X = 48;                // G7: the view is the window at (PAD_X, PAD_Y) in a low-res target
export const PAD_Y = 41;                // G7
export const TILE = 16;                 // px per tile (the collision enum is contracts.TILE)
export const VIEW_TILES_W = 30;
export const VIEW_TILES_H = 16.875;
export const SCALE_MODE = 'fill';       // 'fill' (sharp-bilinear) | 'integer'
export const BACKBUFFER_MAX_W = 1920;
export const BACKBUFFER_MAX_H = 1080;
export const LIGHT_BANDS = 8;           // ramp length. REF-CHECK. G18: one surface spans at most 5 adjacent entries
export const TONES_PER_MATERIAL_MAX = 5;
export const HEIGHT_SCALE = 16;         // px of height for g1.b = 1
export const LUT_SIZE = 16;
export const PROGRAM_MAX = 24;
export const DRAW_CALL_TARGET = 60;

/** G13: fixed instance-buffer regions per batch kind, in contracts.BATCH order. Total 8192. */
export const BATCH_REGION = F({ terrainDecor: 2048, rig: 2048, fx: 3072, hud: 1024 });

export const RENDER = F({
  ditherDefault: 0.35,
  ditherCharacter: 0.0,
  ditherLargeWall: 0.6,
  tintAmount: 0.6,
  normalAzimuthSteps: 16,
  normalElevationSteps: 4,
  entityLightFloor: 0.35,
  outline: 'outer',             // G6: outer, 4-connected, characters and pickups only
  outlineVoidMix: 0.5,          // G6: ramp shade 0 mixed 50% toward the biome void colour
  outlineSkipLevel: 6,          // G6: no outline pixel where the neighbour's lit level is >= 6
  rigQuadPad: 1,                // G6: rig quads are padded by 1 px so the outline is never clipped
  minFeatureWidth: 2,           // G1: hard limit for rotating features
  blendKMin: 0.5,               // smooth-union k, px
  blendKMax: 2.0,
  emissiveMax: 8,               // g2.a = strength / 8
  wetStreakTaps: 8,
  wetStreakLength: 24,
  bloomMips: 4,
  bloomThreshold: 0.9,
  bloomStrengthMin: 0.3,        // per biome, REF-CHECK
  bloomStrengthMax: 0.8,
  bloomBaseW: 288,              // G7: mips 288x176, 144x88, 72x44, 36x22
  bloomBaseH: 176,
  parallaxFactors: F([0.1, 0.25, 0.5]),   // G5: far skyline, mid city, near girders
  parallaxGroupsMax: 3,
  vignette: 0.25,
});

export const LIGHTING = F({
  lightCapacity: 64,            // CPU light list and data-texture columns
  maxLightsHigh: 32,
  maxLightsLow: 16,
  lightRadiusMax: 128,          // G9: level rule
  atlasW: 1024,
  atlasH: 64,
  shadowStepsHigh: 32,
  shadowStepsLow: 16,
  shadowTapsHigh: 5,
  shadowTapsLow: 3,
  shadowBias: 1.5,
  penetration: 4,               // px of light entering a wall face
  lightHeightDefault: 24,
  lightHeightRaking: 8,
  aoRadius: 8,
  aoMin: 0.45,
  aoCascadeScale: 0.5,          // AO halved when cascades are active
  jfaPasses: 10,                // plus one step-1 cleanup pass
  floodW: 144,                  // G7
  floodH: 88,                   // G7
  floodIterations: 12,
  floodTAir: 0.96,
  floodTSolid: 0.55,
  rcCascades: 6,                // G8 layout
  rcBase: 4,
  rcT0: 1,
  rcStepsPerInterval: 8,
  rcHitDistance: 0.5,
  rcDirBase: 0.6,               // G8: gi = fluence * (rcDirBase + rcDirGain * max(dot(N.xy, dirMean), rcDirMin))
  rcDirGain: 0.4,
  rcDirMin: -0.5,
  rcEnableMs: 4.0,              // cascades become default at or under this on the Intel UHD 770 (G14)
  rcHalfMs: 7.0,                // between the two: cascade 0 at probe spacing 2
  blobShadowAlpha: 0.5,         // character contact shadow
  flameLightRadius: 48,         // G5
  flameLightFlicker: 0.10,
  portalLightRadius: 72,        // G5
});

/**
 * Quality presets. `medium` is the default until cascades are measured (section 1.4).
 * `low` is also the no-float path. Runtime step-down order is QUALITY_STEP_DOWN.
 */
export const QUALITY = F({
  low: F({
    name: 'low', gi: 'flood', float: false, maxLights: 16, shadowSteps: 16, shadowTaps: 3,
    bloomMips: 2, lightScale: 0.5, rcProbeSpacing0: 1, rain: true, wet: false, fog: true,
  }),
  medium: F({
    name: 'medium', gi: 'flood', float: true, maxLights: 32, shadowSteps: 32, shadowTaps: 5,
    bloomMips: 4, lightScale: 1, rcProbeSpacing0: 1, rain: true, wet: true, fog: true,
  }),
  high: F({
    name: 'high', gi: 'cascades', float: true, maxLights: 32, shadowSteps: 32, shadowTaps: 5,
    bloomMips: 4, lightScale: 1, rcProbeSpacing0: 1, rain: true, wet: true, fog: true,
  }),
});
export const QUALITY_DEFAULT = 'medium';
export const QUALITY_AUTO = F({
  probeFrames: 30,
  probeLowMs: 12,               // startup probe average over this -> start on 'low'
  stepDownFrames: 60,
  stepDownMs: 15,               // 60-frame average over this -> drop one knob
});
/** Knobs dropped one at a time, in this order: [field, from, to]. */
export const QUALITY_STEP_DOWN = F([
  F(['gi', 'cascades', 'flood']),
  F(['maxLights', 32, 16]),
  F(['shadowSteps', 32, 16]),
  F(['bloomMips', 4, 2]),
]);

/** WebGL context attributes (section 1.3 with G10: desynchronized is off by default). */
export const CONTEXT_ATTRIBS = F({
  antialias: false, depth: false, stencil: false, alpha: true,
  powerPreference: 'high-performance', desynchronized: false, preserveDrawingBuffer: false,
});

// ---------------------------------------------------------------------------
// Loop and input
// ---------------------------------------------------------------------------

export const TICK_RATE = 60;
export const DT = 1 / 60;

export const LOOP = F({
  maxSteps: 5,
  deltaClamp: 0.25,
  deltaSnapMs: 0.2,
});

export const INPUT = F({
  jumpBuffer: 0.12,
  attackBuffer: 0.15,
  rollBuffer: 0.12,
  skillBuffer: 0.45,    // FIX7: a skill pressed during a swing, shot, parry or roll fires when the hero can act
  coyote: 0.10,
  stickDeadzone: 0.25,
  digitalOn: 0.5,
  digitalOff: 0.35,
  verticalThreshold: 0.6,
  triggerThreshold: 0.5,
});

function bind(list) {
  const out = [];
  for (let i = 0; i < ACTION_COUNT; i++) out.push(F(list[i] ? list[i].slice() : []));
  return F(out);
}

/**
 * G17 default bindings. Arrays are indexed by contracts.ACTION.
 *   kb:  KeyboardEvent.code values; mouse buttons are 'Mouse0' (left), 'Mouse1', 'Mouse2' (right)
 *   pad: standard-mapping button indices (A 0, B 1, X 2, Y 3, LB 4, RB 5, LT 6, RT 7,
 *        Back 8, Start 9, d-pad up 12, down 13, left 14, right 15)
 * E is context-sensitive: INTERACT inside an interact zone, SKILL2 elsewhere. The player
 * controller decides; input reports both actions for the same key.
 */
export const BINDINGS = F({
  kb: bind({
    [ACTION.LEFT]: ['KeyA', 'ArrowLeft'],
    [ACTION.RIGHT]: ['KeyD', 'ArrowRight'],
    [ACTION.UP]: ['KeyW', 'ArrowUp'],
    [ACTION.DOWN]: ['KeyS', 'ArrowDown'],
    [ACTION.JUMP]: ['Space'],
    [ACTION.ROLL]: ['ShiftLeft'],
    [ACTION.MELEE]: ['KeyJ', 'Mouse0'],
    [ACTION.RANGED]: ['KeyK', 'Mouse2'],
    [ACTION.PARRY]: ['KeyL', 'ControlLeft'],
    [ACTION.SKILL1]: ['KeyQ'],
    [ACTION.SKILL2]: ['KeyE'],
    [ACTION.MEDKIT]: ['KeyR'],
    [ACTION.INTERACT]: ['KeyE'],
    [ACTION.MAP]: ['Tab'],
    [ACTION.PAUSE]: ['Escape'],
    [ACTION.ULT]: ['KeyF'],
  }),
  pad: bind({
    [ACTION.LEFT]: [14],
    [ACTION.RIGHT]: [15],
    [ACTION.UP]: [12],
    [ACTION.DOWN]: [13],
    [ACTION.JUMP]: [0],
    [ACTION.ROLL]: [1],
    [ACTION.MELEE]: [2],
    [ACTION.RANGED]: [3],
    [ACTION.PARRY]: [7],
    [ACTION.SKILL1]: [4],
    [ACTION.SKILL2]: [5],
    [ACTION.MEDKIT]: [6],
    [ACTION.INTERACT]: [12, 3],
    [ACTION.MAP]: [8],
    [ACTION.PAUSE]: [9],
    [ACTION.ULT]: [10],              // left stick click (11, the right one, skips a lesson: ui/tutorcard.js)
  }),
  padAxisX: 0,
  padAxisY: 1,
  /** Keys whose browser default is suppressed while the game has focus. */
  preventDefault: F(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ShiftLeft']),
});

// ---------------------------------------------------------------------------
// Player movement (G1: 30 px hero)
// ---------------------------------------------------------------------------

export const PLAYER = F({
  rigHeight: 30,                // G1. REF-CHECK. Fallback 36 px if pixel stability fails (G19.7)
  colliderW: 10,                // G1
  colliderH: 26,                // G1
  rollColliderW: 10,            // G1
  rollColliderH: 12,            // G1
  runSpeed: 150,                // G1
  groundAccel: 1800,
  groundDecel: 2200,
  groundTurn: 3000,
  airAccel: 1200,
  airDecel: 600,
  // Play-test 1 (traversal): one held jump clears one storey (64 px) with 13 px to spare, so the
  // walkway above is reached from below without a ladder. Was 56 px (G1), which never reached it.
  jumpHeight: 77,               // jumpSpeed^2 / (2 * gravityRise)
  jumpApexTime: 0.41,           // jumpSpeed / gravityRise
  gravityRise: 900,
  gravityFall: 1250,            // G1
  jumpSpeed: 372,
  jumpCutSpeed: 90,             // G1: on release vy = max(vy, -90)
  apexHangGravityScale: 0.5,
  apexHangSpeed: 35,            // while |vy| < 35 and jump held
  doubleJumpSpeed: 300,         // about 50 px more (the Twin Thrusters augment)
  maxFall: 360,
  fastFall: 440,
  cornerCorrection: 4,
  stepUp: 4,
  ledgeClimbAbove: 10,          // window around the hand: +10 / -6 px
  ledgeClimbBelow: 6,
  ledgeClimbTime: 0.18,
  ledgeSnap: 6,                 // feet within 6 px below a lip, moving toward it
  // Wave 1C (cold open): floor to floor in the first rooms without a perfect jump.
  mantleAbove: 14,              // a lip this much higher than the climb window still catches while the jump tops out
  mantleVy: 140,                // "tops out": rising slower than this (px/s), or falling
  mantleTime: 0.26,             // a mantle is a slower climb
  popReach: 96,                 // Up + Jump under a one-way floor whose top is at most this far over the feet: a pop
  popClear: 10,                 // the pop lifts the feet this far over that floor's top, and a lifted thumb does not cut it
  wallSlideMin: 60,             // Rune A, Mag Grips (G2)
  wallSlideMax: 120,
  wallSlideRamp: 1.0,           // s from min to max
  wallJumpVx: 190,
  wallJumpVy: 280,              // G1 (applied upward)
  wallJumpLock: 0.14,
  wallReach: 3,
  wallCoyote: 0.08,
  rollSpeed: 250,
  rollBoostTime: 0.28,          // then eases to run speed
  rollTime: 0.40,
  rollIFrameStart: 0.05,
  rollIFrameEnd: 0.30,
  rollCooldown: 0.25,
  airRolls: 1,
  airRollScale: 0.7,
  onewayDropIgnore: 0.20,
  liftCapX: 400,
  liftCapY: 220,                // applied upward
  liftGrace: 0.15,
  waterGravityScale: 0.35,
  waterMaxFall: 70,
  waterRunScale: 0.6,
  ladderSpeed: 150,             // play-test 1: was 80 (G5); a storey takes 0.43 s
  ladderSnapTicks: 4,           // G5
  ladderCatch: 8,               // play-test 1: px each side of the body's centre line that still grabs a ladder
  peekHold: 0.5,
});

/** Assist defaults (all on). Priority when several fire: ledge climb > ground jump > coyote > wall jump > double jump. */
export const ASSISTS = F({ coyote: true, buffer: true, corner: true, stepUp: true, ledgeClimb: true, ledgeSnap: true, autoFace: true, rollCancel: true });

// ---------------------------------------------------------------------------
// Combat (G2 health model)
// ---------------------------------------------------------------------------

export const COMBAT = F({
  playerHp: 150,                // G2
  // Wave 1A (danger pass): the shield took every hit of the only real run (253 of 253 damage), so it is
  // smaller, refills slower and waits a little longer after a melee hit. Was 50, 25/s, 4 s, 8 s.
  shieldMax: 35,                // G2: absorbs damage first; replaces one-hit protection
  shieldRegen: 12,              // per s
  shieldDelay: 5.0,             // s without being hit, after a melee hit or a hazard
  shieldDelayShot: 8.0,         // s without being hit, after a bolt or a laser (round 4, finding 2)
  shieldBreakStop: 5,           // wave 1A: hitstop ticks on the hero (and the attacker) when the shield breaks
  lowHpFraction: 0.3,           // wave 1A: under this share of max health the heartbeat and the red edge come on
  energyPips: 4,                // G2
  energyRegenTime: 6.0,         // s per pip
  energyPerParry: 1,
  energyPerEliteKill: 1,
  dashStrikeCost: 1,
  skillCostMin: 1,
  skillCostMax: 2,
  rallyFraction: 0.8,           // of damage taken becomes recoverable
  rallyDrainDelay: 0.5,         // s (round 4: was 0.08)
  rallyDrainRate: 0.10,         // of max HP per s (round 4: was 0.30)
  rallyRegain: 0.12,            // of damage dealt
  hurtLock: 0.25,
  hurtIFrames: 1.0,
  // Frame data in ticks: startup, active, recovery.
  saber: F([F([5, 4, 9]), F([5, 4, 10]), F([9, 5, 16])]),   // Plasma Saber, 3-hit combo
  cleaver: F([18, 6, 22]),      // Thermal Cleaver
  blaster: F([8, 0, 12]),       // Laser Blaster: hitscan (G2), no active window
  blasterAimTicks: 8,
  beamTicks: 4,                 // G5: 2 px bright beam for 4 ticks
  shieldRaise: 0.37,
  parryWindow: 0.20,
  parryWhiffLock: 0.6,
  blockFraction: 0.75,
  diveDamage: F([35, 90, 135]), // by fall height
  diveRadiusTiles: F([1, 2, 2]),
  autoFaceTiles: 2.5,
  chipDamageMul: 1.15,          // per stat chip of the matching colour
  chipHpBonus: 0.25,            // of max HP per chip
  hitstopLight: 3,
  hitstopHeavy: 6,
  hitstopCrit: 8,
  hitstopKill: 5,
  hitstopHurt: 7,
  hitstopParry: 10,
  hitstopCap: 12,
  eliteKillStop: 12,            // t, then slow motion
  eliteKillSlowScale: 0.3,
  eliteKillSlowTime: 0.5,
  traumaLight: 0.15,
  traumaHeavy: 0.35,
  traumaCrit: 0.45,
  traumaHurt: 0.5,
  shakeMaxX: 5,
  shakeMaxY: 4,
  shakeDecay: 1.8,              // trauma per s
  shakeHz: 30,
  knockXMin: 140,
  knockXMax: 260,
  knockYMin: 80,                // applied upward
  knockYMax: 160,
  knockFriction: 1400,
  breachPoints: 100,
  breachStun: 1.4,
  breachDecay: 20,              // per s
  streakKills: 8,
  streakSpeedBonus: 0.40,
  streakTime: 10,
  cursedKills: 10,
  depthScale: 1.25,             // enemy HP and damage per biome depth
  eliteHpMul: 4,
  eliteBurstAt: 0.5,
  flashTicks: 2,
  contactDamage: false,
  crateFuseTicks: 6,            // G5
  crateBlastTiles: 2,
});

export const ENEMY = F({
  patrolSpeed: 40,
  chaseSpeed: 90,
  visionAheadTiles: 8,
  visionVerticalTiles: 3,
  visionBehindTiles: 2,
  noticeMin: 0.3,
  noticeMax: 0.5,
  telegraphLightMin: 0.25,      // round 4: the Wire Rat bites after 0.25 to 0.3 s
  telegraphLightMax: 0.6,
  telegraphHeavyMin: 0.7,
  telegraphHeavyMax: 1.0,
  recoverMin: 0.4,
  recoverMax: 0.9,
  tokensMelee: 2,
  tokensRanged: 1,
  cooldownMin: 0.8,
  cooldownMax: 2.0,
  cooldownJitter: 0.2,
  projectileSpeedMin: 120,
  projectileSpeedMax: 200,
  leashTiles: 14,
  loseTargetTime: 3.0,
  noAttackAfterEnterView: 0.4,
  noAttackAfterRoomLoad: 0.5,
  heightMin: 28,                // G1
  heightMax: 32,
  heightHeavyMax: 36,
});

// ---------------------------------------------------------------------------
// Camera (section 1.8 with the G11 formula)
// ---------------------------------------------------------------------------

export const CAMERA = F({
  deadZoneX: 0.04,              // of view width
  deadZoneY: 0.10,              // of view height
  distGain: 0.8,                // G11: (0.8 * |dist| - deadZone * view)
  spdX: 0.015,
  spdY: 0.023,
  baseFrict: 0.89,
  zoomFrict: 0.027,             // G11: frict = baseFrict - zoom * zoomFrict * baseFrict
  boundsBrake: 0.10,            // of view
  brakeGain: 0.9,               // G11: frict *= 1 - 0.9 * brakeRatio (1.0 when moving left or up into the bound)
  brakeGainNeg: 1.0,
  lookAhead: 0.12,              // of view width, times facing
  lookVelTime: 0.15,            // + clamp(vx * 0.15 s, lookVelMax)
  lookVelMax: 0.08,             // of view width
  lookTime: 0.4,
  lookFlipDist: 16,
  lookFlipTime: 0.25,
  groundOffset: 0.10,           // ground reference minus 10% of view height
  fallTrackDelay: 0.25,
  fallLead: 0.18,               // of view height
  bumpFrict: 0.85,
  zoomBumpFrict: 0.9,
  zoomBumpMax: 0.05,
  zoomBumpTime: 0.4,
  peekHold: 0.5,
  peekDist: 0.30,               // of view height
});

// ---------------------------------------------------------------------------
// Animation and secondary motion
// ---------------------------------------------------------------------------

export const ANIMATION = F({
  poseRate: 20,                 // Hz default; per clip 12 / 15 / 20 / 30
  poseRates: F([12, 15, 20, 30]),
  anticipationMin: 2, anticipationMax: 5,   // t
  activeMin: 2, activeMax: 4,
  slashPersistMin: 4, slashPersistMax: 8,
  blendLocoMin: 3, blendLocoMax: 5,
  blendAttack: 0,
  landSquash: 0.8,
  landSquashTicks: 4,
  jumpStretch: 1.15,
  ikReach: 0.98,
  verletSeg: 4,
  verletIterations: 3,
  verletDamping: 0.985,
  verletGravity: 600,
  waterK: 0.025,
  waterD: 0.025,
  waterSpread: 0.2,
  waterPasses: 4,
  waterColumn: 2,
  // Surface clamps (requested by lane H, docs/log/H.md). Units: px, px per tick, column speed per px/s of entry speed.
  waterMaxOffset: 12,           // px, keeps a splash inside a one-tile-deep pool
  waterMaxSpeed: 2.5,           // px per tick
  waterSplashScale: 0.25 / 60,  // entry speed in px/s -> column speed in px per tick
});

// ---------------------------------------------------------------------------
// FX from the reference (G5)
// ---------------------------------------------------------------------------

export const FX = F({
  rainLayers: 3,
  rainLenMin: 6, rainLenMax: 14,
  rainAngle: 15 * Math.PI / 180,          // from vertical
  rainSpeedMin: 500, rainSpeedMax: 800,
  rainFogGain: 0.5,
  rainBase: 0.06,
  flameW: 12, flameH: 14,
  flameHz: 15,
  flameThresholds: F([0.25, 0.45, 0.65]), // orange / yellow / hot white
  flameShear: 0.02,                       // x shear = -vx * 0.02
  flameEmbersMin: 2, flameEmbersMax: 4,   // per s
  portalW: 20, portalH: 36,
  portalSwirlHz: 12,
  irisWipeTicks: 12,                      // G3
  floatRise: 24,
  floatTicks: 40,
  glitchEveryTicks: 2,
  glitchDashesMin: 6, glitchDashesMax: 10,
  glitchLenMin: 4, glitchLenMax: 12,
  glitchLife: 8,
  aimLineWidth: 1,
  beamWidth: 2,
  foregroundClearFraction: 0.6,           // DECOR_FRONT never over the middle 60% of the play lane
});

// ---------------------------------------------------------------------------
// World generation (G3: rooms joined by portals, no packing)
// ---------------------------------------------------------------------------

export const WORLDGEN = F({
  roomMinW: 30, roomMinH: 17,             // tiles: exactly one screen
  roomMaxW: 90, roomMaxH: 34,
  storeyPitchTiles: 4,                    // G1: 64 px storey pitch with 1 tile slabs
  slabTiles: 1,
  templatesMin: 8, templatesMax: 12,      // per biome
  nodesMin: 8, nodesMax: 14,
  criticalMin: 5, criticalMax: 8,
  branchesMin: 2, branchesMax: 3,
  combatTilesPerMonster: 5,
  spawnExclusionTiles: 10,
  scrolls: F({ undercroft: 2, scaffold: 3, bazaar: 3, foundry: 3, foreman: 0 }),
  validatorSeeds: 1000,
  genBudgetMs: 50,
  lightAnchorsMin: 2,                     // G18: of different hue
  openViewW: 8, openViewH: 6,             // G18: one open view with no play-layer tiles
  envelopeRunFractions: F([0, 0.5, 1]),   // G4: jump envelope sampling
  orangeHueGuardDeg: 20,                  // G18
});

// ---------------------------------------------------------------------------
// Audio and pools
// ---------------------------------------------------------------------------

export const AUDIO = F({
  schedulerMs: 25,
  lookahead: 0.1,
  voices: 24,
  voicesPerSound: 3,
  retriggerMs: 30,
  pitchJitter: 0.06,
  gainJitter: 0.10,
  duckDepth: 0.6,
  duckAttackMs: 15,
  duckReleaseMs: 250,
  limiterThresholdDb: -6,
  limiterRatio: 12,
  limiterAttackMs: 3,
  limiterReleaseMs: 100,
  variantsMin: 2, variantsMax: 4,
  bpmMin: 100, bpmMax: 120,               // G18
  patternSteps: 16,
  barsPerPhrase: 4,
});

export const POOLS = F({
  particles: 4096,
  projectiles: 256,
  entities: 512,
  instances: 8192,
  lights: 64,
  spatialCell: 64,
  activeMarginTiles: 8,                   // view plus 8 tiles is simulated
});

export const SAVE = F({ prefix: 'pv.', version: 1 });

/** Performance gates (section 6.4 with G12), for tools and the profiler overlay. Milliseconds. */
export const PERF = F({
  flood: F({ lighting: 4, lowRes: 5.5, p50: 8, p95: 12, p99: 16.6 }),
  cascades: F({ lighting: 7, lowRes: 8.5, p50: 11, p95: 14, p99: 16.6 }),
  present: 1.5,
  jsSim: 1.5, jsBatch: 1.0, jsSubmit: 1.0,
  longFrame: 20,
  drawCalls: 60,
  loadSeconds: 2,
});

/** One object with everything, for tools that want to dump or diff the whole config. */
const config = F({
  INTERNAL_W, INTERNAL_H, LOW_W, LOW_H, PAD_X, PAD_Y, TILE, VIEW_TILES_W, VIEW_TILES_H,
  SCALE_MODE, BACKBUFFER_MAX_W, BACKBUFFER_MAX_H, LIGHT_BANDS, TONES_PER_MATERIAL_MAX,
  HEIGHT_SCALE, LUT_SIZE, PROGRAM_MAX, DRAW_CALL_TARGET, BATCH_REGION, RENDER, LIGHTING,
  QUALITY, QUALITY_DEFAULT, QUALITY_AUTO, QUALITY_STEP_DOWN, CONTEXT_ATTRIBS,
  TICK_RATE, DT, LOOP, INPUT, BINDINGS, PLAYER, ASSISTS, COMBAT, ENEMY, CAMERA, ANIMATION,
  FX, WORLDGEN, AUDIO, POOLS, SAVE, PERF,
});
export default config;

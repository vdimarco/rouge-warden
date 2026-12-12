#!/usr/bin/env python3
"""Writes design/anim/heroes-1.json: keyframe pose tables for Brannoc, Sela and Oriel.

Run: python3 -I games/hollow-crown/tools/anim/heroes-1.py
Format: design/anim/README.md. Every key lists every joint (full pose).
Root y is solved from the legs (the lower foot touches the ground) unless a key sets y.

Sources (2026-12-06): no motion clips exist for heroes-1 (fal balance exhausted, see
STATUS.md), so `refs/motion/heroes-1/` is empty. Rest poses, bone lengths and weapon
holds are measured on the turnaround sheets (pixel numbers in RIG notes). Action keys are
planned on the 12 fps grid that the clips will use; `frame` is the 12 fps index and `src`
says what each key is based on. Re-measure against the clips when they exist.
"""
import json, math, os

FPS = 12
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'design', 'anim', 'heroes-1.json'))

CORE = ['spine', 'chest', 'neck', 'head',
        'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR',
        'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'weapon']

EASE = {'linear': ('linear', 0), 'inQuad': ('in', 0), 'inCubic': ('in', 1), 'outQuad': ('out', 0),
        'outCubic': ('out', 1), 'inOutQuad': ('inOut', 0), 'step': ('step', 0)}

def snap(t):
    # every key and event sits on the 12 fps grid of the clips
    return round(t * FPS) / FPS

def r1(v):
    return round(v + 0.0, 1)

# ---------------------------------------------------------------- rigs
RIGS = {
  'brannoc': {
    'height': 1.35, 'note': 'Locked sheet refs/locked/heroes-1/brannoc-sheet.webp, 3/4 view: head top y225, sole y395 '
            '(170 px = 1.35 tiles, 126 px per tile), belt y330, hip y345, knee y368, shoulder y280. '
            'Shovel butt (465,390) to blade top (285,195): 265 px, 43 deg from vertical; right hand (370,290) '
            'on the shaft at chest, left hand (430,360) near the butt.',
    'bones': {
      'root': [None, [0, 0.40, 0]], 'spine': ['root', [0, 0, 0], 0.22], 'chest': ['spine', [0, 0.22, 0], 0.30],
      'neck': ['chest', [0, 0.30, 0], 0.04], 'head': ['neck', [0, 0.04, 0], 0.35],
      'upperArmL': ['chest', [0.30, 0.26, 0], 0.24], 'foreArmL': ['upperArmL', [0, -0.24, 0], 0.21], 'handL': ['foreArmL', [0, -0.21, 0], 0.09],
      'upperArmR': ['chest', [-0.30, 0.26, 0], 0.24], 'foreArmR': ['upperArmR', [0, -0.24, 0], 0.21], 'handR': ['foreArmR', [0, -0.21, 0], 0.09],
      'thighL': ['root', [0.14, 0, 0], 0.19], 'shinL': ['thighL', [0, -0.19, 0], 0.17], 'footL': ['shinL', [0, -0.17, 0], 0.20],
      'thighR': ['root', [-0.14, 0, 0], 0.19], 'shinR': ['thighR', [0, -0.19, 0], 0.17], 'footR': ['shinR', [0, -0.17, 0], 0.20],
      'weapon': ['chest', [0, 0, 0], 1.70],
      'kiln': ['chest', [0, 0.12, -0.28], 0.36],
    },
    'weapon': {'name': 'coal shovel', 'space': 'chest', 'origin': 'shaft butt', 'grips': {'handL': 0.20, 'handR': 0.72},
               'parts': 'shaft 0 to 1.15, iron blade 1.15 to 1.70 (0.32 wide)'},
    'extras': {'kiln': 'clay dome on the back, radius 0.36, mouth faces back; keyed pitch (lean) and yaw; '
                       'spring layer adds lag. Chimney top at 1.62 tiles emits smoke on `smoke` events.'},
  },
  'sela': {
    'height': 1.45, 'note': 'Sheet refs/heroes-1/sela-sheet.webp (not locked, build per BIBLE 4.2), side view: hat brim y205, '
            'head top under hat y215, chin y265, shoulder y285, hip y360 (hidden by coat), hem y405, sole y460 '
            '(245 px = 1.45 tiles, 169 px per tile). Hat 0.42 tall, candle 0.12. Crossbow held level at hip height '
            '(y330, 0.77 tiles), lantern hangs under the stock. Build one lantern, a crossbow with a stock.',
    'bones': {
      'root': [None, [0, 0.62, 0]], 'spine': ['root', [0, 0, 0], 0.22], 'chest': ['spine', [0, 0.22, 0], 0.25],
      'neck': ['chest', [0, 0.25, 0], 0.06], 'head': ['neck', [0, 0.06, 0], 0.30],
      'upperArmL': ['chest', [0.17, 0.22, 0], 0.26], 'foreArmL': ['upperArmL', [0, -0.26, 0], 0.23], 'handL': ['foreArmL', [0, -0.23, 0], 0.08],
      'upperArmR': ['chest', [-0.17, 0.22, 0], 0.26], 'foreArmR': ['upperArmR', [0, -0.26, 0], 0.23], 'handR': ['foreArmR', [0, -0.23, 0], 0.08],
      'thighL': ['root', [0.08, 0, 0], 0.30], 'shinL': ['thighL', [0, -0.30, 0], 0.28], 'footL': ['shinL', [0, -0.28, 0], 0.16],
      'thighR': ['root', [-0.08, 0, 0], 0.30], 'shinR': ['thighR', [0, -0.30, 0], 0.28], 'footR': ['shinR', [0, -0.28, 0], 0.16],
      'weapon': ['chest', [0, 0, 0], 0.55],
      'hat': ['head', [0, 0.24, 0], 0.42],
      'coatF': ['root', [0, 0.02, 0.10], 0.42], 'coatB': ['root', [0, 0.02, -0.10], 0.42],
      'lantern': ['weapon', [0, -0.04, 0.30], 0.15],
    },
    'weapon': {'name': 'lantern crossbow', 'space': 'chest', 'origin': 'stock butt', 'grips': {'handR': 0.12, 'handL': 0.30},
               'parts': 'wooden stock 0 to 0.55, brass bow across the front (span 0.8), lantern on a 0.15 chain at 0.30'},
    'extras': {'hat': 'stovepipe hat with candle; keyed pitch and roll, plus a spring layer (lags turns). Event `hatOff` detaches it as a body.',
               'coatF': 'front coat skirt, 2-bone strip; keyed pitch is the target, verlet layer adds flap.',
               'coatB': 'back coat skirt, same; flares on run and spin.',
               'lantern': 'pendulum (physics only, never keyed; damping 0.85).'},
  },
  'oriel': {
    'height': 1.50, 'note': 'Sheet refs/heroes-1/oriel-sheet.webp (not locked), 3/4 view: head top y157, chin y225, shoulder y240, '
            'belt y300, hip y345, knee y390, sole y435 (278 px = 1.50 tiles, 185 px per tile). Staff 270 px = 1.46 tiles, '
            'right hand on it at y255 (0.97 tiles up). Hunch from raw oriel-sheet-c3-1 (design note): torso about 35 deg '
            'forward, head lifted back to look ahead; BIBLE 4.3 says hunched, goggles on the forehead.',
    'bones': {
      'root': [None, [0, 0.50, 0]], 'spine': ['root', [0, 0, 0], 0.24], 'chest': ['spine', [0, 0.24, 0], 0.30],
      'neck': ['chest', [0, 0.30, 0.03], 0.07], 'head': ['neck', [0, 0.07, 0], 0.30],
      'upperArmL': ['chest', [0.24, 0.25, 0], 0.27], 'foreArmL': ['upperArmL', [0, -0.27, 0], 0.24], 'handL': ['foreArmL', [0, -0.24, 0], 0.09],
      'upperArmR': ['chest', [-0.24, 0.25, 0], 0.27], 'foreArmR': ['upperArmR', [0, -0.27, 0], 0.24], 'handR': ['foreArmR', [0, -0.24, 0], 0.09],
      'thighL': ['root', [0.10, 0, 0], 0.25], 'shinL': ['thighL', [0, -0.25, 0], 0.21], 'footL': ['shinL', [0, -0.21, 0], 0.18],
      'thighR': ['root', [-0.10, 0, 0], 0.25], 'shinR': ['thighR', [0, -0.25, 0], 0.21], 'footR': ['shinR', [0, -0.21, 0], 0.18],
      'weapon': ['chest', [0, 0, 0], 1.46],
      'apron': ['spine', [0, 0.05, 0.14], 0.40],
    },
    'weapon': {'name': 'blowpipe staff', 'space': 'chest', 'origin': 'staff foot', 'grips': {'handR': 0.97, 'handL': 0.75},
               'parts': 'brass-bound pipe 0 to 1.34, glowing glass bead (radius 0.12) at 1.40. The origin is the mouth end: on the ground when he walks, at his mouth when he blows'},
    'extras': {'apron': 'leather apron, 2-bone strip from the belt; keyed pitch is the target, verlet layer adds swing.'},
  },
}

# ---------------------------------------------------------------- helpers
def legh(rig, side, j, rootPitch):
    b = RIGS[rig]['bones']
    lt, ls = b['thigh' + side][2], b['shin' + side][2]
    t, _, rl = j['thigh' + side]
    s = j['shin' + side][0]
    te = t - rootPitch
    return lt * math.cos(math.radians(te)) * math.cos(math.radians(rl)) + ls * math.cos(math.radians(te - s))

def flatfoot(j, side, rootPitch=0):
    t = j['thigh' + side][0] - rootPitch
    s = j['shin' + side][0]
    old = j['foot' + side]
    j['foot' + side] = [r1(s - t), old[1], old[2]]   # internal sign: + = toes up; flipped on output

class Hero:
    def __init__(self, rig, base, wpos):
        self.rig, self.base, self.wpos = rig, base, wpos

    def key(self, t, ease, src, root=None, y=None, lift=0.0, wpos=None, flat=('L', 'R'), ik=None, **j):
        t = snap(t)
        attach = {}
        for a in ('hatTo', 'lanternTo'):
            if a in j:
                attach[a[:-2]] = j.pop(a)
        pose = {k: list(v) for k, v in self.base.items()}
        for k, v in j.items():
            if k not in pose:
                raise KeyError(f'{self.rig}: unknown joint {k}')
            pose[k] = list(v)
        root = dict(root or {})
        rp = root.get('pitch', 0)
        for s in flat:
            flatfoot(pose, s, rp)
        b = RIGS[self.rig]['bones']
        if y is None:
            rest = b['thighL'][2] + b['shinL'][2]
            y = max(legh(self.rig, 'L', pose, rp), legh(self.rig, 'R', pose, rp)) - rest + lift
        for f in ('footL', 'footR'):   # shared format: foot pitch + = toes down
            pose[f] = [-pose[f][0], pose[f][1], pose[f][2]]
        H = RIGS[self.rig]['height']
        e, k3 = EASE[ease]
        out = {'t': round(t, 3), 'frame': None, 'grid': int(round(t * FPS)), 'ref': src, 'ease': e}
        if k3:
            out['easePow'] = 3
        out['root'] = {'y': round(y / H, 4), 'pitch': r1(rp), 'yaw': r1(root.get('yaw', 0))}
        out['pose'] = {k: [r1(a) for a in pose[k]] for k in pose}
        out['weaponPos'] = [round(a, 3) for a in (wpos or self.wpos)]
        if ik:
            out['ik'] = ik
        if attach:
            out['attach'] = attach
        return out

def clip(name, length, loop, keys, events, notes, **extra):
    length = snap(length)
    assert keys[-1]['grid'] == round(length * FPS), (name, keys[-1]['t'], length)
    for k in ('airborne', 'dash'):
        if k in extra:
            extra[k] = [round(snap(x), 3) for x in extra[k]]
    hit = [e['t'] for e in events if e['name'] == 'hit']
    rel = [e['t'] for e in events if e['name'] == 'release']
    cast = [e['t'] for e in events if e['name'] == 'cast']
    extra.pop('hitNorm', None)
    if hit:
        extra['hitAt'] = hit[0]
    if rel:
        extra['releaseAt'] = rel[0]
    if 'castPoint' in extra and cast:
        extra['castPoint'] = cast[0]
    frames = [k['grid'] for k in keys]
    assert frames == sorted(set(frames)), (name, frames)
    c = {'length': round(length, 3), 'frames': int(round(length * FPS)), 'loop': loop, 'measured': False, 'notes': notes,
         'keys': keys, 'events': sorted(events, key=lambda e: e['t'])}
    c.update(extra)
    return name, c

def ev(t, name, **kw):
    t = snap(t)
    e = {'t': round(t, 3), 'grid': int(round(t * FPS)), 'name': name}
    e.update(kw)
    return e

SHEET = {'brannoc': 'sheet brannoc 3/4 view', 'sela': 'sheet sela side view', 'oriel': 'sheet oriel 3/4 view + raw c3-1 hunch'}
PLAN = 'plan'  # planned on the 12 fps grid, no clip yet

# ================================================================ BRANNOC
B_BASE = {
    'spine': [6, 0, 0], 'chest': [4, 8, 0], 'neck': [-4, 0, 0], 'head': [-4, -6, 0],
    'upperArmL': [38, 0, 14], 'foreArmL': [30, 0, 0], 'handL': [0, 0, 0],
    'upperArmR': [52, 0, 22], 'foreArmR': [88, 0, 0], 'handR': [10, 0, 0],
    'thighL': [10, 8, 10], 'shinL': [16, 0, 0], 'footL': [0, 8, 0],
    'thighR': [-4, 8, 10], 'shinR': [10, 0, 0], 'footR': [0, 8, 0],
    'weapon': [47, -82, 0], 'kiln': [0, 0, 0],
}
B_WPOS = [0.22, -0.30, 0.18]   # shaft butt by the left hip, in chest space
B_IK = {'handL': 'handL', 'handR': 'handR'}
b = Hero('brannoc', B_BASE, B_WPOS)
S = SHEET['brannoc']
bc = []

bc.append(clip('idle', 2.0, True, [
    b.key(0.0, 'inOutQuad', S + ' (rest stance as drawn: shovel at port arms, wide feet)', ik=B_IK),
    b.key(0.5, 'inOutQuad', PLAN + ' breath in', chest=[1, 8, 0], kiln=[-3, 0, 0], ik=B_IK, lift=0.01),
    b.key(1.0, 'inOutQuad', PLAN + ' breath out, kiln settles', chest=[6, 8, 0], kiln=[2, 0, 0], ik=B_IK, lift=-0.01),
    b.key(1.4, 'outQuad', PLAN + ' side glance (humor beat)', head=[-2, -30, 4], neck=[-4, -8, 0], ik=B_IK),
    b.key(1.7, 'inOutQuad', PLAN + ' glance back', head=[-4, -6, 0], ik=B_IK),
    b.key(2.0, 'inOutQuad', 'loop = key 0', ik=B_IK),
], [ev(0.0, 'smoke'), ev(1.0, 'smoke')], 'Breathing on chest and kiln, one comic side glance per loop.'))

def b_run(t, src, ph, ik=B_IK):
    # ph: contactL, downL, passL, contactR, downR, passR (L = left foot is front / stance)
    P = {
      'contact': dict(front=[28, 0, 6], fshin=[6, 0, 0], back=[-24, 0, 6], bshin=[28, 0, 0], lift=0.0),
      'down':    dict(front=[18, 0, 6], fshin=[30, 0, 0], back=[-8, 0, 6], bshin=[62, 0, 0], lift=0.0),
      'pass':    dict(front=[-4, 0, 6], fshin=[10, 0, 0], back=[34, 0, 6], bshin=[72, 0, 0], lift=0.03),
    }
    kind, side = ph[:-1], ph[-1]
    p = P[kind]
    o = 'R' if side == 'L' else 'L'
    sgn = 1 if side == 'L' else -1
    j = {'thigh' + side: p['front'], 'shin' + side: p['fshin'], 'thigh' + o: p['back'], 'shin' + o: p['bshin'],
         'spine': [12, 8 * sgn, -6 * sgn], 'chest': [6, 4 * sgn, 0], 'head': [-14, -6 * sgn, 4 * sgn],
         'weapon': [47 + (4 if kind == 'down' else -2), -82 - 5 * sgn, 0], 'kiln': [(-4 if kind == 'down' else 3), 0, 6 * sgn]}
    flat = (side,) if kind != 'pass' else (side,)
    return b.key(t, 'linear' if kind != 'pass' else 'outQuad', src, root={'yaw': -8 * sgn}, lift=p['lift'],
                 wpos=[0.22, -0.30 + (-0.03 if kind == 'down' else 0.01), 0.18], ik=ik, flat=flat, **j)

bc.append(clip('run', 0.5, True, [
    b_run(0.0, PLAN + ' contact L (waddle: root yaw toward the stance foot)', 'contactL'),
    b_run(1 / 12, PLAN + ' down L (weight drops, kiln lags down)', 'downL'),
    b_run(2 / 12, PLAN + ' pass L (body up)', 'passL'),
    b_run(3 / 12, PLAN + ' contact R', 'contactR'),
    b_run(4 / 12, PLAN + ' down R', 'downR'),
    b_run(5 / 12, PLAN + ' pass R', 'passR'),
    b_run(0.5, 'loop = key 0', 'contactL'),
], [ev(0.0, 'footL'), ev(0.25, 'footR'), ev(0.0, 'smoke')],
   'Stubby waddle, 6 frames. Plays at speed x (ground speed / refSpeed), clamp 0.7 to 1.6.',
   stride=2.6))

bc.append(clip('attackA', 1.6, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.42, 'outQuad', PLAN + ' windup: shovel over the head, lean back, front foot lifts',
          spine=[-6, 0, 0], chest=[-16, 0, 0], head=[-8, 0, 0],
          upperArmL=[150, 0, 10], foreArmL=[40, 0, 0], upperArmR=[160, 0, 14], foreArmR=[30, 0, 0],
          thighL=[30, 8, 10], shinL=[40, 0, 0], weapon=[150, 0, 0], kiln=[-6, 0, 0],
          wpos=[0.02, 0.30, -0.05], ik=B_IK, flat=('R',), lift=0.02),
    b.key(0.56, 'inCubic', PLAN + ' IMPACT: blade hits the ground in front (hit frame)',
          spine=[18, 0, 0], chest=[24, 0, 0], head=[-20, 0, 0],
          upperArmL=[70, 0, 10], foreArmL=[10, 0, 0], upperArmR=[80, 0, 14], foreArmR=[12, 0, 0],
          thighL=[40, 8, 10], shinL=[56, 0, 0], thighR=[-14, 8, 10], shinR=[30, 0, 0],
          weapon=[12, 0, 0], kiln=[8, 0, 0], wpos=[0.0, -0.10, 0.36], ik=B_IK),
    b.key(0.75, 'outQuad', PLAN + ' rebound, blade bounces up a little',
          spine=[14, 0, 0], chest=[18, 0, 0], head=[-16, 0, 0],
          upperArmL=[66, 0, 10], foreArmL=[20, 0, 0], upperArmR=[74, 0, 14], foreArmR=[22, 0, 0],
          thighL=[34, 8, 10], shinL=[46, 0, 0], thighR=[-10, 8, 10], shinR=[24, 0, 0],
          weapon=[20, 0, 0], kiln=[4, 0, 0], wpos=[0.0, -0.06, 0.34], ik=B_IK),
    b.key(1.2, 'inOutQuad', PLAN + ' recover: shovel back to port arms', chest=[6, 4, 0], weapon=[44, -70, 0], ik=B_IK),
    b.key(1.6, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.56, 'hit', fx='dustRing'), ev(0.56, 'shake', amp=1), ev(0.30, 'whoosh'), ev(0.42, 'footL')],
   'Overhead slam. Hit at 0.35 of the clip (BIBLE windup 35%). Scale clip length to the attack interval.',
   hitNorm=0.35))

bc.append(clip('attackB', 1.6, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.40, 'outQuad', PLAN + ' windup: shovel cocked back over the right hip, torso twisted right',
          spine=[8, -20, 0], chest=[6, -30, 0], head=[-6, 20, 0],
          upperArmL=[60, 0, -10], foreArmL=[60, 0, 0], upperArmR=[-10, 0, 40], foreArmR=[50, 0, 0],
          weapon=[14, -100, 0], kiln=[0, 0, -4], wpos=[-0.20, -0.20, 0.0], ik=B_IK),
    b.key(0.56, 'inCubic', PLAN + ' IMPACT: flat sweep across the front, right to left (hit frame)',
          spine=[10, 18, 0], chest=[8, 30, 0], head=[-8, -10, 0],
          upperArmL=[40, 0, 50], foreArmL=[20, 0, 0], upperArmR=[80, 0, -20], foreArmR=[20, 0, 0],
          thighL=[16, 8, 10], shinL=[24, 0, 0],
          weapon=[18, -48, 0], kiln=[0, 0, 6], wpos=[0.15, -0.18, 0.30], ik=B_IK),
    b.key(0.80, 'outQuad', PLAN + ' follow-through, shovel trails left',
          spine=[8, 26, 0], chest=[6, 36, 0], head=[-6, -16, 0],
          upperArmL=[20, 0, 60], foreArmL=[30, 0, 0], upperArmR=[86, 0, -30], foreArmR=[30, 0, 0],
          weapon=[14, 8, 0], wpos=[0.25, -0.16, 0.10], ik=B_IK),
    b.key(1.25, 'inOutQuad', PLAN + ' recover', chest=[6, 10, 0], weapon=[44, -60, 0], ik=B_IK),
    b.key(1.6, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.56, 'hit'), ev(0.46, 'whoosh')], 'Flat sweep. Alternates with attackA.', hitNorm=0.35))

bc.append(clip('castQ', 0.9, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.25, 'outQuad', PLAN + ' scoop: crouch, blade digs into the kiln mouth at his side',
          spine=[24, -10, 0], chest=[20, -20, 0], head=[-24, 10, 0],
          upperArmL=[50, 0, 0], foreArmL=[40, 0, 0], upperArmR=[20, 0, 30], foreArmR=[60, 0, 0],
          thighL=[34, 8, 10], shinL=[56, 0, 0], thighR=[20, 8, 10], shinR=[48, 0, 0],
          weapon=[4, -60, 0], kiln=[6, 0, -6], wpos=[-0.10, -0.40, 0.10], ik=B_IK),
    b.key(0.40, 'inCubic', PLAN + ' RELEASE: fling up and forward, coals leave the blade',
          spine=[-4, 6, 0], chest=[-10, 10, 0], head=[-6, 0, 0],
          upperArmL=[110, 0, 10], foreArmL=[20, 0, 0], upperArmR=[120, 0, 10], foreArmR=[16, 0, 0],
          thighL=[20, 8, 10], shinL=[10, 0, 0], thighR=[-16, 8, 10], shinR=[8, 0, 0],
          weapon=[84, 0, 0], kiln=[-4, 0, 0], wpos=[0.0, 0.10, 0.30], ik=B_IK, lift=0.03),
    b.key(0.6, 'outQuad', PLAN + ' hold, shovel high', chest=[-4, 8, 0], upperArmL=[100, 0, 10], upperArmR=[108, 0, 10],
          weapon=[76, -6, 0], wpos=[0.0, 0.06, 0.28], ik=B_IK),
    b.key(0.9, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.40, 'cast'), ev(0.40, 'release', what='coals', at='weapon:1.5'), ev(0.25, 'scrape')],
   'Shovelful of Coals. Cast point 0.40 = BIBLE telegraph 0.4 s.', castPoint=0.40))

bc.append(clip('castW', 0.85, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.18, 'outQuad', PLAN + ' pump: shoulders and elbows yank back, kiln squeezes',
          spine=[-6, 0, 0], chest=[-14, 0, 0], head=[-2, 0, 0],
          upperArmL=[-20, 0, 30], foreArmL=[90, 0, 0], upperArmR=[-24, 0, 30], foreArmR=[90, 0, 0],
          weapon=[20, 0, 0], kiln=[-10, 0, 0], wpos=[0.0, -0.10, 0.12], ik=B_IK, lift=0.02),
    b.key(0.32, 'inCubic', PLAN + ' RELEASE: blade thrust forward flat like a fan, wide stance',
          spine=[16, 0, 0], chest=[18, 0, 0], head=[-18, 0, 0],
          upperArmL=[80, 0, 10], foreArmL=[6, 0, 0], upperArmR=[84, 0, 10], foreArmR=[6, 0, 0],
          thighL=[30, 10, 14], shinL=[34, 0, 0], thighR=[-20, 10, 14], shinR=[20, 0, 0],
          weapon=[34, 0, 90], kiln=[10, 0, 0], wpos=[0.0, -0.05, 0.40], ik=B_IK),
    b.key(0.55, 'outQuad', PLAN + ' hold the push', spine=[14, 0, 0], chest=[14, 0, 0], head=[-14, 0, 0],
          upperArmL=[76, 0, 10], foreArmL=[10, 0, 0], upperArmR=[80, 0, 10], foreArmR=[10, 0, 0],
          thighL=[30, 10, 14], shinL=[34, 0, 0], thighR=[-20, 10, 14], shinR=[20, 0, 0],
          weapon=[32, 0, 90], wpos=[0.0, -0.04, 0.38], ik=B_IK),
    b.key(0.85, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.12, 'pump'), ev(0.32, 'cast'), ev(0.32, 'release', what='cone', at='weapon:1.4'), ev(0.32, 'smoke', big=True)],
   'Bellows Blast. Cast point 0.32.', castPoint=0.32))

bc.append(clip('attackHeat', 1.6, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.42, 'outQuad', PLAN + ' bigger windup than attackA, kiln flares',
          spine=[-10, 0, 0], chest=[-22, 0, 0], head=[-10, 0, 0],
          upperArmL=[160, 0, 10], foreArmL=[30, 0, 0], upperArmR=[170, 0, 14], foreArmR=[22, 0, 0],
          thighL=[34, 8, 10], shinL=[46, 0, 0], weapon=[160, 0, 0], kiln=[-10, 0, 0],
          wpos=[0.02, 0.34, -0.08], ik=B_IK, flat=('R',), lift=0.05),
    b.key(0.56, 'inCubic', PLAN + ' IMPACT burst (hit frame, radius 2 stun)',
          spine=[22, 0, 0], chest=[28, 0, 0], head=[-22, 0, 0],
          upperArmL=[66, 0, 10], foreArmL=[8, 0, 0], upperArmR=[76, 0, 14], foreArmR=[10, 0, 0],
          thighL=[48, 10, 14], shinL=[70, 0, 0], thighR=[-18, 10, 14], shinR=[40, 0, 0],
          weapon=[14, 0, 0], kiln=[10, 0, 0], wpos=[0.0, -0.14, 0.36], ik=B_IK),
    b.key(0.9, 'outQuad', PLAN + ' hold low', spine=[18, 0, 0], chest=[22, 0, 0], head=[-18, 0, 0],
          upperArmL=[66, 0, 10], foreArmL=[14, 0, 0], upperArmR=[74, 0, 14], foreArmR=[16, 0, 0],
          thighL=[44, 10, 14], shinL=[62, 0, 0], thighR=[-16, 10, 14], shinR=[36, 0, 0],
          weapon=[16, 0, 0], wpos=[0.0, -0.12, 0.35], ik=B_IK),
    b.key(1.6, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.56, 'hit', burst=2.0, stun=0.8), ev(0.56, 'shake', amp=2), ev(0.42, 'kilnFlare'), ev(0.56, 'smoke', big=True)],
   'Banked Heat (E is passive): plays instead of attackA when Heat is 10.', hitNorm=0.35))

bc.append(clip('castR', 1.5, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.25, 'outQuad', PLAN + ' deep crouch, shovel back',
          spine=[26, 0, 0], chest=[16, 0, 0], head=[-26, 0, 0],
          upperArmL=[-20, 0, 20], foreArmL=[50, 0, 0], upperArmR=[-30, 0, 24], foreArmR=[40, 0, 0],
          thighL=[60, 8, 12], shinL=[100, 0, 0], thighR=[56, 8, 12], shinR=[96, 0, 0],
          weapon=[-10, 180, 0], kiln=[6, 0, 0], wpos=[0.0, -0.20, -0.30], ik=B_IK),
    b.key(0.33, 'inQuad', PLAN + ' LAUNCH: legs straight, arms swing up (sim starts the arc)',
          spine=[-4, 0, 0], chest=[-10, 0, 0], head=[-10, 0, 0],
          upperArmL=[150, 0, 10], foreArmL=[20, 0, 0], upperArmR=[160, 0, 10], foreArmR=[20, 0, 0],
          thighL=[-6, 8, 8], shinL=[0, 0, 0], thighR=[-10, 8, 8], shinR=[4, 0, 0], footL=[-30, 0, 0], footR=[-30, 0, 0],
          weapon=[150, 0, 0], kiln=[-6, 0, 0], wpos=[0.0, 0.30, -0.05], ik=B_IK, flat=(), y=0.0),
    b.key(0.6, 'outQuad', PLAN + ' AIR: tuck, shovel raised (segment 0.33 to 0.85 stretches to flight time)',
          spine=[10, 0, 0], chest=[-6, 0, 0], head=[-14, 0, 0],
          upperArmL=[165, 0, 10], foreArmL=[30, 0, 0], upperArmR=[170, 0, 10], foreArmR=[30, 0, 0],
          thighL=[70, 8, 14], shinL=[90, 0, 0], thighR=[60, 8, 14], shinR=[100, 0, 0], footL=[0, 0, 0], footR=[0, 0, 0],
          weapon=[160, 0, 0], kiln=[-8, 0, 0], wpos=[0.0, 0.34, -0.08], ik=B_IK, flat=(), y=0.0, root={'pitch': -8}),
    b.key(0.85, 'inCubic', PLAN + ' LAND: shovel slams, deep crouch (damage and stun frame)',
          spine=[24, 0, 0], chest=[30, 0, 0], head=[-24, 0, 0],
          upperArmL=[60, 0, 10], foreArmL=[8, 0, 0], upperArmR=[70, 0, 14], foreArmR=[8, 0, 0],
          thighL=[64, 10, 14], shinL=[104, 0, 0], thighR=[50, 10, 14], shinR=[96, 0, 0],
          weapon=[16, 0, 0], kiln=[12, 0, 0], wpos=[0.0, -0.16, 0.36], ik=B_IK),
    b.key(1.1, 'outQuad', PLAN + ' rise', spine=[14, 0, 0], chest=[14, 0, 0], head=[-14, 0, 0],
          thighL=[30, 8, 10], shinL=[44, 0, 0], thighR=[20, 8, 10], shinR=[36, 0, 0], weapon=[10, -10, 0], ik=B_IK),
    b.key(1.5, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.33, 'leapStart'), ev(0.85, 'land'), ev(0.85, 'cast'), ev(0.85, 'shake', amp=3), ev(0.85, 'smoke', big=True),
    ev(0.33, 'smoke', big=True)],
   'Furnace Drop. Airborne span [0.33, 0.85] is stretched to the sim flight time; the sim moves the root '
   'along the arc, so key y stays 0 in the air.', airborne=[0.33, 0.85]))

bc.append(clip('hurt', 0.42, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(1 / 12, 'outCubic', PLAN + ' snap back from the hit', spine=[-4, 0, 6], chest=[-10, 0, 4], head=[-14, 10, 6],
          kiln=[-4, 0, 0], ik=B_IK, lift=-0.02),
    b.key(3 / 12, 'inOutQuad', PLAN + ' settle', spine=[4, 0, 2], chest=[0, 6, 2], head=[-6, 0, 2], ik=B_IK),
    b.key(0.42, 'inOutQuad', 'end = rest stance', ik=B_IK),
], [ev(0.0, 'grunt')], 'Hurt flinch. Additive over any clip at weight 0.6 (the spring layer adds direction).', additive=True))

bc.append(clip('stunned', 1.2, True, [
    b.key(0.0, 'inOutQuad', PLAN + ' dazed, shovel tip drops to the ground',
          spine=[10, 0, 6], chest=[8, 0, 4], head=[10, 0, 14], upperArmL=[10, 0, 10], foreArmL=[20, 0, 0],
          upperArmR=[16, 0, 14], foreArmR=[30, 0, 0], weapon=[-42, -20, 0], wpos=[0.0, -0.30, 0.20], ik={'handR': 'handR'}),
    b.key(0.6, 'inOutQuad', PLAN + ' sway the other way',
          spine=[10, 0, -6], chest=[8, 0, -4], head=[10, 0, -14], upperArmL=[10, 0, 10], foreArmL=[20, 0, 0],
          upperArmR=[16, 0, 14], foreArmR=[30, 0, 0], weapon=[-42, -26, 0], wpos=[0.0, -0.30, 0.20], ik={'handR': 'handR'}),
    b.key(1.2, 'inOutQuad', 'loop = key 0',
          spine=[10, 0, 6], chest=[8, 0, 4], head=[10, 0, 14], upperArmL=[10, 0, 10], foreArmL=[20, 0, 0],
          upperArmR=[16, 0, 14], foreArmR=[30, 0, 0], weapon=[-42, -20, 0], wpos=[0.0, -0.30, 0.20], ik={'handR': 'handR'}),
], [], 'Stunned loop. The stun FX (circling sparks) is a particle, not a bone.'))

bc.append(clip('death', 1.6, False, [
    b.key(0.0, 'linear', S + ' rest stance', ik=B_IK),
    b.key(0.25, 'outQuad', PLAN + ' stagger back', spine=[-8, 0, 0], chest=[-18, 0, 0], head=[-20, 0, 0],
          upperArmL=[20, 0, 30], upperArmR=[30, 0, 40], foreArmR=[40, 0, 0], weapon=[20, -40, 0],
          thighL=[-10, 8, 10], shinL=[10, 0, 0], ik={'handR': 'handR'}),
    b.key(0.6, 'inQuad', PLAN + ' knees buckle, shovel drops', spine=[16, 0, 0], chest=[10, 0, 0], head=[14, 0, 0],
          upperArmL=[0, 0, 20], foreArmL=[10, 0, 0], upperArmR=[0, 0, 20], foreArmR=[10, 0, 0],
          thighL=[70, 10, 12], shinL=[120, 0, 0], thighR=[66, 10, 12], shinR=[116, 0, 0]),
    b.key(1.0, 'inQuad', PLAN + ' tips back onto the kiln (ragdoll takes over here)',
          spine=[0, 0, 0], chest=[-10, 0, 0], head=[20, 0, 0], upperArmL=[40, 0, 50], upperArmR=[40, 0, 50],
          thighL=[90, 10, 14], shinL=[110, 0, 0], thighR=[84, 10, 14], shinR=[100, 0, 0],
          root={'pitch': -60}, flat=(), y=-0.28),
    b.key(1.6, 'outQuad', PLAN + ' rest on the kiln, legs up (comic)',
          spine=[0, 0, 0], chest=[-6, 0, 0], head=[24, 0, 0], upperArmL=[60, 0, 60], upperArmR=[60, 0, 60],
          thighL=[100, 10, 16], shinL=[60, 0, 0], thighR=[94, 10, 16], shinR=[50, 0, 0],
          root={'pitch': -80}, flat=(), y=-0.30),
], [ev(0.6, 'dropWeapon'), ev(1.0, 'ragdoll'), ev(1.4, 'shatter', fx='embers'), ev(0.0, 'groan')],
   'Death. The shovel becomes a free body at dropWeapon. After shatter the body breaks into ember pixels.'))

bc.append(clip('victory', 2.0, True, [
    b.key(0.0, 'inOutQuad', PLAN + ' shovel high over the head, both hands',
          chest=[-10, 0, 0], head=[-16, 0, 0], upperArmL=[170, 0, 12], foreArmL=[20, 0, 0],
          upperArmR=[170, 0, 12], foreArmR=[20, 0, 0], weapon=[90, -90, 0], wpos=[0.10, 0.62, 0.05], ik=B_IK),
    b.key(0.33, 'outQuad', PLAN + ' little hop up', chest=[-12, 0, 0], head=[-18, 0, 0], upperArmL=[175, 0, 12],
          foreArmL=[10, 0, 0], upperArmR=[175, 0, 12], foreArmR=[10, 0, 0], thighL=[16, 8, 10], shinL=[30, 0, 0],
          thighR=[12, 8, 10], shinR=[30, 0, 0], weapon=[90, -90, 0], wpos=[0.10, 0.66, 0.05], ik=B_IK, flat=(), y=0.10),
    b.key(0.5, 'inQuad', PLAN + ' land', chest=[-6, 0, 0], head=[-12, 0, 0], upperArmL=[165, 0, 12], foreArmL=[30, 0, 0],
          upperArmR=[165, 0, 12], foreArmR=[30, 0, 0], thighL=[28, 8, 10], shinL=[44, 0, 0], thighR=[22, 8, 10],
          shinR=[40, 0, 0], weapon=[90, -90, 0], wpos=[0.10, 0.56, 0.05], ik=B_IK),
    b.key(1.0, 'inOutQuad', PLAN + ' shake the shovel', chest=[-10, 10, 0], head=[-16, 0, 0], upperArmL=[170, 0, 12],
          foreArmL=[20, 0, 0], upperArmR=[170, 0, 12], foreArmR=[20, 0, 0], weapon=[90, -80, 10], wpos=[0.16, 0.62, 0.05], ik=B_IK),
    b.key(1.5, 'inOutQuad', PLAN + ' shake back', chest=[-10, -10, 0], head=[-16, 0, 0], upperArmL=[170, 0, 12],
          foreArmL=[20, 0, 0], upperArmR=[170, 0, 12], foreArmR=[20, 0, 0], weapon=[90, -100, -10], wpos=[0.04, 0.62, 0.05], ik=B_IK),
    b.key(2.0, 'inOutQuad', 'loop = key 0', chest=[-10, 0, 0], head=[-16, 0, 0], upperArmL=[170, 0, 12], foreArmL=[20, 0, 0],
          upperArmR=[170, 0, 12], foreArmR=[20, 0, 0], weapon=[90, -90, 0], wpos=[0.10, 0.62, 0.05], ik=B_IK),
], [ev(0.5, 'footL'), ev(0.5, 'footR'), ev(0.5, 'smoke', big=True), ev(1.5, 'smoke')], 'Victory loop.'))

bc.append(clip('recall', 1.6, True, [
    b.key(0.0, 'inOutQuad', PLAN + ' shovel planted blade-down in front, both hands on the butt, leaning',
          spine=[12, 0, 0], chest=[8, 0, 0], head=[-10, 0, 0], upperArmL=[60, 0, 6], foreArmL=[40, 0, 0],
          upperArmR=[60, 0, 6], foreArmR=[40, 0, 0], weapon=[-66, 0, 0], wpos=[0.0, 0.05, 0.30], ik=B_IK),
    b.key(0.8, 'inOutQuad', PLAN + ' breath, kiln glows brighter', spine=[10, 0, 0], chest=[3, 0, 0], head=[-12, 0, 0],
          upperArmL=[60, 0, 6], foreArmL=[40, 0, 0], upperArmR=[60, 0, 6], foreArmR=[40, 0, 0], kiln=[-3, 0, 0],
          weapon=[-66, 0, 0], wpos=[0.0, 0.05, 0.30], ik=B_IK, lift=0.01),
    b.key(1.6, 'inOutQuad', 'loop = key 0', spine=[12, 0, 0], chest=[8, 0, 0], head=[-10, 0, 0], upperArmL=[60, 0, 6],
          foreArmL=[40, 0, 0], upperArmR=[60, 0, 6], foreArmR=[40, 0, 0], weapon=[-66, 0, 0], wpos=[0.0, 0.05, 0.30], ik=B_IK),
], [ev(0.0, 'smoke'), ev(0.8, 'kilnFlare')], 'Recall channel loop.'))

# ================================================================ SELA
S_BASE = {
    'spine': [0, 10, 0], 'chest': [-2, 10, 0], 'neck': [2, -6, 0], 'head': [0, -10, 0],
    'upperArmL': [30, 0, 10], 'foreArmL': [70, 0, 0], 'handL': [0, 0, 0],
    'upperArmR': [10, 0, 16], 'foreArmR': [80, 0, 0], 'handR': [0, 0, 0],
    'thighL': [6, 6, 4], 'shinL': [4, 0, 0], 'footL': [0, 6, 0],
    'thighR': [-6, 6, 4], 'shinR': [4, 0, 0], 'footR': [0, 6, 0],
    'weapon': [0, -20, 0], 'hat': [0, 0, 0], 'coatF': [0, 0, 0], 'coatB': [0, 0, 0],
}
S_WPOS = [-0.10, -0.42, 0.08]   # stock butt at the right hip, crossbow level, in chest space
S_IK = {'handR': 'handR', 'handL': 'handL'}
s = Hero('sela', S_BASE, S_WPOS)
SS = SHEET['sela']
sc = []
AIM = dict(spine=[0, 30, 0], chest=[0, 30, 0], neck=[0, -20, 0], head=[4, -30, 0],
           upperArmR=[80, 0, 10], foreArmR=[50, 0, 0], upperArmL=[86, 0, -20], foreArmL=[30, 0, 0],
           weapon=[2, -60, 0], wpos=[-0.18, 0.12, 0.14])

sc.append(clip('idle', 2.4, True, [
    s.key(0.0, 'inOutQuad', SS + ' (rest: crossbow level at the hip, weight on the left leg)', ik=S_IK),
    s.key(0.8, 'inOutQuad', PLAN + ' breath in, hat tips', chest=[-4, 10, 0], hat=[-3, 0, 2], ik=S_IK, lift=0.005),
    s.key(1.4, 'outQuad', PLAN + ' checks the candle: head tilts up', head=[-16, -4, 6], hat=[-4, 0, 3], ik=S_IK),
    s.key(1.9, 'inOutQuad', PLAN + ' back', ik=S_IK),
    s.key(2.4, 'inOutQuad', 'loop = key 0', ik=S_IK),
], [], 'Idle. The lantern pendulum swings on its own.'))

def s_run(t, src, ph):
    P = {
      'contact': dict(front=[30, 0, 2], fshin=[8, 0, 0], back=[-28, 0, 2], bshin=[34, 0, 0], lift=0.0),
      'down':    dict(front=[22, 0, 2], fshin=[26, 0, 0], back=[-14, 0, 2], bshin=[70, 0, 0], lift=0.0),
      'pass':    dict(front=[-2, 0, 2], fshin=[8, 0, 0], back=[40, 0, 2], bshin=[86, 0, 0], lift=0.035),
      'up':      dict(front=[-20, 0, 2], fshin=[6, 0, 0], back=[46, 0, 2], bshin=[50, 0, 0], lift=0.05),
    }
    kind, side = ph[:-1], ph[-1]
    p = P[kind]
    o = 'R' if side == 'L' else 'L'
    sgn = 1 if side == 'L' else -1
    j = {'thigh' + side: p['front'], 'shin' + side: p['fshin'], 'thigh' + o: p['back'], 'shin' + o: p['bshin'],
         'spine': [10, 4 * sgn, 0], 'chest': [4, -6 * sgn, 0], 'head': [-12, 2 * sgn, 0],
         'upperArmL': [-30 * sgn, 0, 10], 'foreArmL': [60, 0, 0],
         'upperArmR': [14, 0, 16], 'foreArmR': [84, 0, 0],
         'weapon': [4, -10, 0], 'hat': [-6 + (3 if kind == 'down' else 0), 0, 0],
         'coatF': [-14, 0, 0], 'coatB': [24 + (8 if kind == 'down' else 0), 0, 0]}
    return s.key(t, 'linear', src, root={'yaw': 4 * sgn}, lift=p['lift'],
                 wpos=[-0.10, -0.40 + (-0.02 if kind == 'down' else 0.0), 0.10], ik={'handR': 'handR'}, flat=(side,), **j)

sc.append(clip('run', 2 / 3, True, [
    s_run(0.0, PLAN + ' contact L; left arm swings back, right arm carries the crossbow', 'contactL'),
    s_run(1 / 12, PLAN + ' down L', 'downL'),
    s_run(2 / 12, PLAN + ' pass L', 'passL'),
    s_run(3 / 12, PLAN + ' up L (push off)', 'upL'),
    s_run(4 / 12, PLAN + ' contact R', 'contactR'),
    s_run(5 / 12, PLAN + ' down R', 'downR'),
    s_run(6 / 12, PLAN + ' pass R', 'passR'),
    s_run(7 / 12, PLAN + ' up R', 'upR'),
    s_run(8 / 12, 'loop = key 0', 'contactL'),
], [ev(0.0, 'footL'), ev(1 / 3, 'footR')], 'Upright quick run, 8 frames. Coat back skirt flares (keyed target plus verlet).',
   stride=3.73))

sc.append(clip('attackA', 1.4, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(0.30, 'outQuad', PLAN + ' hip aim: turn the hip to the target, crossbow swings up level',
          spine=[0, 24, 0], chest=[0, 20, 0], head=[0, -26, 0], upperArmR=[30, 0, 14], foreArmR=[70, 0, 0],
          upperArmL=[50, 0, -10], foreArmL=[50, 0, 0], weapon=[4, -44, 0], wpos=[-0.14, -0.30, 0.16], ik=S_IK),
    s.key(0.49, 'step', PLAN + ' RELEASE: bolt leaves (hit frame for a ranged attack = projectile spawn)',
          spine=[-2, 24, 0], chest=[-4, 20, 0], head=[0, -26, 0], upperArmR=[26, 0, 14], foreArmR=[74, 0, 0],
          upperArmL=[46, 0, -10], foreArmL=[54, 0, 0], weapon=[10, -44, 0], wpos=[-0.14, -0.28, 0.12], hat=[-4, 0, 0], ik=S_IK),
    s.key(0.62, 'outQuad', PLAN + ' recoil settles', spine=[0, 22, 0], chest=[0, 18, 0], head=[0, -24, 0],
          upperArmR=[30, 0, 14], foreArmR=[70, 0, 0], upperArmL=[50, 0, -10], foreArmL=[50, 0, 0],
          weapon=[4, -42, 0], wpos=[-0.14, -0.30, 0.15], ik=S_IK),
    s.key(1.4, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.49, 'release', what='bolt', at='weapon:0.55'), ev(0.49, 'twang')], 'Hip shot. Release at 0.35.', hitNorm=0.35))

sc.append(clip('attackB', 1.4, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(0.34, 'outQuad', PLAN + ' shoulder aim: stock to the shoulder, cheek on the stock', **AIM, ik=S_IK),
    s.key(0.49, 'step', PLAN + ' RELEASE', **dict(AIM, weapon=[8, -60, 0], chest=[-6, 30, 0], wpos=[-0.18, 0.12, 0.10]),
          ik=S_IK, hat=[-6, 0, 0]),
    s.key(0.7, 'outQuad', PLAN + ' recover from recoil', **AIM, ik=S_IK),
    s.key(1.4, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.49, 'release', what='bolt', at='weapon:0.55'), ev(0.49, 'twang')], 'Shoulder shot. Alternates with attackA.',
   hitNorm=0.35))

sc.append(clip('castQ', 0.8, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(0.22, 'outQuad', PLAN + ' shoulder aim, left hand lights the fuse at the lantern',
          **dict(AIM, upperArmL=[60, 0, -10], foreArmL=[80, 0, 0]), ik={'handR': 'handR'}),
    s.key(0.35, 'step', PLAN + ' RELEASE fuse bolt', **dict(AIM, weapon=[10, -60, 0], chest=[-8, 30, 0], wpos=[-0.18, 0.12, 0.08]),
          ik=S_IK, hat=[-6, 0, 0]),
    s.key(0.55, 'outQuad', PLAN + ' recover', **AIM, ik=S_IK),
    s.key(0.8, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.22, 'fuseLit'), ev(0.35, 'cast'), ev(0.35, 'release', what='fuseBolt', at='weapon:0.55')],
   'Fuse Bolt.', castPoint=0.35))

sc.append(clip('castW', 0.9, False, [
    s.key(0.0, 'linear', SS + ' rest', ik={'handR': 'handR'}),
    s.key(0.25, 'outQuad', PLAN + ' left hand pulls a flare, arm cocked back high',
          spine=[-4, -16, 0], chest=[-8, -24, 0], head=[-6, 20, 0], upperArmL=[-30, 0, 70], foreArmL=[100, 0, 0],
          thighL=[16, 6, 4], shinL=[10, 0, 0], ik={'handR': 'handR'}, flat=('R',)),
    s.key(0.40, 'inCubic', PLAN + ' RELEASE: overhand throw, arm straight forward-up',
          spine=[10, 20, 0], chest=[10, 24, 0], head=[-10, -16, 0], upperArmL=[150, 0, 10], foreArmL=[10, 0, 0],
          thighL=[30, 6, 4], shinL=[16, 0, 0], thighR=[-20, 6, 4], shinR=[20, 0, 0], coatB=[10, 0, 0], ik={'handR': 'handR'}),
    s.key(0.6, 'outQuad', PLAN + ' follow-through, arm drops across',
          spine=[14, 20, 0], chest=[12, 24, 0], head=[-12, -16, 0], upperArmL=[70, 0, -20], foreArmL=[30, 0, 0],
          thighL=[26, 6, 4], shinL=[14, 0, 0], thighR=[-18, 6, 4], shinR=[18, 0, 0], ik={'handR': 'handR'}),
    s.key(0.9, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.40, 'cast'), ev(0.40, 'release', what='flare', at='handL'), ev(0.25, 'strike')], 'Flare.', castPoint=0.40))

sc.append(clip('castE', 0.45, False, [
    s.key(0.0, 'linear', SS + ' rest', ik={'handR': 'handR'}),
    s.key(0.05, 'outQuad', PLAN + ' DASH START: low lunge, body leans hard into the dash',
          spine=[30, 0, 0], chest=[10, 0, 0], head=[-30, 0, 0], upperArmL=[-50, 0, 20], foreArmL=[30, 0, 0],
          thighL=[50, 6, 4], shinL=[30, 0, 0], thighR=[-40, 6, 4], shinR=[60, 0, 0], hat=[-14, 0, 0],
          coatF=[-30, 0, 0], coatB=[50, 0, 0], ik={'handR': 'handR'}, flat=('L',)),
    s.key(0.25, 'linear', PLAN + ' slide (sim moves her 3.5 tiles)', spine=[24, 0, 0], chest=[8, 0, 0], head=[-24, 0, 0],
          upperArmL=[-40, 0, 30], foreArmL=[30, 0, 0], thighL=[40, 6, 4], shinL=[40, 0, 0], thighR=[-30, 6, 4],
          shinR=[50, 0, 0], hat=[-10, 0, 0], coatF=[-24, 0, 0], coatB=[56, 0, 0], ik={'handR': 'handR'}, flat=('L',)),
    s.key(0.32, 'outCubic', PLAN + ' DASH END: plant and stand', spine=[6, 0, 0], head=[-6, 0, 0], thighL=[20, 6, 4],
          shinL=[30, 0, 0], thighR=[-10, 6, 4], shinR=[20, 0, 0], coatB=[20, 0, 0], ik={'handR': 'handR'}),
    s.key(0.45, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.05, 'dashStart'), ev(0.05, 'cast'), ev(0.32, 'dashEnd'), ev(0.32, 'footL')],
   'Quick Step. The dash span [0.05, 0.32] stretches to the sim dash time.', castPoint=0.05, dash=[0.05, 0.32]))

sc.append(clip('castR_in', 0.3, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(0.3, 'outQuad', PLAN + ' brace: wide stance, shoulder aim, left hand on the crank',
          **dict(AIM, thighL=[24, 10, 8], shinL=[24, 0, 0], thighR=[-18, 10, 8], shinR=[20, 0, 0]), ik=S_IK),
], [ev(0.3, 'cast')], 'Wickstorm start. Then castR_loop until the channel ends, then castR_out.', castPoint=0.3))

WS = dict(AIM, thighL=[24, 10, 8], shinL=[24, 0, 0], thighR=[-18, 10, 8], shinR=[20, 0, 0])
sc.append(clip('castR_loop', 0.25, True, [
    s.key(0.0, 'step', PLAN + ' RELEASE one bolt; aim yaw is an additive layer that sweeps the cone',
          **dict(WS, weapon=[10, -60, 0], chest=[-6, 30, 0], wpos=[-0.18, 0.12, 0.10]), ik=S_IK),
    s.key(1 / 12, 'outQuad', PLAN + ' crank: left hand turns the crank', **dict(WS, foreArmL=[60, 0, 0]), ik={'handR': 'handR'}),
    s.key(0.25, 'inQuad', 'loop = key 0', **dict(WS, weapon=[10, -60, 0], chest=[-6, 30, 0], wpos=[-0.18, 0.12, 0.10]),
          ik=S_IK),
], [ev(0.0, 'release', what='wickBolt', at='weapon:0.55'), ev(0.0, 'twang')],
   '10 bolts over 2.5 s = one per 0.25 s loop. Aim sweep: yaw -30 to +30 over the channel, on chest and weapon.'))

sc.append(clip('castR_out', 0.35, False, [
    s.key(0.0, 'linear', 'from loop pose', **WS, ik=S_IK),
    s.key(0.35, 'inOutQuad', 'end = rest', ik=S_IK),
], [], 'Wickstorm end.'))

sc.append(clip('hurt', 0.42, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(1 / 12, 'outCubic', PLAN + ' snap back, hat tips back', spine=[-6, 10, 6], chest=[-12, 10, 4], head=[-16, 0, 8],
          hat=[-10, 0, 6], ik=S_IK, lift=-0.01),
    s.key(3 / 12, 'inOutQuad', PLAN + ' settle', spine=[2, 10, 2], chest=[0, 10, 2], head=[-4, -6, 2], hat=[-3, 0, 2], ik=S_IK),
    s.key(0.42, 'inOutQuad', 'end = rest', ik=S_IK),
], [ev(0.0, 'gasp')], 'Hurt flinch, additive at weight 0.6.', additive=True))

sc.append(clip('stunned', 1.2, True, [
    s.key(0.0, 'inOutQuad', PLAN + ' dizzy, crossbow hangs from the right hand', spine=[8, 0, 8], chest=[6, 0, 6], head=[14, 0, 16],
          upperArmL=[0, 0, 8], foreArmL=[10, 0, 0], upperArmR=[0, 0, 10], foreArmR=[20, 0, 0], weapon=[-50, 0, 0],
          wpos=[-0.18, -0.50, 0.06], hat=[0, 0, 10], ik={'handR': 'handR'}),
    s.key(0.6, 'inOutQuad', PLAN + ' sway the other way', spine=[8, 0, -8], chest=[6, 0, -6], head=[14, 0, -16],
          upperArmL=[0, 0, 8], foreArmL=[10, 0, 0], upperArmR=[0, 0, 10], foreArmR=[20, 0, 0], weapon=[-50, 0, 0],
          wpos=[-0.18, -0.50, 0.06], hat=[0, 0, -10], ik={'handR': 'handR'}),
    s.key(1.2, 'inOutQuad', 'loop = key 0', spine=[8, 0, 8], chest=[6, 0, 6], head=[14, 0, 16],
          upperArmL=[0, 0, 8], foreArmL=[10, 0, 0], upperArmR=[0, 0, 10], foreArmR=[20, 0, 0], weapon=[-50, 0, 0],
          wpos=[-0.18, -0.50, 0.06], hat=[0, 0, 10], ik={'handR': 'handR'}),
], [], 'Stunned loop.'))

sc.append(clip('death', 1.4, False, [
    s.key(0.0, 'linear', SS + ' rest', ik=S_IK),
    s.key(0.2, 'outQuad', PLAN + ' jolt back, hat flies off', spine=[-10, 0, 0], chest=[-16, 0, 0], head=[-24, 0, 0],
          upperArmL=[30, 0, 40], foreArmL=[20, 0, 0], hat=[-30, 0, 0], ik={'handR': 'handR'}),
    s.key(0.55, 'inQuad', PLAN + ' knees fold, sits down', spine=[20, 0, 6], chest=[14, 0, 0], head=[20, 0, 10],
          upperArmL=[0, 0, 20], foreArmL=[10, 0, 0], upperArmR=[0, 0, 20], foreArmR=[10, 0, 0],
          thighL=[90, 10, 8], shinL=[140, 0, 0], thighR=[84, 10, 8], shinR=[130, 0, 0], weapon=[-40, 0, 0], wpos=[-0.2, -0.5, 0.1],
          coatB=[40, 0, 0], coatF=[40, 0, 0]),
    s.key(0.95, 'inQuad', PLAN + ' slumps onto her side (ragdoll takes over)', spine=[10, 0, 20], chest=[10, 0, 10],
          head=[20, 0, 20], thighL=[90, 10, 8], shinL=[120, 0, 0], thighR=[80, 10, 8], shinR=[110, 0, 0],
          upperArmL=[20, 0, 40], upperArmR=[10, 0, 20], foreArmR=[10, 0, 0], weapon=[-40, 0, 0], wpos=[-0.2, -0.5, 0.1],
          coatB=[40, 0, 0], coatF=[40, 0, 0], root={'pitch': -10}, flat=(), y=-0.52),
    s.key(1.4, 'outQuad', PLAN + ' rest', spine=[10, 0, 24], chest=[10, 0, 12], head=[24, 0, 24], thighL=[86, 10, 8],
          shinL=[120, 0, 0], thighR=[76, 10, 8], shinR=[110, 0, 0], upperArmL=[20, 0, 50], upperArmR=[10, 0, 24],
          foreArmR=[10, 0, 0], weapon=[-40, 0, 0], wpos=[-0.2, -0.5, 0.1], coatB=[40, 0, 0], coatF=[40, 0, 0],
          root={'pitch': -12}, flat=(), y=-0.55),
], [ev(0.2, 'hatOff'), ev(0.55, 'dropWeapon'), ev(0.95, 'ragdoll'), ev(1.2, 'shatter', fx='embers'), ev(1.2, 'candleOut')],
   'Death. Hat becomes a free body at hatOff; the candle goes out at candleOut.'))

sc.append(clip('victory', 2.0, True, [
    s.key(0.0, 'inOutQuad', PLAN + ' left hand lifts the hat, small bow', spine=[16, 0, 0], chest=[10, 0, 0], head=[10, 0, 0],
          upperArmL=[150, 0, 20], foreArmL=[40, 0, 0], hat=[0, 0, 0], ik={'handR': 'handR'}),
    s.key(0.5, 'outQuad', PLAN + ' hat raised off the head (hat follows handL)', spine=[4, 0, 0], chest=[0, 0, 0], head=[-6, 0, 0],
          upperArmL=[170, 0, 20], foreArmL=[20, 0, 0], ik={'handR': 'handR'}, hatTo='handL'),
    s.key(1.0, 'inOutQuad', PLAN + ' twirl the hat', spine=[4, 10, 0], chest=[0, 10, 0], head=[-6, -10, 0],
          upperArmL=[170, 0, 30], foreArmL=[30, 0, 0], ik={'handR': 'handR'}, hatTo='handL'),
    s.key(1.5, 'inOutQuad', PLAN + ' hat back on', spine=[4, 0, 0], head=[-4, 0, 0], upperArmL=[150, 0, 20],
          foreArmL=[60, 0, 0], ik={'handR': 'handR'}),
    s.key(2.0, 'inOutQuad', 'loop = key 0', spine=[16, 0, 0], chest=[10, 0, 0], head=[10, 0, 0],
          upperArmL=[150, 0, 20], foreArmL=[40, 0, 0], ik={'handR': 'handR'}),
], [], 'Victory loop. While hatTo is set the hat is parented to that hand.'))

sc.append(clip('recall', 1.6, True, [
    s.key(0.0, 'inOutQuad', PLAN + ' lifts the lantern high with the left hand, crossbow at the hip',
          head=[-14, 0, 0], upperArmL=[160, 0, 10], foreArmL=[10, 0, 0], ik={'handR': 'handR'}, lanternTo='handL'),
    s.key(0.8, 'inOutQuad', PLAN + ' lantern sways', head=[-16, 0, 4], upperArmL=[156, 0, 16], foreArmL=[16, 0, 0],
          ik={'handR': 'handR'}, lanternTo='handL', lift=0.005),
    s.key(1.6, 'inOutQuad', 'loop = key 0', head=[-14, 0, 0], upperArmL=[160, 0, 10], foreArmL=[10, 0, 0],
          ik={'handR': 'handR'}, lanternTo='handL'),
], [], 'Recall channel loop.'))

# ================================================================ ORIEL
O_BASE = {
    'spine': [18, 0, 0], 'chest': [16, 6, 0], 'neck': [-14, 0, 0], 'head': [-16, -4, 0],
    'upperArmL': [20, 0, 10], 'foreArmL': [40, 0, 0], 'handL': [0, 0, 0],
    'upperArmR': [40, 0, 24], 'foreArmR': [70, 0, 0], 'handR': [0, 0, 0],
    'thighL': [10, 6, 4], 'shinL': [16, 0, 0], 'footL': [0, 8, 0],
    'thighR': [-2, 6, 4], 'shinR': [12, 0, 0], 'footR': [0, 8, 0],
    'weapon': [122, -4, 0], 'apron': [-10, 0, 0],
}
O_WPOS = [-0.40, -0.60, 0.22]   # staff foot on the ground ahead of the right foot, in chest space
O_IK = {'handR': 'handR'}
o = Hero('oriel', O_BASE, O_WPOS)
OS = SHEET['oriel']
oc = []

oc.append(clip('idle', 2.8, True, [
    o.key(0.0, 'inOutQuad', OS + ' (rest: hunched, staff upright in the right hand)', ik=O_IK),
    o.key(0.9, 'inOutQuad', PLAN + ' breath in', chest=[12, 6, 0], ik=O_IK, lift=0.005),
    o.key(1.5, 'outQuad', PLAN + ' cough (humor beat): head and chest jerk', chest=[24, 6, 0], head=[-4, -4, 0], neck=[-6, 0, 0],
          upperArmL=[50, 0, 0], foreArmL=[100, 0, 0], ik=O_IK),
    o.key(1.75, 'inOutQuad', PLAN + ' second cough', chest=[20, 6, 0], head=[-8, -4, 0], upperArmL=[50, 0, 0], foreArmL=[100, 0, 0],
          ik=O_IK),
    o.key(2.2, 'inOutQuad', PLAN + ' settle', ik=O_IK),
    o.key(2.8, 'inOutQuad', 'loop = key 0', ik=O_IK),
], [ev(1.5, 'cough'), ev(1.75, 'cough')], 'Idle with a cough. Left hand to the mouth on the cough.'))

def o_run(t, src, ph):
    P = {
      'contact': dict(front=[24, 0, 4], fshin=[10, 0, 0], back=[-18, 0, 4], bshin=[30, 0, 0], lift=0.0),
      'down':    dict(front=[18, 0, 4], fshin=[30, 0, 0], back=[-8, 0, 4], bshin=[60, 0, 0], lift=0.0),
      'pass':    dict(front=[0, 0, 4], fshin=[14, 0, 0], back=[30, 0, 4], bshin=[66, 0, 0], lift=0.02),
      'up':      dict(front=[-12, 0, 4], fshin=[10, 0, 0], back=[36, 0, 4], bshin=[40, 0, 0], lift=0.025),
    }
    kind, side = ph[:-1], ph[-1]
    p = P[kind]
    ot = 'R' if side == 'L' else 'L'
    sgn = 1 if side == 'L' else -1
    # staff: planted with the left foot contact (cane goes with the opposite leg), swung forward during the R step
    staff = {'contactL': ([120, -4, 0], [-0.40, -0.60, 0.30]), 'downL': ([116, -4, 0], [-0.40, -0.58, 0.20]),
             'passL': ([112, -4, 0], [-0.40, -0.56, 0.10]), 'upL': ([110, -4, 0], [-0.40, -0.54, 0.02]),
             'contactR': ([132, -4, 0], [-0.40, -0.46, 0.10]), 'downR': ([140, -4, 0], [-0.40, -0.44, 0.24]),
             'passR': ([136, -4, 0], [-0.40, -0.50, 0.34]), 'upR': ([128, -4, 0], [-0.40, -0.56, 0.38])}[ph]
    j = {'thigh' + side: p['front'], 'shin' + side: p['fshin'], 'thigh' + ot: p['back'], 'shin' + ot: p['bshin'],
         'spine': [24, 6 * sgn, -4 * sgn], 'chest': [16, 4 * sgn, 0], 'head': [-24, -4 * sgn, 0],
         'upperArmL': [-24 * sgn, 0, 12], 'foreArmL': [50, 0, 0], 'weapon': staff[0], 'apron': [-20, 0, 0]}
    return o.key(t, 'linear', src, root={'yaw': 6 * sgn}, lift=p['lift'], wpos=staff[1], ik=O_IK, flat=(side,), **j)

oc.append(clip('run', 2 / 3, True, [
    o_run(0.0, PLAN + ' contact L, staff plants with it (hobble)', 'contactL'),
    o_run(1 / 12, PLAN + ' down L, weight on staff and left leg', 'downL'),
    o_run(2 / 12, PLAN + ' pass L', 'passL'),
    o_run(3 / 12, PLAN + ' up L', 'upL'),
    o_run(4 / 12, PLAN + ' contact R, staff lifts and swings forward', 'contactR'),
    o_run(5 / 12, PLAN + ' down R', 'downR'),
    o_run(6 / 12, PLAN + ' pass R', 'passR'),
    o_run(7 / 12, PLAN + ' up R', 'upR'),
    o_run(8 / 12, 'loop = key 0', 'contactL'),
], [ev(0.0, 'footL'), ev(0.0, 'staffTap'), ev(1 / 3, 'footR')],
   'Hunched hobble with the staff as a cane, 8 frames.', stride=3.53))

ATK_UP = dict(spine=[14, 10, 0], chest=[10, 14, 0], head=[-14, -10, 0], upperArmR=[90, 0, 10], foreArmR=[40, 0, 0],
              upperArmL=[70, 0, -10], foreArmL=[40, 0, 0])
oc.append(clip('attackA', 1.5, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.34, 'outQuad', PLAN + ' raise the staff, bead pulled back over the shoulder',
          **dict(ATK_UP, upperArmR=[120, 0, 20], foreArmR=[60, 0, 0], chest=[4, 10, 0]), weapon=[120, -10, 0],
          wpos=[-0.30, -0.20, -0.10], ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.525, 'inCubic', PLAN + ' RELEASE: bead jabs toward the target, a glass shard flies',
          **ATK_UP, weapon=[20, 0, 0], wpos=[-0.20, -0.10, 0.10], ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.75, 'outQuad', PLAN + ' hold', **dict(ATK_UP, upperArmR=[84, 0, 10]), weapon=[24, 0, 0], wpos=[-0.20, -0.12, 0.08],
          ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(1.5, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.525, 'release', what='glassShard', at='weapon:1.40')], 'Staff jab. Release at 0.35.', hitNorm=0.35))

BLOW = dict(spine=[8, 0, 0], chest=[2, 0, 0], neck=[-4, 0, 0], head=[-6, 0, 0], upperArmR=[60, 0, 10], foreArmR=[110, 0, 0],
            upperArmL=[50, 0, -14], foreArmL=[90, 0, 0], weapon=[-4, 0, 0], wpos=[0.0, 0.46, 0.18])
oc.append(clip('attackB', 1.5, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.30, 'outQuad', PLAN + ' pipe to the mouth, level toward the target', **BLOW, ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.525, 'step', PLAN + ' RELEASE: puff, chest drops', **dict(BLOW, chest=[8, 0, 0]), ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.8, 'outQuad', PLAN + ' lower the pipe', **dict(BLOW, upperArmR=[50, 0, 16], wpos=[-0.20, 0.0, 0.18], weapon=[30, -4, 0]),
          ik={'handR': 'handR'}),
    o.key(1.5, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.525, 'release', what='glassBead', at='weapon:1.40'), ev(0.525, 'puff')],
   'Blowpipe shot. Alternates with attackA.', hitNorm=0.35))

FOCUS = dict(spine=[10, 0, 0], chest=[6, 0, 0], head=[-10, 0, 0], upperArmR=[90, 0, 6], foreArmR=[20, 0, 0],
             upperArmL=[84, 0, -12], foreArmL=[24, 0, 0], thighL=[20, 8, 6], shinL=[20, 0, 0], thighR=[-14, 8, 6], shinR=[16, 0, 0],
             weapon=[6, 0, 0], wpos=[-0.10, 0.0, 0.10])
oc.append(clip('castQ', 1.1, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.2, 'outQuad', PLAN + ' staff level, aimed like a spyglass, goggles down', **FOCUS, ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.5, 'step', PLAN + ' RELEASE: beam fires after the 0.5 s focus, small kick',
          **dict(FOCUS, chest=[0, 0, 0], wpos=[-0.10, 0.02, 0.04]), ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.8, 'outQuad', PLAN + ' hold', **FOCUS, ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(1.1, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.2, 'focusStart'), ev(0.2, 'gogglesDown'), ev(0.5, 'cast'), ev(0.5, 'release', what='beam', at='weapon:1.40'),
    ev(0.9, 'gogglesUp')], 'Lens Beam. Focus 0.2 to 0.5 (the bead light ramps up).', castPoint=0.5))

oc.append(clip('castW', 0.9, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.22, 'outQuad', PLAN + ' pipe to the mouth, aimed at the ally, cheeks puff', **BLOW, ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.40, 'outQuad', PLAN + ' RELEASE: long blow, a glass bubble grows off the bead',
          **dict(BLOW, chest=[10, 0, 0], spine=[12, 0, 0]), ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.6, 'outQuad', PLAN + ' lower', **dict(BLOW, upperArmR=[50, 0, 16], wpos=[-0.20, 0.0, 0.18], weapon=[30, -4, 0]),
          ik={'handR': 'handR'}),
    o.key(0.9, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.40, 'cast'), ev(0.40, 'release', what='bulwark', at='target'), ev(0.22, 'blow')], 'Glass Bulwark.', castPoint=0.40))

oc.append(clip('castE', 0.8, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.2, 'outQuad', PLAN + ' both hands on the staff, bead swung down and back',
          spine=[24, -10, 0], chest=[14, -16, 0], head=[-20, 10, 0], upperArmR=[-10, 0, 20], foreArmR=[40, 0, 0],
          upperArmL=[20, 0, -10], foreArmL=[60, 0, 0], weapon=[-20, -160, 0], wpos=[-0.20, -0.30, -0.10],
          ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.35, 'inCubic', PLAN + ' RELEASE: underhand lob, bead snaps up and forward, the glob flies',
          spine=[4, 10, 0], chest=[-4, 14, 0], head=[-8, -10, 0], upperArmR=[130, 0, 10], foreArmR=[20, 0, 0],
          upperArmL=[120, 0, -10], foreArmL=[30, 0, 0], weapon=[60, 0, 0], wpos=[-0.10, 0.10, 0.20],
          thighL=[20, 6, 4], shinL=[16, 0, 0], ik={'handR': 'handR', 'handL': 'handL'}, lift=0.01),
    o.key(0.55, 'outQuad', PLAN + ' hold', spine=[8, 10, 0], chest=[2, 14, 0], head=[-10, -10, 0], upperArmR=[110, 0, 10],
          foreArmR=[30, 0, 0], upperArmL=[100, 0, -10], foreArmL=[40, 0, 0], weapon=[56, 0, 0], wpos=[-0.10, 0.04, 0.20],
          ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.8, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.35, 'cast'), ev(0.35, 'release', what='moltenBead', at='weapon:1.40'), ev(0.25, 'whoosh')], 'Molten Bead.',
   castPoint=0.35))

oc.append(clip('castR', 1.3, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.35, 'outQuad', PLAN + ' both hands raise the staff high, foot off the ground',
          spine=[-2, 0, 0], chest=[-10, 0, 0], head=[-20, 0, 0], upperArmR=[160, 0, 10], foreArmR=[20, 0, 0],
          upperArmL=[150, 0, -10], foreArmL=[30, 0, 0], weapon=[90, 0, 0], wpos=[-0.05, 0.20, 0.20],
          ik={'handR': 'handR', 'handL': 'handL'}, lift=0.02),
    o.key(0.6, 'inCubic', PLAN + ' RELEASE: staff slammed into the ground, he bends deep over it',
          spine=[30, 0, 0], chest=[20, 0, 0], head=[-24, 0, 0], upperArmR=[70, 0, 10], foreArmR=[30, 0, 0],
          upperArmL=[60, 0, -10], foreArmL=[40, 0, 0], thighL=[30, 8, 6], shinL=[44, 0, 0], thighR=[16, 8, 6], shinR=[36, 0, 0],
          weapon=[140, 0, 0], wpos=[-0.05, -0.62, 0.30], ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.95, 'outQuad', PLAN + ' hold while the dome rises', spine=[28, 0, 0], chest=[18, 0, 0], head=[-28, 0, 0],
          upperArmR=[70, 0, 10], foreArmR=[30, 0, 0], upperArmL=[60, 0, -10], foreArmL=[40, 0, 0], thighL=[30, 8, 6],
          shinL=[44, 0, 0], thighR=[16, 8, 6], shinR=[36, 0, 0], weapon=[140, 0, 0], wpos=[-0.05, -0.62, 0.30],
          ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(1.3, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.6, 'cast'), ev(0.6, 'release', what='prismDome', at='target'), ev(0.6, 'staffTap', big=True), ev(0.6, 'shake', amp=1)],
   'Prism Dome.', castPoint=0.6))

oc.append(clip('hurt', 0.42, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(1 / 12, 'outCubic', PLAN + ' snap back, leans on the staff', spine=[8, 0, 6], chest=[4, 0, 4], head=[-26, 10, 6],
          ik=O_IK, lift=-0.01),
    o.key(3 / 12, 'inOutQuad', PLAN + ' settle', spine=[16, 0, 2], chest=[14, 6, 2], head=[-18, 0, 2], ik=O_IK),
    o.key(0.42, 'inOutQuad', 'end = rest', ik=O_IK),
], [ev(0.0, 'grunt')], 'Hurt flinch, additive at weight 0.6.', additive=True))

oc.append(clip('stunned', 1.2, True, [
    o.key(0.0, 'inOutQuad', PLAN + ' dazed, hanging on the staff with both hands', spine=[26, 0, 8], chest=[18, 0, 4],
          head=[0, 0, 16], upperArmR=[50, 0, 10], foreArmR=[50, 0, 0], upperArmL=[50, 0, -10], foreArmL=[60, 0, 0],
          ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.6, 'inOutQuad', PLAN + ' sway', spine=[26, 0, -6], chest=[18, 0, -4], head=[0, 0, -16], upperArmR=[50, 0, 10],
          foreArmR=[50, 0, 0], upperArmL=[50, 0, -10], foreArmL=[60, 0, 0], ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(1.2, 'inOutQuad', 'loop = key 0', spine=[26, 0, 8], chest=[18, 0, 4], head=[0, 0, 16], upperArmR=[50, 0, 10],
          foreArmR=[50, 0, 0], upperArmL=[50, 0, -10], foreArmL=[60, 0, 0], ik={'handR': 'handR', 'handL': 'handL'}),
], [], 'Stunned loop.'))

oc.append(clip('death', 1.6, False, [
    o.key(0.0, 'linear', OS + ' rest', ik=O_IK),
    o.key(0.35, 'inQuad', PLAN + ' sinks to the knees, hands slide down the staff', spine=[30, 0, 0], chest=[20, 0, 0],
          head=[-10, 0, 0], upperArmR=[60, 0, 10], foreArmR=[50, 0, 0], thighL=[80, 8, 6], shinL=[150, 0, 0],
          thighR=[70, 8, 6], shinR=[140, 0, 0], weapon=[136, 0, 0], wpos=[-0.30, -0.30, 0.30], ik=O_IK),
    o.key(0.8, 'inQuad', PLAN + ' staff tips over, he topples sideways (ragdoll takes over)', spine=[30, 0, 20],
          chest=[20, 0, 10], head=[0, 0, 20], upperArmR=[30, 0, 40], foreArmR=[20, 0, 0], thighL=[80, 8, 6], shinL=[140, 0, 0],
          thighR=[70, 8, 6], shinR=[130, 0, 0], weapon=[20, -40, 0], wpos=[-0.40, -0.40, 0.30], flat=(), y=-0.40),
    o.key(1.6, 'outQuad', PLAN + ' rest, bead dims', spine=[30, 0, 30], chest=[20, 0, 14], head=[10, 0, 24],
          upperArmR=[20, 0, 50], foreArmR=[20, 0, 0], thighL=[70, 8, 6], shinL=[110, 0, 0], thighR=[60, 8, 6], shinR=[100, 0, 0],
          weapon=[0, -60, 0], wpos=[-0.40, -0.45, 0.30], root={'pitch': 0}, flat=(), y=-0.44),
], [ev(0.8, 'dropWeapon'), ev(0.8, 'ragdoll'), ev(1.0, 'beadCrack'), ev(1.3, 'shatter', fx='glassShards')],
   'Death. The bead cracks and goes dark at beadCrack.'))

oc.append(clip('victory', 2.0, True, [
    o.key(0.0, 'inOutQuad', PLAN + ' staff raised high in the right hand, back straightens', spine=[4, 0, 0], chest=[-4, 0, 0],
          head=[-20, 0, 0], upperArmR=[170, 0, 10], foreArmR=[10, 0, 0], weapon=[90, 0, 0], wpos=[-0.30, 0.50, 0.05], ik=O_IK),
    o.key(0.5, 'outQuad', PLAN + ' bead flares, a little jig on the left foot', spine=[2, 0, 0], chest=[-6, 0, 0], head=[-22, 0, 0],
          upperArmR=[172, 0, 10], foreArmR=[6, 0, 0], thighR=[30, 8, 4], shinR=[50, 0, 0], weapon=[90, 0, 0],
          wpos=[-0.30, 0.54, 0.05], ik=O_IK, flat=('L',)),
    o.key(1.0, 'inOutQuad', PLAN + ' down', spine=[6, 0, 0], chest=[-2, 0, 0], head=[-18, 0, 0], upperArmR=[166, 0, 10],
          foreArmR=[14, 0, 0], weapon=[90, 0, 0], wpos=[-0.30, 0.48, 0.05], ik=O_IK),
    o.key(1.5, 'outQuad', PLAN + ' jig on the right foot', spine=[2, 0, 0], chest=[-6, 0, 0], head=[-22, 0, 0],
          upperArmR=[172, 0, 10], foreArmR=[6, 0, 0], thighL=[30, 8, 4], shinL=[50, 0, 0], weapon=[90, 0, 0],
          wpos=[-0.30, 0.54, 0.05], ik=O_IK, flat=('R',)),
    o.key(2.0, 'inOutQuad', 'loop = key 0', spine=[4, 0, 0], chest=[-4, 0, 0], head=[-20, 0, 0], upperArmR=[170, 0, 10],
          foreArmR=[10, 0, 0], weapon=[90, 0, 0], wpos=[-0.30, 0.50, 0.05], ik=O_IK),
], [ev(0.5, 'beadFlare'), ev(1.0, 'footR'), ev(0.0, 'footL')], 'Victory loop.'))

oc.append(clip('recall', 1.6, True, [
    o.key(0.0, 'inOutQuad', PLAN + ' pipe to the mouth, blows a slow glass bubble', **BLOW, ik={'handR': 'handR', 'handL': 'handL'}),
    o.key(0.8, 'inOutQuad', PLAN + ' breath in (pipe away a little)', **dict(BLOW, chest=[-2, 0, 0], wpos=[0.0, 0.44, 0.22]),
          ik={'handR': 'handR', 'handL': 'handL'}, lift=0.005),
    o.key(1.6, 'inOutQuad', 'loop = key 0', **BLOW, ik={'handR': 'handR', 'handL': 'handL'}),
], [ev(0.0, 'blow')], 'Recall channel loop. The bubble grows with the channel time (FX, not a bone).'))

# ---------------------------------------------------------------- write
SIGNS = {'center': [1, 1, -1], 'L': [-1, 1, 1], 'R': [-1, -1, -1], 'kneeL': [1, 1, 1], 'kneeR': [1, -1, -1],
         'hang': [-1, 1, -1], 'weapon': [-1, 1, -1]}
def signs(n):
    if n in ('root', 'spine', 'chest', 'neck', 'head', 'kiln', 'hat', 'lantern'): return SIGNS['center']
    if n in ('shinL', 'footL'): return SIGNS['kneeL']
    if n in ('shinR', 'footR'): return SIGNS['kneeR']
    if n in ('coatF', 'coatB', 'apron'): return SIGNS['hang']
    if n == 'weapon': return SIGNS['weapon']
    return SIGNS[n[-1]]

META = {
  'brannoc': dict(role='Emberhold hero: tank and initiator, melee (BIBLE 4.1)', sheet='refs/locked/heroes-1/brannoc-sheet.webp',
                  restFrom='sheet view 2 (three-quarter): wide stance, shovel held across the body at port arms', moveSpeed=5.2),
  'sela': dict(role='Emberhold hero: ranged carry (BIBLE 4.2)', sheet='refs/heroes-1/sela-sheet.webp (not locked)',
               restFrom='sheet view 3 (side): upright, crossbow level at the right hip, one lantern under the stock', moveSpeed=5.6),
  'oriel': dict(role='Emberhold hero: support, ranged (BIBLE 4.3)', sheet='refs/heroes-1/oriel-sheet.webp (not locked)',
                restFrom='sheet view 2 (three-quarter) for lengths and the staff hold; hunch from raw oriel-sheet-c3-1', moveSpeed=5.3),
}

def pack(rig, clips):
    r = RIGS[rig]
    joints = []
    for n, v in r['bones'].items():
        j = {'name': n, 'parent': v[0], 'signs': signs(n), 'offset': v[1]}
        if len(v) > 2:
            j['length'] = v[2]
        if n == 'weapon':
            j['note'] = r['weapon']['name'] + ': ' + r['weapon']['parts'] + '. Parent space chest; origin = ' + r['weapon']['origin'] + \
                '. pitch + = tip up, yaw + = tip to the left. Keys give weaponPos (chest space, tiles).'
        elif n in r['extras']:
            j['note'] = r['extras'][n]
        joints.append(j)
    u = dict(META[rig])
    u['proportions'] = {'height': r['height'], 'note': r['note']}
    u['poseHz'] = 12
    u['restPose'] = 'bind: spine chain straight up, arms hanging, legs straight, feet and weapon tip forward (+Z). The sheet stance is each clip base.'
    u['rig'] = {'joints': joints, 'grips': r['weapon']['grips'],
                'notes': 'Offsets and lengths in tiles. Bone offsets are rest positions in the parent space. Hands with an ik entry in a key '
                         'are solved by two-bone IK to the weapon grip (distance along the weapon from its origin); the arm angles in '
                         'the key are the FK fallback and the IK pole hint.'}
    u['clips'] = dict(clips)
    return u

doc = {
    'version': 1,
    'set': 'heroes-1',
    'date': '2026-12-06',
    'fps': FPS,
    'status': 'provisional: refs/motion/heroes-1/ is empty (no clips: fal balance exhausted). Rest stances and lengths are measured '
              'on the turnaround sheets; action keys are planned on the 12 fps grid (grid = t x 12). Every frame is null and every '
              'clip has measured=false until the clips exist.',
    'conventions': 'same as design/anim/units.json (README "Format"), plus: root.y is a fraction of proportions.height; every key '
                   'lists every joint; easePow 3 makes in/out cubic instead of quadratic; weaponPos and ik per key; attach moves a '
                   'part (hat, lantern) to another joint for the key span.',
    'units': {},
}
for name, clips in (('brannoc', bc), ('sela', sc), ('oriel', oc)):
    doc['units'][name] = pack(name, clips)

# R5 P5E: attack shape (anticipation, smear, recovery) and creep hurt clips (shape.py)
import sys as _sys
_sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shape import finish as _finish
print('shape.py: %d attack clips shaped, %d hurt clips added' % _finish(doc))
import re
txt = json.dumps(doc, indent=1, separators=(',', ': '))
txt = re.sub(r'\[\s*("[A-Za-z]+"(?:,\s*"[A-Za-z]+")*)\s*\]', lambda m: '[' + re.sub(r',\s+', ', ', m.group(1)) + ']', txt)
txt = re.sub(r'\[\s*(-?[\d.]+(?:,\s*-?[\d.]+)*)\s*\]', lambda m: '[' + re.sub(r'\s+', '', m.group(1)).replace(',', ', ') + ']', txt)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    f.write(txt + '\n')
print(OUT, os.path.getsize(OUT), 'bytes')
for h, d in doc['units'].items():
    print(h, ', '.join(f"{k}({v['length']}s,{len(v['keys'])}k)" for k, v in d['clips'].items()))

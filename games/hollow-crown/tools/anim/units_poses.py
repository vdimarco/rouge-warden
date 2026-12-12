# Writes design/anim/units.json: keyframe pose tables for lane units, a camp monster and the boss.
# Run: python3 -I games/hollow-crown/tools/anim/units_poses.py
# Format: design/anim/README.md. Values are provisional (authored, not measured) until the
# motion clips in refs/motion/units/ exist; then fill "frame" and fix the numbers here.
import json, os

HC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = f'{HC}/design/anim/units.json'
FPS = 12

HUMANOID = ['root', 'spine', 'chest', 'neck', 'head',
            'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR',
            'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'weapon']
PARENT = dict(root=None, spine='root', chest='spine', neck='chest', head='neck',
              upperArmL='chest', upperArmR='chest', foreArmL='upperArmL', foreArmR='upperArmR',
              handL='foreArmL', handR='foreArmR', thighL='root', thighR='root',
              shinL='thighL', shinR='thighR', footL='shinL', footR='shinR')


def rig(weapon_parent, weapon_note, extras=(), notes=None, quad=False):
    joints = []
    for j in HUMANOID:
        if j == 'weapon':
            joints.append(dict(name='weapon', parent=weapon_parent, note=weapon_note))
        else:
            d = dict(name=j, parent=PARENT[j])
            if quad and j.startswith(('upperArm', 'foreArm', 'hand')):
                d['note'] = {'upperArm': 'front leg hip', 'foreArm': 'front leg knee', 'hand': 'front foot'}[j[:-1]]
            if quad and j.startswith(('thigh', 'shin', 'foot')):
                d['note'] = {'thigh': 'hind leg hip', 'shin': 'hind leg knee', 'foot': 'hind foot'}[j[:-1]]
            joints.append(d)
    for e in extras:
        joints.append(dict(zip(('name', 'parent', 'note'), e)))
    for d in joints:
        d['signs'] = signs(d['name'], quad)
    r = dict(joints=joints)
    if notes:
        r['notes'] = notes
    return r


def signs(name, quad):
    """[sp, sy, sr]: engine builds q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll), with Rx(+a) moving +Y toward +Z.
    Center and extra joints [1, 1, -1]. Hanging limb joints whose + swings the tip forward: [-1, s, s].
    Joints whose + bends the tip back or down (shin, foot, quad front knee and foot): [1, s, s]. s = +1 left, -1 right."""
    base = name.split('.')[-1]
    side = base[-1] if base[-1] in 'LR' and base[:-1] in ('upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'arm', 'leg') else None
    if side is None:
        return [1, 1, -1]
    s = 1 if side == 'L' else -1
    part = base[:-1]
    back = part in ('shin', 'foot') or (quad and part in ('foreArm', 'hand'))
    return [1 if back else -1, s, s]


def key(t, ease='inOut', root=None, pose=None, ref='authored'):
    k = dict(t=round(t, 4), frame=None, ref=ref, ease=ease)
    if root:
        k['root'] = root
    if pose:
        k['pose'] = {j: [float(a) for a in v] for j, v in pose.items()}
    return k


def clip(length, loop, keys, events=(), base=None, base_root=None, **extra):
    if loop:  # close the loop: last key repeats the first at t = length
        first = dict(keys[0]); first['t'] = length; first['ref'] = 'loop: same as t=0'
        keys = keys + [first]
    c = dict(length=length, loop=loop, measured=False)
    c.update(extra)
    if base:
        c['base'] = {j: [float(a) for a in v] for j, v in base.items()}
    if base_root:
        c['baseRoot'] = base_root
    c['keys'] = keys
    c['events'] = [dict(t=round(t, 4), name=n, **({'data': d} if d else {})) for t, n, *rest in events for d in [rest[0] if rest else None]]
    return c


def P(p=0, y=0, r=0):
    return [p, y, r]



def lateral_walk(t, spacing, hip=18, knee=40):
    """Lateral-sequence walk: hind L, fore L, hind R, fore R touch down `spacing` s apart.
    Each leg holds 4 phases: contact +hip, mid +hip/3, late -hip/3, swing -hip with knee bend."""
    legs = dict(L=('thighL', 'shinL', 0), FL=('upperArmL', 'foreArmL', 1), R=('thighR', 'shinR', 2), FR=('upperArmR', 'foreArmR', 3))
    out = {}
    for hipj, kneej, off in legs.values():
        k = round(t / spacing - off) % 4
        out[hipj] = P([hip, hip / 3, -hip / 3, -hip][k])
        if k == 3:
            out[kneej] = P(knee)
    return out

units = {}

# ---------------------------------------------------------------- Barkling (Veilwood melee)
SHIELD = dict(upperArmL=P(30, 10, 10), foreArmL=P(45), handL=P(0, -20))
units['barkling'] = dict(
    role='Veilwood melee creep', sheet='refs/locked/units/barkling-sheet.webp',
    restFrom='sheet view 2 (three-quarter front): stump trunk, moss cap, shield on left arm, short legs',
    proportions=dict(height=1.0, legs=0.28, trunk=0.55, cap=0.17, armReach=0.3,
                     note='measured on sheet view 2 in pixels: total 245, legs 70, trunk 135, moss cap 40'),
    poseHz=10, moveSpeed=4.5,
    rig=rig('foreArmL', 'bark shield, strapped to the left forearm',
            notes='spine and chest are one stiff trunk: keep chest within +-6 deg. neck is fixed (no visible neck). head is the moss cap.'),
    clips=dict(
        idle=clip(2.0, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.5, root=dict(y=-0.008, roll=1), pose=dict(chest=P(1), head=P(-1))),
            key(1.0, root=dict(y=-0.015), pose=dict(chest=P(2), head=P(-2), upperArmL=P(33, 10, 10), upperArmR=P(3))),
            key(1.5, root=dict(y=-0.008, roll=-1), pose=dict(chest=P(1), head=P(-1))),
        ], base=SHIELD),
        walk=clip(0.5, True, [
            key(0.0, 'linear', root=dict(y=-0.03, roll=-6, yaw=5),
                pose=dict(thighL=P(25), shinL=P(5), footL=P(-10), thighR=P(-20), shinR=P(15), footR=P(15), upperArmR=P(15), chest=P(0, -4))),
            key(0.125, 'linear', root=dict(y=0.03, roll=-3, yaw=0),
                pose=dict(thighL=P(0), thighR=P(5), shinR=P(45), footR=P(-10), upperArmR=P(0))),
            key(0.25, 'linear', root=dict(y=-0.03, roll=6, yaw=-5),
                pose=dict(thighR=P(25), shinR=P(5), footR=P(-10), thighL=P(-20), shinL=P(15), footL=P(15), upperArmR=P(-15), chest=P(0, 4))),
            key(0.375, 'linear', root=dict(y=0.03, roll=3, yaw=0),
                pose=dict(thighR=P(0), thighL=P(5), shinL=P(45), footL=P(-10), upperArmR=P(0))),
        ], events=[(0.0, 'footL'), (0.25, 'footR')], base=SHIELD, baseRoot=dict(pitch=4),
            stride=2.25, strideNote='tiles per cycle at moveSpeed; playback rate = groundSpeed / (stride / length)'),
        attack=clip(1.0, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.2, 'inOut', root=dict(pitch=-8, z=-0.04),
                pose=dict(chest=P(-4, 20), upperArmL=P(10, 15, 15), foreArmL=P(70), thighL=P(15), shinL=P(20), thighR=P(-10))),
            key(0.35, 'out', root=dict(pitch=12, z=0.08),
                pose=dict(chest=P(6, -18), upperArmL=P(75, 0, 5), foreArmL=P(10), handL=P(0, -10), thighL=P(30), shinL=P(10), thighR=P(-25), shinR=P(15)),
                ref='impact: hold 2 frames'),
            key(0.45, 'step', root=dict(pitch=12, z=0.08),
                pose=dict(chest=P(6, -18), upperArmL=P(75, 0, 5), foreArmL=P(10), handL=P(0, -10), thighL=P(30), shinL=P(10), thighR=P(-25), shinR=P(15))),
            key(0.6, 'out', root=dict(pitch=-3, z=0.03), pose=dict(chest=P(-2, 5), upperArmL=P(25, 10, 10), foreArmL=P(50))),
            key(1.0, 'inOut', ref='ready'),
        ], events=[(0.2, 'sfx', 'whoosh'), (0.35, 'hit'), (0.35, 'sfx', 'bark-thud')], base=SHIELD,
            hitAt=0.35, timingNote='melee interval 1.0 s, windup 35% (BIBLE 4, 5). Clip time scales with attack speed.'),
        death=clip(1.2, False, [
            key(0.0, 'out', root=dict(pitch=-15, z=-0.05), pose=dict(head=P(-20), chest=P(-5)), ref='hit recoil'),
            key(0.25, 'inOut', root=dict(pitch=-20, z=-0.12, roll=6), pose=dict(thighL=P(-15), thighR=P(20), shinR=P(25), head=P(-10), upperArmL=P(15, 10, 25), foreArmL=P(30))),
            key(0.55, 'inOut', root=dict(pitch=-30, z=-0.15, roll=10, y=-0.02), pose=dict(thighL=P(-25), thighR=P(30), shinR=P(40), upperArmL=P(10, 10, 40), foreArmL=P(20), upperArmR=P(-10, 0, 30))),
            key(0.9, 'in', root=dict(pitch=-82, z=-0.25, roll=10, y=-0.25), pose=dict(thighL=P(40), thighR=P(55), shinL=P(10), shinR=P(20), upperArmL=P(-20, 10, 60), upperArmR=P(-20, 0, 60), head=P(10))),
            key(1.0, 'out', root=dict(pitch=-75, z=-0.26, roll=10, y=-0.22), pose=dict(thighL=P(30), thighR=P(45), upperArmL=P(-15, 10, 55), upperArmR=P(-15, 0, 55)), ref='bounce'),
            key(1.2, 'inOut', root=dict(pitch=-86, z=-0.27, roll=10, y=-0.26), pose=dict(thighL=P(35), thighR=P(50), upperArmL=P(-25, 10, 65), upperArmR=P(-25, 0, 65), head=P(8))),
        ], events=[(0.0, 'sfx', 'crack-small'), (0.5, 'sapFlare', 'teal cracks flash then fade'), (0.9, 'thud'), (1.2, 'dissolve', 'spores and bark shards')], base=SHIELD),
    ))

# ---------------------------------------------------------------- Sparkslinger (Emberhold ranged)
READY_R = dict(upperArmR=P(15, 0, 10), foreArmR=P(55), handR=P(-10))
units['sparkslinger'] = dict(
    role='Emberhold ranged creep', sheet='refs/locked/units/sparkslinger-sheet.webp',
    restFrom='sheet view 2 (three-quarter front): ember and sling in the right hand, pouch on the belt, scarf',
    proportions=dict(height=1.0, legs=0.42, torso=0.30, head=0.20, armReach=0.38,
                     note='sheet view 2 in pixels: total 290, legs 120, torso 88, head 58'),
    poseHz=10, moveSpeed=4.5,
    rig=rig('handR', 'leather cord sling; the ember sits in the pouch at the cord end',
            extras=[('slingCord', 'weapon', 'cord, 2-point verlet chain; keyed yaw for the whirl'),
                    ('scarf1', 'neck', 'scarf end, verlet chain (procedural, no keys)'),
                    ('scarf2', 'scarf1', 'scarf tip (procedural)')]),
    clips=dict(
        idle=clip(2.0, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.5, root=dict(y=-0.006), pose=dict(chest=P(1), neck=P(0, 5), head=P(0, 3), handR=P(-14))),
            key(1.0, root=dict(y=-0.012), pose=dict(chest=P(2), upperArmL=P(3), foreArmR=P(58))),
            key(1.5, root=dict(y=-0.006), pose=dict(chest=P(1), neck=P(0, -5), head=P(0, -3), handR=P(-6))),
        ], base=dict(READY_R, upperArmL=P(0, 0, 8), foreArmL=P(10))),
        walk=clip(0.6, True, [
            key(0.0, 'linear', root=dict(y=-0.02, yaw=5),
                pose=dict(thighL=P(28), shinL=P(5), footL=P(-12), thighR=P(-18), shinR=P(12), footR=P(18), upperArmL=P(-18), foreArmL=P(15), chest=P(0, -7), upperArmR=P(25, 0, 10))),
            key(0.15, 'linear', root=dict(y=0.02, yaw=0),
                pose=dict(thighL=P(0), shinL=P(3), thighR=P(10), shinR=P(55), footR=P(-15), upperArmL=P(0), foreArmL=P(12), upperArmR=P(15, 0, 10))),
            key(0.3, 'linear', root=dict(y=-0.02, yaw=-5),
                pose=dict(thighR=P(28), shinR=P(5), footR=P(-12), thighL=P(-18), shinL=P(12), footL=P(18), upperArmL=P(18), foreArmL=P(25), chest=P(0, 7), upperArmR=P(5, 0, 10))),
            key(0.45, 'linear', root=dict(y=0.02, yaw=0),
                pose=dict(thighR=P(0), shinR=P(3), thighL=P(10), shinL=P(55), footL=P(-15), upperArmL=P(0), foreArmL=P(12), upperArmR=P(15, 0, 10))),
        ], events=[(0.0, 'footL'), (0.3, 'footR')], base=dict(foreArmR=P(55), handR=P(-10)), baseRoot=dict(pitch=4),
            stride=2.7, strideNote='tiles per cycle at moveSpeed; playback rate = groundSpeed / (stride / length)',
            note='right arm swing is damped: the ember hand stays up'),
        attack=clip(1.2, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.15, 'inOut', root=dict(z=-0.02), pose=dict(chest=P(-5, -15), upperArmR=P(150, 0, 20), foreArmR=P(20), handR=P(0), weapon=P(0, 0, 0), slingCord=P(0, 0),
                                                               upperArmL=P(45, 0, 10), foreArmL=P(20), thighL=P(15), shinL=P(10), thighR=P(-10))),
            key(0.25, 'linear', pose=dict(chest=P(-6, -20), upperArmR=P(155, 0, 20), foreArmR=P(15), slingCord=P(0, 180),
                                          upperArmL=P(50, 0, 10), foreArmL=P(15), thighL=P(20), shinL=P(10), thighR=P(-12)), ref='whirl half turn'),
            key(0.35, 'linear', root=dict(z=-0.03), pose=dict(chest=P(-8, -25), upperArmR=P(160, 0, 15), foreArmR=P(25), slingCord=P(0, 360),
                                                              upperArmL=P(55, 0, 10), foreArmL=P(10), thighL=P(22), shinL=P(10), thighR=P(-14)), ref='whirl full turn, windup end'),
            key(0.42, 'out', root=dict(z=0.04, pitch=8), pose=dict(chest=P(8, 25), upperArmR=P(90, 0, 10), foreArmR=P(0), handR=P(10), slingCord=P(0, 420),
                                                                   upperArmL=P(10, 0, 15), foreArmL=P(30), thighL=P(30), shinL=P(15), thighR=P(-25), shinR=P(20), footR=P(20)),
                ref='release: ember leaves the cord'),
            key(0.6, 'out', root=dict(z=0.05, pitch=10), pose=dict(chest=P(10, 30), upperArmR=P(40, 0, 10), foreArmR=P(10), handR=P(0), slingCord=P(0, 430),
                                                                   upperArmL=P(-10, 0, 15), foreArmL=P(30), thighL=P(30), shinL=P(15), thighR=P(-25), shinR=P(25)), ref='follow-through'),
            key(0.85, 'inOut', root=dict(z=0.01, pitch=2), pose=dict(chest=P(2, 5), upperArmR=P(10, 0, 10), foreArmR=P(40), handR=P(30), upperArmL=P(0, 0, 8)), ref='right hand dips to the pouch'),
            key(1.2, 'inOut', ref='ready'),
        ], events=[(0.15, 'sfx', 'sling-whirl'), (0.42, 'release', 'spawn ember shot at weapon tip; ember light leaves the hand'),
                   (0.42, 'sfx', 'sling-snap'), (0.85, 'emberLight', 'new ember lights in the hand')],
            base=dict(READY_R, upperArmL=P(0, 0, 8), foreArmL=P(10)),
            releaseAt=0.42, timingNote='ranged interval 1.2 s, windup 35% (BIBLE 4, 5). Clip time scales with attack speed.'),
        death=clip(1.3, False, [
            key(0.0, 'out', root=dict(pitch=-12, z=-0.04), pose=dict(head=P(-25), chest=P(-8), upperArmR=P(30, 0, 30), upperArmL=P(20, 0, 30)), ref='hit recoil'),
            key(0.2, 'inOut', root=dict(pitch=-6, z=-0.06), pose=dict(head=P(-10), chest=P(-4), upperArmR=P(10, 0, 25), foreArmR=P(10), handR=P(20), upperArmL=P(10, 0, 20))),
            key(0.45, 'in', root=dict(pitch=10, y=-0.21, z=-0.04), pose=dict(thighL=P(15), thighR=P(5), shinL=P(95), shinR=P(90), footL=P(30), footR=P(30),
                                                                            chest=P(10), head=P(15), upperArmR=P(-5, 0, 15), upperArmL=P(-5, 0, 15)), ref='knees buckle'),
            key(0.7, 'in', root=dict(pitch=85, y=-0.36, z=0.05), pose=dict(thighL=P(0), thighR=P(-5), shinL=P(30), shinR=P(25), chest=P(5), head=P(-20),
                                                                           upperArmR=P(150, 0, 30), foreArmR=P(10), upperArmL=P(140, 0, 40), foreArmL=P(20)), ref='falls forward'),
            key(0.85, 'out', root=dict(pitch=79, y=-0.34, z=0.05), pose=dict(thighL=P(5), thighR=P(0), shinL=P(40), shinR=P(35), head=P(-15),
                                                                             upperArmR=P(145, 0, 30), upperArmL=P(135, 0, 40)), ref='bounce'),
            key(1.3, 'inOut', root=dict(pitch=88, y=-0.37, z=0.05), pose=dict(thighL=P(-3), thighR=P(-6), shinL=P(25), shinR=P(20), head=P(-25), neck=P(0, 20),
                                                                              upperArmR=P(155, 0, 35), upperArmL=P(150, 0, 45), foreArmL=P(15))),
        ], events=[(0.2, 'dropWeapon', 'sling detaches, falls with physics'), (0.35, 'emberOut', 'hand light fades over 0.3 s'), (0.7, 'thud'), (1.3, 'dissolve', 'ember sparks and ash')],
            base=dict(foreArmR=P(55))),
    ))

# ---------------------------------------------------------------- Bellows Ram (Emberhold siege)
STOKER_PUSH = {'stoker.spine': P(25), 'stoker.armL': P(80), 'stoker.armR': P(80)}
units['bellows-ram'] = dict(
    role='Emberhold siege creep', sheet='refs/locked/units/bellows-ram-sheet.webp',
    restFrom='sheet views 1 and 3: round kiln on four short legs, fire mouth in front, chimney on top; stoker behind (view 3)',
    proportions=dict(height=1.0, legs=0.22, kiln=0.55, chimney=0.23, stokerHeight=0.45,
                     note='sheet view 3 in pixels (smoke excluded): total 215, legs 47, kiln body 118, chimney 50; stoker 97'),
    poseHz=10, moveSpeed=4.0,
    rig=rig('chest', 'fire mouth (muzzle); pitch = launch elevation, recoils on release',
            quad=True,
            extras=[('bellows', 'stoker.armL', 'bellows boards; pitch = open angle'),
                    ('stoker.root', 'root', 'stoker, a separate small biped behind the kiln (offset -0.35 z)'),
                    ('stoker.spine', 'stoker.root', ''), ('stoker.head', 'stoker.spine', 'hood'),
                    ('stoker.armL', 'stoker.spine', 'both arms hold the bellows'), ('stoker.armR', 'stoker.spine', ''),
                    ('stoker.legL', 'stoker.root', 'one bone per leg'), ('stoker.legR', 'stoker.root', ''),
                    ('smoke', 'neck', 'emitter for square smoke puffs (events only)')],
            notes='Quadruped mapping: upperArm/foreArm/hand = front legs, thigh/shin/foot = hind legs. spine = kiln belly, chest = kiln dome, neck = chimney, head = chimney cap. Legs are short stubs: limit hips to +-25 deg.'),
    clips=dict(
        idle=clip(2.4, True, [
            key(0.0, pose={'chest': P(0), 'bellows': P(0)}),
            key(0.6, root=dict(y=0.006), pose={'chest': P(-1), 'head': P(0, 0, 3), 'bellows': P(10), 'stoker.spine': P(30), 'stoker.armL': P(85), 'stoker.armR': P(85)}),
            key(1.2, root=dict(y=0.012), pose={'chest': P(-1.5), 'bellows': P(20), 'stoker.spine': P(35), 'stoker.armL': P(92), 'stoker.armR': P(92), 'stoker.head': P(5)}),
            key(1.8, root=dict(y=0.006), pose={'chest': P(-1), 'head': P(0, 0, -3), 'bellows': P(8)}),
        ], events=[(0.6, 'puff'), (1.2, 'glowUp', 'fire mouth light +30% for 0.4 s'), (1.8, 'puff')], base=STOKER_PUSH),
        walk=clip(0.8, True, [
            key(0.0, 'linear', root=dict(y=-0.01, roll=-3),
                pose={**lateral_walk(0.0, 0.2), 'stoker.legL': P(25), 'stoker.legR': P(-20)}, ref='hind L contact'),
            key(0.2, 'linear', root=dict(y=0.0, roll=0),
                pose={**lateral_walk(0.2, 0.2), 'stoker.legL': P(0), 'stoker.legR': P(10)}, ref='fore L contact'),
            key(0.4, 'linear', root=dict(y=-0.01, roll=3),
                pose={**lateral_walk(0.4, 0.2), 'stoker.legL': P(-20), 'stoker.legR': P(25)}, ref='hind R contact'),
            key(0.6, 'linear', root=dict(y=0.0, roll=0),
                pose={**lateral_walk(0.6, 0.2), 'stoker.legL': P(10), 'stoker.legR': P(0)}, ref='fore R contact'),
        ], events=[(0.0, 'footHL'), (0.2, 'footFL'), (0.4, 'footHR'), (0.6, 'footFR'), (0.0, 'puff'), (0.4, 'puff')],
            base=STOKER_PUSH, stride=3.2, strideNote='tiles per cycle at moveSpeed 4.0',
            note='Lateral-sequence walk: each foot 0.2 s after the one before. The keys only hold 4 phases per leg (contact +18, mid +6, late -6, swing -18 with knee 40); foot IK plants the feet.'),
        attack=clip(2.5, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.3, 'inOut', pose={'bellows': P(35), 'stoker.spine': P(42), 'stoker.armL': P(100), 'stoker.armR': P(100), 'stoker.legL': P(15), 'stoker.legR': P(-15)}, ref='pump 1'),
            key(0.55, 'inOut', pose={'bellows': P(5), 'stoker.spine': P(25), 'stoker.armL': P(75), 'stoker.armR': P(75), 'chest': P(-1)}),
            key(0.75, 'in', root=dict(y=0.01), pose={'bellows': P(40), 'stoker.spine': P(45), 'stoker.armL': P(105), 'stoker.armR': P(105), 'chest': P(-3), 'weapon': P(-25),
                                                     'upperArmL': P(-8), 'upperArmR': P(-8), 'thighL': P(8), 'thighR': P(8)}, ref='pump 2, kiln swells'),
            key(0.875, 'out', root=dict(pitch=-10, z=-0.05, y=0.02), pose={'bellows': P(40), 'stoker.spine': P(45), 'stoker.armL': P(105), 'stoker.armR': P(105),
                                                                           'chest': P(-6), 'weapon': P(-35), 'head': P(-8), 'upperArmL': P(-15), 'upperArmR': P(-15), 'foreArmL': P(15), 'foreArmR': P(15)},
                ref='release: kiln rocks back'),
            key(1.05, 'inOut', root=dict(pitch=4, z=-0.02), pose={'bellows': P(15), 'chest': P(2), 'weapon': P(-10), 'head': P(4), 'stoker.spine': P(30)}, ref='overshoot forward'),
            key(1.3, 'inOut', root=dict(pitch=0, z=0.0), pose={'bellows': P(5)}),
            key(2.5, 'inOut', ref='ready'),
        ], events=[(0.3, 'sfx', 'bellows-pump'), (0.3, 'glowUp'), (0.75, 'sfx', 'bellows-pump'), (0.75, 'glowUp'),
                   (0.875, 'release', 'spawn coal shot at weapon tip, arc to target'), (0.875, 'sfx', 'coal-boom'), (0.875, 'puff', 'three puffs'), (0.875, 'shake', 'small')],
            base=STOKER_PUSH, releaseAt=0.875, timingNote='siege interval 2.5 s, windup 35% (BIBLE 4, 5).'),
        death=clip(1.6, False, [
            key(0.0, 'out', root=dict(roll=4, pitch=-4), ref='shudder'),
            key(0.15, 'inOut', root=dict(roll=-4, pitch=-2)),
            key(0.3, 'inOut', root=dict(roll=2, pitch=0, y=-0.02), pose={'chest': P(3), 'neck': P(8, 0, 6)}),
            key(0.6, 'in', root=dict(roll=0, pitch=6, y=-0.12), pose={'chest': P(5), 'neck': P(18, 0, 12), 'head': P(10),
                                                                     'thighL': P(0, 0, 25), 'thighR': P(0, 0, 25), 'upperArmL': P(0, 0, 25), 'upperArmR': P(0, 0, 25),
                                                                     'stoker.root': P(-20), 'stoker.spine': P(-10), 'stoker.armL': P(40), 'stoker.armR': P(40)}, ref='legs splay'),
            key(0.9, 'in', root=dict(pitch=8, y=-0.16), pose={'chest': P(6), 'neck': P(25, 0, 18), 'head': P(15),
                                                             'thighL': P(0, 0, 35), 'thighR': P(0, 0, 35), 'upperArmL': P(0, 0, 35), 'upperArmR': P(0, 0, 35),
                                                             'stoker.root': P(-70), 'stoker.spine': P(-10), 'stoker.legL': P(80), 'stoker.legR': P(80), 'stoker.armL': P(30), 'stoker.armR': P(30)},
                ref='kiln breaks; stoker sits down hard'),
            key(1.6, 'inOut', root=dict(pitch=8, y=-0.17), pose={'chest': P(6), 'neck': P(25, 0, 18), 'head': P(15),
                                                                 'thighL': P(0, 0, 35), 'thighR': P(0, 0, 35), 'upperArmL': P(0, 0, 35), 'upperArmR': P(0, 0, 35),
                                                                 'stoker.root': P(-80), 'stoker.legL': P(85), 'stoker.legR': P(85), 'stoker.armL': P(20), 'stoker.armR': P(20)}),
        ], events=[(0.3, 'crack'), (0.5, 'fireOut', 'fire mouth light to 0 over 0.3 s'), (0.5, 'smokeStop'),
                   (0.9, 'breakApart', 'kiln mesh splits into clay chunks with physics'), (0.9, 'thud'), (1.6, 'dissolve', 'clay dust and cooling embers')],
            base=STOKER_PUSH),
    ))

# ---------------------------------------------------------------- Thornback (small camp)
units['thornback'] = dict(
    role='small camp monster (3 per pack)', sheet='refs/locked/units/thornback-sheet.webp',
    restFrom='sheet view 2 (three-quarter side): spiny boar, short legs, head low, tusks up',
    proportions=dict(height=1.0, length=1.45, legs=0.3, body=0.7,
                     note='sheet view 2 in pixels: height 240 (with quills), length 250, legs 70'),
    poseHz=10, moveSpeed=4.2,
    rig=rig('head', 'tusks: damage origin at the tusk tips',
            quad=True,
            extras=[('jaw', 'head', 'lower jaw; pitch + opens'),
                    ('quills', 'chest', 'quill field; pitch + raises all quill rows (engine fans them out), - flattens'),
                    ('tail', 'spine', 'stub tail, spring (procedural)')],
            notes='Quadruped mapping: upperArm/foreArm/hand = front legs, thigh/shin/foot = hind legs. spine = rump, chest = shoulders. Leg knee bend: + folds the leg.'),
    clips=dict(
        idle=clip(1.8, True, [
            key(0.0, pose=dict(quills=P(0))),
            key(0.6, root=dict(y=-0.01), pose=dict(neck=P(10), head=P(-6), jaw=P(8), quills=P(8), chest=P(2))),
            key(0.75, root=dict(y=-0.005), pose=dict(neck=P(6), head=P(-2), quills=P(10))),
            key(1.2, root=dict(y=0.0, roll=2), pose=dict(neck=P(0, 12), head=P(0, 6), quills=P(4), thighL=P(-4), upperArmR=P(4))),
        ], events=[(0.6, 'sfx', 'snort'), (0.6, 'dust', 'two puffs at the snout')]),
        walk=clip(0.45, True, [
            key(0.0, 'linear', root=dict(y=-0.02, pitch=-1),
                pose=dict(upperArmL=P(22), thighR=P(22), upperArmR=P(-22), thighL=P(-22), foreArmR=P(15), shinL=P(15), neck=P(3), quills=P(2)), ref='LF+RH contact'),
            key(0.1125, 'linear', root=dict(y=0.02, pitch=1),
                pose=dict(upperArmL=P(0), thighR=P(0), upperArmR=P(0), thighL=P(0), foreArmR=P(55), shinL=P(55), neck=P(-2), quills=P(-2))),
            key(0.225, 'linear', root=dict(y=-0.02, pitch=-1),
                pose=dict(upperArmR=P(22), thighL=P(22), upperArmL=P(-22), thighR=P(-22), foreArmL=P(15), shinR=P(15), neck=P(3), quills=P(2)), ref='RF+LH contact'),
            key(0.3375, 'linear', root=dict(y=0.02, pitch=1),
                pose=dict(upperArmR=P(0), thighL=P(0), upperArmL=P(0), thighR=P(0), foreArmL=P(55), shinR=P(55), neck=P(-2), quills=P(-2))),
        ], events=[(0.0, 'footPairA'), (0.225, 'footPairB')], stride=1.9, strideNote='trot: diagonal pairs; tiles per cycle at moveSpeed'),
        charge=clip(0.4, True, [
            key(0.0, 'linear', root=dict(y=0.0, pitch=-5), pose=dict(spine=P(-8), upperArmL=P(40), upperArmR=P(30), thighL=P(-35), thighR=P(-25), shinL=P(10), neck=P(15), quills=P(22)), ref='extended'),
            key(0.1, 'linear', root=dict(y=0.04, pitch=0), pose=dict(spine=P(0), upperArmL=P(10), upperArmR=P(0), thighL=P(0), thighR=P(-10), foreArmL=P(40), foreArmR=P(50), neck=P(12), quills=P(24)), ref='front strike'),
            key(0.2, 'linear', root=dict(y=0.0, pitch=5), pose=dict(spine=P(10), upperArmL=P(-30), upperArmR=P(-40), thighL=P(35), thighR=P(25), shinR=P(10), neck=P(18), quills=P(22)), ref='gathered'),
            key(0.3, 'linear', root=dict(y=0.03, pitch=0), pose=dict(spine=P(0), upperArmL=P(-10), upperArmR=P(0), thighL=P(10), thighR=P(0), shinL=P(45), shinR=P(40), neck=P(14), quills=P(24)), ref='hind push'),
        ], events=[(0.1, 'footFront'), (0.3, 'footHind')], stride=3.11,
            keyNote='keys 0.1 s apart (one pose period at 10 Hz; was 0.09, critic R0b motion 10). Length 0.36 -> 0.4 and stride 2.8 -> 3.11 keep the natural speed (7.78 tiles/s).',
            note='Charge from BIBLE 6 (first hit: charges 3 tiles at the attacker). Rotary gallop, authored, no clip asked for yet.'),
        attack=clip(1.1, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.2, 'inOut', root=dict(z=-0.05, pitch=-6), pose=dict(neck=P(-15), head=P(-5), quills=P(25), thighL=P(15), thighR=P(15), shinL=P(20), shinR=P(20), upperArmL=P(-8), upperArmR=P(-8))),
            key(0.3, 'in', root=dict(z=0.06, pitch=6), pose=dict(neck=P(30), head=P(5), quills=P(30), thighL=P(-15), thighR=P(-15), upperArmL=P(20), upperArmR=P(15))),
            key(0.385, 'out', root=dict(z=0.12, pitch=8), pose=dict(neck=P(20), head=P(-25), jaw=P(15), quills=P(35), thighL=P(-25), thighR=P(-20), upperArmL=P(25), upperArmR=P(20), foreArmL=P(10)),
                ref='impact: tusk hooks up; hold 2 frames'),
            key(0.55, 'step', root=dict(z=0.12, pitch=8), pose=dict(neck=P(20), head=P(-25), jaw=P(15), quills=P(35), thighL=P(-25), thighR=P(-20), upperArmL=P(25), upperArmR=P(20), foreArmL=P(10))),
            key(0.75, 'out', root=dict(z=0.0, pitch=0), pose=dict(neck=P(5), head=P(-5), quills=P(15), upperArmL=P(-10), foreArmL=P(30))),
            key(1.1, 'inOut', ref='ready'),
        ], events=[(0.2, 'sfx', 'grunt'), (0.385, 'hit'), (0.385, 'sfx', 'gore-thump')],
            hitAt=0.385, timingNote='interval 1.1 s, windup 35% (BIBLE 6).'),
        death=clip(1.2, False, [
            key(0.0, 'out', root=dict(z=-0.04, pitch=-6), pose=dict(neck=P(-20), head=P(-10), jaw=P(25), quills=P(30)), ref='hit, squeal'),
            key(0.3, 'inOut', root=dict(z=-0.06, roll=15, y=-0.03), pose=dict(neck=P(-5), jaw=P(10), quills=P(15), upperArmL=P(0, 0, 20), thighL=P(0, 0, 20), foreArmR=P(30))),
            key(0.6, 'in', root=dict(roll=85, y=-0.22, z=-0.06), pose=dict(neck=P(10, 0, -10), head=P(5), jaw=P(5), quills=P(5),
                                                                          upperArmL=P(15), upperArmR=P(-10), thighL=P(-15), thighR=P(10), foreArmL=P(10), shinL=P(10)), ref='rolls onto its side'),
            key(0.75, 'out', root=dict(roll=78, y=-0.2, z=-0.06), pose=dict(quills=P(0)), ref='bounce'),
            key(0.9, 'inOut', root=dict(roll=88, y=-0.23, z=-0.06), pose=dict(neck=P(12, 0, -12), head=P(8), quills=P(-15), upperArmL=P(15), upperArmR=P(-10), thighL=P(-15), thighR=P(10))),
            key(1.0, 'out', root=dict(roll=88, y=-0.23, z=-0.06), pose=dict(neck=P(12, 0, -12), head=P(8), quills=P(-15), upperArmL=P(25), upperArmR=P(-10), thighL=P(-5), thighR=P(10)), ref='leg kick'),
            key(1.2, 'inOut', root=dict(roll=88, y=-0.23, z=-0.06), pose=dict(neck=P(12, 0, -12), head=P(8), quills=P(-15), upperArmL=P(15), upperArmR=P(-10), thighL=P(-15), thighR=P(10))),
        ], events=[(0.05, 'sfx', 'squeal'), (0.6, 'thud'), (1.2, 'dissolve', 'quill shards and dust')]),
    ))

# ---------------------------------------------------------------- Cindermaw (boss)
units['cindermaw'] = dict(
    role='boss, Cinder Hollow', sheet='refs/units/cindermaw-sheet.webp',
    sheetNote='Sheet not locked (shard drawn in two pieces). Use view 1 and refs/units/cindermaw-ingame.webp for the mane; build one curved shard (BIBLE 6.2).',
    restFrom='sheet view 2 (three-quarter side): tortoise-lion, domed black-glass shell, thick legs, head forward and low',
    proportions=dict(height=1.0, length=1.6, legs=0.32, shell=0.45, shard=0.42,
                     note='sheet view 2 in pixels: height 205 without shard (+120 shard), length 330, legs 65'),
    poseHz=8, moveSpeed=3.5,
    rig=rig('chest', 'damage origin for Maul, between the front feet (no own motion)',
            quad=True,
            extras=[('jaw', 'head', 'lower jaw; pitch + opens'),
                    ('mane', 'neck', 'flame mane; pixel flames are procedural, pitch + flares the mane outward'),
                    ('shard', 'spine', 'Crown shard fused to the shell; rigid, glow by events'),
                    ('tail1', 'spine', 'tail base'), ('tail2', 'tail1', 'tail tip with flame; spring adds sway')],
            notes='Quadruped mapping: upperArm/foreArm/hand = front legs, thigh/shin/foot = hind legs. spine = shell rear, chest = shell front and shoulders. Heavy: keep root y changes small and slow.'),
    clips=dict(
        idle=clip(3.0, True, [
            key(0.0, root=dict(y=0.0), pose=dict(chest=P(0), jaw=P(0), tail1=P(0, 8), mane=P(0))),
            key(1.5, root=dict(y=0.015), pose=dict(chest=P(-2), neck=P(-3), head=P(-2), jaw=P(6), tail1=P(0, -8), tail2=P(0, -6), mane=P(8)), ref='inhale peak, jaw parts on exhale start'),
            key(2.2, root=dict(y=0.007), pose=dict(chest=P(-1), neck=P(-1), jaw=P(3), tail1=P(0, -2), mane=P(4))),
        ], events=[(0.0, 'seamPulse', 'lava seams brighten over 0.6 s'), (1.5, 'seamPulse'), (1.6, 'breathShimmer', 'heat shimmer at the mouth')]),
        run=clip(1.2, True, [
            key(0.0, 'linear', root=dict(y=-0.02, roll=-4), pose=dict(lateral_walk(0.0, 0.3), neck=P(4), head=P(-3), tail1=P(0, 6)), ref='hind L contact'),
            key(0.3, 'linear', root=dict(y=-0.03, roll=-1), pose=dict(lateral_walk(0.3, 0.3), neck=P(7), head=P(-5), tail1=P(0, 2)), ref='fore L contact (stomp)'),
            key(0.6, 'linear', root=dict(y=-0.02, roll=4), pose=dict(lateral_walk(0.6, 0.3), neck=P(4), head=P(-3), tail1=P(0, -6)), ref='hind R contact'),
            key(0.9, 'linear', root=dict(y=-0.03, roll=1), pose=dict(lateral_walk(0.9, 0.3), neck=P(7), head=P(-5), tail1=P(0, -2)), ref='fore R contact (stomp)'),
        ], events=[(0.0, 'footHL'), (0.3, 'footFL'), (0.3, 'shake', 'tiny'), (0.6, 'footHR'), (0.9, 'footFR'), (0.9, 'shake', 'tiny')],
            stride=4.2, strideNote='heavy lateral-sequence walk; tiles per cycle at moveSpeed',
            note='The clip is called run to match the motion job; the gait is a heavy walk.'),
        attack=clip(2.0, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.45, 'inOut', root=dict(pitch=-25, y=0.1, z=-0.03), pose=dict(chest=P(-10), neck=P(-10), head=P(-10), jaw=P(20), mane=P(15),
                                                                               upperArmL=P(70), upperArmR=P(70), foreArmL=P(60), foreArmR=P(60), handL=P(-20), handR=P(-20),
                                                                               thighL=P(20), thighR=P(20), shinL=P(25), shinR=P(25), tail1=P(15)), ref='rear up, roar'),
            key(0.6, 'in', root=dict(pitch=-15, y=0.08), pose=dict(chest=P(-6), neck=P(0), head=P(-5), jaw=P(15), mane=P(15),
                                                                   upperArmL=P(45), upperArmR=P(45), foreArmL=P(30), foreArmR=P(30), thighL=P(15), thighR=P(15), shinL=P(18), shinR=P(18), tail1=P(10))),
            key(0.7, 'out', root=dict(pitch=8, y=-0.04, z=0.04), pose=dict(chest=P(4), neck=P(15), head=P(5), jaw=P(5), mane=P(20),
                                                                           upperArmL=P(-10), upperArmR=P(-10), foreArmL=P(0), foreArmR=P(0), handL=P(10), handR=P(10), tail1=P(-5)),
                ref='slam: impact, hold 2 frames'),
            key(0.85, 'step', root=dict(pitch=8, y=-0.04, z=0.04), pose=dict(chest=P(4), neck=P(15), head=P(5), jaw=P(5), mane=P(20),
                                                                             upperArmL=P(-10), upperArmR=P(-10), handL=P(10), handR=P(10), tail1=P(-5))),
            key(1.1, 'out', root=dict(pitch=-3, y=0.0, z=0.02), pose=dict(neck=P(-2), mane=P(8))),
            key(1.4, 'inOut', root=dict(pitch=0, z=0.0)),
            key(2.0, 'inOut', ref='ready'),
        ], events=[(0.2, 'sfx', 'roar-low'), (0.7, 'hit', 'Maul: cone 120 deg, length 2.5'), (0.7, 'slamFx', 'embers and sparks burst at both front feet'),
                   (0.7, 'shake', 'medium'), (0.7, 'sfx', 'stone-slam')],
            hitAt=0.7, timingNote='Maul interval 2.0 s, windup 35% (BIBLE 6.2). Enrage +50% attack speed scales the clip.'),
        cast_quake=clip(1.8, False, [
            key(0.0, 'inOut', ref='ready; telegraph ring appears'),
            key(0.4, 'inOut', root=dict(y=-0.06), pose=dict(neck=P(20), head=P(5), mane=P(10), thighL=P(20), thighR=P(20), shinL=P(30), shinR=P(30),
                                                            upperArmL=P(10), upperArmR=P(10), foreArmL=P(25), foreArmR=P(25), tail1=P(-10))),
            key(0.85, 'inOut', root=dict(y=0.04, pitch=-6), pose=dict(neck=P(-35), head=P(-15), jaw=P(35), mane=P(30), chest=P(-4), tail1=P(20), tail2=P(15)), ref='roar, shard flares'),
            key(1.0, 'in', root=dict(y=-0.05, pitch=2), pose=dict(neck=P(10), head=P(0), jaw=P(10), mane=P(25), thighL=P(10), thighR=P(10), shinL=P(15), shinR=P(15),
                                                                  upperArmL=P(5), upperArmR=P(5), foreArmL=P(10), foreArmR=P(10), tail1=P(-10)), ref='stomp: release'),
            key(1.3, 'out', root=dict(y=0.0, pitch=0), pose=dict(neck=P(2), mane=P(10))),
            key(1.8, 'inOut', ref='ready'),
        ], events=[(0.0, 'telegraph', 'ring radius 6, 1.0 s'), (0.4, 'shardFlare', 'shard emissive up, light radius x2'), (0.85, 'sfx', 'roar'),
                   (1.0, 'release', 'Shell Quake: ring radius 6, knockback 3'), (1.0, 'shake', 'large'), (1.0, 'emberRing')],
            releaseAt=1.0, timingNote='Shell Quake telegraph 1.0 s (BIBLE 6.2). The motion job "cast" (roar, shard flare, ember ring) maps here.'),
        cast_spit=clip(1.4, False, [
            key(0.0, 'inOut', ref='ready; three telegraph circles appear'),
            key(0.55, 'inOut', root=dict(z=-0.04, pitch=-4), pose=dict(neck=P(-25), head=P(-10), jaw=P(5), chest=P(-3), mane=P(12)), ref='head draws back'),
            key(0.8, 'out', root=dict(z=0.03, pitch=4), pose=dict(neck=P(15), head=P(10), jaw=P(40), chest=P(2), mane=P(20)), ref='spit: release'),
            key(1.0, 'step', root=dict(z=0.03, pitch=4), pose=dict(neck=P(15), head=P(10), jaw=P(35), chest=P(2), mane=P(18))),
            key(1.4, 'inOut', ref='ready'),
        ], events=[(0.0, 'telegraph', 'three circles radius 1.8, 0.8 s'), (0.55, 'mouthGlow'), (0.8, 'release', 'Magma Spit: three magma globs arc to the circles'), (0.8, 'sfx', 'spit')],
            releaseAt=0.8, timingNote='Magma Spit telegraph 0.8 s (BIBLE 6.2). Authored, no motion job.'),
        hit=clip(0.35, False, [
            key(0.0, 'out', ref='additive: zero'),
            key(0.125, 'out', root=dict(z=-0.01), pose=dict(chest=P(-6), neck=P(-6), head=P(-10), jaw=P(10), mane=P(10)), ref='authored; one pose period (8 Hz) after the start'),
            key(0.35, 'inOut', ref='additive: zero'),
        ], additive=True, note='Flinch layered on top of any clip; from the first part of the hit_death motion job.'),
        death=clip(2.4, False, [
            key(0.0, 'out', root=dict(z=-0.02), pose=dict(chest=P(-6), neck=P(-10), head=P(-12), jaw=P(15)), ref='flinch 1'),
            key(0.15, 'inOut', pose=dict(chest=P(-2), neck=P(-3), head=P(-3), jaw=P(5))),
            key(0.3, 'out', root=dict(z=-0.03), pose=dict(chest=P(-7), neck=P(-14), head=P(-12), jaw=P(25), mane=P(15)), ref='flinch 2'),
            key(0.6, 'inOut', root=dict(pitch=10, y=-0.08, z=-0.02), pose=dict(neck=P(10), head=P(5), jaw=P(10), upperArmL=P(10), upperArmR=P(10), foreArmL=P(50), foreArmR=P(50), handL=P(-20), handR=P(-20), mane=P(5)), ref='front legs buckle'),
            key(1.2, 'inOut', root=dict(pitch=3, y=-0.18, z=-0.02), pose=dict(neck=P(18), head=P(8), jaw=P(8), upperArmL=P(25), upperArmR=P(25), foreArmL=P(80), foreArmR=P(80), handL=P(-30), handR=P(-30),
                                                                              thighL=P(35), thighR=P(35), shinL=P(70), shinR=P(70), footL=P(-30), footR=P(-30), tail1=P(10), mane=P(0)), ref='hind legs sag'),
            key(1.6, 'in', root=dict(pitch=2, y=-0.28, z=-0.02), pose=dict(neck=P(30), head=P(10), jaw=P(12), upperArmL=P(40, 0, 15), upperArmR=P(40, 0, 15), foreArmL=P(100), foreArmR=P(100), handL=P(-40), handR=P(-40),
                                                                           thighL=P(50, 0, 15), thighR=P(50, 0, 15), shinL=P(100), shinR=P(100), footL=P(-40), footR=P(-40), tail1=P(25), tail2=P(10), mane=P(-10)), ref='collapse'),
            key(1.75, 'out', root=dict(pitch=2, y=-0.26, z=-0.02), pose=dict(neck=P(26), head=P(6), jaw=P(10), upperArmL=P(38, 0, 14), upperArmR=P(38, 0, 14), foreArmL=P(95), foreArmR=P(95),
                                                                             thighL=P(48, 0, 14), thighR=P(48, 0, 14), shinL=P(95), shinR=P(95), tail1=P(20), mane=P(-10)), ref='bounce'),
            key(2.4, 'inOut', root=dict(pitch=2, y=-0.29, z=-0.02, roll=3), pose=dict(neck=P(32, 8), head=P(12, 5), jaw=P(14), upperArmL=P(40, 0, 15), upperArmR=P(40, 0, 15), foreArmL=P(100), foreArmR=P(100), handL=P(-40), handR=P(-40),
                                                                                     thighL=P(50, 0, 15), thighR=P(50, 0, 15), shinL=P(100), shinR=P(100), footL=P(-40), footR=P(-40), tail1=P(28), tail2=P(12), mane=P(-20)), ref='still'),
        ], events=[(0.0, 'sfx', 'roar-hurt'), (0.8, 'seamOut', 'rear seams go dark'), (1.1, 'seamOut', 'middle seams'), (1.4, 'seamOut', 'front seams and mane'),
                   (1.6, 'thud'), (1.6, 'shake', 'large'), (2.0, 'shardDim', 'shard light fades over 1 s'), (2.4, 'sink', 'body sinks 0.3 over 3 s, then removed')]),
    ))

doc = dict(
    version=1, fps=FPS,
    status='provisional: authored from the locked unit sheets (rest pose and proportions) and BIBLE timing. No motion clip exists yet (fal balance exhausted), so every "frame" is null and every clip has measured=false.',
    conventions=dict(
        angles='degrees [pitch, yaw, roll], local to the parent joint, applied in order yaw (Y), pitch (X), roll (Z). Rest pose = the sheet pose, all zeros.',
        axes='unit faces +Z, +Y up, +X is the unit\'s own left.',
        pitch='+ tips the part forward (toward +Z). Hips and shoulders: + swings the limb forward. Knees (shin), elbows (foreArm) and quadruped leg middles: + bends (flexion). Feet: + points the toes down. Hands: + bends the hand forward. Quadruped front feet (hand) work like feet. Jaw: + opens. Root: + leans the whole body forward (the legs, children of root, swing back with it; foot IK runs after the clip).',
        signs='Each rig joint has signs [sp, sy, sr]. Build the local rotation as q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll), where Rx(+a) moves +Y toward +Z, Ry(+a) moves +Z toward +X, Rz(+a) moves +X toward +Y. The signs turn the readable meanings below into one rigid math rule.',
        yaw='center joints and root: + turns to the unit\'s left. Limb joints: + twists the tip outward.',
        roll='center joints and root: + tilts the top toward the unit\'s left. Limb joints: + moves the limb outward (away from the body).',
        mirror='L and R joints are mirrored: the same numbers on L and R give a mirror-symmetric pose.',
        root='root.y, root.z: offsets as a fraction of the unit\'s rest height (+y up, +z forward). root.pitch, root.yaw, root.roll in degrees. Missing fields = 0 (or the clip baseRoot).',
        missingJoint='A joint not listed in a key takes the clip "base" value, else rest [0,0,0].',
        interpolate='Interpolate each angle as a number between keys (then build the quaternion). Angles are not wrapped: 0 -> 360 -> 420 is one and a sixth turns.',
        ease='Ease of the segment that ends at this key: linear, in (slow start), out (fast start, slow arrival), inOut (smoothstep), step (hold the previous key until this time, then jump).',
        loop='Loop clips repeat the first key at t = length.',
        time='seconds; attack clips are timed at base interval and scale with attack speed; walk clips scale with ground speed using stride.',
        events='t in seconds. hit = melee damage lands, release = projectile or spell leaves, foot* = footstep, sfx data = sound id; others are visual cues named in data.',
        frame='12 fps frame number in the measured clip (refs/motion/units/<unit>/<action>); null until measured. ref says what the key was derived from.',
        poseHz='Pose step rate (research/rendering.md 1.2): sample the clip at this rate and hold; a key with "impact" in ref may break the hold.'),
    units=units)

# R5 P5E: attack shape (anticipation, smear, recovery) and creep hurt clips (shape.py)
import sys as _sys
_sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shape import finish as _finish
print('shape.py: %d attack clips shaped, %d hurt clips added' % _finish(doc))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    json.dump(doc, f, indent=1)
print(OUT, os.path.getsize(OUT), 'bytes')
for u, d in units.items():
    print(u, list(d['clips']))

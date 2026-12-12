# Writes design/anim/units-2.json: pose tables for the units that units.json does not cover
# (Kilnguard, Sporecaster, Geode Beetle, Lampmoth, Cairnback, Pebbling, Mirefin). Package G2b.
# Run: python3 -I games/hollow-crown/tools/anim/units2_poses.py
# Check: python3 -I games/hollow-crown/tools/anim/check_anim.py games/hollow-crown/design/anim/units-2.json
# Format: design/anim/README.md (units.json format, plus joint offset and tip like heroes-2).
# Rest pose = the sheet pose (all zeros). Sizes in model units: rest height = proportions.height = 1.0
# (the recipe's displayHeight scales the model in the game). Values are provisional: authored from the
# sheets and the BIBLE timing; no motion clip exists (fal balance exhausted), so frame is null and
# measured is false. The recipes in public/hollow-crown/game/content/models/units/ place their parts on
# these joint positions.
import json, os

HC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = f'{HC}/design/anim/units-2.json'
FPS = 12
SIDED = ('upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'wing', 'wing2', 'antenna', 'mid')


def signs(name, quad=False):
    """[sp, sy, sr] as in units_poses.py: center joints [1, 1, -1]; limbs whose + swings the tip forward
    [-1, s, s]; shin, foot (and quadruped front knee and foot) [1, s, s]. Wings, antennae and middle legs:
    roll + raises the tip (wing up, leg out), pitch + swings it forward. s = +1 left, -1 right."""
    side = name[-1] if name[-1] in 'LR' and name[:-1] in SIDED else None
    if side is None:
        return [1, 1, -1]
    s = 1 if side == 'L' else -1
    part = name[:-1]
    if part in ('wing', 'wing2', 'antenna', 'mid'):
        return [-1, s, s]
    back = part in ('shin', 'foot') or (quad and part in ('foreArm', 'hand'))
    return [1 if back else -1, s, s]


def rig(bones, notes, quad=False):
    """bones: name -> (parent, offset [x,y,z] in the parent frame, tip [x,y,z] in the joint frame, note).
    L joints get an R copy with x negated."""
    out = {}
    for n, (p, off, tip, note) in bones.items():
        out[n] = (p, off, tip, note)
        if n[-1] == 'L' and n[:-1] in SIDED:
            pr = p[:-1] + 'R' if p and p[-1] == 'L' and p[:-1] in SIDED else p
            out[n[:-1] + 'R'] = (pr, [-off[0], off[1], off[2]], [-tip[0], tip[1], tip[2]], note)
    joints = []
    for n, (p, off, tip, note) in out.items():
        d = dict(name=n, parent=p, offset=[round(v, 3) for v in off], tip=[round(v, 3) for v in tip], signs=signs(n, quad))
        if note:
            d['note'] = note
        joints.append(d)
    return dict(joints=joints, notes=notes)


def humanoid(root_y, thigh, shin, foot, spine, chest, neck, head, shoulder, upper, fore, hand, notes_by=None):
    """Two-legged rig: offsets of the main chain; arms and legs given for the left side."""
    n = notes_by or {}
    return {
        'root': (None, [0, root_y, 0], [0, 0, 0], n.get('root', 'pelvis')),
        'spine': ('root', [0, 0, 0], spine, n.get('spine')),
        'chest': ('spine', spine, chest, n.get('chest')),
        'neck': ('chest', chest, neck, n.get('neck')),
        'head': ('neck', neck, head, n.get('head')),
        'upperArmL': ('chest', shoulder, upper, n.get('upperArm')),
        'foreArmL': ('upperArmL', upper, fore, n.get('foreArm')),
        'handL': ('foreArmL', fore, hand, n.get('hand')),
        'thighL': ('root', [thigh[0], 0, 0], thigh[1], n.get('thigh')),
        'shinL': ('thighL', thigh[1], shin, n.get('shin')),
        'footL': ('shinL', shin, foot, n.get('foot')),
    }


def key(t, ease='inOut', root=None, pose=None, ref='authored'):
    k = dict(t=round(t, 4), frame=None, plannedFrame=round(t * FPS), ref=ref, ease=ease)
    if root:
        k['root'] = root
    if pose:
        k['pose'] = {j: [float(a) for a in v] for j, v in pose.items()}
    return k


def clip(length, loop, keys, events=(), base=None, base_root=None, **extra):
    if loop:
        first = dict(keys[0]); first['t'] = length; first['plannedFrame'] = round(length * FPS); first['ref'] = 'loop: same as t=0'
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


def both(name, v):
    return {name + 'L': v, name + 'R': v}


def M(*ds, **kw):
    out = {}
    for d in ds:
        out.update(d)
    out.update(kw)
    return out


def biped_walk(length, stride, hip=26, knee=50, arm=18, events=('footL', 'footR'), extra=None, stomp=0.0):
    """Two-beat walk like units.json barkling/sparkslinger: contact, passing, contact, passing."""
    q = length / 4
    ex = extra or (lambda i: {})
    return clip(length, True, [
        key(0, 'linear', root=dict(y=-0.03 - stomp, roll=-5, yaw=5),
            pose=M(dict(thighL=P(hip), shinL=P(5), footL=P(-10), thighR=P(-hip * 0.75), shinR=P(15), footR=P(15),
                        upperArmR=P(arm), upperArmL=P(-arm), chest=P(0, -4)), ex(0))),
        key(q, 'linear', root=dict(y=0.03, roll=-2),
            pose=M(dict(thighL=P(0), thighR=P(5), shinR=P(knee), footR=P(-10), upperArmR=P(0), upperArmL=P(0)), ex(1))),
        key(2 * q, 'linear', root=dict(y=-0.03 - stomp, roll=5, yaw=-5),
            pose=M(dict(thighR=P(hip), shinR=P(5), footR=P(-10), thighL=P(-hip * 0.75), shinL=P(15), footL=P(15),
                        upperArmR=P(-arm), upperArmL=P(arm), chest=P(0, 4)), ex(2))),
        key(3 * q, 'linear', root=dict(y=0.03, roll=2),
            pose=M(dict(thighR=P(0), thighL=P(5), shinL=P(knee), footL=P(-10), upperArmR=P(0), upperArmL=P(0)), ex(3))),
    ], events=[(0.0, events[0]), (2 * q, events[1])], base_root=dict(pitch=4), stride=stride,
        strideNote='tiles per cycle at moveSpeed; playback rate = groundSpeed / (stride / length)')


def biped_death(length, extra_events=(), cue='dissolve', arms=1.0):
    """arms scales the arm swings: the Sporecaster keeps its hands near the spore puff (on the chest),
    which opened 1.36 px from the hands at full swing (R1 CR-motion 9)."""
    L = length
    A = lambda p, y, r: P(p * arms, y * arms, r * arms)
    return clip(L, False, [
        key(0.0, 'out', root=dict(pitch=-12, z=-0.04), pose=dict(head=P(-15), chest=P(-5)), ref='hit recoil'),
        key(0.25 * L, 'inOut', root=dict(pitch=-18, z=-0.1, roll=6), pose=dict(thighL=P(-15), thighR=P(20), shinR=P(25), upperArmL=A(10, 0, 25), upperArmR=A(10, 0, 25))),
        key(0.5 * L, 'inOut', root=dict(pitch=-30, z=-0.14, roll=10, y=-0.03), pose=dict(thighL=P(-25), thighR=P(30), shinR=P(40), upperArmL=A(10, 0, 40), upperArmR=A(-10, 0, 30))),
        key(0.75 * L, 'in', root=dict(pitch=-82, z=-0.25, roll=10, y=-0.22), pose=dict(thighL=P(40), thighR=P(55), shinL=P(10), shinR=P(20), upperArmL=A(-20, 0, 60), upperArmR=A(-20, 0, 60), head=P(10))),
        key(L, 'out', root=dict(pitch=-86, z=-0.27, roll=10, y=-0.24), pose=dict(thighL=P(35), thighR=P(50), upperArmL=A(-25, 0, 65), upperArmR=A(-25, 0, 65), head=P(8)), ref='rest on the ground'),
    ], events=[(0.0, 'sfx', 'crack-small'), (0.75 * L, 'thud'), (L, cue, 'shards')] + list(extra_events))


units = {}

# ---------------------------------------------------------------- Kilnguard (Emberhold melee creep)
units['kilnguard'] = dict(
    role='Emberhold melee creep', sheet='refs/units/kilnguard-sheet.webp',
    sheetNote='not locked (the shield emblem reads as a face); body, lantern helmet and fists are right. Emblem: a plain broken ring.',
    restFrom='sheet view 1 (front): box lantern helmet, round clay body, fists out to the sides, shield on the left arm',
    proportions=dict(height=1.0, legs=0.16, torso=0.36, helmet=0.48, armReach=0.3,
                     note='sheet view 1 in pixels: total 250, helmet 120 (160 wide), body 92 (120 wide), legs 38'),
    poseHz=10, moveSpeed=4.5,
    rig=rig(M(humanoid(0.16, (0.1, [0, -0.07, 0]), [0, -0.06, 0], [0, -0.03, 0.07], [0, 0.17, 0], [0, 0.2, 0], [0, 0.02, 0], [0, 0.44, 0],
                       [0.27, 0.12, 0], [0.02, -0.11, 0.02], [0, -0.04, 0.1], [0, 0, 0.06],
                       dict(head='lantern helmet: the whole box head with its lit windows', chest='round clay body', upperArm='short thick arm', hand='round fist')),
              {'weapon': ('foreArmL', [0.06, -0.02, 0.06], [0, 0, 0.08], 'round shield strapped to the left forearm; the bash lands at its face')}),
            'Short clay soldier. The helmet is the head (fixed on a stiff neck). The right fist is the second hit point.'),
    clips=dict(
        idle=clip(2.0, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.5, root=dict(y=-0.008, roll=1), pose=dict(chest=P(1), head=P(-1))),
            key(1.0, root=dict(y=-0.015), pose=dict(chest=P(2), head=P(-2), upperArmR=P(4), upperArmL=P(3))),
            key(1.5, root=dict(y=-0.008, roll=-1), pose=dict(chest=P(1), head=P(-1))),
        ], events=[(1.0, 'glowUp', 'helmet windows flicker')]),
        # short legs (0.16 of the height): a 0.4 s cycle of 1.8 tiles with a smaller hip swing and a lower
        # crouch keeps each stance inside what the leg can sweep at 4.5 tiles/s (R1 CR-motion 6: the
        # 0.5 s / 2.25 tile cycle cut the stance short and the foot slid 1.7 px at release)
        walk=biped_walk(0.4, 1.8, hip=18, knee=45, arm=14, stomp=0.04,
                        extra=lambda i: dict(head=P(0, (-3, 0, 3, 0)[i]))),
        attack=clip(1.0, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.2, 'inOut', root=dict(pitch=-8, z=-0.04),
                pose=dict(chest=P(-4, 20), upperArmL=P(10, 15, 15), foreArmL=P(50), thighL=P(15), shinL=P(20), thighR=P(-10))),
            key(0.35, 'out', root=dict(pitch=12, z=0.08),
                pose=dict(chest=P(6, -18), upperArmL=P(70, 0, 5), foreArmL=P(10), handL=P(0, -10), thighL=P(30), shinL=P(10), thighR=P(-25), shinR=P(15)),
                ref='impact: shield bash; hold 2 frames'),
            key(0.45, 'step', root=dict(pitch=12, z=0.08),
                pose=dict(chest=P(6, -18), upperArmL=P(70, 0, 5), foreArmL=P(10), handL=P(0, -10), thighL=P(30), shinL=P(10), thighR=P(-25), shinR=P(15))),
            key(0.6, 'out', root=dict(pitch=-3, z=0.03), pose=dict(chest=P(-2, 5), upperArmL=P(25, 10, 10), foreArmL=P(30))),
            key(1.0, 'inOut', ref='ready'),
        ], events=[(0.2, 'sfx', 'whoosh'), (0.35, 'hit'), (0.35, 'sfx', 'shield-bash')],
            hitAt=0.35, timingNote='melee interval 1.0 s, windup 35% (BIBLE 5).'),
        death=biped_death(1.2, [(0.3, 'emberOut', 'helmet windows go dark')]),
    ))

# ---------------------------------------------------------------- Sporecaster (Veilwood ranged creep)
CAST = dict(upperArmL=P(10), upperArmR=P(10), foreArmL=P(10), foreArmR=P(10))
units['sporecaster'] = dict(
    role='Veilwood ranged creep', sheet='refs/units/sporecaster-sheet.webp',
    sheetNote='not locked: use lilac #c8b0ff spots, #b07aff spores, a shadowed face, no halos (LOCKED.md units).',
    restFrom='sheet view 1 (front): wide mushroom cap, small cloaked body, both hands hold a spore puff in front',
    proportions=dict(height=1.0, legs=0.2, torso=0.22, cap=0.55, capWidth=0.78, armReach=0.2,
                     note='sheet view 1 in pixels: total 268, cap 148 (210 wide), face under the rim 40, cloak 100, feet 20; the hips sit under the cloak, so the legs are longer than they show'),
    poseHz=10, moveSpeed=4.5,
    rig=rig(M(humanoid(0.2, (0.05, [0, -0.09, 0]), [0, -0.085, 0], [0, -0.015, 0.05], [0, 0.1, 0], [0, 0.12, 0], [0, 0.02, 0], [0, 0.14, 0],
                       [0.1, 0.08, 0.01], [0.02, -0.07, 0.03], [-0.02, -0.02, 0.07], [0, 0, 0.04],
                       dict(head='shadowed face under the cap rim', chest='cloaked body', hand='thin grey hands')),
              {'cap': ('head', [0, 0.06, 0], [0, 0.42, 0], 'mushroom-cap hood; spring wobble'),
               'cloak': ('chest', [0, 0.08, -0.06], [0, -0.26, -0.02], 'cloak back, hangs; verlet layer'),
               'weapon': ('handL', [-0.1, -0.01, 0.04], [0, 0, 0.06], 'spore puff held in both hands; rides the left hand so the hands keep it until the release (R1 CR-motion 9)')}),
            'Small figure under a big cap. Both hands hold the spore puff in front of the chest.'),
    clips=dict(
        idle=clip(2.0, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.5, root=dict(y=-0.006), pose=dict(cap=P(2, 0, 1), head=P(2))),
            key(1.0, root=dict(y=-0.012), pose=dict(cap=P(3), head=P(3), chest=P(2))),
            key(1.5, root=dict(y=-0.006), pose=dict(cap=P(2, 0, -1), head=P(2))),
        ], events=[(1.0, 'glowUp', 'spore puff pulses')]),
        walk=biped_walk(0.6, 2.7, hip=22, knee=45, arm=6, extra=lambda i: dict(cap=P((2, -2, 2, -2)[i], 0, (-3, 0, 3, 0)[i]))),
        attack=clip(1.2, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.2, 'inOut', root=dict(z=-0.03, pitch=-6), pose=dict(chest=P(-6, 10), upperArmL=P(-10), upperArmR=P(-10), foreArmL=P(40), foreArmR=P(40), cap=P(-5))),
            key(0.32, 'inOut', root=dict(z=-0.04, pitch=-8), pose=dict(chest=P(-8, 12), upperArmL=P(-15), upperArmR=P(-15), foreArmL=P(50), foreArmR=P(50), cap=P(-7), thighR=P(-10)),
                ref='windup end: puff drawn to the chest'),
            key(0.42, 'out', root=dict(z=0.04, pitch=8), pose=dict(chest=P(8, -10), upperArmL=P(55), upperArmR=P(55), foreArmL=P(0), foreArmR=P(0), cap=P(6), thighL=P(15), thighR=P(-15)),
                ref='release: flick, the spore puff leaves'),
            key(0.6, 'step', root=dict(z=0.04, pitch=8), pose=dict(chest=P(8, -10), upperArmL=P(55), upperArmR=P(55), foreArmL=P(0), foreArmR=P(0), cap=P(6), thighL=P(15), thighR=P(-15))),
            key(0.8, 'out', root=dict(z=0.01, pitch=2), pose=dict(upperArmL=P(25), upperArmR=P(25), foreArmL=P(10), foreArmR=P(10), cap=P(2))),
            key(1.2, 'inOut', ref='ready'),
        ], events=[(0.2, 'sfx', 'spore-gather'), (0.42, 'release'), (0.42, 'sfx', 'spore-flick')],
            releaseAt=0.42, timingNote='ranged interval 1.2 s, windup 35% (BIBLE 5).'),
        death=biped_death(1.2, [(0.4, 'puff', 'spore cloud from the cap')], cue='dissolve', arms=0.15),
    ))

# ---------------------------------------------------------------- Geode Beetle (Veilwood siege creep)
units['geode-beetle'] = dict(
    role='Veilwood siege creep', sheet='refs/locked/units/geode-beetle-sheet.webp',
    restFrom='sheet view 2 (three-quarter): dark beetle, low shell, teal geode mound on the back, six legs',
    proportions=dict(height=1.0, length=1.2, legs=0.22, shell=0.45, geode=0.55,
                     note='sheet view 1 in pixels: total 215, geode 120 (204 wide), shell 60, legs 40; view 2 length 252'),
    poseHz=10, moveSpeed=4.0,
    rig=rig({
        'root': (None, [0, 0.2, -0.22], [0, 0, 0], 'hind hips (rear of the shell)'),
        'spine': ('root', [0, 0, 0], [0, 0.02, 0.4], 'shell rear to front'),
        'chest': ('spine', [0, 0.02, 0.4], [0, 0, 0.1], 'front of the shell and the front legs'),
        'neck': ('chest', [0, 0, 0.1], [0, 0, 0.02], None),
        'head': ('neck', [0, 0, 0.02], [0, -0.02, 0.14], 'flat head with two amber eyes'),
        'jaw': ('head', [0, -0.04, 0.1], [0, 0, 0.06], 'mandibles; pitch + opens'),
        'geode': ('spine', [0, 0.26, 0.18], [0, 0.45, 0], 'crystal geode on the back; recoil on the shot'),
        'weapon': ('geode', [0, 0.42, 0.02], [0, 0.08, 0.06], 'launch point: crystal chunks leave the geode top'),
        'upperArmL': ('chest', [0.22, -0.04, 0], [0.08, -0.07, 0.02], 'front leg hip'),
        'foreArmL': ('upperArmL', [0.08, -0.07, 0.02], [0.02, -0.09, 0.02], 'front leg knee'),
        'handL': ('foreArmL', [0.02, -0.09, 0.02], [0, -0.02, 0.05], 'front foot'),
        'thighL': ('root', [0.22, -0.02, 0], [0.08, -0.07, -0.02], 'hind leg hip'),
        'shinL': ('thighL', [0.08, -0.07, -0.02], [0.02, -0.09, -0.02], 'hind leg knee'),
        'footL': ('shinL', [0.02, -0.09, -0.02], [0, -0.02, 0.05], 'hind foot'),
        'midL': ('spine', [0.25, -0.03, 0.2], [0.12, -0.17, 0], 'middle leg, one bone (keyed with the front leg of the other side)'),
    }, 'Quadruped mapping: upperArm/foreArm/hand = front legs, thigh/shin/foot = hind legs; midL/midR are the middle pair. '
       'spine = shell, chest = shell front. Low and heavy: small root moves.', quad=True),
    clips=dict(
        idle=clip(2.4, True, [
            key(0.0, pose=dict(geode=P(0))),
            key(0.6, root=dict(y=-0.008), pose=dict(geode=P(1), jaw=P(10), head=P(-3))),
            key(1.2, root=dict(y=-0.012), pose=dict(geode=P(2), jaw=P(0), head=P(0, 6))),
            key(1.8, root=dict(y=-0.006), pose=dict(geode=P(1), head=P(0, -4), midL=P(4), midR=P(-4))),
        ], events=[(1.2, 'glowUp', 'geode pulses')]),
        walk=clip(0.6, True, [
            key(0.0, 'linear', root=dict(y=-0.015, roll=-2),
                pose=dict(upperArmL=P(-20), thighR=P(-20), upperArmR=P(20), thighL=P(20), foreArmR=P(15), shinL=P(15), midL=P(20, 0, 0), midR=P(-20, 0, 0)), ref='LF+RH back, RF+LH reach'),
            key(0.15, 'linear', root=dict(y=0.015, roll=0),
                pose=dict(upperArmL=P(0), thighR=P(0), upperArmR=P(0), thighL=P(0), foreArmL=P(40), shinR=P(40), midL=P(0, 0, 10), midR=P(0, 0, 0))),
            key(0.3, 'linear', root=dict(y=-0.015, roll=2),
                pose=dict(upperArmR=P(-20), thighL=P(-20), upperArmL=P(20), thighR=P(20), foreArmL=P(15), shinR=P(15), midR=P(20, 0, 0), midL=P(-20, 0, 0)), ref='RF+LH back, LF+RH reach'),
            key(0.45, 'linear', root=dict(y=0.015, roll=0),
                pose=dict(upperArmR=P(0), thighL=P(0), upperArmL=P(0), thighR=P(0), foreArmR=P(40), shinL=P(40), midR=P(0, 0, 10), midL=P(0, 0, 0))),
        ], events=[(0.0, 'footPairA'), (0.3, 'footPairB')], stride=2.4,
            strideNote='trot: diagonal pairs (middle legs with the front leg of the other side); tiles per cycle at moveSpeed'),
        attack=clip(2.5, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.4, 'inOut', root=dict(z=-0.03, pitch=-4), pose=dict(geode=P(-10), head=P(-6), upperArmL=P(-10), upperArmR=P(-10), thighL=P(10), thighR=P(10))),
            key(0.7, 'inOut', root=dict(z=-0.04, pitch=-6, y=-0.02), pose=dict(geode=P(-14), head=P(-8), jaw=P(15), upperArmL=P(-14), upperArmR=P(-14), thighL=P(14), thighR=P(14)),
                ref='windup end: geode cocked back'),
            key(0.875, 'out', root=dict(z=0.03, pitch=6), pose=dict(geode=P(18), head=P(6), jaw=P(5), upperArmL=P(10), upperArmR=P(10), thighL=P(-8), thighR=P(-8)),
                ref='release: the crystal chunk leaves'),
            key(1.1, 'step', root=dict(z=0.03, pitch=6), pose=dict(geode=P(18), head=P(6), jaw=P(5), upperArmL=P(10), upperArmR=P(10), thighL=P(-8), thighR=P(-8))),
            key(1.5, 'out', root=dict(z=0.0, pitch=0), pose=dict(geode=P(-4), head=P(0))),
            key(2.5, 'inOut', ref='ready'),
        ], events=[(0.4, 'sfx', 'crystal-grind'), (0.875, 'release'), (0.875, 'sfx', 'geode-lob'), (0.875, 'shardFlare', 'geode top flashes')],
            releaseAt=0.875, timingNote='siege interval 2.5 s, windup 35% (BIBLE 5).'),
        death=clip(1.6, False, [
            key(0.0, 'out', root=dict(z=-0.03, pitch=-4), pose=dict(head=P(-15), jaw=P(25), geode=P(-6)), ref='hit, screech'),
            key(0.4, 'inOut', root=dict(y=-0.04, roll=10), pose=dict(upperArmL=P(0, 0, 25), thighL=P(0, 0, 25), midL=P(0, 0, 25), geode=P(-3, 0, 6))),
            key(0.8, 'in', root=dict(y=-0.16, roll=4), pose=dict(upperArmL=P(0, 0, 50), upperArmR=P(0, 0, 50), thighL=P(0, 0, 50), thighR=P(0, 0, 50), midL=P(0, 0, 45), midR=P(0, 0, 45), head=P(15)), ref='legs splay, belly down'),
            key(1.2, 'out', root=dict(y=-0.15, roll=4), pose=dict(upperArmL=P(0, 0, 48), upperArmR=P(0, 0, 48), thighL=P(0, 0, 48), thighR=P(0, 0, 48), midL=P(0, 0, 42), midR=P(0, 0, 42), head=P(18)), ref='settle'),
            key(1.6, 'inOut', root=dict(y=-0.16, roll=4), pose=dict(upperArmL=P(0, 0, 52), upperArmR=P(0, 0, 52), thighL=P(0, 0, 52), thighR=P(0, 0, 52), midL=P(0, 0, 46), midR=P(0, 0, 46), head=P(20))),
        ], events=[(0.0, 'sfx', 'chitin-crack'), (0.8, 'thud'), (1.0, 'breakApart', 'geode cracks into teal shards'), (1.6, 'dissolve', 'shards')]),
    ))

# ---------------------------------------------------------------- Lampmoth (medium camp, flier)
WINGS_UP = M(both('wing', P(0, 0, 35)), both('wing2', P(0, 0, 20)))
WINGS_DN = M(both('wing', P(0, 0, -25)), both('wing2', P(0, 0, -15)))
units['lampmoth'] = dict(
    role='medium camp monster (2 per camp), flier', sheet='refs/locked/units/lampmoth-sheet.webp',
    restFrom='sheet view 1 (front): hovering fuzzy moth, wings spread, banded glowing belly, legs tucked',
    proportions=dict(height=1.0, hover=0.1, wingSpan=1.14, belly=0.36,
                     note='sheet view 1 in pixels: antenna tip to shadow 238, wings 272 wide, belly 80 tall and 95 wide, hover gap 30'),
    poseHz=12, moveSpeed=4.5,
    rig=rig({
        'root': (None, [0, 0.6, 0], [0, 0, 0], 'thorax, hovering 0.6 above the ground'),
        'spine': ('root', [0, 0, 0], [0, -0.34, 0.02], 'abdomen: the banded glowing belly hangs below'),
        'chest': ('spine', [0, 0, 0], [0, 0.1, 0], 'thorax top; wings sit here'),
        'neck': ('chest', [0, 0.1, 0.02], [0, 0.02, 0], None),
        'head': ('neck', [0, 0.02, 0], [0, 0.14, 0.02], 'fuzzy head, two black eyes'),
        'antennaL': ('head', [0.05, 0.12, 0], [0.05, 0.16, 0], 'feathery antenna; spring'),
        'wingL': ('chest', [0.1, 0.04, -0.04], [0.45, 0.14, 0], 'fore wing; roll + flaps up'),
        'wing2L': ('chest', [0.08, -0.1, -0.04], [0.26, -0.1, 0], 'hind wing; roll + flaps up'),
        'upperArmL': ('chest', [0.08, -0.04, 0.1], [0.02, -0.08, 0.03], 'front leg, folded on the belly'),
        'foreArmL': ('upperArmL', [0.02, -0.08, 0.03], [0, -0.06, 0.02], None),
        'handL': ('foreArmL', [0, -0.06, 0.02], [0, -0.03, 0.02], None),
        'thighL': ('root', [0.06, -0.38, 0], [0, -0.05, 0], 'hind leg dangling under the belly'),
        'shinL': ('thighL', [0, -0.05, 0], [0, -0.05, 0], None),
        'footL': ('shinL', [0, -0.05, 0], [0, -0.02, 0.03], None),
        'weapon': ('head', [0, 0.04, 0.1], [0, 0, 0.06], 'dust shot origin at the face'),
    }, 'Flier, no foot planting: the legs dangle. The wings flap on keys at 12 Hz (pose step). The moth drifts toward strong lights (BIBLE 6).'),
    clips=dict(
        idle=clip(0.5, True, [
            key(0.0, 'inOut', root=dict(y=0.02), pose=WINGS_DN, ref='wings down, body lifts'),
            key(0.125, 'inOut', root=dict(y=0.03), pose=M(both('wing', P(0, 0, 5)), both('wing2', P(0, 0, 3)))),
            key(0.25, 'inOut', root=dict(y=0.0), pose=WINGS_UP, ref='wings up, body sinks'),
            key(0.375, 'inOut', root=dict(y=-0.005), pose=M(both('wing', P(0, 0, 5)), both('wing2', P(0, 0, 3)), both('antenna', P(-5)))),
        ], events=[(0.0, 'sfx', 'wing-flutter')]),
        walk=clip(0.5, True, [
            key(0.0, 'inOut', root=dict(y=0.02, pitch=12), pose=M(WINGS_DN, both('antenna', P(-10)), both('thigh', P(-20))), ref='flying forward, wings down'),
            key(0.125, 'inOut', root=dict(y=0.03, pitch=12), pose=M(both('wing', P(0, 0, 5)), both('wing2', P(0, 0, 3)), both('antenna', P(-12)), both('thigh', P(-22)))),
            key(0.25, 'inOut', root=dict(y=0.0, pitch=12), pose=M(WINGS_UP, both('antenna', P(-8)), both('thigh', P(-20)))),
            key(0.375, 'inOut', root=dict(y=0.0, pitch=12), pose=M(both('wing', P(0, 0, 5)), both('wing2', P(0, 0, 3)), both('antenna', P(-12)), both('thigh', P(-22)))),
        ], events=[(0.0, 'sfx', 'wing-flutter')], stride=2.25, strideNote='flight, no feet; rate = groundSpeed / (stride / length)'),
        attack=clip(1.4, False, [
            key(0.0, ref='ready = idle t0', pose=WINGS_DN),
            key(0.15, 'inOut', root=dict(y=0.04, pitch=-10), pose=M(WINGS_UP, both('antenna', P(10)))),
            key(0.3, 'inOut', root=dict(y=0.06, pitch=-14, z=-0.03), pose=M(both('wing', P(0, 0, 55)), both('wing2', P(0, 0, 30)), both('antenna', P(12)), head=P(-8)),
                ref='windup: rears back, wings high'),
            key(0.49, 'out', root=dict(y=0.0, pitch=14, z=0.04), pose=M(both('wing', P(0, 0, -40)), both('wing2', P(0, 0, -25)), both('antenna', P(-12)), head=P(10)),
                ref='release: wing beat throws the dust'),
            key(0.6, 'step', root=dict(y=0.0, pitch=14, z=0.04), pose=M(both('wing', P(0, 0, -40)), both('wing2', P(0, 0, -25)), both('antenna', P(-12)), head=P(10))),
            key(0.9, 'inOut', root=dict(y=0.02, pitch=4), pose=M(both('wing', P(0, 0, 10)), both('wing2', P(0, 0, 5)))),
            key(1.4, 'inOut', ref='ready', pose=WINGS_DN),
        ], events=[(0.3, 'sfx', 'wing-flutter'), (0.49, 'release'), (0.49, 'sfx', 'dust-shot'), (0.49, 'puff', 'amber dust from the wings')],
            releaseAt=0.49, timingNote='interval 1.4 s, windup 35% (BIBLE 6).'),
        death=clip(1.4, False, [
            key(0.0, 'out', root=dict(y=0.02, pitch=-10), pose=M(both('wing', P(0, 0, 50)), head=P(-10)), ref='hit, wings jerk up'),
            key(0.3, 'in', root=dict(y=-0.1, pitch=10, roll=20), pose=M(both('wing', P(0, 0, 20)), both('wing2', P(0, 0, 10)))),
            key(0.7, 'in', root=dict(y=-0.4, pitch=30, roll=50), pose=M(both('wing', P(0, 0, -20)), both('antenna', P(-20))), ref='falls'),
            key(0.9, 'out', root=dict(y=-0.42, pitch=40, roll=80), pose=M(both('wing', P(0, 0, -40)), both('wing2', P(0, 0, -20))), ref='lands on its side'),
            key(1.4, 'inOut', root=dict(y=-0.44, pitch=40, roll=85), pose=M(both('wing', P(0, 0, -45)), both('wing2', P(0, 0, -25)), both('antenna', P(-30)))),
        ], events=[(0.0, 'sfx', 'moth-shriek'), (0.9, 'thud'), (1.0, 'fireOut', 'belly glow fades'), (1.4, 'dissolve', 'dust')]),
    ))

# ---------------------------------------------------------------- Cairnback (large camp)
units['cairnback'] = dict(
    role='large camp monster (with 2 Pebblings)', sheet='refs/locked/units/cairnback-sheet.webp',
    restFrom='sheet view 1 (front): mossy stone troll, head low at the front, long arms, stacked cairn on the back',
    proportions=dict(height=1.0, legs=0.27, cairn=0.42, armReach=0.37,
                     note='sheet view 1 in pixels: total 293, cairn 123 (100 wide), shoulders at 170 from the ground, head 60, legs 80; 210 wide with the arms'),
    poseHz=10, moveSpeed=4.0,
    rig=rig(M(humanoid(0.28, (0.11, [0, -0.13, 0]), [0, -0.12, 0], [0, -0.03, 0.08], [0, 0.15, 0.02], [0, 0.14, 0.04], [0, 0.02, 0.08], [0, 0.12, 0.05],
                       [0.27, 0.11, 0.02], [0.04, -0.15, 0], [0, -0.14, 0.03], [0, -0.06, 0.02],
                       dict(head='heavy head low at the front, teal eyes', chest='broad stone chest', upperArm='long stone arm', hand='big fist')),
              {'cairn': ('chest', [0, 0.12, -0.08], [0, 0.42, 0], 'stacked cairn of stones on the back; sways on the slam'),
               'weapon': ('handR', [0, -0.06, 0.02], [0, -0.04, 0.02], 'right fist: the hit point')}),
            'Hunched stone troll. The Slam raises both arms (0.6 s telegraph) and hits the ground in front (BIBLE 6).'),
    clips=dict(
        idle=clip(2.4, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.6, root=dict(y=-0.01), pose=dict(chest=P(2), head=P(-3), cairn=P(-1))),
            key(1.2, root=dict(y=-0.015), pose=dict(chest=P(3), head=P(-2, 8), cairn=P(-2), upperArmL=P(3), upperArmR=P(3))),
            key(1.8, root=dict(y=-0.01), pose=dict(chest=P(2), head=P(-1, -6), cairn=P(-1))),
        ], events=[(1.2, 'sfx', 'stone-grumble')]),
        walk=biped_walk(0.8, 3.2, hip=24, knee=45, arm=16, stomp=0.01, extra=lambda i: dict(cairn=P(0, 0, (3, 0, -3, 0)[i]))),
        attack=clip(1.8, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.3, 'inOut', root=dict(z=-0.03, pitch=-6), pose=dict(chest=P(-8, 25), upperArmR=P(-30, 0, 20), foreArmR=P(40), thighR=P(-8), thighL=P(10))),
            key(0.5, 'inOut', root=dict(z=-0.04, pitch=-8), pose=dict(chest=P(-10, 30), upperArmR=P(-45, 0, 25), foreArmR=P(50), thighR=P(-10), thighL=P(12)), ref='windup end'),
            key(0.63, 'out', root=dict(z=0.06, pitch=12), pose=dict(chest=P(12, -25), upperArmR=P(80, 0, 5), foreArmR=P(10), thighL=P(25), shinL=P(10), thighR=P(-20), cairn=P(5)),
                ref='impact: right fist swings through'),
            key(0.8, 'step', root=dict(z=0.06, pitch=12), pose=dict(chest=P(12, -25), upperArmR=P(80, 0, 5), foreArmR=P(10), thighL=P(25), shinL=P(10), thighR=P(-20), cairn=P(5))),
            key(1.1, 'out', root=dict(z=0.02, pitch=3), pose=dict(chest=P(3, -5), upperArmR=P(20), foreArmR=P(20))),
            key(1.8, 'inOut', ref='ready'),
        ], events=[(0.3, 'sfx', 'grunt'), (0.63, 'hit'), (0.63, 'sfx', 'stone-thump')],
            hitAt=0.63, timingNote='interval 1.8 s, windup 35% (BIBLE 6).'),
        cast_slam=clip(1.2, False, [
            key(0.0, ref='ready'),
            key(0.3, 'inOut', root=dict(y=0.02, pitch=-10), pose=M(both('upperArm', P(150, 0, 15)), both('foreArm', P(20)), chest=P(-12), head=P(-10), cairn=P(-6)), ref='telegraph: arms raised'),
            key(0.5, 'inOut', root=dict(y=0.03, pitch=-14), pose=M(both('upperArm', P(165, 0, 10)), both('foreArm', P(25)), chest=P(-15), head=P(-12), cairn=P(-8)), ref='telegraph top'),
            key(0.6, 'in', root=dict(y=-0.06, pitch=22), pose=M(both('upperArm', P(70, 0, 5)), both('foreArm', P(5)), chest=P(18), head=P(10), cairn=P(10), thighL=P(20), thighR=P(20), shinL=P(30), shinR=P(30), footL=P(-20), footR=P(-20)),
                ref='impact: both fists hit the ground'),
            key(0.8, 'step', root=dict(y=-0.06, pitch=22), pose=M(both('upperArm', P(70, 0, 5)), both('foreArm', P(5)), chest=P(18), head=P(10), cairn=P(10), thighL=P(20), thighR=P(20), shinL=P(30), shinR=P(30), footL=P(-20), footR=P(-20))),
            key(1.2, 'inOut', ref='ready'),
        ], events=[(0.0, 'telegraph', 'slam ring radius 2'), (0.0, 'sfx', 'stone-groan'), (0.6, 'hit'), (0.6, 'shake', 'medium'), (0.6, 'sfx', 'ground-slam')],
            hitAt=0.6, note='Slam every 6 s: 0.6 s telegraph, radius 2 (BIBLE 6).'),
        death=biped_death(1.6, [(0.8, 'breakApart', 'the cairn topples')], cue='dissolve'),
    ))

# ---------------------------------------------------------------- Pebbling (with the Cairnback)
units['pebbling'] = dict(
    role='small stone minion of the Cairnback', sheet='refs/locked/units/cairnback-sheet.webp',
    restFrom='the small figure beside each sheet view: round stone body, two teal eyes, stub legs and arms',
    proportions=dict(height=1.0, legs=0.18, body=0.82, armReach=0.2,
                     note='sheet view 1 (left of the troll) in pixels: total 55, ball 45 wide, legs 10'),
    poseHz=10, moveSpeed=4.5,
    rig=rig(M(humanoid(0.18, (0.14, [0, -0.08, 0]), [0, -0.07, 0], [0, -0.02, 0.06], [0, 0.3, 0], [0, 0.2, 0], [0, 0.02, 0], [0, 0.26, 0],
                       [0.38, 0.0, 0.02], [0.04, -0.1, 0], [0, -0.08, 0.02], [0, -0.04, 0.02],
                       dict(spine='lower half of the stone ball', chest='middle of the ball', head='top of the ball with the eyes')),
              {'weapon': ('chest', [0, 0.0, 0.36], [0, 0, 0.06], 'head butt: the hit point at the front of the ball')}),
            'A round stone with stub limbs. The ball is spine, chest and head stacked; keep their bends small.'),
    clips=dict(
        idle=clip(1.6, True, [
            key(0.0, root=dict(y=0.0)),
            key(0.4, root=dict(y=-0.015), pose=dict(head=P(-3))),
            key(0.8, root=dict(y=0.0, roll=3), pose=dict(head=P(0, 6))),
            key(1.2, root=dict(y=-0.015, roll=-3), pose=dict(head=P(0, -6))),
        ]),
        walk=biped_walk(0.4, 1.8, hip=28, knee=50, arm=20, extra=lambda i: dict(head=P(0, 0, (4, 0, -4, 0)[i]))),
        attack=clip(1.0, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.2, 'inOut', root=dict(z=-0.05, pitch=-12), pose=dict(thighL=P(20), thighR=P(20), shinL=P(30), shinR=P(30), upperArmL=P(-20), upperArmR=P(-20))),
            key(0.35, 'out', root=dict(z=0.1, pitch=18, y=0.04), pose=dict(thighL=P(-20), thighR=P(-20), upperArmL=P(30), upperArmR=P(30)), ref='impact: head butt'),
            key(0.45, 'step', root=dict(z=0.1, pitch=18, y=0.04), pose=dict(thighL=P(-20), thighR=P(-20), upperArmL=P(30), upperArmR=P(30))),
            key(0.65, 'out', root=dict(z=0.03, pitch=4), pose=dict(thighL=P(5), thighR=P(5))),
            key(1.0, 'inOut', ref='ready'),
        ], events=[(0.35, 'hit'), (0.35, 'sfx', 'pebble-knock')],
            hitAt=0.35, timingNote='interval 1.0 s, windup 35% (G3 content).'),
        death=clip(1.0, False, [
            key(0.0, 'out', root=dict(z=-0.05, pitch=-15), ref='hit'),
            key(0.3, 'inOut', root=dict(z=-0.1, pitch=-40, y=-0.05, roll=20), pose=dict(thighL=P(30), thighR=P(30))),
            key(0.6, 'in', root=dict(z=-0.15, pitch=-80, y=-0.12, roll=30), pose=dict(thighL=P(50), thighR=P(50), upperArmL=P(0, 0, 40), upperArmR=P(0, 0, 40)), ref='rolls over'),
            key(1.0, 'out', root=dict(z=-0.16, pitch=-90, y=-0.14, roll=30), pose=dict(thighL=P(50), thighR=P(50), upperArmL=P(0, 0, 45), upperArmR=P(0, 0, 45))),
        ], events=[(0.0, 'sfx', 'pebble-crack'), (0.6, 'thud'), (1.0, 'dissolve', 'grit')]),
    ))

# ---------------------------------------------------------------- Mirefin (river guardian)
units['mirefin'] = dict(
    role='river guardian monster, Wellstone Ford', sheet='refs/locked/units/mirefin-sheet.webp',
    restFrom='sheet view 2 (three-quarter): silver eel rising from a coiled tail, head forward, lantern hanging from the mouth',
    proportions=dict(height=1.0, coil=0.3, head=0.24, width=0.56,
                     note='sheet view 1 in pixels: total 245, head 60, coil 75; view 2 230 wide with the lantern'),
    poseHz=10, moveSpeed=4.5,
    rig=rig({
        'root': (None, [0, 0.13, -0.05], [0, 0, 0], 'base of the coil on the river bed'),
        'spine': ('root', [0, 0, 0], [0, 0.24, 0.04], 'lower body rising from the coil'),
        'chest': ('spine', [0, 0.24, 0.04], [0, 0.24, -0.06], 'upper body, leans back a little'),
        'neck': ('chest', [0, 0.24, -0.06], [0, 0.1, 0.06], None),
        'head': ('neck', [0, 0.1, 0.06], [0, 0.02, 0.22], 'long eel head facing forward; dorsal crest on top'),
        'jaw': ('head', [0, -0.05, 0.08], [0, -0.01, 0.14], 'lower jaw; pitch + opens'),
        'weapon': ('jaw', [0, -0.01, 0.14], [0, -0.14, 0], 'lantern cord hanging from the mouth; the spit leaves here'),
        'upperArmL': ('chest', [0.1, 0.06, 0.06], [0.08, -0.04, -0.02], 'pectoral fin root'),
        'foreArmL': ('upperArmL', [0.08, -0.04, -0.02], [0.05, -0.03, -0.02], 'fin middle'),
        'handL': ('foreArmL', [0.05, -0.03, -0.02], [0.03, -0.02, -0.02], 'fin tip'),
        'thighL': ('root', [0.08, -0.02, 0.05], [0.12, -0.03, 0.06], 'coil, left loop'),
        'shinL': ('thighL', [0.12, -0.03, 0.06], [0.04, -0.02, 0.1], 'coil, left loop end'),
        'footL': ('shinL', [0.04, -0.02, 0.1], [-0.04, 0, 0.06], 'tail tip (left), on the river bed'),
    }, 'Eel. No foot planting: thigh/shin/foot are the two halves of the coiled tail on the river bed, '
       'upperArm/foreArm/hand the pectoral fins. Spits water at range 4 (BIBLE 6.1).'),
    clips=dict(
        idle=clip(2.0, True, [
            key(0.0, pose=dict(spine=P(0, 0, 0), chest=P(0), neck=P(0))),
            key(0.5, pose=dict(spine=P(0, 0, 4), chest=P(0, 0, -6), neck=P(0, 0, 4), head=P(0, 0, -2), upperArmL=P(10), upperArmR=P(-10))),
            key(1.0, pose=dict(spine=P(2), chest=P(-3), neck=P(3), jaw=P(8))),
            key(1.5, pose=dict(spine=P(0, 0, -4), chest=P(0, 0, 6), neck=P(0, 0, -4), head=P(0, 0, 2), upperArmL=P(-10), upperArmR=P(10))),
        ], events=[(1.0, 'glowUp', 'lantern sways')]),
        walk=clip(1.0, True, [
            key(0.0, 'inOut', root=dict(pitch=6), pose=dict(spine=P(0, 10), chest=P(0, -14), neck=P(0, 6), thighL=P(0, 10), thighR=P(0, 10)), ref='swim: body waves side to side'),
            key(0.25, 'inOut', root=dict(pitch=6), pose=dict(spine=P(0, 0), chest=P(0, 0), neck=P(0, 0), thighL=P(0, 0), thighR=P(0, 0))),
            key(0.5, 'inOut', root=dict(pitch=6), pose=dict(spine=P(0, -10), chest=P(0, 14), neck=P(0, -6), thighL=P(0, -10), thighR=P(0, -10))),
            key(0.75, 'inOut', root=dict(pitch=6), pose=dict(spine=P(0, 0), chest=P(0, 0), neck=P(0, 0), thighL=P(0, 0), thighR=P(0, 0))),
        ], events=[(0.0, 'sfx', 'water-swish')], stride=4.5, strideNote='swim, no feet; rate = groundSpeed / (stride / length)'),
        attack=clip(1.5, False, [
            key(0.0, ref='ready = idle t0'),
            key(0.25, 'inOut', pose=dict(spine=P(-6), chest=P(-10), neck=P(-10), head=P(-8), jaw=P(10))),
            key(0.4, 'inOut', pose=dict(spine=P(-8), chest=P(-14), neck=P(-12), head=P(-10), jaw=P(20)), ref='windup end: reared back, mouth open'),
            key(0.525, 'out', pose=dict(spine=P(6), chest=P(10), neck=P(12), head=P(8), jaw=P(35)), ref='release: water spit leaves the mouth'),
            key(0.7, 'step', pose=dict(spine=P(6), chest=P(10), neck=P(12), head=P(8), jaw=P(35))),
            key(1.0, 'out', pose=dict(spine=P(2), chest=P(3), neck=P(3), jaw=P(8))),
            key(1.5, 'inOut', ref='ready'),
        ], events=[(0.25, 'sfx', 'gurgle'), (0.525, 'release'), (0.525, 'sfx', 'water-spit')],
            releaseAt=0.525, timingNote='interval 1.5 s (G3 content), windup 35%.'),
        death=clip(1.6, False, [
            key(0.0, 'out', pose=dict(chest=P(-15), neck=P(-15), jaw=P(30)), ref='hit, rears'),
            key(0.4, 'inOut', root=dict(roll=10), pose=dict(spine=P(-10, 0, 10), chest=P(-20), neck=P(-10), jaw=P(20))),
            key(0.9, 'in', root=dict(roll=20, y=-0.05), pose=dict(spine=P(40, 0, 20), chest=P(40), neck=P(20), jaw=P(10)), ref='collapses forward'),
            key(1.2, 'out', root=dict(roll=22, y=-0.06), pose=dict(spine=P(55, 0, 20), chest=P(45), neck=P(25), jaw=P(5))),
            key(1.6, 'inOut', root=dict(roll=22, y=-0.06), pose=dict(spine=P(58, 0, 20), chest=P(48), neck=P(25), jaw=P(5))),
        ], events=[(0.0, 'sfx', 'eel-shriek'), (1.0, 'fireOut', 'lantern goes dark'), (1.2, 'sink', 'sinks into the ford'), (1.6, 'dissolve', 'water')]),
    ))

doc = dict(
    version=1, fps=FPS,
    status='provisional: authored from the unit sheets (rest pose, joint offsets and proportions) and BIBLE timing. '
           'No motion clip exists yet (fal balance exhausted), so every "frame" is null and every clip has measured=false.',
    conventions=dict(
        angles='degrees [pitch, yaw, roll], local to the parent joint, q = Ry(sy*yaw) * Rx(sp*pitch) * Rz(sr*roll). Rest pose = the sheet pose, all zeros.',
        axes="unit faces +Z, +Y up, +X is the unit's own left.",
        units='model units: rest height = proportions.height (1.0). The recipe displayHeight scales the model in the game.',
        offset='joint offset [x,y,z] in the parent frame at rest; the root offset is its rest position above the ground.',
        tip='bone vector [x,y,z] in the joint frame at rest.',
        signs='as units.json: center joints [1,1,-1]; limbs [-1,s,s] (+ swings forward); shin, foot and quadruped front knee and foot [1,s,s]; '
              'wings, antennae and middle legs [-1,s,s] (roll + raises the tip). s = +1 left, -1 right.',
        plannedFrame='round(t x 12): the 12 fps frame to compare with when the clip exists.',
        root='root.y, root.z: fractions of the rest height; pitch, yaw, roll in degrees.',
        ease='linear, in, out, inOut, step (as units.json).',
        events='hit, release, foot*, sfx (data = sound id), telegraph, shake, visual cues (data says what).'),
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

# Writes design/anim/heroes-2.json: keyframe pose tables for the Veilwood heroes Mirrow, Gorrum and Wren.
# Run:   python3 -I games/hollow-crown/tools/anim/heroes_2_poses.py
# Check: python3 -I games/hollow-crown/tools/anim/check_anim.py games/hollow-crown/design/anim/heroes-2.json
# Look:  python3 -I games/hollow-crown/tools/anim/stick_sheet.py games/hollow-crown/design/anim/heroes-2.json <outdir>
# Format: design/anim/README.md (same format as units.json, plus joint offset/tip and key plannedFrame).
#
# Sources (2026-12-06). refs/motion/heroes-2/ has no clips or contact sheets: fal returns 403
# "Exhausted balance" (probed again 2026-12-06). So keys are measured on the still pose sheets:
#   refs/locked/heroes-2/mirrow-poses.webp   panels 1-6 (idle crouch, run, claw slash, Dust Veil, wings open, Lampsnuffer dive)
#   refs/heroes-2/gorrum-poses.webp          panels 1-6 (idle, run, fist swing, Stonefall Slam, Root Snare, Elder Rising roar)
#   refs/heroes-2/wren-poses.webp            panels 1-8 (idle, glide, staff thrust, thrust hold, idle, Echo Note, Shatterward, Grand Chord)
# and rest poses and bone lengths on the turnarounds (pixel numbers in each unit's proportions.note).
# Panel numbers count left to right, top row first. Keys between sheet poses are authored.
# Every key has frame=null (no clip yet) and plannedFrame = the 12 fps index the clip should show it at.
import json, os

HC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = f'{HC}/design/anim/heroes-2.json'
FPS = 12

CORE = ['root', 'spine', 'chest', 'neck', 'head',
        'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR',
        'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']
PARENT = dict(root=None, spine='root', chest='spine', neck='chest', head='neck',
              upperArmL='chest', upperArmR='chest', foreArmL='upperArmL', foreArmR='upperArmR',
              handL='foreArmL', handR='foreArmR', thighL='root', thighR='root',
              shinL='thighL', shinR='thighR', footL='shinL', footR='shinR')
SIDED = ('upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'wing', 'antenna', 'claw')


def signs(name):
    """[sp, sy, sr], see README. Center and extra joints [1, 1, -1]; hanging limb joints whose + swings
    the tip forward [-1, s, s]; shin and foot (+ bends back / toes down) [1, s, s]; s = +1 left, -1 right."""
    side = name[-1] if name[-1] in 'LR' and name[:-1] in SIDED else None
    if side is None:
        return [1, 1, -1]
    s = 1 if side == 'L' else -1
    return [1 if name[:-1] in ('shin', 'foot') else -1, s, s]


def rig(bones, notes):
    """bones: name -> (parent, offset [x,y,z] in the parent's frame, tip [x,y,z] in the joint's own frame, note).
    Lengths in tiles, rest pose = the sheet pose. offset of root is its rest position above the ground."""
    joints = []
    for name, (parent, off, tip, note) in bones.items():
        d = dict(name=name, parent=parent, offset=[round(v, 3) for v in off], tip=[round(v, 3) for v in tip], signs=signs(name))
        if note:
            d['note'] = note
        joints.append(d)
    return dict(joints=joints, notes=notes)


def mirror_bones(b):
    """Adds the R copy of every L joint (x negated)."""
    out = {}
    for n, (p, off, tip, note) in b.items():
        out[n] = (p, off, tip, note)
        if n[-1] == 'L' and n[:-1] in SIDED:
            pr = p[:-1] + 'R' if p and p[-1] == 'L' and p[:-1] in SIDED else p
            out[n[:-1] + 'R'] = (pr, [-off[0], off[1], off[2]], [-tip[0], tip[1], tip[2]], note)
    return out


def P(p=0, y=0, r=0):
    return [float(p), float(y), float(r)]


def both(name, v):
    """Same numbers on L and R (mirror pose)."""
    return {name + 'L': v, name + 'R': v}


def M(*dicts, **kw):
    out = {}
    for d in dicts:
        out.update(d)
    out.update(kw)
    return out


def key(t, ease='inOut', root=None, pose=None, ref='authored'):
    t = round(t, 4)
    k = dict(t=t, frame=None, plannedFrame=round(t * FPS), ref=ref, ease=ease)
    if root:
        k['root'] = {a: float(v) for a, v in root.items()}
    if pose:
        k['pose'] = {j: [float(a) for a in v] for j, v in pose.items()}
    return k


def F(f, *a, **kw):
    """key at 12 fps frame f"""
    return key(f / FPS, *a, **kw)


def clip(length, loop, keys, events=(), base=None, base_root=None, **extra):
    if loop:
        first = dict(keys[0]); first['t'] = round(length, 4); first['plannedFrame'] = round(length * FPS)
        first['ref'] = 'loop: same as t=0'
        keys = keys + [first]
    c = dict(length=round(length, 4), loop=loop, measured=False)
    c.update(extra)
    if base:
        c['base'] = {j: [float(a) for a in v] for j, v in base.items()}
    if base_root:
        c['baseRoot'] = {a: float(v) for a, v in base_root.items()}
    c['keys'] = keys
    ev = []
    for e in events:
        t, n = e[0], e[1]
        d = dict(t=round(t, 4), name=n)
        if len(e) > 2:
            d['data'] = e[2]
        ev.append(d)
    c['events'] = sorted(ev, key=lambda e: e['t'])
    return c


def additive_hurt(pose, root=None, note=''):
    return clip(0.3, False, [
        key(0.0, 'out', ref='additive: zero'),
        key(0.1, 'out', root=root, pose=pose, ref='authored: flinch away from the hit (engine spring adds direction); 0.1 s = one pose period at 10 Hz'),
        key(0.3, 'inOut', ref='additive: zero'),
    ], additive=True, note='Flinch added on top of any clip. ' + note)


units = {}

# =====================================================================================  MIRROW
# Turnaround side view (panel 3 of refs/locked/heroes-2/mirrow-turnaround.webp), 239 px per tile:
# antenna tips y80, hood top y150, eyes y205, chin y225, shoulder (fur collar) y240, belt y300,
# hip y330, elbow y330, hand y355, knee y400, ankle y460, sole y485. Hood top to sole 335 px = 1.40 tiles.
# Wing (folded cloak) from the collar (650,240) to its tip (560,430): 210 px = 0.88. Claw blade 0.42, hooks forward.
# Pose sheet scale: standing hood-to-sole 170 px (panel 5), so 121 px per tile on mirrow-poses.
MB = mirror_bones({
    'root': (None, [0, 0.65, 0], [0, 0, 0], 'pelvis, rest height 0.65'),
    'spine': ('root', [0, 0, 0], [0, 0.18, 0.04], None),
    'chest': ('spine', [0, 0.18, 0.04], [0, 0.20, 0.06], 'collar of pale fur at the top'),
    'neck': ('chest', [0, 0.20, 0.06], [0, 0.05, 0.03], None),
    'head': ('neck', [0, 0.05, 0.03], [0, 0.30, 0.02], 'hood; eyes are two teal pixels'),
    'upperArmL': ('chest', [0.13, 0.17, 0.02], [0, -0.30, 0], 'thin dark arm'),
    'foreArmL': ('upperArmL', [0, -0.30, 0], [0, -0.22, 0.04], None),
    'handL': ('foreArmL', [0, -0.22, 0.04], [0, -0.06, 0], None),
    'clawL': ('handL', [0, -0.05, 0], [0, -0.30, 0.25], 'left sickle claw, bone colored; hit point at the hook tip'),
    'thighL': ('root', [0.07, 0, 0], [0, -0.29, 0], None),
    'shinL': ('thighL', [0, -0.29, 0], [0, -0.26, -0.02], None),
    'footL': ('shinL', [0, -0.26, -0.02], [0, -0.10, 0.14], 'bare pale foot'),
    'wingL': ('chest', [0.07, 0.17, -0.08], [0.10, -0.80, -0.36], 'folded fore+hind wing as a cloak. Roll + opens it out to the side; at roll 110-130 the eye-spot faces the camera (BIBLE 4.4).'),
    'antennaL': ('head', [0.05, 0.27, 0.02], [0.05, 0.30, -0.08], 'feathery plume; keyed lean only, spring layer adds lag (3-4 px in game)'),
})
MB['weapon'] = ('handR', [0, -0.05, 0], [0, -0.30, 0.25], 'right sickle claw (main attack hand); hit point at the hook tip')
MB.pop('clawR')
CROUCH = M(**both('thigh', P(40, 0, 8)), **both('shin', P(70)), **both('foot', P(-30)),
           **both('upperArm', P(35, 0, 10)), **both('foreArm', P(40)),
           spine=P(11), chest=P(12), neck=P(-8), head=P(-12), wingL=P(0, 0, 6), wingR=P(0, 0, 6),
           antennaL=P(-10), antennaR=P(-10))
CROUCH_ROOT = dict(y=-0.07)
REST_KEY = 'combat crouch = mirrow-poses panel 1 (torso 32 deg forward, hip 45 px above sole = 0.55 tiles)'

units['mirrow'] = dict(
    role='Veilwood assassin hero, melee', sheet='refs/locked/heroes-2/mirrow-poses.webp',
    sheetNote='panels: 1 idle crouch, 2 run, 3 claw slash, 4 Dust Veil, 5 wings open, 6 Lampsnuffer dive. Turnaround refs/locked/heroes-2/mirrow-turnaround.webp gives the rest pose.',
    restFrom='turnaround side view, standing (all zeros). Combat clips sit on the crouch from poses panel 1 (clip base).',
    proportions=dict(height=1.40, hip=0.65, shoulder=1.03, antennaTop=1.70, wing=0.88, claw=0.42,
                     note='side view px: antenna 80, hood top 150, chin 225, shoulder 240, hip 330, knee 400, ankle 460, sole 485; 239 px per tile'),
    poseHz=12, moveSpeed=5.8,
    rig=rig(MB, 'Two claws: weapon = right claw (attackA, W slash 1, R), clawL = left claw (attackB, W slash 2). '
                'Wings and antennae get a spring layer on top of the keys. Dust Veil hidden state is a material fade, not a clip.'),
    clips=dict(
        idle=clip(1.5, True, [
            F(0, root=CROUCH_ROOT, ref=REST_KEY),
            F(5, root=dict(y=-0.075, roll=1), pose=M(head=P(-12, 10), antennaL=P(-14), antennaR=P(-6)), ref='authored: head scans left'),
            F(9, root=dict(y=-0.085), pose=M(chest=P(15), head=P(-14), wingL=P(0, 0, 9), wingR=P(0, 0, 9), upperArmL=P(38, 0, 10), upperArmR=P(38, 0, 10)), ref='authored: breath out, wings settle'),
            F(14, root=dict(y=-0.075, roll=-1), pose=M(head=P(-12, -8), antennaL=P(-6), antennaR=P(-14)), ref='authored: head scans right'),
        ], base=CROUCH, base_root=CROUCH_ROOT),
        run=clip(0.5, True, [
            F(0, 'linear', root=dict(y=-0.06), pose=M(thighL=P(70), shinL=P(15), footL=P(-20), thighR=P(-10), shinR=P(60), footR=P(30),
                                                         upperArmL=P(100, 0, 12), upperArmR=P(120, 0, 12)),
              ref='mirrow-poses panel 2: torso 70 deg forward, claws reach ahead, front foot down, rear leg trailing'),
            F(1, 'linear', root=dict(y=0.02), pose=M(thighL=P(30), shinL=P(10), footL=P(0), thighR=P(40), shinR=P(100), footR=P(20)), ref='authored: passing'),
            F(2, 'linear', root=dict(y=0.05), pose=M(thighL=P(-10), shinL=P(40), footL=P(30), thighR=P(75), shinR=P(30), footR=P(-10)), ref='authored: flight'),
            F(3, 'linear', root=dict(y=-0.06), pose=M(thighR=P(70), shinR=P(15), footR=P(-20), thighL=P(-10), shinL=P(60), footL=P(30),
                                                         upperArmL=P(120, 0, 12), upperArmR=P(100, 0, 12)), ref='panel 2 mirrored: right foot down'),
            F(4, 'linear', root=dict(y=0.02), pose=M(thighR=P(30), shinR=P(10), footR=P(0), thighL=P(40), shinL=P(100), footL=P(20)), ref='authored: passing'),
            F(5, 'linear', root=dict(y=0.05), pose=M(thighR=P(-10), shinR=P(40), footR=P(30), thighL=P(75), shinL=P(30), footL=P(-10)), ref='authored: flight'),
        ], events=[(0.0, 'footL'), (0.25, 'footR')],
            base=M(spine=P(22), chest=P(15), neck=P(-20), head=P(-25), **both('foreArm', P(20)), wingL=P(-10, 0, 8), wingR=P(-10, 0, 8),
                   antennaL=P(-35), antennaR=P(-35)),
            base_root=dict(pitch=25), stride=2.9,
            strideNote='tiles per cycle at moveSpeed 5.8 (panel 2: feet 140 px = 1.15 tiles apart at full reach; step 1.45). Playback rate = ground speed / (stride / length).'),
        attackA=clip(1.35, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(3, 'inOut', root=dict(y=-0.08, z=-0.03), pose=M(spine=P(15), chest=P(8, 35), upperArmR=P(-20, 0, 40), foreArmR=P(90), handR=P(-20), weapon=P(-30),
                                                                 thighR=P(50), shinR=P(80)), ref='authored windup: right claw cocked back and out'),
            key(0.4725, 'out', root=dict(y=-0.1, z=0.12, pitch=8), pose=M(spine=P(24), chest=P(20, -30), upperArmR=P(95, 0, 15), foreArmR=P(10), handR=P(20), weapon=P(40),
                                                                             upperArmL=P(-10, 0, 25), foreArmL=P(60),
                                                                             thighL=P(60), shinL=P(50), footL=P(-10), thighR=P(-15), shinR=P(40)),
                ref='impact = mirrow-poses panel 3: lunge, torso 55 deg forward, right claw at full reach (hand 940,150), left claw back. Hold 2 frames.'),
            key(0.6, 'step', root=dict(y=-0.1, z=0.12, pitch=8), pose=M(spine=P(24), chest=P(20, -30), upperArmR=P(95, 0, 15), foreArmR=P(10), handR=P(20), weapon=P(40),
                                                                           upperArmL=P(-10, 0, 25), foreArmL=P(60),
                                                                           thighL=P(60), shinL=P(50), footL=P(-10), thighR=P(-15), shinR=P(40)), ref='impact hold'),
            F(10, 'out', root=dict(y=-0.08, z=0.05), pose=M(chest=P(14, -10), upperArmR=P(60, 0, 12), foreArmR=P(30)), ref='authored: recover'),
            key(1.35, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.3, 'sfx', 'whoosh'), (0.4725, 'hit'), (0.4725, 'sfx', 'claw-rend')], base=CROUCH, base_root=CROUCH_ROOT,
            hitAt=0.4725, timingNote='attack interval 1.35 s, windup 35% (BIBLE 4.4). Scale with attack speed.'),
        attackB=clip(1.35, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(3, 'inOut', root=dict(y=-0.09, z=-0.02), pose=M(spine=P(25), chest=P(10, -35), upperArmL=P(10, 0, 50), foreArmL=P(100), handL=P(-20), clawL=P(-20)),
              ref='authored windup: left claw low and out to the side'),
            key(0.4725, 'out', root=dict(y=-0.04, z=0.1), pose=M(spine=P(10), chest=P(0, 30), upperArmL=P(125, 0, 20), foreArmL=P(20), handL=P(10), clawL=P(50),
                                                                     upperArmR=P(0, 0, 30), foreArmR=P(70), thighR=P(55), shinR=P(45), thighL=P(-10), shinL=P(45)),
                ref='impact: rising rip, left claw ends high in front (panel 3 mirrored, arm raised). Hold 2 frames.'),
            key(0.6, 'step', root=dict(y=-0.04, z=0.1), pose=M(spine=P(10), chest=P(0, 30), upperArmL=P(125, 0, 20), foreArmL=P(20), handL=P(10), clawL=P(50),
                                                                   upperArmR=P(0, 0, 30), foreArmR=P(70), thighR=P(55), shinR=P(45), thighL=P(-10), shinL=P(45)), ref='impact hold'),
            F(10, 'out', root=dict(y=-0.07, z=0.04), pose=M(chest=P(10, 10), upperArmL=P(70, 0, 15), foreArmL=P(40)), ref='authored: recover'),
            key(1.35, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.3, 'sfx', 'whoosh'), (0.4725, 'hit'), (0.4725, 'sfx', 'claw-rend')], base=CROUCH, base_root=CROUCH_ROOT,
            hitAt=0.4725, timingNote='alternates with attackA.'),
        castQ=clip(0.6, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(2, 'out', root=dict(y=0.0), pose=M(spine=P(2), chest=P(-5), head=P(-5), **both('thigh', P(10, 0, 8)), **both('shin', P(15)), **both('foot', P(-5)),
                                                    **both('wing', P(0, 20, 115)), **both('upperArm', P(10, 0, 30)), **both('foreArm', P(30))),
              ref='mirrow-poses panel 4-5: wings snap open, body rises upright, both eye-spots to the camera'),
            F(3, 'out', root=dict(y=0.01), pose=M(spine=P(2), chest=P(-5), head=P(-5), **both('thigh', P(10, 0, 8)), **both('shin', P(15)), **both('foot', P(-5)),
                                                     **both('wing', P(-10, 20, 125)), **both('upperArm', P(10, 0, 30)), **both('foreArm', P(30))),
              ref='authored: shake, dust leaves (release)'),
            F(5, 'inOut', root=dict(y=-0.02), pose=M(spine=P(10), chest=P(4), **both('wing', P(0, 10, 100)), **both('thigh', P(25, 0, 8)), **both('shin', P(40)), **both('foot', P(-15))),
              ref='mirrow-poses panel 4: wings wrap back, dust ring around her'),
            key(0.6, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.1667, 'sfx', 'wing-snap'), (0.25, 'release', 'Dust Veil: dust ring radius 3 from the wings'),
                   (0.25, 'dust', 'violet and teal wing dust, ring of square motes'), (0.6, 'hide', 'start hidden fade (0.2 s)')],
            base=CROUCH, base_root=CROUCH_ROOT, releaseAt=0.25),
        castW=clip(0.8, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(1, 'inOut', root=dict(y=-0.08), pose=M(chest=P(10, 30), upperArmR=P(-10, 0, 35), foreArmR=P(80), weapon=P(-20)), ref='authored windup (short attackA windup)'),
            key(0.2, 'out', root=dict(y=-0.09, z=0.08, pitch=6), pose=M(spine=P(30), chest=P(18, -25), upperArmR=P(95, 0, 15), foreArmR=P(10), handR=P(20), weapon=P(40),
                                                                           upperArmL=P(10, 0, 50), foreArmL=P(100), thighL=P(55), shinL=P(50)),
                ref='slash 1 = panel 3 (right claw full reach); left claw cocks low'),
            key(0.3, 'inOut', root=dict(y=-0.09, z=0.08, pitch=6), pose=M(spine=P(28), chest=P(12, -30), upperArmR=P(80, 0, 15), foreArmR=P(20), weapon=P(40),
                                                                             upperArmL=P(10, 0, 50), foreArmL=P(100), thighL=P(55), shinL=P(50)), ref='authored: hold, weight on the front leg'),
            key(0.45, 'out', root=dict(y=-0.04, z=0.14, pitch=4), pose=M(spine=P(10), chest=P(0, 30), upperArmL=P(125, 0, 20), foreArmL=P(20), handL=P(10), clawL=P(50),
                                                                            upperArmR=P(20, 0, 30), foreArmR=P(70), thighL=P(55), shinL=P(45), thighR=P(-10), shinR=P(45)),
                ref='slash 2 = attackB impact (rising rip). Hold 1 frame.'),
            key(0.55, 'step', root=dict(y=-0.04, z=0.14, pitch=4), pose=M(spine=P(10), chest=P(0, 30), upperArmL=P(125, 0, 20), foreArmL=P(20), handL=P(10), clawL=P(50),
                                                                              upperArmR=P(20, 0, 30), foreArmR=P(70), thighL=P(55), shinL=P(45), thighR=P(-10), shinR=P(45)), ref='hold'),
            key(0.8, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.2, 'hit', 'Hook Rend slash 1'), (0.2, 'sfx', 'claw-rend'), (0.45, 'hit', 'Hook Rend slash 2, applies bleed'), (0.45, 'sfx', 'claw-rend')],
            base=CROUCH, base_root=CROUCH_ROOT, hitAt=0.2, hits=[0.2, 0.45]),
        castE=clip(0.35, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(2, 'inOut', root=dict(y=-0.12), pose=M(**both('thigh', P(60, 0, 8)), **both('shin', P(100)), **both('foot', P(-40)), **both('wing', P(0, 0, 60))),
              ref='authored: deep coil, wings flick half open'),
            F(3, 'out', root=dict(y=-0.02, z=0.04), pose=M(**both('thigh', P(10, 0, 8)), **both('shin', P(10)), **both('foot', P(30)), **both('wing', P(0, 15, 110))),
              ref='authored: spring up; body bursts into moths (release); engine hides the mesh here'),
            key(0.35, 'step', root=dict(y=-0.02, z=0.04), pose=M(**both('thigh', P(10, 0, 8)), **both('shin', P(10)), **both('foot', P(30)), **both('wing', P(0, 15, 110))), ref='hold while hidden'),
        ], events=[(0.25, 'release', 'Moth Flit: teleport now'), (0.25, 'blinkOut', 'mesh hidden, 12 violet moth motes fly to the target point'), (0.25, 'sfx', 'flit')],
            base=CROUCH, base_root=CROUCH_ROOT, releaseAt=0.25, next='castE_land'),
        castE_land=clip(0.4, False, [
            key(0.0, 'step', root=dict(y=0.06), pose=M(**both('thigh', P(10, 0, 8)), **both('shin', P(10)), **both('foot', P(20)), **both('wing', P(0, 15, 80))),
                ref='authored: re-forms from moths just above the ground'),
            F(2, 'in', root=dict(y=-0.13), pose=M(**both('thigh', P(60, 0, 8)), **both('shin', P(105)), **both('foot', P(-45)), **both('wing', P(0, 0, 30)), spine=P(30)),
              ref='authored: lands in a deep crouch'),
            key(0.4, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.0, 'blinkIn', 'motes gather, mesh shown'), (0.1667, 'footL'), (0.1667, 'footR')], base=CROUCH, base_root=CROUCH_ROOT),
        castR=clip(0.9, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(2, 'inOut', root=dict(y=-0.14), pose=M(**both('thigh', P(60, 0, 8)), **both('shin', P(100)), **both('foot', P(-40)), **both('wing', P(-20, 0, 60)),
                                                        **both('upperArm', P(-30, 0, 30)), **both('foreArm', P(60))), ref='authored: coil'),
            F(3, 'out', root=dict(y=0.25, z=0.1, pitch=-10), pose=M(**both('thigh', P(-10, 0, 8)), **both('shin', P(10)), **both('foot', P(40)), **both('wing', P(-25, 20, 140)),
                                                                        **both('upperArm', P(40, 0, 70)), **both('foreArm', P(30)), spine=P(5), chest=P(0)),
              ref='mirrow-poses panel 6: launch, wings up and back, claws spread'),
            F(5, 'inOut', root=dict(y=0.3, z=0.2, pitch=35), pose=M(**both('thigh', P(40, 0, 8)), **both('shin', P(80)), **both('foot', P(10)), **both('wing', P(-40, 20, 120)),
                                                                        **both('upperArm', P(150, 0, 20)), **both('foreArm', P(10)), weapon=P(30), clawL=P(30), head=P(-30)),
              ref='authored: apex, tips into the dive, claws forward'),
            key(0.55, 'in', root=dict(y=-0.2, z=0.25, pitch=30), pose=M(**both('thigh', P(70, 0, 8)), **both('shin', P(110)), **both('foot', P(-30)), **both('wing', P(-20, 10, 100)),
                                                                          **both('upperArm', P(80, 0, 10)), **both('foreArm', P(0)), weapon=P(60), clawL=P(60), head=P(-20)),
                ref='impact: lands on the target, both claws driven down. Hold 2 frames.'),
            key(0.65, 'step', root=dict(y=-0.2, z=0.25, pitch=30), pose=M(**both('thigh', P(70, 0, 8)), **both('shin', P(110)), **both('foot', P(-30)), **both('wing', P(-20, 10, 100)),
                                                                            **both('upperArm', P(80, 0, 10)), **both('foreArm', P(0)), weapon=P(60), clawL=P(60), head=P(-20)), ref='hold'),
            key(0.9, 'inOut', root=CROUCH_ROOT, ref=REST_KEY),
        ], events=[(0.25, 'sfx', 'wing-snap'), (0.25, 'leap', 'engine moves the root along an arc to the target, 0.25 to 0.55 s'),
                   (0.55, 'hit', 'Lampsnuffer: damage, silence, vision drop'), (0.55, 'snuff', 'target light and its pool go dark over 0.2 s'),
                   (0.55, 'shake', 'small'), (0.55, 'sfx', 'snuff-hit')],
            base=CROUCH, base_root=CROUCH_ROOT, hitAt=0.55, rootMotion='z and y in the keys are the body bob; travel (up to 5 tiles) is added by the engine between leap and hit'),
        hurt=additive_hurt(dict(spine=P(-12), chest=P(-8), head=P(-10), wingL=P(0, 0, 15), wingR=P(0, 0, 15), antennaL=P(20), antennaR=P(20)), root=dict(z=-0.03)),
        stunned=clip(1.2, True, [
            F(0, root=dict(y=-0.09, roll=-4), pose=M(head=P(25, 10, -8)), ref='authored: slumped, head lolls'),
            F(7, root=dict(y=-0.09, roll=4), pose=M(head=P(25, -10, 8)), ref='authored: sway to the other side'),
        ], base=M(CROUCH, spine=P(25), chest=P(10), neck=P(5), **both('upperArm', P(5, 0, 5)), **both('foreArm', P(10)), antennaL=P(30), antennaR=P(30)),
            note='stars or a dizzy ring are FX, not part of the clip'),
        death=clip(1.4, False, [
            key(0.0, root=CROUCH_ROOT, ref=REST_KEY),
            F(3, 'out', root=dict(pitch=-15, y=-0.02), pose=M(**both('thigh', P(25, 0, 8)), spine=P(-15), chest=P(-10), head=P(-20), **both('upperArm', P(-20, 0, 40)), **both('wing', P(0, 0, 70))),
              ref='authored: recoil back, wings jolt open'),
            F(7, 'in', root=dict(pitch=10, y=-0.3), pose=M(**both('thigh', P(70, 0, 8)), **both('shin', P(120)), **both('foot', P(-40)), spine=P(20), head=P(20), **both('wing', P(0, 0, 50))),
              ref='authored: knees buckle'),
            F(12, 'in', root=dict(pitch=80, y=-0.38), pose=M(**both('thigh', P(50, 0, 8)), **both('shin', P(60)), **both('upperArm', P(150, 0, 30)), **both('wing', P(-10, 0, 40)), head=P(10)),
              ref='authored: falls on her face (ground clamp)'),
            key(1.4, 'step', root=dict(pitch=85, y=-0.4), pose=M(**both('thigh', P(50, 0, 8)), **both('shin', P(60)), **both('upperArm', P(150, 0, 30)), **both('wing', P(-10, 0, 20)), head=P(10)),
                ref='authored: wings fold over the body'),
        ], events=[(0.0, 'sfx', 'moth-death'), (1.0, 'shake', 'tiny'), (1.4, 'dissolve', 'body breaks into violet moth motes that fly up'), (1.4, 'sink', None)],
            base=CROUCH),
        victory=clip(2.0, False, [
            key(0.0, root=CROUCH_ROOT, ref='authored: the upright victory base (the play fade brings her up from the crouch)'),
            F(6, 'out', root=dict(y=0.0), pose=M(spine=P(0), chest=P(-8), head=P(-10), **both('thigh', P(5, 0, 8)), **both('shin', P(10)), **both('foot', P(0)),
                                                    **both('wing', P(0, 20, 130)), **both('upperArm', P(140, 0, 40)), **both('foreArm', P(20))),
              ref='mirrow-poses panel 5: wings full open, claws raised'),
            F(12, 'inOut', root=dict(y=0.02), pose=M(**both('wing', P(0, 10, 100))), ref='authored: one slow flap down'),
            F(18, 'inOut', root=dict(y=0.0), pose=M(**both('wing', P(0, 20, 130))), ref='authored: flap up'),
            key(2.0, 'step', root=dict(y=0.0), pose=M(**both('wing', P(0, 20, 125))), ref='hold'),
        ], base=M(CROUCH, spine=P(0), chest=P(-8), head=P(-10), **both('thigh', P(5, 0, 8)), **both('shin', P(10)), **both('foot', P(0)),
                  **both('upperArm', P(140, 0, 40)), **both('foreArm', P(20))), holdLast=True),
        recall=clip(1.6, True, [
            F(0, root=dict(y=-0.3), pose=M(**both('wing', P(40, -30, 20))), ref='authored: kneels, wings wrapped around the front'),
            F(10, root=dict(y=-0.31), pose=M(**both('wing', P(40, -30, 26)), head=P(30)), ref='authored: breath'),
        ], base=M(**both('thigh', P(80, 0, 8)), **both('shin', P(140)), **both('foot', P(-50)), spine=P(15), head=P(25),
                  **both('upperArm', P(40, 0, -10)), **both('foreArm', P(90)))),
    ),
)

# =====================================================================================  GORRUM
# Locked knuckle-walk side view (panel 3 of refs/locked/heroes-2/gorrum-turnaround.webp), 142 px per tile:
# antler tips y170, moss top y205, eye y240, shoulder (850,295), hip (750,325), elbow (880,370),
# fist on the ground (895,415), knee (720,385), ankle (705,415), sole y425. Moss top to sole 220 px = 1.55 tiles.
# Spine runs forward from hip to shoulder: 100 px forward, 30 px up (about 73 deg from vertical).
# Pose sheet refs/heroes-2/gorrum-poses.webp (not locked: motion and timing only), about 95 px per tile.
GB = mirror_bones({
    'root': (None, [0, 0.70, 0], [0, 0, 0], 'pelvis, rest height 0.70'),
    'spine': ('root', [0, 0, 0], [0, 0.10, 0.36], 'lower back, runs forward (knuckle stance)'),
    'chest': ('spine', [0, 0.10, 0.36], [0, 0.12, 0.34], 'shoulders; moss mantle sits on top'),
    'neck': ('chest', [0, 0.20, 0.40], [0, 0.06, 0.10], None),
    'head': ('neck', [0, 0.06, 0.10], [0, 0.08, 0.28], 'small ape head, two antler twigs (fixed to head)'),
    'jaw': ('head', [0, -0.06, 0.18], [0, -0.04, 0.10], 'pitch + opens (roar)'),
    'upperArmL': ('chest', [0.32, 0.12, 0.34], [0, -0.50, 0.12], 'huge bark arm'),
    'foreArmL': ('upperArmL', [0, -0.50, 0.12], [0, -0.38, 0.06], None),
    'handL': ('foreArmL', [0, -0.38, 0.06], [0, -0.16, 0.10], 'stone fist, 0.30 across; knuckles on the ground at rest'),
    'thighL': ('root', [0.18, 0, 0], [0, -0.36, -0.12], 'short ape leg'),
    'shinL': ('thighL', [0, -0.36, -0.12], [0, -0.26, -0.05], None),
    'footL': ('shinL', [0, -0.26, -0.05], [0, -0.08, 0.22], None),
    'mossCap': ('chest', [0, 0.22, -0.05], [0, 0.10, -0.50], 'moss mantle over back and head; spring jiggle on footsteps'),
})
GB['weapon'] = ('handR', [0, -0.16, 0.10], [0, 0, 0.15], 'hit point at the right fist knuckles (left fist uses handL tip)')
units['gorrum'] = dict(
    role='Veilwood bruiser hero, melee', sheet='refs/heroes-2/gorrum-poses.webp',
    sheetNote='panels: 1 idle, 2 run, 3 fist swing, 4 Stonefall Slam, 5 Root Snare, 6 Elder Rising roar. Not locked (three moss bushes, boxes): use for motion only; look follows refs/locked/heroes-2/gorrum-turnaround.webp.',
    restFrom='locked turnaround side view, knuckle stance (all zeros). Elder Rising and victory rear up toward gorrum-turnaround-upright.',
    proportions=dict(height=1.55, hip=0.70, shoulder=0.92, antlerTop=1.80, armReach=1.04, fist=0.30,
                     note='side view px: antler 170, moss 205, eye 240, shoulder 295, hip 325, sole 425; 142 px per tile'),
    poseHz=10, moveSpeed=5.4,
    rig=rig(GB, 'Knuckle-walker: the arms reach the ground at rest. Foot IK runs on handL/handR too (four contacts). '
                'Elder Rising scales the whole rig 1.5x (engine tween on the grow event); clips are not changed.'),
    clips=dict(
        idle=clip(2.5, True, [
            F(0, ref='gorrum-poses panel 1 / turnaround: knuckle stance'),
            F(8, root=dict(y=0.008, roll=2), pose=M(chest=P(-2), mossCap=P(1)), ref='authored: weight to the left fist'),
            F(15, root=dict(y=0.015), pose=M(chest=P(-4), head=P(-3), mossCap=P(2), jaw=P(4)), ref='authored: breath in'),
            F(23, root=dict(y=0.008, roll=-2), pose=M(chest=P(-2), mossCap=P(1)), ref='authored: weight to the right fist'),
        ]),
        run=clip(0.6667, True, [
            F(0, 'linear', root=dict(pitch=4, y=-0.02), pose=M(upperArmL=P(35), foreArmL=P(0), upperArmR=P(15), foreArmR=P(10), chest=P(6),
                                                                  thighL=P(-20), thighR=P(-35), shinR=P(30), mossCap=P(4)),
              ref='gorrum-poses panel 2: left fist lands far ahead'),
            key(0.1, 'linear', root=dict(pitch=6, y=-0.03), pose=M(upperArmL=P(15), upperArmR=P(35), foreArmR=P(0), chest=P(6), thighL=P(-30), shinL=P(20), thighR=P(-40), shinR=P(40)),
              ref='authored: right fist lands'),
            key(0.2, 'linear', root=dict(pitch=0, y=0.02), pose=M(upperArmL=P(-25), upperArmR=P(-15), foreArmL=P(10), thighL=P(20), shinL=P(60), thighR=P(10), shinR=P(70)),
              ref='authored: vault over the arms, legs swing forward'),
            F(4, 'linear', root=dict(pitch=-6, y=0.04), pose=M(thighL=P(45), shinL=P(20), footL=P(-10), thighR=P(30), shinR=P(50),
                                                                   upperArmL=P(10), foreArmL=P(50), upperArmR=P(0), foreArmR=P(60), mossCap=P(-4)),
              ref='authored: left foot lands, front end up, fists lifted'),
            key(0.4333, 'linear', root=dict(pitch=-4, y=0.03), pose=M(thighR=P(45), shinR=P(20), footR=P(-10), thighL=P(25), shinL=P(10),
                                                                   upperArmL=P(25), foreArmL=P(40), upperArmR=P(15), foreArmR=P(50)), ref='authored: right foot lands'),
            key(0.5333, 'linear', root=dict(pitch=0, y=0.03), pose=M(thighL=P(-10), thighR=P(0), shinR=P(10), upperArmL=P(40), foreArmL=P(30), upperArmR=P(30), foreArmR=P(40)),
              ref='authored: hind push, arms reach'),
        ], events=[(0.0, 'footFL'), (0.1, 'footFR'), (0.1, 'sfx', 'stone-thud'), (0.3333, 'footHL'), (0.4333, 'footHR')],
            keyNote='keys at least 0.1 s apart (one pose period at 10 Hz), so each is shown (critic R0b motion 10)',
            stride=3.6, strideNote='gallop, tiles per cycle at moveSpeed 5.4; fists then feet (FL, FR, HL, HR).'),
        attackA=clip(1.5, False, [
            key(0.0, ref='knuckle stance'),
            F(4, 'inOut', root=dict(yaw=20, roll=-6, y=0.05), pose=M(chest=P(-15, 25), upperArmR=P(40, 0, 60), foreArmR=P(70), upperArmL=P(10)),
              ref='gorrum-poses panel 3 (start): weight on the left fist, right fist cocked out and up'),
            key(0.525, 'out', root=dict(yaw=-15, z=0.06, y=0.03), pose=M(chest=P(10, -35), upperArmR=P(85, 0, 10), foreArmR=P(15), handR=P(10), upperArmL=P(10)),
                ref='impact: hook across the front at shoulder height (panel 3 swing end). Hold 2 frames.'),
            key(0.7, 'step', root=dict(yaw=-15, z=0.06, y=0.03), pose=M(chest=P(10, -35), upperArmR=P(85, 0, 10), foreArmR=P(15), handR=P(10), upperArmL=P(10)), ref='hold'),
            F(12, 'out', root=dict(yaw=-5, y=0.01), pose=M(chest=P(4, -10), upperArmR=P(40, 0, 10), foreArmR=P(30)), ref='authored: fist back down'),
            key(1.5, 'inOut', ref='knuckle stance'),
        ], events=[(0.3333, 'sfx', 'whoosh'), (0.525, 'hit'), (0.525, 'sfx', 'stone-crack'), (0.525, 'shake', 'tiny')],
            hitAt=0.525, timingNote='attack interval 1.5 s, windup 35% (BIBLE 4.5). In Elder Rising the hit cleaves (gameplay only).'),
        attackB=clip(1.5, False, [
            key(0.0, ref='knuckle stance'),
            F(4, 'inOut', root=dict(pitch=-25, y=0.08), pose=M(spine=P(-15), upperArmL=P(160, 0, 10), foreArmL=P(60), thighL=P(-20), thighR=P(-20), head=P(10)),
              ref='authored: rears on the legs, left fist over the head'),
            key(0.525, 'in', root=dict(pitch=10, y=-0.02, z=0.05), pose=M(spine=P(10), upperArmL=P(70, 0, 5), foreArmL=P(0), handL=P(20), head=P(-5)),
                ref='impact: hammer fist hits the ground ahead. Hold 2 frames.'),
            key(0.7, 'step', root=dict(pitch=10, y=-0.02, z=0.05), pose=M(spine=P(10), upperArmL=P(70, 0, 5), foreArmL=P(0), handL=P(20), head=P(-5)), ref='hold'),
            key(1.5, 'inOut', ref='knuckle stance'),
        ], events=[(0.3333, 'sfx', 'whoosh'), (0.525, 'hit'), (0.525, 'sfx', 'stone-slam'), (0.525, 'shake', 'small')], hitAt=0.525),
        castQ=clip(0.8, False, [
            key(0.0, ref='knuckle stance'),
            key(0.2, 'inOut', root=dict(z=-0.04), pose=M(chest=P(-8, 20), upperArmR=P(-40, 0, 10), foreArmR=P(60)), ref='authored: right fist drawn back'),
            key(0.35, 'out', root=dict(z=0.08, pitch=8), pose=M(chest=P(12, -15), upperArmR=P(70, 0, 0), foreArmR=P(0), handR=P(30)),
                ref='gorrum-poses panel 5: right fist driven into the ground ahead, roots race out from it'),
            key(0.5, 'step', root=dict(z=0.08, pitch=8), pose=M(chest=P(12, -15), upperArmR=P(70, 0, 0), foreArmR=P(0), handR=P(30)), ref='hold'),
            key(0.8, 'inOut', ref='knuckle stance'),
        ], events=[(0.35, 'release', 'Root Snare: roots race from the right fist along the aim'), (0.35, 'sfx', 'root-crack'),
                   (0.35, 'sapFlare', 'teal cracks flash'), (0.35, 'shake', 'tiny')], releaseAt=0.35, next='castQ_pull on a hero hit'),
        castQ_pull=clip(0.5, False, [
            key(0.0, ref='knuckle stance'),
            F(2, 'out', root=dict(z=-0.06, yaw=10), pose=M(chest=P(-10, 20), upperArmR=P(-20, 0, 10), foreArmR=P(80), handR=P(-20)), ref='authored: yanks the roots back'),
            key(0.5, 'inOut', ref='knuckle stance'),
        ], events=[(0.1667, 'sfx', 'root-drag')], note='plays when Root Snare hits a hero; the drag itself is sim motion.'),
        castW=clip(1.0, False, [
            key(0.0, ref='knuckle stance'),
            F(3, 'out', root=dict(pitch=-35, y=0.1), pose=M(spine=P(-15), head=P(10), **both('upperArm', P(150, 0, 25)), **both('foreArm', P(50)),
                                                               **both('thigh', P(-30)), **both('shin', P(30)), mossCap=P(-6)),
              ref='authored: rears up, both fists high'),
            key(0.45, 'in', root=dict(pitch=12, y=-0.04), pose=M(spine=P(10), **both('upperArm', P(60, 0, 30)), **both('foreArm', P(0)), **both('hand', P(20)), mossCap=P(8)),
                ref='gorrum-poses panel 4: both fists slammed wide apart, crack ring. Hold 2 frames.'),
            key(0.6, 'step', root=dict(pitch=12, y=-0.04), pose=M(spine=P(10), **both('upperArm', P(60, 0, 30)), **both('foreArm', P(0)), **both('hand', P(20)), mossCap=P(8)), ref='hold'),
            key(1.0, 'inOut', ref='knuckle stance'),
        ], events=[(0.25, 'sfx', 'grunt'), (0.45, 'hit', 'Stonefall Slam: radius 2.8, slow'), (0.45, 'sfx', 'stone-slam'), (0.45, 'shake', 'medium'),
                   (0.45, 'crack', 'ground crack ring and dirt spray from both fists')], hitAt=0.45),
        castE=clip(0.6, False, [
            key(0.0, ref='knuckle stance'),
            F(2, 'out', root=dict(pitch=-20, y=0.05), pose=M(spine=P(-10), **both('upperArm', P(35, 0, -10)), **both('foreArm', P(110)), **both('thigh', P(-15))),
              ref='authored: sits up, fists to the chest'),
            F(4, 'step', root=dict(pitch=-20, y=0.05), pose=M(spine=P(-10), chest=P(-6), **both('upperArm', P(40, 0, -12)), **both('foreArm', P(115)), **both('thigh', P(-15)), mossCap=P(6)),
              ref='authored: thump (impact frame)'),
            key(0.6, 'inOut', ref='knuckle stance'),
        ], events=[(0.3333, 'release', 'Overgrowth toggled'), (0.3333, 'sfx', 'chest-thump'), (0.3333, 'mossGrow', 'moss mantle grows 20% and sprouts leaves while on')],
            releaseAt=0.3333),
        castR=clip(1.6, False, [
            key(0.0, ref='knuckle stance'),
            F(3, 'inOut', root=dict(y=-0.05), pose=M(chest=P(10), head=P(15), **both('upperArm', P(10, 0, 10)), **both('foreArm', P(30))), ref='authored: gathers'),
            F(6, 'out', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), chest=P(-10), head=P(-25), jaw=P(35), **both('upperArm', P(40, 0, 70)), **both('foreArm', P(40)),
                                                                **both('thigh', P(-45)), **both('shin', P(20)), mossCap=P(-8)),
              ref='gorrum-poses panel 6: upright, arms wide and flexed, jaw open roar'),
            key(1.1, 'step', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), chest=P(-10), head=P(-25), jaw=P(35), **both('upperArm', P(40, 0, 70)), **both('foreArm', P(40)),
                                                                     **both('thigh', P(-45)), **both('shin', P(20)), mossCap=P(-8)), ref='hold roar'),
            key(1.6, 'in', ref='drops back to the knuckle stance'),
        ], events=[(0.5, 'release', 'Elder Rising: grow 1.0 to 1.5 over 0.6 s'), (0.5, 'sfx', 'roar'), (0.5, 'glowUp', 'crack glow x2 for the duration'),
                   (0.6, 'shake', 'large'), (1.55, 'footFL'), (1.55, 'footFR')], releaseAt=0.5),
        hurt=additive_hurt(dict(chest=P(-10, 8), head=P(-12), mossCap=P(6)), root=dict(z=-0.02)),
        stunned=clip(1.6, True, [
            F(0, root=dict(y=-0.04, roll=-3), pose=M(head=P(25, 12)), ref='authored: head hangs, sways'),
            F(10, root=dict(y=-0.04, roll=3), pose=M(head=P(25, -12)), ref='authored'),
        ], base=M(chest=P(8), jaw=P(10))),
        death=clip(1.8, False, [
            key(0.0, ref='knuckle stance'),
            F(4, 'out', root=dict(pitch=-30, y=0.05), pose=M(head=P(-20), jaw=P(20), **both('upperArm', P(60, 0, 40)), **both('thigh', P(-25))), ref='authored: rears back in pain'),
            F(10, 'in', root=dict(roll=50, pitch=-10, y=-0.2), pose=M(**both('upperArm', P(40, 0, 50)), head=P(10)), ref='authored: topples to his left'),
            F(16, 'in', root=dict(roll=85, pitch=-5, y=-0.33), pose=M(**both('upperArm', P(30, 0, 60)), **both('foreArm', P(20)), head=P(15)), ref='authored: on the ground'),
            key(1.8, 'step', root=dict(roll=88, pitch=-5, y=-0.35), pose=M(**both('upperArm', P(30, 0, 55)), **both('foreArm', P(25)), head=P(18), jaw=P(10)), ref='authored: settle'),
        ], events=[(0.3333, 'sfx', 'roar-hurt'), (1.3333, 'shake', 'medium'), (1.3333, 'sfx', 'timber-fall'),
                   (1.8, 'seamOut', 'teal cracks go dark over 0.6 s'), (1.8, 'sink', None)]),
        victory=clip(2.0, False, [
            key(0.0, ref='knuckle stance'),
            F(5, 'out', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), **both('thigh', P(-45)), **both('shin', P(20)), **both('upperArm', P(60, 0, -10)), **both('foreArm', P(110))),
              ref='authored toward gorrum-turnaround-upright: stands up, fists to the chest'),
            F(7, 'step', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), **both('thigh', P(-45)), **both('shin', P(20)), upperArmL=P(70, 0, -12), upperArmR=P(55, 0, -8), **both('foreArm', P(110))), ref='thump left'),
            F(9, 'step', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), **both('thigh', P(-45)), **both('shin', P(20)), upperArmL=P(55, 0, -8), upperArmR=P(70, 0, -12), **both('foreArm', P(110))), ref='thump right'),
            F(11, 'step', root=dict(pitch=-55, y=0.18), pose=M(spine=P(-20), **both('thigh', P(-45)), **both('shin', P(20)), upperArmL=P(70, 0, -12), upperArmR=P(55, 0, -8), **both('foreArm', P(110))), ref='thump left'),
            F(17, 'out', root=dict(pitch=-55, y=0.2), pose=M(spine=P(-20), head=P(-25), jaw=P(35), **both('thigh', P(-45)), **both('shin', P(20)), **both('upperArm', P(40, 0, 70)), **both('foreArm', P(40))),
              ref='panel 6 roar'),
            key(2.0, 'step', root=dict(pitch=-55, y=0.2), pose=M(spine=P(-20), head=P(-25), jaw=P(30), **both('thigh', P(-45)), **both('shin', P(20)), **both('upperArm', P(40, 0, 70)), **both('foreArm', P(40))), ref='hold'),
        ], events=[(0.5833, 'sfx', 'chest-thump'), (0.75, 'sfx', 'chest-thump'), (0.9167, 'sfx', 'chest-thump'), (1.4167, 'sfx', 'roar')], holdLast=True),
        recall=clip(2.0, True, [
            F(0, ref='authored: sits back on the haunches, fists on the knees'),
            F(12, root=dict(y=-0.17), pose=M(chest=P(-15), mossCap=P(2)), ref='authored: breath'),
        ], base=M(spine=P(-30), chest=P(-12), **both('thigh', P(70)), **both('shin', P(120)), **both('foot', P(-40)), **both('upperArm', P(10)), **both('foreArm', P(40)), head=P(25)),
            base_root=dict(y=-0.18, pitch=-15)),
    ),
)

# =====================================================================================  WREN
# Turnaround side view (panel 2 of refs/heroes-2/wren-turnaround.webp, not locked), 228 px per tile:
# shards y110-130, hood top y140, eye y190, chin y205, shoulder y255, elbow y330, hand y355, hem y490, sole y505.
# Hood top to sole 365 px = 1.60 tiles. Front view: staff butt on the ground, right hand at 0.97 tiles, staff 1.85 tiles.
# Pose sheet refs/heroes-2/wren-poses.webp (not locked; feet show there, ignore them): standing 190 px = 119 px per tile.
WB = mirror_bones({
    'root': (None, [0, 0.72, 0], [0, 0, 0], 'pelvis under the robe, rest height 0.72'),
    'spine': ('root', [0, 0, 0], [0, 0.20, 0], None),
    'chest': ('spine', [0, 0.20, 0], [0, 0.20, 0], None),
    'neck': ('chest', [0, 0.20, 0.02], [0, 0.06, 0.02], None),
    'head': ('neck', [0, 0.06, 0.02], [0, 0.30, 0], 'hood, face in shadow'),
    'halo': ('head', [0, 0.40, 0], [0, 0, 0.22], 'three cyan shards orbit at radius 0.22. Yaw spin is procedural (120 deg/s idle, 360 deg/s in casts); keys only tilt it.'),
    'upperArmL': ('chest', [0.15, 0.18, 0], [0, -0.30, 0], 'white sleeve'),
    'foreArmL': ('upperArmL', [0, -0.30, 0], [0, -0.24, 0], None),
    'handL': ('foreArmL', [0, -0.24, 0], [0, -0.08, 0], None),
    'thighL': ('root', [0.08, 0, 0], [0, -0.36, 0], 'hidden: drives the robe skin only'),
    'shinL': ('thighL', [0, -0.36, 0], [0, -0.32, 0], 'hidden'),
    'footL': ('shinL', [0, -0.32, 0], [0, -0.04, 0.10], 'hidden; the robe hem touches the ground'),
    'robeF': ('root', [0, 0.02, 0.10], [0, -0.72, 0.06], 'front robe panel, 2-bone skinned strip; keyed pitch is the target, verlet adds flutter'),
    'robeB': ('root', [0, 0.02, -0.10], [0, -0.72, -0.10], 'back robe panel (bell); + pitch swings it forward, - trails back'),
})
WB['weapon'] = ('chest', [-0.17, 0.04, 0.12], [0, 0.97, 0], 'tuning-fork staff in chest space, origin at the right-hand grip (0.96 above the ground at rest). '
                'Top (prongs) 0.97 above the grip, butt 0.88 below. Hands IK to the staff: handR at the grip, handL 0.25 above it when two-handed. '
                'Keys may set weaponPos (grip offset in chest space, tiles). Shots leave from the prong gap.')
# rest: right elbow bent, hand on the staff at chest height (turnaround front view, hand y290 = 0.96-1.07 tiles)
WB['upperArmR'] = ('chest', [-0.15, 0.18, 0], [0, -0.26, 0.10], 'white sleeve; rest elbow bent (holds the staff)')
WB['foreArmR'] = ('upperArmR', [0, -0.26, 0.10], [0, 0.10, 0.20], None)
WB['handR'] = ('foreArmR', [0, 0.10, 0.20], [0, -0.04, 0.06], None)
WREN_RELEASE = 'spawn shard bolt at the prong gap'
units['wren'] = dict(
    role='Veilwood mage hero, ranged 6', sheet='refs/heroes-2/wren-poses.webp',
    sheetNote='panels: 1 idle, 2 glide, 3 staff thrust, 4 thrust hold, 5 idle, 6 Echo Note, 7 Shatterward, 8 Grand Chord. Not locked (feet show): motion and timing only; look follows BIBLE 4.6 and refs/locked/heroes-2/wren-closeup.webp.',
    restFrom='turnaround front and side view: standing, staff upright in the right hand (all zeros).',
    proportions=dict(height=1.60, hip=0.72, shoulder=1.10, shardOrbit=1.75, staff=1.85, staffGrip=0.97,
                     note='side view px: shards 110-130, hood top 140, chin 205, shoulder 255, elbow 330, hand 355, hem 490, sole 505; 228 px per tile'),
    poseHz=10, moveSpeed=5.3,
    rig=rig(WB, 'Wren glides: the robe hides the feet, so no foot planting and no footsteps. Legs are keyed only to shape the robe. '
                'Orbiting shards are the personal lights (three cyan, radius 1.5).'),
    clips=dict(
        idle=clip(2.0, True, [
            F(0, ref='wren-poses panel 1: upright, staff vertical'),
            F(6, root=dict(y=0.01), pose=M(robeF=P(2), robeB=P(-3), halo=P(4, 0, 3)), ref='authored: float up'),
            F(12, root=dict(y=0.02), pose=M(head=P(-3), upperArmL=P(5), robeF=P(0), robeB=P(-1), halo=P(0, 0, -3)), ref='authored: top of the float'),
            F(18, root=dict(y=0.01), pose=M(robeF=P(-2), robeB=P(2), halo=P(-4, 0, 0)), ref='authored: float down'),
        ]),
        run=clip(1.0, True, [
            F(0, root=dict(y=0.0), pose=M(robeB=P(-35), robeF=P(-20), thighL=P(15), thighR=P(-15)), ref='wren-poses panel 2: leans into the glide, robe trails'),
            F(3, root=dict(y=0.02), pose=M(robeB=P(-42), robeF=P(-24)), ref='authored: robe billows'),
            F(6, root=dict(y=0.0), pose=M(robeB=P(-35), robeF=P(-20), thighL=P(-15), thighR=P(15)), ref='authored'),
            F(9, root=dict(y=0.02), pose=M(robeB=P(-42), robeF=P(-24)), ref='authored: robe billows'),
        ], base=M(spine=P(15), chest=P(10), neck=P(-8), head=P(-12), upperArmL=P(45, 0, 10), foreArmL=P(20),
                     upperArmR=P(-25, 0, 10), foreArmR=P(40), weapon=P(-55), halo=P(-15)),
            base_root=dict(pitch=10), stride=5.3, strideNote='glide: no foot lock; bob and robe at any speed. Playback rate = ground speed / 5.3.'),
        attackA=clip(1.5, False, [
            key(0.0, ref='rest'),
            F(4, 'inOut', root=dict(z=-0.03), pose=M(chest=P(-5, -30), upperArmR=P(-20, 0, 20), foreArmR=P(80), upperArmL=P(40, 0, 10), foreArmL=P(70), weapon=P(80), robeB=P(10)),
              ref='authored windup: staff drawn back level at the hip'),
            key(0.525, 'out', root=dict(z=0.08, pitch=12), pose=M(spine=P(15), chest=P(10, 10), upperArmR=P(85, 0, 5), foreArmR=P(5), upperArmL=P(75, 0, -10), foreArmL=P(15),
                                                                     weapon=P(60), robeB=P(-30), robeF=P(-10), thighL=P(30), shinL=P(20), thighR=P(-20)),
                ref='release = wren-poses panel 3: staff thrust level at shoulder height, both hands on it, robe swept back. Hold 2 frames.'),
            key(0.6667, 'step', root=dict(z=0.08, pitch=12), pose=M(spine=P(15), chest=P(10, 10), upperArmR=P(85, 0, 5), foreArmR=P(5), upperArmL=P(75, 0, -10), foreArmL=P(15),
                                                                       weapon=P(60), robeB=P(-30), robeF=P(-10), thighL=P(30), shinL=P(20), thighR=P(-20)), ref='wren-poses panel 4: thrust hold'),
            F(11, 'out', root=dict(z=0.03, pitch=4), pose=M(chest=P(3), upperArmR=P(40, 0, 10), foreArmR=P(40), weapon=P(40), upperArmL=P(20), foreArmL=P(30), robeB=P(-10)),
              ref='authored: recover'),
            key(1.5, 'inOut', ref='rest'),
        ], events=[(0.3333, 'shardFlare', 'prong gap glows'), (0.525, 'release', WREN_RELEASE), (0.525, 'sfx', 'chime')],
            releaseAt=0.525, timingNote='attack interval 1.5 s, windup 35% (BIBLE 4.6). Scale with attack speed.'),
        attackB=clip(1.5, False, [
            key(0.0, ref='rest'),
            F(4, 'inOut', root=dict(y=0.02), pose=M(chest=P(-8), upperArmR=P(160, 0, 10), foreArmR=P(20), weapon=P(-40), upperArmL=P(30, 0, 20), foreArmL=P(40), head=P(-8)),
              ref='authored windup: staff raised over the head'),
            key(0.525, 'out', root=dict(z=0.05, pitch=8), pose=M(spine=P(10), chest=P(8), upperArmR=P(90, 0, 5), foreArmR=P(5), weapon=P(70), upperArmL=P(-10, 0, 25), robeB=P(-20)),
                ref='release: staff swung down to point at the target (panel 4 one-handed). Hold 2 frames.'),
            key(0.6667, 'step', root=dict(z=0.05, pitch=8), pose=M(spine=P(10), chest=P(8), upperArmR=P(90, 0, 5), foreArmR=P(5), weapon=P(70), upperArmL=P(-10, 0, 25), robeB=P(-20)), ref='hold'),
            key(1.5, 'inOut', ref='rest'),
        ], events=[(0.3333, 'shardFlare', 'prong gap glows'), (0.525, 'release', WREN_RELEASE), (0.525, 'sfx', 'chime')], releaseAt=0.525),
        castQ=clip(0.7, False, [
            key(0.0, ref='rest'),
            F(2, 'inOut', pose=M(chest=P(0, 40), upperArmR=P(80, 0, 40), foreArmR=P(10), weapon=P(80), upperArmL=P(20, 0, 30), halo=P(10)), ref='authored: staff swung out to the side, level'),
            key(0.3, 'out', root=dict(z=0.05, pitch=6), pose=M(chest=P(6, -30), upperArmR=P(85, 0, 0), foreArmR=P(5), weapon=P(80), upperArmL=P(10, 0, 35), robeB=P(-20), halo=P(-10)),
                ref='release: sweep ends pointing down the aim (panel 3 one-handed)'),
            key(0.4, 'step', root=dict(z=0.05, pitch=6), pose=M(chest=P(6, -30), upperArmR=P(85, 0, 0), foreArmR=P(5), weapon=P(80), upperArmL=P(10, 0, 35), robeB=P(-20)), ref='hold'),
            key(0.7, 'inOut', ref='rest'),
        ], events=[(0.3, 'release', 'Resonant Shard: piercing shard along the aim from the prong gap'), (0.3, 'sfx', 'chime-long')], releaseAt=0.3),
        castW=clip(0.8, False, [
            key(0.0, ref='rest'),
            key(0.2, 'out', root=dict(y=0.03), pose=M(upperArmR=P(40, 0, 10), foreArmR=P(80), upperArmL=P(40, 0, 20), foreArmL=P(70), handL=P(-30), head=P(-5)),
                ref='authored: lifts the staff, left palm up (panel 6 hand)'),
            key(0.35, 'in', root=dict(y=-0.03), pose=M(upperArmR=P(10, 0, 8), foreArmR=P(40), upperArmL=P(40, 0, 20), foreArmL=P(70), handL=P(-30), robeF=P(10), robeB=P(-10)),
                ref='wren-poses panel 6: staff butt struck on the ground, rings spread. Hold.'),
            key(0.5, 'step', root=dict(y=-0.03), pose=M(upperArmR=P(10, 0, 8), foreArmR=P(40), upperArmL=P(40, 0, 20), foreArmL=P(70), handL=P(-30), robeF=P(10), robeB=P(-10)), ref='hold'),
            key(0.8, 'inOut', ref='rest'),
        ], events=[(0.35, 'release', 'Echo Note: telegraph ring at the target point, lands 0.6 s later (sim)'), (0.35, 'sfx', 'staff-strike'), (0.35, 'shake', 'tiny')],
            releaseAt=0.35),
        castE=clip(0.6, False, [
            key(0.0, ref='rest'),
            F(2, 'out', root=dict(y=-0.02), pose=M(**both('upperArm', P(60, 0, -25)), **both('foreArm', P(90)), head=P(15), weapon=P(-10, 0, 10)),
              ref='wren-poses panel 7: arms crossed in front, head bowed, crystal shell forms'),
            key(0.25, 'step', root=dict(y=-0.02), pose=M(**both('upperArm', P(60, 0, -25)), **both('foreArm', P(90)), head=P(15), weapon=P(-10, 0, 10)), ref='release frame'),
            key(0.6, 'inOut', ref='rest'),
        ], events=[(0.25, 'release', 'Shatterward: crystal shell on Wren'), (0.25, 'sfx', 'glass-form')], releaseAt=0.25),
        castR_in=clip(0.3333, False, [
            key(0.0, ref='rest'),
            F(4, 'out', root=dict(y=0.04), pose=M(**both('upperArm', P(165, 0, 25)), **both('foreArm', P(20)), weapon=P(0, 0, -90), head=P(-15), halo=P(-10)),
              ref='wren-poses panel 8: both arms up, staff held level over the head'),
        ], next='castR_loop'),
        castR_loop=clip(0.66, True, [
            key(0.0, 'out', root=dict(y=0.05), pose=M(**both('upperArm', P(170, 0, 25)), robeF=P(6), robeB=P(-6)), ref='panel 8 + push up on each pulse'),
            key(0.33, 'inOut', root=dict(y=0.03), pose=M(**both('upperArm', P(160, 0, 25)), robeF=P(0), robeB=P(0)), ref='authored: settle between pulses'),
        ], events=[(0.0, 'release', 'Grand Chord pulse (3 pulses, 0.66 s apart; the third stuns)'), (0.0, 'sfx', 'chord'), (0.0, 'shake', 'small')],
            base=M(**both('foreArm', P(20)), weapon=P(0, 0, -90), head=P(-15), halo=P(-10)),
            note='Channel 2 s = 3 loops. A stun or move order cuts to castR_out.'),
        castR_out=clip(0.5, False, [
            key(0.0, root=dict(y=0.04), pose=M(**both('upperArm', P(165, 0, 25)), **both('foreArm', P(20)), weapon=P(0, 0, -90), head=P(-15)), ref='panel 8'),
            key(0.5, 'inOut', ref='rest'),
        ]),
        hurt=additive_hurt(dict(spine=P(-8), chest=P(-8), head=P(-12), robeB=P(8), halo=P(15)), root=dict(z=-0.02)),
        stunned=clip(1.4, True, [
            F(0, root=dict(roll=-3, y=-0.02), pose=M(head=P(22, 8)), ref='authored: head droops, staff sags'),
            F(8, root=dict(roll=3, y=-0.02), pose=M(head=P(22, -8)), ref='authored'),
        ], base=M(spine=P(10), weapon=P(0, 0, 20), halo=P(20)), note='shards slow to 30 deg/s while stunned'),
        death=clip(1.6, False, [
            key(0.0, ref='rest'),
            F(4, 'in', root=dict(y=-0.25), pose=M(**both('thigh', P(60)), **both('shin', P(110)), spine=P(15), head=P(20), robeF=P(40), robeB=P(-30)), ref='authored: knees give under the robe'),
            F(6, 'inOut', root=dict(y=-0.27), pose=M(**both('thigh', P(60)), **both('shin', P(110)), spine=P(20), head=P(25), upperArmR=P(30, 0, 30), robeF=P(45), robeB=P(-35)), ref='authored: lets go of the staff'),
            F(11, 'in', root=dict(pitch=70, y=-0.36), pose=M(**both('thigh', P(40)), **both('shin', P(80)), **both('upperArm', P(120, 0, 30)), robeF=P(20), robeB=P(-60)), ref='authored: falls forward, robe pools'),
            key(1.6, 'step', root=dict(pitch=75, y=-0.38), pose=M(**both('thigh', P(40)), **both('shin', P(80)), **both('upperArm', P(125, 0, 30)), robeF=P(15), robeB=P(-65)), ref='settle'),
        ], events=[(0.0, 'sfx', 'glass-crack'), (0.3333, 'dropWeapon', 'staff detaches and falls with physics'),
                   (1.6, 'shardDim', 'the three shards drop and their lights fade over 1 s'), (1.6, 'sink', None)]),
        victory=clip(2.0, False, [
            key(0.0, ref='rest'),
            F(6, 'out', root=dict(y=0.04), pose=M(upperArmR=P(170, 0, 15), foreArmR=P(0), weapon=P(0), upperArmL=P(90, 0, 60), foreArmL=P(10), head=P(-15), halo=P(0, 0, 10)),
              ref='authored: staff raised high, left arm wide'),
            key(2.0, 'step', root=dict(y=0.05), pose=M(upperArmR=P(170, 0, 15), foreArmR=P(0), weapon=P(0), upperArmL=P(90, 0, 60), foreArmL=P(10), head=P(-15), halo=P(0, 0, 10)), ref='hold'),
        ], events=[(0.5, 'shardFlare', 'shards spin fast and flare')], holdLast=True),
        recall=clip(2.0, True, [
            F(0, ref='authored: staff planted, head bowed, left hand on the chest'),
            F(12, root=dict(y=0.015), pose=M(robeF=P(3), robeB=P(-3)), ref='authored: float'),
        ], base=M(head=P(20), upperArmL=P(40, 0, -20), foreArmL=P(110), halo=P(5))),
    ),
)

# Wren staff grip positions (chest space, tiles), measured on wren-poses panels; arms solve by IK to the grip.
WP = {
    'run': {None: [-0.17, -0.05, -0.05]},
    'attackA': {0.3333: [-0.20, 0.0, -0.10], 0.525: [-0.10, 0.20, 0.45], 0.6667: [-0.10, 0.20, 0.45], 0.9167: [-0.15, 0.08, 0.25]},
    'attackB': {0.3333: [-0.15, 0.75, -0.05], 0.525: [-0.12, 0.25, 0.45], 0.6667: [-0.12, 0.25, 0.45]},
    'castQ': {0.1667: [-0.45, 0.20, 0.15], 0.3: [-0.10, 0.20, 0.45], 0.4: [-0.10, 0.20, 0.45]},
    'castW': {0.2: [-0.17, 0.20, 0.12], 0.35: [-0.17, -0.05, 0.12], 0.5: [-0.17, -0.05, 0.12]},
    'castE': {0.1667: [-0.05, 0.05, 0.18], 0.25: [-0.05, 0.05, 0.18]},
    'castR_in': {0.3333: [-0.45, 0.85, 0.0]},
    'castR_loop': {None: [-0.45, 0.85, 0.0], 0.0: [-0.45, 0.90, 0.0]},
    'castR_out': {0.0: [-0.45, 0.85, 0.0]},
    'victory': {0.5: [-0.20, 0.80, 0.05], 2.0: [-0.20, 0.80, 0.05]},
}
for cid, tab in WP.items():
    c = units['wren']['clips'][cid]
    if None in tab:
        c['baseWeaponPos'] = tab[None]
    for k in c['keys']:
        for t, v in tab.items():
            if t is not None and abs(k['t'] - t) < 1e-3:
                k['weaponPos'] = v
    if c['loop']:
        c['keys'][-1] = dict(c['keys'][-1]); c['keys'][-1].pop('weaponPos', None)
        if 'weaponPos' in c['keys'][0]: c['keys'][-1]['weaponPos'] = c['keys'][0]['weaponPos']

doc = dict(
    version=1, fps=FPS, set='heroes-2', date='2026-12-06',
    status='provisional: measured on still pose sheets and turnarounds, not on motion clips. refs/motion/heroes-2/ has no clips '
           '(fal balance exhausted, probed 2026-12-06). frame=null everywhere; plannedFrame is the 12 fps index to check when the clips exist.',
    conventions=json.load(open(f'{HC}/design/anim/units.json'))['conventions'] | dict(
        offset='joint offset [x,y,z] in tiles in the parent frame at rest; root offset is its rest position above the ground.',
        tip='bone vector [x,y,z] in tiles in the joint frame at rest (leaf joints use it for length and direction).',
        plannedFrame='12 fps index of the key in the planned clip (round(t*12)). frame stays null until measured on a clip.',
        holdLast='one-shot that holds its last key until another clip starts.',
        hits='clips with more than one hit list all hit times; hitAt is the first.',
        next='clip the engine plays when this one ends.',
        weaponPos='optional key field: weapon grip offset [x,y,z] in tiles in the weapon parent space (Wren staff); hands follow by IK. baseWeaponPos is the clip default, else the rig offset.'),
    units=units,
)
# R5 P5E: attack shape (anticipation, smear, recovery) and creep hurt clips (shape.py)
import sys as _sys
_sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shape import finish as _finish
print('shape.py: %d attack clips shaped, %d hurt clips added' % _finish(doc))
with open(OUT, 'w') as f:
    json.dump(doc, f, indent=1)
print('wrote', OUT, sum(len(u['clips']) for u in units.values()), 'clips')

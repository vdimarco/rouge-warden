# Draws every key of every clip in a pose table as a stick figure (side view and front view), one PNG per unit.
# Run: python3 -I games/hollow-crown/tools/anim/stick_sheet.py <table.json> <outdir> [unit ...]
# Needs joint offset and tip in the rig (heroes-2 format). Uses the README math: q = Ry(sy*yaw) Rx(sp*pitch) Rz(sr*roll).
import json, math, sys, os
from PIL import Image, ImageDraw


def rx(a):
    c, s = math.cos(a), math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]


def ry(a):
    c, s = math.cos(a), math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]


def rz(a):
    c, s = math.cos(a), math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def mm(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def mv(a, v):
    return [sum(a[i][k] * v[k] for k in range(3)) for i in range(3)]


def local(ang, sg):
    p, y, r = (math.radians(x) for x in ang)
    return mm(mm(ry(sg[1] * y), rx(sg[0] * p)), rz(sg[2] * r))


def solve(unit, key, clip):
    H = unit['proportions']['height']
    J = {j['name']: j for j in unit['rig']['joints']}
    pose = dict(clip.get('base', {})); pose.update(key.get('pose', {}))
    root = dict(clip.get('baseRoot', {})); root.update(key.get('root', {}))
    W = {}
    for name, j in J.items():  # joints are listed parents first
        if j['parent'] is None:
            R = local([root.get('pitch', 0), root.get('yaw', 0), root.get('roll', 0)], j['signs'])
            pos = [j['offset'][0], j['offset'][1] + root.get('y', 0) * H, j['offset'][2] + root.get('z', 0) * H]
        else:
            PR, PP = W[j['parent']]
            off = key.get('weaponPos', clip.get('baseWeaponPos', j['offset'])) if name == 'weapon' else j['offset']
            pos = [a + b for a, b in zip(PP, mv(PR, off))]
            R = mm(PR, local(pose.get(name, [0, 0, 0]), j['signs']))
        W[name] = (R, pos)
    segs = []
    for name, j in J.items():
        R, pos = W[name]
        tip = [a + b for a, b in zip(pos, mv(R, j['tip']))]
        segs.append((name, pos, tip))
    return segs


COL = dict(L=(120, 200, 255), R=(255, 140, 90))


def color(n):
    if n == 'weapon': return (255, 230, 80)
    if n[-1] in 'LR' and n[:-1] in ('upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'wing', 'antenna', 'claw'): return COL[n[-1]]
    return (230, 230, 230)


def draw_unit(uid, unit, out):
    clips = unit['clips']; S = 60; cw = 150; ch = 150
    rows = sum(1 for _ in clips); cols = max(len(c['keys']) for c in clips.values())
    img = Image.new('RGB', (110 + cols * cw * 2, rows * ch), (20, 24, 40)); d = ImageDraw.Draw(img)
    for ri, (cid, c) in enumerate(clips.items()):
        d.text((4, ri * ch + 4), cid, fill=(255, 255, 0))
        for ki, k in enumerate(c['keys']):
            segs = solve(unit, k, c)
            for vi, (ax, sgn) in enumerate(((2, 1), (0, -1))):  # side: z right; front: x to the viewer's right = -x
                ox = 110 + ki * cw * 2 + vi * cw + cw // 2; oy = ri * ch + ch - 14
                d.line([(ox - 60, oy), (ox + 60, oy)], fill=(60, 70, 90))
                for n, a, b in segs:
                    d.line([(ox + sgn * a[ax] * S, oy - a[1] * S), (ox + sgn * b[ax] * S, oy - b[1] * S)], fill=color(n), width=2)
            d.text((110 + ki * cw * 2 + 4, ri * ch + 4), f"t{k['t']} {k['ease']}", fill=(160, 160, 160))
    img.save(os.path.join(out, f'{uid}.png'))


if __name__ == '__main__':
    doc = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    only = sys.argv[3:]
    for uid, u in doc['units'].items():
        if not only or uid in only:
            draw_unit(uid, u, out); print(out, uid)

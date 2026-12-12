# R5 P5E animation pass: shared finishing step for the pose-table generators (M-ANIM, GFX-5, GFX-2).
# finish(doc) runs on a generated table just before it is written:
#   - attack clips get the shape the motion critic asked for: 2 anticipation poses, a 1-frame smear just
#     before contact, the contact key, and 2 to 3 recovery poses before the ready pose.
#   - every unit without a 'hurt' clip gets an additive flinch (creeps flinch when hit).
# Timing (P = one pose period, 1 / poseHz; H = hitAt or releaseAt):
#   anticipation 1 at H - 2.5 P, anticipation 2 (the coil) at H - 1.5 P, smear at H - 0.5 P, contact at H.
#   Pose stepping shows a key inside each held pose, so each of these shows for one pose period, and the
#   smear shows for the last held pose before contact (the contact key breaks the hold).
# Sources: Williams, "The Animator's Survival Kit" (anticipation, breakdown, follow-through and settle);
#   the smear frame as used in limited 2D animation (one stretched in-between on the fastest frame).
# The step is idempotent: a clip that already has a smear key is left alone.
import copy

SMEAR = 'smear'


def _P(u, doc):
    hz = u.get('poseHz') or doc.get('poseHz') or doc.get('fps') or 12
    return 1.0 / hz


def _joint_names(u):
    return [j['name'] for j in u['rig']['joints']]


def _pose_of(k, base, names):
    p = {}
    kp = k.get('pose') or {}
    for j in names:
        if j in kp:
            p[j] = list(kp[j])
        elif j in base:
            p[j] = list(base[j])
    return p


def _root_of(k, base_root):
    r = dict(base_root or {})
    r.update(k.get('root') or {})
    return r


def _mix(a, b, w):
    return a + (b - a) * w


def _blend_pose(pa, pb, w, names):
    out = {}
    for j in names:
        va, vb = pa.get(j), pb.get(j)
        if va is None and vb is None:
            continue
        va = va or [0.0, 0.0, 0.0]
        vb = vb or [0.0, 0.0, 0.0]
        out[j] = [round(_mix(x, y, w), 1) for x, y in zip(va, vb)]
    return out


def _blend_root(ra, rb, w):
    out = {}
    for f in set(ra) | set(rb):
        out[f] = round(_mix(ra.get(f, 0.0), rb.get(f, 0.0), w), 4)
    return out


def _new_key(like, t, ease, ref, pose, root, wpos=None, fps=12):
    """A key with the same fields as `like` (grid, plannedFrame, ik, attach, weaponPos when present)."""
    k = {'t': round(t, 4), 'frame': None}
    if 'grid' in like:
        k['grid'] = int(round(t * fps))
    if 'plannedFrame' in like:
        k['plannedFrame'] = int(round(t * fps))
    k['ref'] = ref
    k['ease'] = ease
    if root:
        k['root'] = root
    if pose:
        k['pose'] = pose
    if wpos is not None:
        k['weaponPos'] = [round(a, 3) for a in wpos]
    for f in ('ik', 'attach'):
        if f in like:
            k[f] = copy.deepcopy(like[f])
    return k


def _wpos(k, fallback):
    return k.get('weaponPos', fallback)


def shape_attack(u, c, doc):
    H = c.get('hitAt', c.get('releaseAt'))
    if H is None or c.get('loop'):
        return False
    keys = c['keys']
    if any(str(k.get('ref', '')).startswith(SMEAR) for k in keys):
        return False
    P = _P(u, doc)
    fps = doc.get('fps') or 12
    names = _joint_names(u)
    base, base_root = c.get('base') or {}, c.get('baseRoot') or {}
    hit_i = next((i for i, k in enumerate(keys) if abs(k['t'] - H) < 1e-3), None)
    if hit_i is None or hit_i == 0:
        return False
    ready, contact = keys[0], keys[hit_i]
    pre = keys[1:hit_i]
    coil = pre[-1] if pre else ready
    early = pre[-2] if len(pre) >= 2 else None
    wdef = ready.get('weaponPos') or contact.get('weaponPos')
    pr, pc, pi = (_pose_of(k, base, names) for k in (ready, coil, contact))
    rr, rc, ri = (_root_of(k, base_root) for k in (ready, coil, contact))
    t1, t2, ts = H - 2.5 * P, H - 1.5 * P, H - 0.5 * P
    if t1 < P - 1e-3:  # too short a windup for two anticipation poses at this pose rate
        return False
    # anticipation 1: the weight settles and starts the other way (an earlier authored key, else 55% of the coil)
    if early is not None:
        p1, r1, w1 = _pose_of(early, base, names), _root_of(early, base_root), _wpos(early, wdef)
    else:
        p1, r1 = _blend_pose(pr, pc, 0.55, names), _blend_root(rr, rc, 0.55)
        w1 = None if wdef is None else [_mix(a, b, 0.55) for a, b in zip(_wpos(ready, wdef), _wpos(coil, wdef))]
    r1 = dict(r1)
    r1['y'] = round(r1.get('y', 0.0) - 0.012, 4)  # a small dip: the unit sinks before it coils
    a1 = _new_key(early or coil, t1, 'out', 'anticipation 1: weight settles, the body starts away from the target', p1, r1, w1, fps)
    # anticipation 2: the coil, held as authored
    a2 = _new_key(coil, t2, coil.get('ease', 'inOut') if coil.get('ease') != 'step' else 'inOut',
                  'anticipation 2: ' + str(coil.get('ref', 'coil')).replace('impact', 'strike'), pc, rc, _wpos(coil, wdef) if wdef else None, fps)
    if 'easePow' in coil:
        a2['easePow'] = coil['easePow']
    # smear: one in-between most of the way to contact, the leading parts stretched past the line
    ps = _blend_pose(pc, pi, 0.7, names)
    for j in ps:
        if j.startswith(('upperArm', 'foreArm', 'hand', 'weapon', 'jaw', 'head')):
            vc, vi = pc.get(j, [0, 0, 0]), pi.get(j, [0, 0, 0])
            ps[j] = [round(_mix(x, y, 0.9), 1) for x, y in zip(vc, vi)]
    rs = _blend_root(rc, ri, 0.8)
    ws = None if wdef is None else [_mix(a, b, 0.85) for a, b in zip(_wpos(coil, wdef), _wpos(contact, wdef))]
    sm = _new_key(contact, ts, 'in', 'smear: one fast in-between, limbs stretched along the swing', ps, rs, ws, fps)
    sm['smear'] = True
    # recovery: keys after contact (skip the contact hold), before the closing ready key
    post = keys[hit_i + 1:]
    end = post[-1] if post else None
    mid = post[:-1]
    hold = [k for k in mid if k.get('ease') == 'step' or 'hold' in str(k.get('ref', '')).lower()]
    rec = [k for k in mid if k not in hold]
    for n, k in enumerate(rec):
        k['ref'] = f'recovery {n + 1}: ' + str(k.get('ref', '')).replace('impact', 'strike')
    if end is not None and len(rec) < 2:
        last = rec[-1] if rec else (hold[-1] if hold else contact)
        need = 2 - len(rec)
        gap = end['t'] - last['t']
        while need > 0 and gap < (need + 1) * P - 1e-3:
            need -= 1
        pl, pe = _pose_of(last, base, names), _pose_of(end, base, names)
        rl, re_ = _root_of(last, base_root), _root_of(end, base_root)
        added = []
        for n in range(need):
            w = (n + 1) / (need + 1)
            tr = last['t'] + gap * w
            pr2 = _blend_pose(pl, pe, w, names)
            rr2 = _blend_root(rl, re_, w)
            settle = n == need - 1
            for j in ('spine', 'chest'):
                if j in pr2:  # follow-through carries on past the line, the settle sinks back past ready
                    pr2[j][0] = round(pr2[j][0] + (-3.0 if settle else 4.0), 1)
            rr2['y'] = round(rr2.get('y', 0.0) - (0.008 if settle else 0.004), 4)
            wr2 = None if wdef is None else [_mix(a, b, w) for a, b in zip(_wpos(last, wdef), _wpos(end, wdef))]
            what = 'settle, weight back over the feet' if settle else 'follow-through, the swing carries on and slows'
            added.append(_new_key(last, tr, 'inOut', 'recovery: ' + what, pr2, rr2, wr2, fps))
        post = sorted(post[:-1] + added, key=lambda k: k['t']) + [end]
        n = 0
        for k in post[:-1]:
            if k in hold:
                continue
            n += 1
            k['ref'] = f'recovery {n}: ' + str(k['ref']).split(': ', 1)[-1] if str(k['ref']).startswith('recovery') else k['ref']
    c['keys'] = [ready, a1, a2, sm, contact] + post
    c['events'] = sorted(c['events'] + [dict(t=round(ts, 4), name='smear')], key=lambda e: e['t'])
    if 'grid' in ready:
        for e in c['events']:
            if 'grid' not in e:
                e['grid'] = int(round(e['t'] * fps))
    c['shape'] = 'R5 P5E: 2 anticipation, 1 smear, contact, 2-3 recovery (tools/anim/shape.py)'
    return True


def hurt_clip(u, doc):
    names = set(_joint_names(u))
    P = _P(u, doc)
    pose = {}
    for j, v in (('spine', [-8, 0, 0]), ('chest', [-10, 0, 0]), ('neck', [-6, 0, 0]), ('head', [-12, 0, 0]), ('jaw', [10, 0, 0])):
        if j in names:
            pose[j] = [float(a) for a in v]
    root = {'z': -0.03, 'pitch': -5.0, 'y': -0.01}
    # R5 P5E fix (motion critic): snap, hold, rebound, settle. A 1-pose snap that went straight back to rest
    # read as a twitch; the hold keeps the hit pose for a second pose period (so it shows at 30 and 60 fps),
    # and the small forward rebound past rest settles it (the impact, hold and overshoot of a hit reaction:
    # Williams, The Animator's Survival Kit, "takes"; follow-through and overlapping action).
    def scaled(f):
        return ({k: round(v * f, 4) for k, v in root.items()}, {j: [round(a * f, 3) for a in v] for j, v in pose.items()})
    hold_r, hold_p = scaled(0.85)
    reb_r, reb_p = scaled(-0.3)
    end = round(max(0.4, 4 * P), 4)
    keys = [
        {'t': 0.0, 'frame': None, 'ref': 'additive: zero', 'ease': 'out'},
        {'t': round(P, 4), 'frame': None, 'ref': 'flinch: the body snaps back from the hit (one pose period)', 'ease': 'out', 'root': root, 'pose': pose},
        {'t': round(2 * P, 4), 'frame': None, 'ref': 'hold: the hit pose holds one more pose period', 'ease': 'inOut', 'root': hold_r, 'pose': hold_p},
        {'t': round(3 * P, 4), 'frame': None, 'ref': 'rebound: the body springs forward a little past rest', 'ease': 'inOut', 'root': reb_r, 'pose': reb_p},
        {'t': end, 'frame': None, 'ref': 'additive: zero', 'ease': 'inOut'},
    ]
    return {'length': end, 'loop': False, 'measured': False, 'additive': True,
            'note': 'R5 P5E: creep flinch layered on top of any clip when it takes damage (tools/anim/shape.py).',
            'keys': keys, 'events': []}


def finish(doc):
    shaped, hurt = 0, 0
    for uid, u in doc['units'].items():
        for name, c in u['clips'].items():
            if name.startswith('attack') and shape_attack(u, c, doc):
                shaped += 1
        h = u['clips'].get('hurt')
        if h and 'R5 P5E' in (h.get('note') or ''):
            del u['clips']['hurt']   # made by an older hurt_clip: make it again
        if 'hurt' not in u['clips']:
            if 'hit' in u['clips'] and u['clips']['hit'].get('additive'):
                u['clips']['hurt'] = copy.deepcopy(u['clips']['hit'])
            else:
                u['clips']['hurt'] = hurt_clip(u, doc)
            hurt += 1
    return shaped, hurt


if __name__ == '__main__':
    # python3 -I games/hollow-crown/tools/anim/shape.py <table.json> [out.json]: shape a table made by another
    # generator (heroes-3 is written by tools/heroes3/make_heroes_3.mjs), in place unless out is given.
    import json, sys
    src = sys.argv[1]
    doc = json.load(open(src))
    print('shape.py: %d attack clips shaped, %d hurt clips added' % finish(doc))
    with open(sys.argv[2] if len(sys.argv) > 2 else src, 'w') as f:
        json.dump(doc, f, indent=1)

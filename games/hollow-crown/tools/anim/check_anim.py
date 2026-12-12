# Checks a pose table file (design/anim/*.json) against the format in design/anim/README.md.
# Run: python3 -I games/hollow-crown/tools/anim/check_anim.py [file ...]
import json, os, sys
HC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
EASE = {'linear', 'in', 'out', 'inOut', 'step'}
ROOT = {'y', 'z', 'pitch', 'yaw', 'roll'}
bad = 0
def err(*a):
    global bad; bad += 1; print('FAIL', *a)
for path in sys.argv[1:] or [f'{HC}/design/anim/units.json']:
    d = json.load(open(path)); n = 0
    for uid, u in d['units'].items():
        names = {j['name'] for j in u['rig']['joints']}
        for j in u['rig']['joints']:
            if j['parent'] is not None and j['parent'] not in names: err(uid, 'joint', j['name'], 'parent missing', j['parent'])
        for cid, c in u['clips'].items():
            n += 1; ks = c['keys']; L = c['length']
            for src in (c.get('base', {}),):
                for j in src:
                    if j not in names: err(uid, cid, 'base joint', j)
            prev = -1
            for k in ks:
                if not prev < k['t'] <= L + 1e-9: err(uid, cid, 'time order', k['t'])
                prev = k['t']
                if k['ease'] not in EASE: err(uid, cid, 'ease', k['ease'])
                if 'frame' not in k: err(uid, cid, 'no frame field', k['t'])
                for f in k.get('root', {}):
                    if f not in ROOT: err(uid, cid, 'root field', f)
                for j, v in k.get('pose', {}).items():
                    if j not in names: err(uid, cid, k['t'], 'joint', j)
                    if len(v) != 3 or any(abs(a) > 720 for a in v): err(uid, cid, k['t'], j, v)
            if ks[0]['t'] != 0: err(uid, cid, 'first key not at 0')
            # keys closer than one pose period are skipped by pose stepping (critic R0b motion 10), unless the
            # later key is an impact or release (the engine samples those on the frame that crosses them)
            hz = u.get('poseHz') or d.get('poseHz') or d.get('fps') or 12
            hits = {round(c[t], 3) for t in ('hitAt', 'releaseAt') if t in c} | {round(t, 3) for t in c.get('hits', [])}
            hits |= {round(e['t'], 3) for e in c['events'] if e['name'] in ('hit', 'release')}
            for a, b in zip(ks, ks[1:]):
                impact = round(b['t'], 3) in hits or str(b.get('ref', '')).lower().startswith(('impact', 'release'))
                if b['t'] - a['t'] < 1 / hz - 0.002 and not impact:
                    err(uid, cid, 'keys', a['t'], b['t'], f'closer than one pose period ({1 / hz:.3f} s at {hz} Hz)')
            if c['loop']:
                a, b = ks[0], ks[-1]
                if abs(b['t'] - L) > 1e-9 or a.get('pose') != b.get('pose') or a.get('root') != b.get('root'): err(uid, cid, 'loop not closed')
            for e in c['events']:
                if not 0 <= e['t'] <= L: err(uid, cid, 'event outside clip', e)
            for tag in ('hitAt', 'releaseAt'):
                if tag in c:
                    want = 'hit' if tag == 'hitAt' else 'release'
                    if not any(e['name'] == want and abs(e['t'] - c[tag]) < 1e-6 for e in c['events']): err(uid, cid, tag, 'has no matching event')
    print(path, len(d['units']), 'units', n, 'clips', 'OK' if not bad else f'{bad} problems')
sys.exit(1 if bad else 0)

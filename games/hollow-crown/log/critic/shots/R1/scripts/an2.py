# Unit fill vs ground, unit colours per unit, and a light/dark ring check round units (python3 -I an2.py <rawdir> names...)
import json, sys, os
import numpy as np
from collections import Counter
U0, UN = 140, 116
for n in sys.argv[2:]:
    d = json.load(open(os.path.join(sys.argv[1], n + '.json'))); w, h = d['w'], d['h']
    fin = np.array(d['fin'], dtype=np.uint8).reshape(h, w, 4)[..., :3].astype(int)
    key = (fin[..., 0] << 16) | (fin[..., 1] << 8) | fin[..., 2]
    ids = np.array(d['nor'], dtype=np.uint8).reshape(h, w, 4)[..., 3].astype(int)
    kind = {U0 + (u['i'] % UN): u['kind'] for u in d['units']}
    rows = []
    tot_int = tot_eq = 0
    for uid in np.unique(ids[ids >= U0]):
        m = ids == uid
        ys, xs = np.nonzero(m)
        inter = m.copy()
        inter[1:-1, 1:-1] = m[1:-1, 1:-1] & m[2:, 1:-1] & m[:-2, 1:-1] & m[1:-1, 2:] & m[1:-1, :-2]
        y0, y1, x0, x1 = max(ys.min() - 4, 0), min(ys.max() + 5, h), max(xs.min() - 4, 0), min(xs.max() + 5, w)
        win = np.zeros_like(m); win[y0:y1, x0:x1] = True
        gr = win & (ids == 1)
        gcols = set(key[gr].tolist())
        ic = key[inter]
        eq = int(np.isin(ic, list(gcols)).sum()) if len(ic) else 0
        tot_int += len(ic); tot_eq += eq
        rows.append((kind.get(int(uid), '?'), int(m.sum()), len(ic), eq, len(set(key[m].tolist()))))
    print(n, 'units', len(rows), 'interior px', tot_int, 'interior colour also in nearby ground', tot_eq, f'({100*tot_eq/max(tot_int,1):.0f}%)')
    for r in rows: print('   ', r)

# Grey (no hue) lit ground px: the grey outer pool step round unit lights (R1 finding 5 "grey annulus").
import sys, json, numpy as np
def oklab(rgb):
    c = rgb.astype(np.float64) / 255; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); R, G, B = c[..., 0], c[..., 1], c[..., 2]
    l = np.cbrt(0.4122214708*R + 0.5363325363*G + 0.0514459929*B); m = np.cbrt(0.2119034982*R + 0.6806995451*G + 0.1073969566*B); s = np.cbrt(0.0883024619*R + 0.2817188376*G + 0.6299787005*B)
    return np.stack([0.2104542553*l + 0.793617785*m - 0.0040720468*s, 1.9779984951*l - 2.428592205*m + 0.4505937099*s, 0.0259040371*l + 0.7827717662*m - 0.808675766*s], -1)
for d in sys.argv[1:]:
    for n in ['fight-live', 'ring-dusk', 'ring-night', 'ring-day']:
        j = json.load(open(f'{d}/{n}.json')); rd = lambda k: np.frombuffer(open(f'{d}/{n}.{k}.raw', 'rb').read(), np.uint8).reshape(j['h'], j['w'], 4)[::-1]
        rgb = rd('fin')[..., :3]; nr = rd('nrm'); lab = oklab(rgb); ids = nr[..., 3]; unit = (nr[..., 2] & 128) > 0
        g = (ids == 1) & ~unit; C = np.hypot(lab[..., 1], lab[..., 2]); grey = g & (C < 0.025) & (lab[..., 0] > 0.4)
        cols, cc = np.unique(rgb[grey].reshape(-1, 3), axis=0, return_counts=True)
        print(d.rsplit('/', 1)[1], n, 'grey lit ground px', int(grey.sum()), round(100 * grey.sum() / g.sum(), 2), '% of ground', ['#%02x%02x%02x:%d' % (*cols[k], cc[k]) for k in np.argsort(-cc)[:3]])
# Warm lit ground px (lamp pools) inside a flat 3x3 block of one colour (R1 finding 5: 43 to 49%), and pine (id 27) top colour share.
from numpy.lib.stride_tricks import sliding_window_view
for d in sys.argv[1:]:
    for n in ['ring-dawn', 'ring-day', 'ring-dusk', 'ring-night', 'fight-live', 'base-ember-night']:
        j = json.load(open(f'{d}/{n}.json')); rd = lambda k: np.frombuffer(open(f'{d}/{n}.{k}.raw', 'rb').read(), np.uint8).reshape(j['h'], j['w'], 4)[::-1]
        rgb = rd('fin')[..., :3]; nr = rd('nrm'); lab = oklab(rgb); ids = nr[..., 3]; unit = (nr[..., 2] & 128) > 0
        g = (ids == 1) & ~unit; lit = g & (lab[..., 1] > 0.015) & (lab[..., 2] > 0.03) & (lab[..., 0] > 0.45)
        k = rgb[..., 0].astype(np.int32) << 16 | rgb[..., 1].astype(np.int32) << 8 | rgb[..., 2]
        flat = (sliding_window_view(np.pad(k, 1, constant_values=-1), (3, 3)) == k[..., None, None]).all((-1, -2))
        p = ids == 27; pc = np.unique(k[p], return_counts=True)[1] if p.any() else np.array([0])
        print(d.rsplit('/', 1)[1], n, 'pool px', int(lit.sum()), 'in flat 3x3', round(100 * float(flat[lit].mean()), 1) if lit.any() else None, '| pine px', int(p.sum()), 'top colour', round(100 * pc.max() / max(1, p.sum()), 1), '% colours', len(pc))

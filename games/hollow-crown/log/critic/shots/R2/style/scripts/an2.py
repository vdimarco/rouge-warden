# Ring (id 11) colours, cream and magenta px; Hearthstone hot share; unit heights and colours in the live fight.
import sys, json, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from an import load, oklab
RAW = sys.argv[1]
for n in ['ring-dawn', 'ring-day', 'ring-dusk', 'ring-night']:
    j, f, nr, ed = load(n); rgb = f[..., :3]; lab = oklab(rgb); ids = nr[..., 3]; ring = ids == 11
    ys, xs = np.nonzero(ring)
    cols = np.unique(rgb[ring].reshape(-1, 3), axis=0)
    cream = ring & (lab[..., 0] > 0.85) & (lab[..., 2] > 0.03)
    mag = (lab[..., 1] > 0.06) & (lab[..., 2] < 0.0)
    # magenta within 2 px of the ring
    from numpy.lib.stride_tricks import sliding_window_view
    pad = np.pad(ring, 2); near = sliding_window_view(pad, (5, 5)).any((-1, -2))
    ground = (ids == 1) & ((nr[..., 2] & 128) == 0)
    # violet pool px on the ground near the ring box
    vio = ground & (lab[..., 1] > 0.02) & (lab[..., 2] < -0.02)
    # flatness: share of ring px inside a 3x3 block of one colour
    k = rgb[..., 0].astype(np.int32) << 16 | rgb[..., 1].astype(np.int32) << 8 | rgb[..., 2]
    kw = sliding_window_view(np.pad(k, 1, constant_values=-1), (3, 3)); flat = (kw == k[..., None, None]).all((-1, -2))
    print(n, dict(px=int(ring.sum()), box=[int(xs.min()), int(ys.min()), int(np.ptp(xs) + 1), int(np.ptp(ys) + 1)], fill=round(ring.sum() / ((np.ptp(xs) + 1) * (np.ptp(ys) + 1)), 3), colors=len(cols), cream=int(cream.sum()), magentaNear=int((mag & near).sum()), magentaRing=int((mag & ring).sum()), flat3=round(100 * float(flat[ring].mean()), 1), violetGround=int(vio.sum()), ringL=round(float(lab[ring][:, 0].mean()), 3), groundL=round(float(lab[ground][:, 0].mean()), 3)))
j, f, nr, ed = load('fight-live'); rgb = f[..., :3]; ids = nr[..., 3]; unit = (nr[..., 2] & 128) > 0
hs = []
for i in np.unique(ids[unit]):
    m = unit & (ids == i); ys, xs = np.nonzero(m)
    if m.sum() < 15: continue
    hs.append((int(i), int(np.ptp(ys) + 1), int(np.ptp(xs) + 1), int(len(np.unique(rgb[m].reshape(-1, 3), axis=0))), int(m.sum())))
print('fight units (id, h, w, colours, px):', sorted(hs, key=lambda t: -t[1]))
print('fight unit px share', round(100 * float(unit.mean()), 2))

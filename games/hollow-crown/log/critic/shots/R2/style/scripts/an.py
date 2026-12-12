# R2 CR-style frame metrics on raw low-res dumps from cap.cjs (final, normal, edges; bottom-up RGBA).
# python3 -B an.py <rawDir> [names...]
import sys, json, glob, os
import numpy as np
from PIL import Image
RAW = sys.argv[1]
REF = os.path.join(os.path.dirname(__file__), '../../../../../../refs/locked/style/A-01-battlefield.webp')
def srgb2lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def oklab(rgb):
    R, G, B = [srgb2lin(rgb[..., i].astype(np.float64)) for i in range(3)]
    l = np.cbrt(0.4122214708*R + 0.5363325363*G + 0.0514459929*B); m = np.cbrt(0.2119034982*R + 0.6806995451*G + 0.1073969566*B); s = np.cbrt(0.0883024619*R + 0.2817188376*G + 0.6299787005*B)
    return np.stack([0.2104542553*l + 0.793617785*m - 0.0040720468*s, 1.9779984951*l - 2.428592205*m + 0.4505937099*s, 0.0259040371*l + 0.7827717662*m - 0.808675766*s], -1)
def load(name):
    j = json.load(open(f'{RAW}/{name}.json')); w, h = j['w'], j['h']
    rd = lambda k: np.frombuffer(open(f'{RAW}/{name}.{k}.raw', 'rb').read(), np.uint8).reshape(h, w, 4)[::-1]
    return j, rd('fin'), rd('nrm'), rd('edg')
ref = Image.open(REF).convert('RGB').resize((427, 240), Image.LANCZOS).quantize(48, method=Image.Quantize.MEDIANCUT).convert('RGB')
refa = np.asarray(ref); refpal = oklab(np.unique(refa.reshape(-1, 3), axis=0))
def shares(lab):
    a, b = lab[..., 1], lab[..., 2]
    return dict(L=round(float(lab[..., 0].mean()), 3), green=round(100*float((a < -0.02).mean()), 1), warm=round(100*float(((a > 0.015) & (b > 0.015)).mean()), 1), violet=round(100*float(((a > 0.02) & (b < -0.02)).mean()), 1))
def aniso(rgb, mask):
    # colour changes between horizontal and vertical neighbours on masked px (both px in mask)
    k = rgb[..., 0].astype(np.int32) << 16 | rgb[..., 1].astype(np.int32) << 8 | rgb[..., 2]
    mh = mask[:, 1:] & mask[:, :-1]; mv = mask[1:, :] & mask[:-1, :]
    ch = ((k[:, 1:] != k[:, :-1]) & mh).sum() / max(1, mh.sum()); cv = ((k[1:, :] != k[:-1, :]) & mv).sum() / max(1, mv.sum())
    return round(float(ch), 3), round(float(cv), 3), round(float(ch / max(cv, 1e-6)), 2)
def fit(lab):
    d = np.sqrt(((lab.reshape(-1, 1, 3) - refpal.reshape(1, -1, 3)) ** 2).sum(-1)).min(1)
    return round(100 * float((d < 0.06).mean()), 1)
reflab = oklab(refa)
out = {'A-01': dict(shares=shares(reflab), aniso=aniso(refa, np.ones(refa.shape[:2], bool)), colors=int(len(np.unique(refa.reshape(-1, 3), axis=0))), nearBlack=round(100*float(((0.299*refa[...,0]+0.587*refa[...,1]+0.114*refa[...,2]) < 40).mean()), 1))}
names = sys.argv[2:] or sorted(os.path.basename(p)[:-5] for p in glob.glob(f'{RAW}/*.json') if os.path.basename(p).split('-')[0] in ('ring', 'base', 'fight') and '.' not in os.path.basename(p)[:-5])
for n in names:
    j, f, nr, ed = load(n); rgb = f[..., :3]; lab = oklab(rgb); ids = nr[..., 3]; unit = (nr[..., 2] & 128) > 0
    ground = (ids == 1) & ~unit
    luma = 0.299*rgb[..., 0] + 0.587*rgb[..., 1] + 0.114*rgb[..., 2]
    r = dict(time=j['st'], colors=int(len(np.unique(rgb.reshape(-1, 3), axis=0))), shares=shares(lab), nearBlack=round(100*float((luma < 40).mean()), 1), fitA01=fit(lab),
             groundAniso=aniso(rgb, ground), groundPx=round(100*float(ground.mean()), 1))
    gl = lab[ground]
    if len(gl): r['groundWarm'] = round(100*float(((gl[:, 1] > 0.015) & (gl[:, 2] > 0.015)).mean()), 1); r['groundL'] = round(float(gl[:, 0].mean()), 3)
    # objects: top ids by px with mean L and share of px at L > 0.85
    u, c = np.unique(ids[~unit], return_counts=True); top = []
    for i in u[np.argsort(-c)][:12]:
        m = (ids == i) & ~unit; L = lab[m][:, 0]
        cols, cc = np.unique(rgb[m].reshape(-1, 3), axis=0, return_counts=True)
        topc = ['#%02x%02x%02x %d' % (*cols[k], round(100*cc[k]/m.sum())) for k in np.argsort(-cc)[:4]]
        ys, xs = np.nonzero(m)
        top.append(dict(id=int(i), px=int(m.sum()), box=[int(xs.min()), int(ys.min()), int(xs.max()-xs.min()+1), int(ys.max()-ys.min()+1)], L=round(float(L.mean()), 3), hot=round(100*float((L > 0.85).mean()), 1), colors=topc))
    r['objects'] = top
    out[n] = r
print(json.dumps(out, indent=1))

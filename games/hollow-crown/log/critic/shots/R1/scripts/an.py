# CR-style R1 metrics on the low-res dumps of cap.cjs (python3 -I an.py <rawdir>)
import json, sys, os, math
import numpy as np
from collections import Counter
from PIL import Image
RAW = sys.argv[1] if len(sys.argv) > 1 else None
REFS = '/home/user/rouge-warden/games/hollow-crown/refs/locked'
U0, UN = 140, 116

def srgb2lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def oklab(rgb):
    r, g, b = [srgb2lin(rgb[..., i].astype(np.float64)) for i in range(3)]
    l = 0.4122214708*r + 0.5363325363*g + 0.0514459929*b
    m = 0.2119034982*r + 0.6806995451*g + 0.1073969566*b
    s = 0.0883024619*r + 0.2817188376*g + 0.6299787005*b
    l, m, s = np.cbrt(l), np.cbrt(m), np.cbrt(s)
    return np.stack([0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
                     1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
                     0.0259040371*l + 0.7827717662*m - 0.8086757660*s], -1)

def mood_stats(rgb):
    lab = oklab(rgb.reshape(-1, 3))
    L, a, b = lab[:, 0], lab[:, 1], lab[:, 2]
    return dict(meanL=round(float(L.mean()), 3), green=round(float((a < -0.02).mean() * 100), 1),
                warm=round(float(((a > 0.015) & (b > 0.015)).mean() * 100), 1),
                violet=round(float(((a > 0.02) & (b < -0.02)).mean() * 100), 1))

def load(name):
    d = json.load(open(os.path.join(RAW, name + '.json')))
    w, h = d['w'], d['h']
    A = lambda k: np.array(d[k], dtype=np.uint8).reshape(h, w, 4) if k in d else None
    return d, w, h, A('fin'), A('nor'), A('edg'), A('off'), A('raw')

def runs_colors(seq):
    out = set(); i = 0
    while i < len(seq):
        j = i
        while j < len(seq) and seq[j] == seq[i]: j += 1
        if seq[i] is not None and j - i >= 2: out.add(seq[i])
        i = j
    return out

def analyze(name):
    d, w, h, fin, nor, edg, off, raw = load(name)
    ids = nor[..., 3].astype(int)
    rgb = fin[..., :3]
    key = (rgb[..., 0].astype(int) << 16) | (rgb[..., 1].astype(int) << 8) | rgb[..., 2]
    res = {'scene': name, 'mood': d['mood'], 'time': round(d['time'] or 0, 1)}
    res['colors'] = int(len(np.unique(key)))
    res.update(mood_stats(rgb))
    kind = {U0 + (u['i'] % UN): u['kind'] for u in d['units']}
    # unit boxes
    heights = {}
    for uid in np.unique(ids[ids >= U0]):
        ys, xs = np.nonzero(ids == uid)
        if xs.min() <= 1 or ys.min() <= 1 or xs.max() >= w - 2 or ys.max() >= h - 2: continue
        heights.setdefault(kind.get(int(uid), '?'), []).append(int(ys.max() - ys.min() + 1))
    res['heights'] = {k: sorted(v) for k, v in heights.items()}
    # outline metric (ARCH 4.5): silhouette border pixel darker than inside neighbour and not lighter than ground
    lab = oklab(rgb.astype(float))
    L = lab[..., 0]
    sil = ok = equal = 0; inkint = 0; interior = 0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            u = ids[y, x]
            if u < U0: continue
            nb = [(x+1, y), (x-1, y), (x, y+1), (x, y-1)]
            if all(ids[yy, xx] == u for xx, yy in nb):
                interior += 1
                continue
            outs = [(xx, yy) for xx, yy in nb if ids[yy, xx] != u]
            ins = [(xx, yy) for xx, yy in nb if ids[yy, xx] == u]
            if not ins: continue
            sil += 1
            inL = max(L[yy, xx] for xx, yy in ins)
            gL = min(L[yy, xx] for xx, yy in outs)
            if L[y, x] < inL - 1e-6 and L[y, x] <= gL + 0.02: ok += 1
            if any(key[yy, xx] == key[y, x] for xx, yy in ins): equal += 1
    res['outline'] = f'{ok}/{sil} ({100*ok/max(sil,1):.1f}%), border==inside {equal}'
    # flagged by edges pass
    border = 0; flagged = 0
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            u = ids[y, x]
            if u < U0: continue
            if ids[y, x+1] == u and ids[y, x-1] == u and ids[y+1, x] == u and ids[y-1, x] == u: continue
            border += 1
            e = edg[y, x, 0]
            if 100 < e < 160: flagged += 1
    res['outline_flag'] = f'{flagged}/{border}'
    # pools
    if off is not None:
        okey = (off[..., 0].astype(int) << 16) | (off[..., 1].astype(int) << 8) | off[..., 2]
        shades = []
        for l in d['lights']:
            sx, sy = [round(v) for v in l['at']]
            if not (20 < sx < w - 20 and 20 < sy < h - 20): continue
            for ang in range(0, 360, 30):
                du, dv = math.cos(math.radians(ang)), math.sin(math.radians(ang))
                seq = []; same = 0; lit = 0
                for k in range(3, 70):
                    x, y = round(sx + du * k), round(sy + dv * k)
                    if not (0 <= x < w and 0 <= y < h): break
                    if ids[y, x] != 1 or edg[y, x, 0] > 0: seq.append(None); continue
                    unl = key[y, x] == okey[y, x]
                    same = same + 1 if unl else 0
                    if same >= 4: break
                    seq.append(None if unl else int(key[y, x]))
                    if not unl: lit += 1
                if lit < 6: continue
                shades.append(len(runs_colors(seq)))
        c = Counter(shades)
        res['pool_rays'] = dict(sorted(c.items()))
        res['pool_3or4'] = f'{sum(v for k,v in c.items() if k in (3,4))}/{len(shades)}'
        res['pool_median'] = sorted(shades)[len(shades)//2] if shades else None
        lit = key != okey
        res['lit_share'] = round(float(lit.mean() * 100), 1)
        # flat disc check: lit ground pixels whose colour equals their 8 neighbours (flat fill)
        g = (ids == 1) & lit
        flat = 0
        for y in range(1, h-1):
            for x in range(1, w-1):
                if g[y, x] and all(key[y+dy, x+dx] == key[y, x] for dy in (-1,0,1) for dx in (-1,0,1)): flat += 1
        res['pool_flat_share'] = round(100 * flat / max(int(g.sum()), 1), 1)
        # pool colour family
        lp = lab[lit & (ids == 1)]
        if len(lp):
            res['pool_amber'] = round(float(((lp[:,1] > 0.03) & (lp[:,2] > 0.05)).mean()*100), 1)
            res['pool_teal'] = round(float(((lp[:,1] < -0.04) & (lp[:,2] < 0.0)).mean()*100), 1)
            res['pool_violet'] = round(float(((lp[:,1] > 0.03) & (lp[:,2] < -0.05)).mean()*100), 1)
    # id histogram for large classes
    cnt = Counter(ids.ravel().tolist())
    res['ids_top'] = cnt.most_common(8)
    # water: albedo/material? use colour: light outline pixels (L>0.85) next to id change
    bright = L > 0.85
    edge_bright = 0
    for y in range(1, h-1):
        for x in range(1, w-1):
            if bright[y, x] and ids[y, x] < U0 and (ids[y, x+1] != ids[y, x] or ids[y, x-1] != ids[y, x] or ids[y+1, x] != ids[y, x] or ids[y-1, x] != ids[y, x]):
                edge_bright += 1
    res['bright_edge_px'] = edge_bright
    # ground texture: run length of equal colours along rows on id 1
    runs = []
    for y in range(h):
        x = 0
        while x < w:
            if ids[y, x] != 1: x += 1; continue
            j = x
            while j < w and ids[y, j] == 1 and key[y, j] == key[y, x]: j += 1
            runs.append(j - x); x = j
    runs = np.array(runs)
    res['ground_run_mean'] = round(float(runs.mean()), 2) if len(runs) else None
    res['ground_run_px_ge8'] = round(float(runs[runs >= 8].sum() / max(runs.sum(), 1) * 100), 1) if len(runs) else None
    # dither: share of pixels differing from all 4 neighbours on ground
    return res

def refstats(f, size=(427, 240)):
    im = Image.open(f).convert('RGB').resize(size, Image.BOX)
    a = np.array(im)
    return mood_stats(a)

if __name__ == '__main__':
    names = [n[:-5] for n in sorted(os.listdir(RAW)) if n.endswith('.json')]
    for n in names:
        print(json.dumps(analyze(n)))
    for f in ['style/A-01-battlefield.webp', 'style/B-05-creep-clash.webp', 'style/C-01-battlefield.webp', 'places/mood-1-dawn.webp', 'places/mood-2-day.webp', 'places/mood-3-dusk.webp', 'places/mood-4-night.webp']:
        print('REF', f, refstats(os.path.join(REFS, f)))

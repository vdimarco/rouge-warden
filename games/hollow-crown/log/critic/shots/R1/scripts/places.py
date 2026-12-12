# G1 place shots vs locked place images: colours, 3x3 blocks, mood stats, palette fit (ref quantised to 48), side-by-side sheets.
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from an import oklab, mood_stats
G = '/home/user/rouge-warden/games/hollow-crown'
OUT = G + '/log/critic/shots/R1'
PAIRS = [
 ('place-crownfall-dusk', 'locked/places/mood-3-dusk.webp'),
 ('place-crownscar-dusk', 'locked/places/lane-crownscar-dusk.webp'),
 ('place-old-causeway-day', 'locked/places/lane-causeway-day.webp'),
 ('place-reedmarch-night', 'locked/places/lane-reedmarch-night.webp'),
 ('place-silverrun-night', 'locked/places/river-silverrun-moonlit.webp'),
 ('place-wellstone-ford-dawn', 'places/river-wellstone-ford-dawn.webp'),
 ('place-ashfern-wood-day', 'locked/places/jungle-ashfern-day.webp'),
 ('place-kilnmoor-ruins-day', 'locked/places/jungle-kilnmoor-day.webp'),
 ('place-glowcap-hollow-night', 'locked/places/jungle-glowcap-night.webp'),
 ('place-shardfen-night', 'locked/places/jungle-shardfen-night.webp'),
 ('place-cinder-hollow-night', 'locked/places/lair-cinder-hollow.webp'),
 ('place-kilnreach-night', 'locked/places/base-kilnreach-night.webp'),
 ('place-mossvault-night', 'locked/places/base-mossvault-night.webp'),
 ('mood-dawn-A-01', 'locked/places/mood-1-dawn.webp'),
 ('mood-day-A-01', 'locked/places/mood-2-day.webp'),
 ('mood-dusk-A-01', 'locked/places/mood-3-dusk.webp'),
 ('mood-night-A-01', 'locked/places/mood-4-night.webp'),
]
def lowres(im):
    a = np.array(im.convert('RGB'))
    return a[1::3, 1::3][:240, :427], a
def blocks(a):
    h, w = a.shape[0] // 3 * 3, a.shape[1] // 3 * 3
    b = a[:h, :w].reshape(h // 3, 3, w // 3, 3, 3)
    same = (b == b[:, :1, :, :1, :]).all(axis=(1, 3, 4))
    return float(same.mean() * 100)
rows = []
sheets = []
for ours, ref in PAIRS:
    im = Image.open(f'{G}/log/shots/g1/{ours}.png')
    lr, full = lowres(im)
    rim = Image.open(f'{G}/refs/{ref}').convert('RGB')
    r = np.array(rim.resize((427, 240), Image.BOX))
    q = rim.resize((427, 240), Image.BOX).quantize(48, method=Image.MEDIANCUT).convert('RGB')
    pal = np.unique(np.array(q).reshape(-1, 3), axis=0)
    pl = oklab(pal.astype(float))
    ol = oklab(lr.reshape(-1, 3).astype(float))
    dist = np.sqrt(((ol[:, None, :] - pl[None, :, :]) ** 2).sum(-1)).min(1)
    fit = float((dist < 0.06).mean() * 100)
    rl = oklab(r.reshape(-1, 3).astype(float))
    ourpal = oklab(np.unique(lr.reshape(-1, 3), axis=0).astype(float))
    cov = float((np.sqrt(((rl[:, None, :] - ourpal[None, :, :]) ** 2).sum(-1)).min(1) < 0.06).mean() * 100)
    ncol = len(np.unique(lr.reshape(-1, 3), axis=0))
    row = dict(shot=ours, ref=ref, colors=ncol, uniform3x3=round(blocks(full), 1), fit_to_ref=round(fit, 1), ref_covered=round(cov, 1), ours=mood_stats(lr), refm=mood_stats(r))
    rows.append(row); print(json.dumps(row))
    sheets.append((ours, im.resize((640, 360), Image.NEAREST), rim.resize((640, 360), Image.LANCZOS)))
for k in range(0, len(sheets), 3):
    part = sheets[k:k + 3]
    S = Image.new('RGB', (1280, 360 * len(part)), 'black')
    dr = ImageDraw.Draw(S)
    for i, (n, a, b) in enumerate(part):
        S.paste(a, (0, i * 360)); S.paste(b, (640, i * 360)); dr.text((6, i * 360 + 4), n + '  (ours | ref)', fill=(255, 255, 0))
    S.save(f'{OUT}/cmp-places-{k // 3 + 1}.jpg', quality=85)
json.dump(rows, open(f'{OUT}/scripts/places.json', 'w'), indent=1)

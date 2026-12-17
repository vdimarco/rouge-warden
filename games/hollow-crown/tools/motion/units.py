# Motion references for units (creeps, a camp monster, the boss).
# Steps (run from any folder, python3 -I):
#   units.py base            crop one view per unit from its sheet onto flat slate (local, no fal)
#   units.py single          nano-banana/edit: one clean figure per unit from the sheet (fal)
#   units.py video [unit]    kling v2.1 image-to-video, one 5 s clip per action (fal)
#   units.py cut [unit]      12 fps frames, best cycle, contact sheet webp + 360px webm
# The jobs table below holds every prompt. Raw files: refs/_raw/motion/units/ (ignored).
import json, os, subprocess, sys, glob, shutil
import numpy as np
from PIL import Image, ImageDraw

HC = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = f'{HC}/refs/_raw/motion/units'
OUT = f'{HC}/refs/motion/units'
FAL = f'{HC}/tools/fal.mjs'
BG = (96, 104, 120)  # the sheets' flat slate

STYLE = ('3D rendered as crisp pixel art, low resolution, clean 1px dark outline, '
         'toon banded shading, no blur, no glow haze')
LOCK = ('Camera locked, completely static camera, no zoom, no pan, no cut. '
        'Plain flat slate grey background stays empty. The character stays in the center of the frame. '
        'Keep the same pixel art look, colours and design in every frame.')

UNITS = {
  'barkling': dict(role='Veilwood melee creep', sheet='refs/locked/units/barkling-sheet.webp', box=(282, 178, 505, 432),
    look='a small mossy tree-stump creature with stubby legs, a round bark shield on one arm and glowing teal sap cracks',
    acts=dict(idle='breathes slowly in place, the moss top and shield arm bob gently, a calm loop',
              walk='walks in place with a waddling step cycle, legs alternating, shield held in front, it does not move across the frame',
              attack='bashes forward with its bark shield in one strong shove, then returns to its stance',
              death='is hit, staggers back, cracks along the teal sap lines and topples over, then lies still')),
  'sparkslinger': dict(role='Emberhold ranged creep', sheet='refs/locked/units/sparkslinger-sheet.webp', box=(282, 140, 520, 448),
    look='a small hooded youth with a red scarf, a leather cord sling and a glowing ember in one hand',
    acts=dict(idle='breathes slowly in place, scarf ends sway, the ember flickers, a calm loop',
              walk='walks in place, arms swinging, scarf trailing, it does not move across the frame',
              attack='whirls the cord sling over its head once and flings a small hard ember forward, then lowers the arm',
              death='is hit, recoils, drops the sling and falls to the ground, the ember goes out, then lies still')),
  'bellows-ram': dict(role='Emberhold siege creep', sheet='refs/locked/units/bellows-ram-sheet.webp', box=(540, 125, 770, 432),
    look='a round clay kiln on four short legs with a glowing fire mouth and a chimney, a small hooded stoker pushing it from behind',
    acts=dict(idle='stands in place, the fire mouth glows brighter and dimmer, square smoke puffs rise from the chimney, the stoker breathes',
              walk='plods in place, four legs stepping, the stoker pushes, smoke puffs, it does not move across the frame',
              attack='the stoker pumps the bellows, the kiln rocks back and spits one glowing coal shot from the fire mouth, recoils, settles',
              death='cracks apart, the fire mouth goes dark, the kiln breaks into clay chunks and the stoker falls, smoke stops')),
  'thornback': dict(role='small camp monster', sheet='refs/locked/units/thornback-sheet.webp', box=(248, 155, 508, 418),
    look='a dark spiny boar with amber-tipped quills, red eyes and pale tusks',
    acts=dict(idle='breathes in place, quills rise and settle, it snorts and shifts its weight, a calm loop',
              walk='trots in place, four legs in a step cycle, it does not move across the frame',
              attack='lowers its head and gores forward with its tusks, quills flare up, then steps back',
              death='is hit, squeals, rolls onto its side, quills flatten, then lies still')),
  'cindermaw': dict(role='boss', sheet='refs/units/cindermaw-sheet.webp', box=(255, 125, 520, 452),
    look='a huge lava turtle-beast with a cracked black shell glowing with orange lava seams, a fiery mane and one pale curved crystal shard on its back',
    note='Sheet not locked: view 2 shows the shard in two pieces. Ask for one single crescent shard.',
    acts=dict(idle='breathes heavily in place, lava seams pulse brighter and dimmer, the mane flickers, a slow loop',
              run='lumbers in place with a heavy four-leg stride, it does not move across the frame',
              attack='rears up and slams both front claws down, sparks and embers burst at its feet, then settles',
              cast='roars, the crystal shard on its back flares bright, lava seams blaze, a ring of embers bursts outward, then fades',
              hit_death='flinches from two hits, then sags, the lava seams go dark one by one and it collapses to the ground, still')),
}

def sh(*a, **k):
    print('$', ' '.join(a)); return subprocess.run(a, check=True, **k)

def base():
    os.makedirs(f'{RAW}/base', exist_ok=True)
    for u, d in UNITS.items():
        im = Image.open(f'{HC}/{d["sheet"]}').convert('RGB')
        crop = im.crop(d['box']); w, h = crop.size
        side = int(max(w, h) * 1.45)
        can = Image.new("RGB", (side, side), tuple(np.median(np.asarray(crop)[:6, :6].reshape(-1, 3), 0).astype(int)))
        can.paste(crop, ((side - w) // 2, int(side * 0.86) - h))
        can.resize((768, 768), Image.NEAREST).save(f'{RAW}/base/{u}.png')
        print('base', u)

def fal(model, job, outdir, name):
    sh('node', FAL, model, '-j', json.dumps(job), outdir, name)

def single():
    for u, d in UNITS.items():
        p = (f'Show only one {d["look"]} ({d["role"]}) from this sheet, as a single full-body figure in three-quarter '
             f'side view facing right, centered with wide empty margins, on a plain flat slate grey background with only '
             f'a small dark contact shadow. {STYLE}. No text, no other figures. {d.get("note", "")}')
        fal('fal-ai/nano-banana/edit', {'prompt': p, 'image_urls': [f'file:{HC}/{d["sheet"]}', f'file:{RAW}/base/{u}.png'], 'num_images': 2},
            f'{RAW}/single', u)

def video(only=None):
    for u, d in UNITS.items():
        if only and u != only: continue
        start = f'{RAW}/single/{u}.png'
        if not os.path.exists(start): start = f'{RAW}/base/{u}.png'
        for a, motion in d['acts'].items():
            if os.path.exists(f'{RAW}/{u}-{a}-0.mp4'): continue
            p = f'The {d["look"]} {motion}. {LOCK} {STYLE}.'
            fal('fal-ai/kling-video/v2.1/standard/image-to-video',
                {'prompt': p, 'image_url': f'file:{start}', 'duration': '5',
                 'negative_prompt': 'camera movement, zoom, pan, background change, blur, smooth painting, extra characters, text'},
                RAW, f'{u}-{a}')

LOOPS = {'idle', 'walk', 'run'}

def frames(mp4, dst):
    shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst)
    sh('ffmpeg', '-v', 'error', '-i', mp4, '-vf', 'fps=12', f'{dst}/%03d.png')
    return sorted(glob.glob(f'{dst}/*.png'))

def small(p):
    return np.asarray(Image.open(p).convert('L').resize((96, 96), Image.BILINEAR), np.float32)

def pick(files, act):
    # Loops: the span [i, j) whose end frame best matches its start (8 to 24 frames).
    # One-shots: from the first frame that moves to the frame after which nothing moves.
    f = [small(p) for p in files]; n = len(f)
    if act in LOOPS:
        # Every span's end-to-start error; keep the shortest span whose error is near the best one.
        sp = [(float(np.abs(f[i] - f[j]).mean()), j - i, i, j) for i in range(0, max(1, n - 8)) for j in range(i + 8, min(n, i + 25))]
        lo = min(s[0] for s in sp)
        ok = [s for s in sp if s[0] <= lo * 1.25 + 0.3]
        _, _, i, j = min(ok, key=lambda s: (s[1], s[0]))
        return i, j - 1
    d = [float(np.abs(f[k + 1] - f[k]).mean()) for k in range(n - 1)]
    thr = max(0.6, 0.15 * max(d))
    mv = [k for k, v in enumerate(d) if v > thr]
    if not mv: return 0, n - 1
    return max(0, mv[0] - 1), min(n - 1, mv[-1] + 2)

def contact(files, a, b, title, out):
    sel = files[a:b + 1]
    tw = 192; cols = min(8, len(sel)); rows = (len(sel) + cols - 1) // cols
    W, H = cols * tw, rows * (tw + 16) + 22
    sheet = Image.new('RGB', (W, H), (24, 26, 34)); dr = ImageDraw.Draw(sheet)
    dr.text((6, 5), title, fill=(230, 230, 230))
    for k, p in enumerate(sel):
        im = Image.open(p).convert('RGB'); s = tw / max(im.size)
        im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
        x, y = (k % cols) * tw, 22 + (k // cols) * (tw + 16)
        sheet.paste(im, (x + (tw - im.width) // 2, y))
        dr.text((x + 4, y + tw + 2), f'f{a + k + 1:03d}', fill=(255, 210, 120))
    if max(W, H) > 1024:
        s = 1024 / max(W, H); sheet = sheet.resize((int(W * s), int(H * s)), Image.LANCZOS)
    sheet.save(out, 'WEBP', quality=82)

def webm(fdir, a, b, out):
    for crf in (36, 42, 48):
        sh('ffmpeg', '-v', 'error', '-y', '-framerate', '12', '-start_number', str(a + 1), '-i', f'{fdir}/%03d.png',
           '-frames:v', str(b - a + 1), '-vf', 'scale=360:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-b:v', '0',
           '-crf', str(crf), '-pix_fmt', 'yuv420p', '-an', out)
        if os.path.getsize(out) < 600_000: return

def cut(only=None):
    os.makedirs(OUT, exist_ok=True); res = json.load(open(f'{OUT}/cycles.json')) if os.path.exists(f'{OUT}/cycles.json') else {}
    for u, d in UNITS.items():
        if only and u != only: continue
        for act in d['acts']:
            mp4 = f'{RAW}/{u}-{act}-0.mp4'
            if not os.path.exists(mp4): print('missing', mp4); continue
            fdir = f'{RAW}/frames/{u}-{act}'; files = frames(mp4, fdir)
            a, b = pick(files, 'walk' if act == 'run' else act)
            name = act.replace('_', '-')
            contact(files, a, b, f'{u} {name}  cycle f{a + 1:03d}-f{b + 1:03d} of {len(files)} @12fps', f'{OUT}/{u}-{name}.webp')
            webm(fdir, a, b, f'{OUT}/{u}-{name}.webm')
            res[f'{u}-{name}'] = {'first': a + 1, 'last': b + 1, 'of': len(files), 'loop': act in LOOPS or act == 'run'}
    json.dump(res, open(f'{OUT}/cycles.json', 'w'), indent=1)

if __name__ == '__main__':
    cmd = sys.argv[1]; arg = sys.argv[2] if len(sys.argv) > 2 else None
    if cmd in ('base', 'single'): globals()[cmd]()
    else: globals()[cmd](arg)

# Turn one motion video into a frame cycle, a numbered contact sheet and a small webm.
# python3 -I process.py <video.mp4> <loop|once> <out_dir> <unit-action> [--range a-b]
#   loop: idle, run, walk. Finds the frame pair that matches best (the cycle closes there).
#   once: attack, cast, hit-death. Takes the frames from the first motion to rest.
#   --range a-b forces the cycle frames (1-based, at 12 fps) after you look at the sheet.
# Writes <out_dir>/<unit-action>.webp (sheet) and <unit-action>.webm (360 px wide, under 600 KB),
# and prints one JSON line: {"unit_action", "frames", "first", "last", "kind", "score"}.
import json, os, subprocess, sys, tempfile
from PIL import Image, ImageChops, ImageDraw, ImageStat

FPS = 12

def extract(video, tmp):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vf', f'fps={FPS}', os.path.join(tmp, 'f%04d.png')], check=True)
    names = sorted(n for n in os.listdir(tmp) if n.endswith('.png'))
    return [os.path.join(tmp, n) for n in names]

def small(path):
    return Image.open(path).convert('L').resize((64, 64), Image.BILINEAR)

def diff(a, b):
    return ImageStat.Stat(ImageChops.difference(a, b)).mean[0]

def find_loop(sm):
    # Period by autocorrelation: for each lag L (6..36 frames), the mean difference between
    # frame k and frame k+L over the clip. Take the shortest lag within 15% of the best, so a
    # double cycle is not picked. Then start where frame i and i+L match best (skip 3 stiff frames).
    n = len(sm)
    lags = {}
    for L in range(6, min(37, n - 4)):
        ks = range(min(3, n - L - 1), n - L)
        lags[L] = sum(diff(sm[k], sm[k + L]) for k in ks) / len(ks)
    if not lags:
        return 0, n - 1, 0.0
    lo = min(lags.values())
    L = min(l for l, v in lags.items() if v <= lo * 1.15 + 0.05)
    starts = range(min(3, n - L - 1), n - L)
    i = min(starts, key=lambda k: diff(sm[k], sm[k + L]))
    motion = sum(diff(sm[k], sm[k + 1]) for k in range(n - 1)) / max(1, n - 1)
    return i, i + L - 1, round(lags[L] / max(motion, 1e-6), 3)

def find_once(sm):
    n = len(sm)
    steps = [diff(sm[k], sm[k + 1]) for k in range(n - 1)]
    peak = max(steps) if steps else 0
    thr = max(0.6, peak * 0.12)
    moving = [k for k, s in enumerate(steps) if s > thr]
    if not moving:
        return 0, n - 1, 0.0
    a = max(0, moving[0] - 1)
    b = min(n - 1, moving[-1] + 2)
    return a, b, round(peak, 2)

def sheet(frames, first, last, out, title):
    sel = frames[first:last + 1]
    # Crop every tile to the union box of the moving character (background = corner colour).
    box = None
    for p in sel:
        im = Image.open(p).convert('RGB')
        bg = Image.new('RGB', im.size, im.getpixel((2, 2)))
        m = ImageChops.difference(im, bg).convert('L').point(lambda v: 255 if v > 28 else 0)
        bb = m.getbbox()
        if bb:
            box = bb if box is None else (min(box[0], bb[0]), min(box[1], bb[1]), max(box[2], bb[2]), max(box[3], bb[3]))
    W, H = Image.open(sel[0]).size
    if box is None:
        box = (0, 0, W, H)
    pad = 12
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad))
    w0, h0 = box[2] - box[0], box[3] - box[1]
    tw = 180 if w0 <= h0 else 240
    th = round(h0 * tw / w0)
    cols = min(8, len(sel))
    rows = (len(sel) + cols - 1) // cols
    head = 22
    can = Image.new('RGB', (cols * tw, rows * (th + 16) + head), (12, 12, 18))
    d = ImageDraw.Draw(can)
    d.text((6, 5), title, fill=(230, 230, 230))
    for k, p in enumerate(sel):
        im = Image.open(p).convert('RGB').crop(box).resize((tw, th), Image.LANCZOS)
        x, y = (k % cols) * tw, head + (k // cols) * (th + 16)
        can.paste(im, (x, y))
        d.text((x + 4, y + th + 2), f'#{first + k + 1}', fill=(255, 220, 120))
    can.thumbnail((1024, 1024))
    can.save(out, 'WEBP', quality=82)

def webm(frames, first, last, out):
    tmp = tempfile.mkdtemp()
    for k, p in enumerate(frames[first:last + 1]):
        os.link(p, os.path.join(tmp, f'c{k:04d}.png'))
    for crf in (34, 40, 48, 56):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', os.path.join(tmp, 'c%04d.png'),
                        '-vf', 'scale=360:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', str(crf),
                        '-pix_fmt', 'yuv420p', '-an', out], check=True)
        if os.path.getsize(out) < 600 * 1024:
            break

def main():
    video, kind, out_dir, name = sys.argv[1:5]
    forced = None
    if '--range' in sys.argv:
        a, b = sys.argv[sys.argv.index('--range') + 1].split('-')
        forced = (int(a) - 1, int(b) - 1)
    os.makedirs(out_dir, exist_ok=True)
    tmp = tempfile.mkdtemp()
    frames = extract(video, tmp)
    sm = [small(p) for p in frames]
    if forced:
        first, last, score = forced[0], forced[1], None
    elif kind == 'loop':
        first, last, score = find_loop(sm)
    else:
        first, last, score = find_once(sm)
    title = f'{name}  {kind}  frames {first + 1}-{last + 1} of {len(frames)} at {FPS} fps'
    sheet(frames, first, last, os.path.join(out_dir, name + '.webp'), title)
    webm(frames, first, last, os.path.join(out_dir, name + '.webm'))
    print(json.dumps({'unit_action': name, 'kind': kind, 'frames': len(frames), 'first': first + 1, 'last': last + 1, 'score': score}))

main()

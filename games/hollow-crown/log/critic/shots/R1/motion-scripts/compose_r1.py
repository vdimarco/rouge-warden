# Contact sheets from the stepped match capture (low-res frames, one tick each).
# 1) the player's hero (Brannoc) around his Q and W casts: clip name per frame.
# 2) a creep drawn in its attack clip while it travels (> 0.1 tiles a tick).
import json, sys, os
from PIL import Image, ImageDraw
R = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/'
tag = sys.argv[1] if len(sys.argv) > 1 else '2'
info = json.load(open(R + 'raw' + tag + '/match-info.json'))
def frame(k):
    d = json.load(open(R + 'raw%s/m-%03d.json' % (tag, k)))
    w, h = d['w'], d['h']
    im = Image.frombytes('RGBA', (w, h), bytes(d['data'])).transpose(Image.FLIP_TOP_BOTTOM).convert('RGB')
    return im
def sheet(rows, name, S=4, box=48, cols=10):
    tiles = []
    for k, cx, cy, label in rows:
        im = frame(k)
        c = im.crop((int(cx) - box // 2, int(cy) - box + 8, int(cx) + box // 2, int(cy) + 8)).resize((box * S, box * S), Image.NEAREST)
        t = Image.new('RGB', (box * S, box * S + 14), (20, 22, 31)); t.paste(c, (0, 14))
        ImageDraw.Draw(t).text((2, 1), label, fill=(255, 210, 120)); tiles.append(t)
    W = min(cols, len(tiles)); H = (len(tiles) + cols - 1) // cols
    out = Image.new('RGB', (W * (box * S + 2), H * (box * S + 16)), (10, 10, 14))
    for i, t in enumerate(tiles): out.paste(t, ((i % cols) * (box * S + 2), (i // cols) * (box * S + 16)))
    out.save(R + name, optimize=True); print(name, out.size, os.path.getsize(R + name))
fr = info['frames']
pid = info['start']['player']['id']
ev = [e for e in info['events'] if e.get('type') in ('cast', 'castStart')]
print('events types', sorted(set(e['type'] for e in info['events'])))
rows = []
for k, f in enumerate(fr):
    u = next((u for u in f['units'] if u['id'] == pid), None)
    if u: rows.append((k, u['p'][0], u['p'][1], 't%d %s %.2f' % (f['tick'], u['clip'], u['time'])))
# player frames: every 2nd frame over the window
sheet(rows[::2][:40], 'motion-brannoc-casts-x4.png')
# creeps in attack clip while travelling
prev = {}
cands = []
for k, f in enumerate(fr):
    for u in f['units']:
        p = prev.get(u['id'])
        if p and u['clip'].startswith('attack') and ((u['x'] - p[0]) ** 2 + (u['z'] - p[1]) ** 2) ** 0.5 > 0.1 and 24 < u['p'][0] < f['cam']['lowRes'][0] - 24 and 48 < u['p'][1] < f['cam']['lowRes'][1] - 8:
            cands.append((k, u['id'], u['model']))
        prev[u['id']] = (u['x'], u['z'])
print('attack-clip travel frames on screen', len(cands), cands[:10])
if cands:
    from collections import Counter
    uid = Counter(c[1] for c in cands).most_common(1)[0][0]
    ks = [c[0] for c in cands if c[1] == uid]
    rr = []
    for k in range(max(0, ks[0] - 6), min(len(fr), ks[-1] + 6)):
        u = next((u for u in fr[k]['units'] if u['id'] == uid), None)
        if u: rr.append((k, u['p'][0], u['p'][1], 't%d %s %.2f' % (fr[k]['tick'], u['clip'], u['time'])))
    sheet(rr[:30], 'motion-creep-attack-slide-x4.png', S=4, box=40)

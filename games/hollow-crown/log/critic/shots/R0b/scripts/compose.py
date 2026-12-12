# Compose CR-motion R0b sheets: viewer key poses next to the locked sheets, in-game crops over time.
import json, sys
from PIL import Image, ImageDraw
R = '/home/user/rouge-warden/games/hollow-crown/'
OUT = R + 'log/critic/shots/R0b/'
RAW = OUT + 'raw/'
def sheet(ref, tags, name, label):
    refim = Image.open(R + ref).convert('RGB')
    tiles = []
    for t in tags:
        s = Image.open(RAW + 'stick-' + t + '.png').convert('RGB'); m = Image.open(RAW + 'model-' + t + '.png').convert('RGB')
        c = Image.new('RGB', (296, 149 + 223 + 14), (20, 20, 20)); c.paste(s, (0, 14)); c.paste(m, (0, 163))
        ImageDraw.Draw(c).text((4, 1), t, fill=(255, 255, 255)); tiles.append(c)
    W = max(refim.width, 296 * len(tiles)); H = refim.height + 386 + 16
    out = Image.new('RGB', (W, H), (10, 10, 10)); out.paste(refim, (0, 16)); ImageDraw.Draw(out).text((4, 2), label, fill=(255, 255, 0))
    for i, c in enumerate(tiles): out.paste(c, (i * 296, refim.height + 16))
    out.save(OUT + name)
sheet('refs/locked/heroes-2/mirrow-poses.webp', ['mirrow-idle-0.000', 'mirrow-run-0.000', 'mirrow-attackA-0.472', 'mirrow-castE-0.167', 'mirrow-castE-0.350'], 'motion-mirrow-sheet-vs-viewer.png', 'top: refs/locked/heroes-2/mirrow-poses.webp (panels 1 crouch, 2 run, 3 lunge); bottom: anim viewer idle@0, run@0, attackA@0.4725 (sheet panels 1-3), castE keys')
sheet('refs/locked/heroes-1/brannoc-sheet.webp', ['brannoc-idle-0.000', 'brannoc-attackA-0.000', 'brannoc-attackA-0.583'], 'motion-brannoc-sheet-vs-viewer.png', 'top: refs/locked/heroes-1/brannoc-sheet.webp; bottom: anim viewer idle@0, attackA@0 and attackA@0.583 (hit)')
info = json.load(open(RAW + 'game-info.json'))
def crops(scene, uid, k0, k1, name, half=22, z=5):
    fr = info[scene]['frames']; tiles = []
    for k in range(k0, k1):
        d = json.load(open(RAW + '%s-%03d.json' % (scene, k)))
        w, h, px = d['w'], d['h'], d['data']
        img = Image.frombytes('RGBA', (w, h), bytes(px)).transpose(Image.FLIP_TOP_BOTTOM).convert('RGB')
        u = [u for u in fr[k]['units'] if u['id'] == uid][0]
        x, y = int(round(u['p'][0])), int(round(u['p'][1]))
        c = img.crop((x - half, y - 2 * half + 6, x + half, y + 6)).resize((2 * half * z, 2 * half * z), Image.NEAREST)
        ImageDraw.Draw(c).text((2, 2), 't%d %s %.2f' % (fr[k]['tick'], u['clip'], u['time']), fill=(255, 255, 0))
        tiles.append(c)
    cols = 6; rows = (len(tiles) + cols - 1) // cols; S = 2 * half * z
    out = Image.new('RGB', (cols * S, rows * S), (0, 0, 0))
    for i, c in enumerate(tiles): out.paste(c, ((i % cols) * S, (i // cols) * S))
    out.save(OUT + name)
for a in sys.argv[1:]:
    sc, uid, k0, k1, nm = a.split(':'); crops(sc, int(uid), int(k0), int(k1), nm)

import json
from PIL import Image, ImageDraw
d = json.load(open('/tmp/claude-0/s/880271028283/scratchpad/grip.json'))
S = 8  # screen px per low-res px
tiles = []
for e in d:
    k = e['k'] * S
    for view in ('front', 'side'):
        im = Image.new('RGB', (34 * S, 34 * S), (20, 22, 31)); g = ImageDraw.Draw(im)
        for x, y, z, c in sorted(e['pts'], key=lambda p: p[3]):
            u = (x if view == 'front' else z) * k + 17 * S; v = 31 * S - y * k
            col = [(110, 110, 120), (255, 80, 80), (255, 210, 60)][c]
            g.rectangle([u - 1, v - 1, u + 1, v + 1], fill=col)
        for i in range(0, 34 * S, S): g.line([(i, 31 * S), (i, 31 * S + 3)], fill=(60, 60, 70))
        g.text((4, 4), '%s %s@%.2f %s (grid: 1 low-res px)' % (e['id'], e['clip'], e['t'], view), fill=(255, 210, 120))
        tiles.append(im)
W = 4; H = (len(tiles) + W - 1) // W
out = Image.new('RGB', (W * 34 * S, H * 34 * S), (0, 0, 0))
for i, t in enumerate(tiles): out.paste(t, ((i % W) * 34 * S, (i // W) * 34 * S))
out.save('/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/motion-grips-real-models.png', optimize=True)
print(out.size)

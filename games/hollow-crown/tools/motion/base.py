# Cut one clean character from a locked sheet onto a flat background.
# Used as the first frame for image-to-video when nano-banana/edit is not available.
# python3 -I base.py <sheet> <x0,y0,x1,y1> <pool_y> <out.png> [--flip]
# pool_y: sheet row below which teal pool pixels are painted over (feet stay).
import sys
from PIL import Image

BG = (30, 33, 50)

def main():
    src, box, pool_y, out = sys.argv[1], [int(v) for v in sys.argv[2].split(',')], int(sys.argv[3]), sys.argv[4]
    flip = '--flip' in sys.argv
    im = Image.open(src).convert('RGB')
    x0, y0, x1, y1 = box
    crop = im.crop(box)
    px = crop.load()
    w, h = crop.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            dark_bg = r < 44 and g < 46 and b < 66 and b > r
            pool = (y + y0) >= pool_y and g > r + 25 and b > r + 15
            if dark_bg or pool:
                px[x, y] = BG
    if flip:
        crop = crop.transpose(Image.FLIP_LEFT_RIGHT)
    # Square canvas, character centered, a margin for run and attack motion.
    side = int(max(w, h) * 1.35)
    can = Image.new('RGB', (side, side), BG)
    can.paste(crop, ((side - w) // 2, int(side * 0.88) - h))
    can = can.resize((768, 768), Image.NEAREST)
    can.save(out)

main()

"""python3 sheet.py <shots dir> <kind[,kind]> <out.jpg> [cols]: contact sheet from sheet.js shots (side row above three-quarter row per pose)."""
import sys, glob, os
from PIL import Image
d, kinds, out = sys.argv[1:4]; cols = int(sys.argv[4]) if len(sys.argv) > 4 else 7
names = [os.path.basename(f)[:-6] for k in kinds.split(',') for f in sorted(glob.glob(os.path.join(d, k + '_*_s.jpg')))]
rows = -(-len(names) // cols); W, H = 400, 440; im = Image.new('RGB', (cols * W, rows * 2 * H), (20, 20, 24))
for i, n in enumerate(names):
    for j, t in enumerate('sq'): im.paste(Image.open(os.path.join(d, f'{n}_{t}.jpg')), ((i % cols) * W, (i // cols * 2 + j) * H))
im.save(out, quality=86); print(out, im.size)

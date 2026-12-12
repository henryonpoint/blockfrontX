# contact sheet: python3 tools/montage.py out.png pattern... (tiles of 320x180 with labels)
import sys, glob, os
from PIL import Image, ImageDraw
out = sys.argv[1]; files = []
for p in sys.argv[2:]: files += sorted(glob.glob(p))
W, H, C = 320, 180, 4
rows = (len(files) + C - 1) // C
sheet = Image.new('RGB', (W * C, H * rows), (20, 20, 20))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((W, H))
    x, y = (i % C) * W, (i // C) * H
    sheet.paste(im, (x, y)); d.text((x + 4, y + 4), os.path.basename(f)[:-4], fill=(255, 255, 0))
sheet.save(out)

# coverage contact sheet: python3 tools/cover_sheet.py shots/cover.json out.png [pose]
# draws every weapon's view model silhouette (white) for one pose (hip, ads, reload or sprint) with the centre
# disk (red) and, for hip, the crosshair disk (yellow); labels carry the covered shares
import sys, json
from PIL import Image, ImageDraw
data = json.load(open(sys.argv[1])); out = sys.argv[2]; pose = sys.argv[3] if len(sys.argv) > 3 else 'hip'
GW, GH, S, C = 240, 135, 1, 6
keys = [k for k in data if pose in data[k]]
rows = (len(keys) + C - 1) // C
sheet = Image.new('RGB', (GW * C, (GH + 14) * rows), (20, 20, 20))
d = ImageDraw.Draw(sheet)
for i, k in enumerate(keys):
    r = data[k][pose]; m = r['mask']
    im = Image.new('RGB', (GW, GH), (40, 60, 80)); px = im.load()
    for y in range(GH):
        for x in range(GW):
            if m[y * GW + x] == '1': px[x, GH - 1 - y] = (235, 235, 235)
    dd = ImageDraw.Draw(im)
    cx, cy = GW / 2, GH / 2
    rr = 0.04 * GH; dd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(255, 40, 40))
    if pose != 'ads':
        rr = 0.15 * GH; dd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(255, 220, 0))
    x0, y0 = (i % C) * GW, (i // C) * (GH + 14)
    sheet.paste(im, (x0, y0 + 14))
    bad = (pose == 'ads' and (r['c'] > 0.25 or r['up'] > 0.02) and not r['scoped']) or (pose != 'ads' and r['hc'] > 0.0)
    d.text((x0 + 3, y0 + 1), f"{k} c{r['c']} up{r['up']} hc{r['hc']} a{r['all']}", fill=(255, 90, 90) if bad else (255, 255, 0))
sheet.save(out)

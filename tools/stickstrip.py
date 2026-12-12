# Draw puppet joint frames (shots/puppet.json from tools/tests/puppet_strip.mjs) as stick figure strips, side view
# (z right, y up) above front view (x right, y up), one row per clip. python3 tools/stickstrip.py out.png
import json, sys
from PIL import Image, ImageDraw
D = json.load(open('shots/puppet.json'))
bones = [(0,1),(1,2),(2,3),(3,4),(2,5),(5,6),(6,7),(2,8),(8,9),(9,10),(0,11),(11,12),(12,13),(0,14),(14,15),(15,16)]
left = {5,6,7,11,12,13}
S, cw, ch = 56, 64, 120
n = max(len(v) for v in D.values())
img = Image.new('RGB', (70 + n * cw, len(D) * ch * 2), (250, 250, 248)); d = ImageDraw.Draw(img)
for r, (name, frames) in enumerate(D.items()):
    for view in (0, 1):
        oy = (r * 2 + view) * ch
        d.text((4, oy + 4), name + (' side' if view == 0 else ' front'), fill=(0, 0, 0))
        d.line([(70, oy + ch - 10), (70 + n * cw, oy + ch - 10)], fill=(200, 200, 200))
        for i, f in enumerate(frames):
            ox = 70 + i * cw + cw // 2
            P = lambda j: (ox + (f[j][2] if view == 0 else f[j][0]) * S, oy + ch - 10 - f[j][1] * S)
            for a, b in bones:
                col = (40, 90, 200) if (b in left) else (200, 60, 40) if b in (8,9,10,14,15,16) else (30, 30, 30)
                d.line([P(a), P(b)], fill=col, width=2)
            d.ellipse([P(4)[0] - 4, P(4)[1] - 4, P(4)[0] + 4, P(4)[1] + 4], outline=(0, 0, 0))
            g = (ox + (f[18][2] if view == 0 else f[18][0]) * S, oy + ch - 10 - f[18][1] * S)
            d.rectangle([g[0] - 2, g[1] - 2, g[0] + 2, g[1] + 2], fill=(0, 150, 0))
img.save(sys.argv[1])

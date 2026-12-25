# art/in-app.png (투명 배경 도트 그림) → 앱 안에서 쓰는 작은 로고(src/ui/logo.js).
# 여백을 잘라 내고, 칸마다 가장 많이 나온 색 하나만 남겨서 줄인다 — 섞인 색이 없어야 도트 가장자리가 또렷하다.
# 쓰는 법: python3 art/make_logo.py art/in-app.png src/ui/logo.js [미리보기.png]
import base64, io, sys
import numpy as np
from PIL import Image
src, out_js = sys.argv[1:3]
im = Image.open(src).convert('RGBA')
im = im.crop(im.split()[3].point(lambda v: 255 if v > 128 else 0).getbbox())
side = max(im.size)
sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
sq.paste(im, ((side - im.size[0]) // 2, (side - im.size[1]) // 2))
N, COLORS = 144, 24
pal = sq.convert('RGB').quantize(COLORS, method=Image.FASTOCTREE, dither=Image.NONE)
idx = np.array(pal)
idx[np.array(sq)[:, :, 3] < 128] = COLORS  # 투명
table = np.array(pal.getpalette()[:COLORS * 3], dtype=np.uint8).reshape(-1, 3)
out = np.zeros((N, N, 4), dtype=np.uint8)
edge = np.linspace(0, side, N + 1).round().astype(int)
for y in range(N):
    for x in range(N):
        c = np.bincount(idx[edge[y]:edge[y + 1], edge[x]:edge[x + 1]].ravel(), minlength=COLORS + 1).argmax()
        if c < COLORS:
            out[y, x] = (*table[c], 255)
small = Image.fromarray(out, 'RGBA')
buf = io.BytesIO()
small.save(buf, 'PNG', optimize=True)
uri = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
open(out_js, 'w').write('// art/in-app.png 을 art/make_logo.py 로 줄여 만든 앱 안 로고 (손으로 고치지 말 것)\nexport const LOGO = "%s";\n' % uri)
if len(sys.argv) > 3:
    small.resize((N * 2, N * 2), Image.NEAREST).save(sys.argv[3])
print(len(buf.getvalue()), 'bytes,', len({tuple(p) for p in out.reshape(-1, 4)}), 'colours')

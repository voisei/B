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
N = 144
px = np.array(sq).astype(np.int64)
# 비슷한 색끼리 한 통에 담는다 (채널마다 16단계). 통의 대표색은 그 통에 든 색의 평균.
bucket = (px[:, :, 0] >> 4) << 8 | (px[:, :, 1] >> 4) << 4 | (px[:, :, 2] >> 4)
bucket[px[:, :, 3] < 128] = 4096  # 투명
flat = bucket.ravel()
counts = np.bincount(flat, minlength=4097)
table = np.zeros((4097, 3))
for ch in range(3):
    table[:, ch] = np.bincount(flat, weights=px[:, :, ch].ravel(), minlength=4097) / np.maximum(counts, 1)
out = np.zeros((N, N, 4), dtype=np.uint8)
edge = np.linspace(0, side, N + 1).round().astype(int)
for y in range(N):
    for x in range(N):
        cell = bucket[edge[y]:edge[y + 1], edge[x]:edge[x + 1]].ravel()
        values, n = np.unique(cell, return_counts=True)
        c = values[n.argmax()]
        if c < 4096:
            out[y, x] = (*table[c].round().astype(np.uint8), 255)
small = Image.fromarray(out, 'RGBA')
buf = io.BytesIO()
small.save(buf, 'PNG', optimize=True)
uri = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
open(out_js, 'w').write('// art/in-app.png 을 art/make_logo.py 로 줄여 만든 앱 안 로고 (손으로 고치지 말 것)\nexport const LOGO = "%s";\n' % uri)
if len(sys.argv) > 3:
    small.resize((N * 2, N * 2), Image.NEAREST).save(sys.argv[3])
print(len(buf.getvalue()), 'bytes,', len({tuple(p) for p in out.reshape(-1, 4)}), 'colours')

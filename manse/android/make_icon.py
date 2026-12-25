# 런처 아이콘: 노란 바탕에 하얀 고양이 얼굴, 분홍 반짝이 하나
import math, sys
from PIL import Image, ImageDraw
out = sys.argv[1]
K = 4
N = 432 * K
img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
INK, WHITE, PINK = (17, 17, 17, 255), (255, 255, 255, 255), (230, 72, 154, 255)
p = lambda *xy: [v * K for v in xy]
def head(grow, fill):
    cx, cy, rx, ry = 216, 236, 84 + grow, 70 + grow
    d.ellipse(p(cx - rx, cy - ry, cx + rx, cy + ry), fill=fill)
    g = grow * 1.6
    d.polygon(p(138 - g, 212, 146 - g * .6, 132 - g, 208 + g * .4, 176 - g * .3), fill=fill)
    d.polygon(p(294 + g, 212, 286 + g * .6, 132 - g, 224 - g * .4, 176 - g * .3), fill=fill)
head(9, INK)
head(0, WHITE)
d.polygon(p(156, 190, 158, 156, 184, 176), fill=PINK)   # 귀 안쪽
d.polygon(p(276, 190, 274, 156, 248, 176), fill=PINK)
for x in (184, 248):                                   # 눈
    d.ellipse(p(x - 9, 222, x + 9, 248), fill=INK)
    d.ellipse(p(x - 1, 226, x + 5, 233), fill=WHITE)
d.polygon(p(207, 254, 225, 254, 216, 264), fill=PINK)   # 코
d.arc(p(200, 256, 216, 278), 20, 160, fill=INK, width=4 * K)   # 입
d.arc(p(216, 256, 232, 278), 20, 160, fill=INK, width=4 * K)
for sx in (-1, 1):                                     # 수염
    for dy in (-6, 8):
        d.line(p(216 + sx * 44, 262, 216 + sx * 78, 262 + dy), fill=INK, width=3 * K)
cx, cy, R, r = 314, 122, 26, 7                         # 반짝이
pts = []
for i in range(8):
    a = math.pi / 4 * i - math.pi / 2
    rad = R if i % 2 == 0 else r
    pts += [(cx + rad * math.cos(a)) * K, (cy + rad * math.sin(a)) * K]
d.polygon(pts, fill=PINK)
img.resize((432, 432), Image.LANCZOS).save(out)

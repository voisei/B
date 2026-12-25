# 런처 아이콘: art/app-icon.png 을 적응형 아이콘 전경(432px)으로 만든다.
# 그림을 가운데로 옮기고, 동그랗게 잘려도 고양이가 안 잘리게 줄인다. 바깥은 그림 바탕색으로 채운다.
# 쓰는 법: python3 android/make_icon.py art/app-icon.png android/tree/res/mipmap-xxxhdpi/ic_launcher_fg.png  → 바탕색을 출력
import sys
from PIL import Image
src, out = sys.argv[1:3]
im = Image.open(src).convert('RGB')
bg = im.getpixel((6, 6))
dark = im.convert('L').point(lambda v: 255 if v < 40 else 0)  # 검은 외곽선만 (어두운 바탕색은 빼고) 잡아 고양이 크기를 잰다
l, t, r, b = dark.getbbox()
SIZE, SAFE = 432, 264            # 432px 중 가운데 지름 264px 원은 어떤 기기에서도 보인다
scale = (SAFE * 0.96) / max(r - l, b - t)   # 그림의 긴 쪽을 원 지름에 거의 맞춘다 (귀퉁이의 별·꼬리가 원에 닿기 직전)
w, h = round(im.size[0] * scale), round(im.size[1] * scale)
art = im.resize((w, h), Image.LANCZOS)
cx, cy = (l + r) / 2 * scale, (t + b) / 2 * scale
canvas = Image.new('RGB', (SIZE, SIZE), bg)
canvas.paste(art, (round(SIZE / 2 - cx), round(SIZE / 2 - cy)))
canvas.save(out)
print('#ff%02x%02x%02x' % bg)

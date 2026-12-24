#!/usr/bin/env python3
"""후한 13주 세력도(189년 음력 7월). 휴대폰 화면에 맞춘 세로 두루마리 석 장을 만든다.

    python3 map/make_map.py   ->  map/out/세력도 1 지도.png, 세력도 2 낙양.png, 세력도 3 천하.png (폭 1080)

바탕 그림은 base.webp, 주 경계는 provinces.json (voisei/Han_Rewritten 형세도의 SVG 좌표, 1880x1881).
경위도에서 좌표를 구할 때는 낙양 기준으로
    x = 1034 + 64.7 * (경도 - 112.45),  y = 608 - 76.6 * (위도 - 34.62)
글과 지도는 흰 바탕의 페이지로 짜서 Chromium 으로 찍고, 장마다 한지 바탕 그림 bg1~3.webp 위에 올린다.
글꼴은 cards/fonts 에 없으면 내려받는다.
"""
import json
import os
import re
import subprocess
import tempfile

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "out")
FONT_DIR = os.path.join(HERE, "..", "cards", "fonts")
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONTS = {                       # CSS 이름: (파일, 내려받을 폴더, 굵기)
    "Title": ("EastSeaDokdo-Regular.ttf", "eastseadokdo/", 400),
    "Brush": ("JejuHallasan-Regular.ttf", "jejuhallasan/", 400),
    "Hanja": ("YujiBoku-Regular.ttf", "yujiboku/", 400),
    "Body": ("GowunBatang-Regular.ttf", "gowunbatang/", 400),
    "Body ": ("GowunBatang-Bold.ttf", "gowunbatang/", 700),
}
PAGE_W = 528                    # 페이지 폭(CSS px). 2배로 찍고 둘레 12px 을 더해 1080 이 된다 (한지의 찢긴 테두리 안쪽)
SCALE, MARGIN = 2, 12
MAP_W = PAGE_W - 40             # 지도 폭(CSS px)
SIZE = (1880, 1881)             # 지도 좌표계
INSET = (640, 255, 1060, 650)   # 중원 확대도가 보여 주는 범위 (x, y, 폭, 높이)

# ── 주 ───────────────────────────────────────────────────────────────────────
# id: (한글, 한자, 물감 색, 전도에서의 자리와 큰 글씨 여부, 확대도에서의 자리)
PROV = {
    "sarye": ("사례", "司隸", (238, 150, 140), (782, 706, False), (872, 722)),
    "yeju": ("예주", "豫州", (246, 222, 120), (1226, 752, False), (1200, 752)),
    "yeonju": ("연주", "兗州", (150, 195, 236), (1268, 548, False), (1296, 512)),
    "seoju": ("서주", "徐州", (247, 176, 128), (1492, 712, False), (1508, 706)),
    "cheongju": ("청주", "靑州", (150, 214, 170), (1578, 436, False), (1612, 398)),
    "giju": ("기주", "冀州", (240, 196, 120), (1240, 384, False), (1346, 346)),
    "yuju": ("유주", "幽州", (196, 172, 226), (1590, 140, True), (1560, 300)),
    "byeongju": ("병주", "幷州", (176, 208, 150), (905, 345, True), (868, 330)),
    "ryangju": ("양주", "涼州", (164, 188, 218), (372, 392, True), None),
    "ikju": ("익주", "益州", (226, 192, 124), (545, 1030, True), None),
    "hyeongju": ("형주", "荊州", (160, 212, 162), (940, 1040, True), (900, 856)),
    "yangju": ("양주", "揚州", (218, 172, 220), (1387, 1052, True), (1622, 792)),
    "gyoji": ("교지", "交趾", (146, 182, 220), (869, 1490, True), None),
}

# ── 지도 위에 놓는 것들 ────────────────────────────────────────────────────────
# 표지: 軍 군대를 쥔 장수 / 牧 주목·자사·태수 / 賊 반군 / 才 재야·다음 세대
# (표지, x, y, 이름, 글자 놓는 쪽)
MARKS_MAIN = [
    ("牧", 1290, 206, "유우", "left"), ("軍", 1413, 203, "공손찬", "right"),
    ("賊", 506, 527, "한수·마등", "below"), ("牧", 499, 860, "유언", "right"),
    ("牧", 1066, 1101, "손견", "right"), ("牧", 607, 1649, "사섭", "right"),
]
MARKS_INSET = [
    ("軍", 943, 566, "동탁", "left"), ("軍", 1092, 566, "정원·여포", "right"), ("軍", 736, 619, "황보숭", "below"),
    ("牧", 1416, 609, "도겸", "right"), ("才", 1277, 440, "유비", "right"), ("才", 1118, 652, "순욱·곽가", "right"),
    ("才", 1423, 537, "제갈량", "right"), ("才", 1316, 767, "손책·손권", "right"), ("才", 1325, 850, "주유", "right"),
    ("才", 1562, 864, "육의", "right"),
]
CAPITAL = (1034, 608)
# 도적 떼: (cx, cy, rx, ry, 기울기, 이름, 확대도에서 글자 x, y)
UNREST = [
    (966, 443, 50, 64, 0, "백파적", 966, 364),
    (1128, 386, 44, 100, -10, "흑산적", 1190, 318),
    (1455, 526, 104, 58, -18, "황건 잔당", 1484, 454),
    (506, 527, 120, 78, -24, "", 0, 0),
]
TRIBES = [("선비", 930, 66), ("오환", 1330, 60), ("남흉노", 800, 215), ("강", 236, 660), ("산월", 1380, 1225)]
RIVERS = [("황하", 548, 300), ("장강", 742, 992)]
CITIES = [("장안", 806, 637), ("업", 1173, 482), ("완", 1039, 734), ("양양", 1014, 809)]

# ── 둘째·셋째 장 ──────────────────────────────────────────────────────────────
COURT = [
    ("황실", "<b>유변</b> 황제 · <b>하태후</b> 임조 · <b>유협</b> 진류왕"),
    ("외척", "<b>하진</b> 대장군 · <b>하묘</b> 거기장군 · <b>무양군</b> · <b>하씨</b>"),
    ("환관", "<b>장양 · 조충 · 곽승 · 단규 · 필람 · 하운 · 손장</b>"),
    ("사족", "<b>원외</b> 태부 · <b>원소 · 원술 · 조조 · 순우경</b>"),
    ("조정", "<b>노식 · 왕윤 · 진림 · 순유 · 유표 · 가후</b>*"),
    ("휘하", "<b>오광 · 장장</b> 하진의 부곡 · <b>민공</b> 하남 속리"),
    ("그 밖", "<b>초선</b> 왕윤 부중 · <b>아란</b> 장락궁 · <b>사마의</b>*"),
]
COURT_NOTE = "외척과 사족은 환관을 뿌리 뽑으려 하고, 환관은 태후의 비호에 매달린다. 결정은 임조한 태후의 몫이다."
ARMY = ("軍", "도성 밖의 군대", [
    ("동탁", "하동", "병주목에 임명되고도 부임하지 않고, 서량군을 쥔 채 낙양을 엿본다. 휘하에 이각 · 곽사 · 화웅, 명마 적토."),
    ("정원", "하내", "병주군을 거느린 기도위. 주부 여포."),
    ("황보숭", "부풍", "좌장군. 정병 3만을 거느리고 조정에 충직하다."),
    ("공손찬", "우북평", "항로교위. 백마의종을 이끌며 유우와 사이가 벌어지고 있다."),
])
REALM = [
    ("牧", "지방의 주목과 태수", [
        ("유우", "유주목", "오환을 회유해 북방을 안정시켰다. 종친 가운데 명망이 가장 높다."),
        ("유언", "익주목", "조정의 힘이 약해질수록 익주를 제 땅으로 굳힌다."),
        ("손견", "장사태수", "형주 남부의 반란을 눌렀다. 처자는 수춘에 산다."),
        ("도겸", "서주자사", "서주의 황건 잔당을 몰아내 한숨 돌렸다."),
        ("사섭", "교지태수", "도성에서 가장 먼 남쪽 끝을 다스린다."),
    ]),
    ("賊", "조정의 손을 떠난 곳", [
        ("양주", "涼州", "한수 · 마등의 반군. 올봄 진창에서 패한 뒤 내분 중."),
        ("병주", "", "백파적과 남흉노가 날뛰고, 자사는 싸우다 죽었다."),
        ("기주 서쪽", "", "장연의 흑산적. 조정은 벼슬을 주어 달랜다."),
        ("청주 · 서주", "", "다시 일어난 황건 무리."),
    ]),
    ("才", "재야와 다음 세대", [
        ("유비 · 관우 · 장비", "", "청주 고당 일대의 말단 관리*"),
        ("순욱 · 곽가", "", "영천. 스물일곱과 스무 살, 아직 출사 전."),
        ("손책 · 손권 · 주유", "", "수춘과 여강. 열다섯, 여덟, 열다섯 살."),
        ("제갈량 · 육의", "", "낭야와 오군. 아홉 살, 일곱 살."),
    ]),
]
FOOT = "* 소재는 추정"

CSS = """
:root{
  /* 하얀 한지에 먹, 주마다 옅은 물감, 인주 한 점. 한지는 찍은 뒤에 깐다. 한 장에 한 덩어리씩 위에서 아래로 읽는다. */
  --ink:#131210; --soft:#3d3a35; --faint:#77726a; --seal:#a23a2c;
  --title:"Title",cursive; --brush:"Brush",serif; --hanja:"Hanja",serif; --body:"Body",serif;
}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
.sheet{width:528px;padding:36px 20px 32px;color:var(--ink);font-family:var(--body);word-break:keep-all}
.head{display:flex;align-items:center;gap:14px;padding:0 10px 12px}
.stamp{flex:none;width:62px;height:62px;border-radius:7px;background:var(--seal);color:#fff;font:400 42px/62px var(--hanja);text-align:center;filter:url(#rough)}
.head small{display:block;font:400 15px/1 var(--hanja);letter-spacing:.34em;color:var(--soft)}
.head h1{margin:13px 0 0;font:400 66px/.86 var(--title);white-space:nowrap}
.when{margin:0;padding:9px 10px 0;border-top:4px double var(--ink);font-size:17.5px;color:var(--soft)}
.when b{color:var(--ink)}
.run{display:flex;align-items:baseline;justify-content:space-between;padding:0 10px 10px;border-bottom:4px double var(--ink);font:400 17px/1 var(--hanja);letter-spacing:.3em}
.run span{font:400 16px/1 var(--body);letter-spacing:0;color:var(--soft)}
h2{display:flex;align-items:center;gap:10px;margin:26px 10px 12px;font:400 31px/1 var(--brush)}
h2 em{font:400 17px/1 var(--hanja);letter-spacing:.2em;color:var(--faint)}
h2 .rule{flex:1;height:3px;background:var(--ink);border-radius:2px;filter:url(#rough)}
.bd{flex:none;display:inline-block;width:34px;height:34px;font:400 24px/31px var(--hanja);text-align:center;border:2.5px solid var(--ink);filter:url(#rough)}
.bd.k軍,.bd.k賊{background:var(--ink);color:#fff}
.bd.k牧,.bd.k才{background:#fff;color:var(--ink)}
.bd.k賊,.bd.k才{border-radius:50%}
.bd.k軍,.bd.k牧{border-radius:5px}
.bd.k京{background:var(--seal);border-color:var(--seal);color:#fff;border-radius:6px}
.map{display:block;width:100%;border:2.5px solid var(--ink)}
.map text{paint-order:stroke;stroke:#fff;stroke-linejoin:round}
.pv{font-family:var(--brush);fill:var(--ink)}
.pv.dim{fill:#5d5952}
.ph{font-family:var(--hanja);fill:var(--faint)}
.nm{font-family:var(--brush);fill:var(--ink)}
.tr{font-family:var(--body);font-weight:700;fill:var(--faint)}
.un{font-family:var(--brush);fill:var(--ink)}
.bh{font-family:var(--hanja);stroke:none!important}
.legend{display:flex;flex-wrap:wrap;gap:8px 16px;margin:14px 10px 0;font-size:17.5px;align-items:center}
.legend span{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.legend .bd{width:26px;height:26px;font-size:18px;line-height:22px;border-width:2px}
.legend svg{width:30px;height:24px}
.cap{margin:10px 10px 0;font-size:16.5px;color:var(--soft)}
dl{display:grid;grid-template-columns:auto 1fr;gap:11px 16px;margin:0 10px;font-size:19.5px;line-height:1.5}
dt{font:400 23px/1.3 var(--brush);white-space:nowrap}
dd{margin:0;color:var(--soft)}
dd b{color:var(--ink)}
.note{margin:16px 10px 0;padding:13px 16px;border:2px solid var(--ink);font-size:19px;line-height:1.55}
.rows{display:flex;flex-direction:column;gap:14px;margin:0 10px}
.who{font:400 24px/1.2 var(--brush)}
.who span{margin-left:10px;font:700 16.5px/1 var(--body);color:var(--faint)}
.who span.h{font:400 18px/1 var(--hanja)}
.rows p{margin:4px 0 0;font-size:19px;line-height:1.5;color:var(--soft)}
.foot{display:flex;justify-content:space-between;margin:26px 10px 0;padding-top:10px;border-top:1.5px solid var(--ink);font-size:15.5px;color:var(--faint)}
.foot b{font:400 16px/1 var(--hanja);letter-spacing:.2em}
"""
DEFS = ('<svg width="0" height="0" style="position:absolute"><defs>'
        '<filter id="rough" x="-5%" y="-30%" width="110%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4"/>'
        '<feDisplacementMap in="SourceGraphic" scale="2.6"/></filter></defs></svg>')


# ── 바탕 지도 ────────────────────────────────────────────────────────────────
def smooth(rng, h, w, cell):
    """한 칸이 cell 픽셀쯤 되는 부드러운 얼룩 (0~1)."""
    small = (rng.random((h // cell + 3, w // cell + 3)) * 255).astype(np.uint8)
    big = Image.fromarray(small).resize((w + 2 * cell, h + 2 * cell), Image.BICUBIC)
    return np.asarray(big, np.float32)[cell:cell + h, cell:cell + w] / 255


def province_labels():
    """주마다 번호를 매긴 그림. 따로 그려 벌어진 틈은 가까운 주로 메운다."""
    data = json.load(open(os.path.join(HERE, "provinces.json"), encoding="utf-8"))
    im = Image.new("L", SIZE, 0)
    draw = ImageDraw.Draw(im)
    for i, key in enumerate(PROV, 1):
        for d in data[key]["d"]:
            for sub in d.split("M")[1:]:
                pts = [tuple(map(float, p.split(","))) for p in re.findall(r"[-\d.]+,[-\d.]+", sub)]
                draw.polygon(pts, fill=i)
    lab = np.asarray(im).copy()
    gap = ndi.binary_closing(lab > 0, iterations=7) & (lab == 0)
    idx = ndi.distance_transform_edt(lab == 0, return_distances=False, return_indices=True)
    lab[gap] = lab[idx[0][gap], idx[1][gap]]
    return lab


def ground(path):
    """먹 그림에 주마다 다른 색의 옅은 물감과 경계선을 올린 바탕."""
    rng = np.random.default_rng(7)
    w, h = SIZE
    g = np.asarray(Image.open(os.path.join(HERE, "base.webp")).convert("L").resize(SIZE, Image.LANCZOS), np.float32) / 255
    g = np.clip((g - 0.10) / 0.83, 0, 1) ** 1.2
    lab = province_labels()
    tint = np.array([(255, 255, 255)] + [p[2] for p in PROV.values()], np.float32)[lab] / 255
    tint = ndi.gaussian_filter(tint, (2.2, 2.2, 0))
    tint = 1 - (1 - tint) * (0.74 + 0.4 * smooth(rng, h, w, 90))[..., None]      # 물감이 고르지 않게 먹은 자리
    edge = np.zeros(lab.shape, bool)
    for a, b in ((lab[:, 1:], lab[:, :-1]), (lab[1:], lab[:-1])):
        diff = (a != b) & (a > 0) & (b > 0)
        edge[:diff.shape[0], :diff.shape[1]] |= diff
    line = ndi.gaussian_filter(edge.astype(np.float32), 2.6)
    line = np.clip((line / line.max() - 0.16 - 0.14 * smooth(rng, h, w, 14)) / 0.14, 0, 1)
    line *= 0.62 + 0.3 * smooth(rng, h, w, 40)
    out = (g * (1 - 0.7 * line))[..., None] * tint
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(path)


# ── 지도 ─────────────────────────────────────────────────────────────────────
def text(cls, x, y, s, size, anchor="middle", halo=0.26):
    return (f'<text class="{cls}" x="{x:.0f}" y="{y:.0f}" font-size="{size:.1f}" text-anchor="{anchor}" '
            f'stroke-width="{size * halo:.1f}">{s}</text>')


def badge(kind, x, y, s):
    """한 글자 표지. 軍·牧 은 네모, 賊·才 는 동그라미. 軍·賊 은 먹으로 채운다."""
    r, sw = s / 2, s * 0.09
    fill, fg = ("#131210", "#fff") if kind in "軍賊" else ("#a23a2c", "#fff") if kind == "京" else ("#fff", "#131210")
    edge = "#a23a2c" if kind == "京" else "#131210"
    if kind in "賊才":
        shape = (f'<circle r="{r + sw * 1.6:.1f}" fill="#fff"/><circle r="{r:.1f}" fill="{fill}" stroke="{edge}" stroke-width="{sw:.1f}"/>')
    else:
        shape = (f'<rect x="{-r - sw * 1.6:.1f}" y="{-r - sw * 1.6:.1f}" width="{s + sw * 3.2:.1f}" height="{s + sw * 3.2:.1f}" rx="{s * .2:.1f}" fill="#fff"/>'
                 f'<rect x="{-r:.1f}" y="{-r:.1f}" width="{s:.1f}" height="{s:.1f}" rx="{s * .16:.1f}" fill="{fill}" stroke="{edge}" stroke-width="{sw:.1f}"/>')
    fs = s * 0.74
    return (f'<g transform="translate({x},{y})">{shape}<text class="bh" fill="{fg}" font-size="{fs:.1f}" y="{fs * .35:.1f}" '
            f'text-anchor="middle">{kind}</text></g>')


def mark(kind, x, y, name, side, s, size):
    gap = s * 0.72
    if side == "right":
        t = text("nm", x + gap, y + size * 0.36, name, size, "start")
    elif side == "left":
        t = text("nm", x - gap, y + size * 0.36, name, size, "end")
    else:
        t = text("nm", x, y + s / 2 + size * 1.02, name, size)
    return badge(kind, x, y, s) + t


def map_svg(src, inset):
    vx, vy, vw, vh = INSET if inset else (0, 0) + SIZE
    u = vw / MAP_W                                  # CSS px 하나가 지도 좌표로 몇인가
    s = [f'<svg class="map" viewBox="{vx} {vy} {vw} {vh}" xmlns="http://www.w3.org/2000/svg">',
         f'<defs><pattern id="hatch{int(inset)}" width="{4.4 * u:.1f}" height="{4.4 * u:.1f}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
         f'<rect width="{1.5 * u:.1f}" height="{4.4 * u:.1f}" fill="#131210" fill-opacity=".5"/></pattern></defs>',
         f'<image href="file://{src}" width="{SIZE[0]}" height="{SIZE[1]}"/>']
    for cx, cy, rx, ry, rot, *_ in UNREST:
        s.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" transform="rotate({rot} {cx} {cy})" fill="url(#hatch{int(inset)})" '
                 f'stroke="#131210" stroke-width="{1.5 * u:.1f}" stroke-dasharray="{5 * u:.1f} {3.5 * u:.1f}"/>')
    for name, hanja, _, main, zoom in PROV.values():
        if inset and zoom:
            s.append(text("pv dim", zoom[0], zoom[1], name, 23 * u) + text("ph", zoom[0], zoom[1] + 17 * u, hanja, 14 * u, halo=0.3))
        elif not inset:
            x, y, big = main
            s.append(text("pv", x, y, name, (27 if big else 19.5) * u))
            if big:
                s.append(text("ph", x, y + 17 * u, hanja, 14.5 * u, halo=0.3))
    cx, cy = CAPITAL
    if inset:
        s += [f'<circle cx="{x}" cy="{y}" r="{3.2 * u:.1f}" fill="#fff" stroke="#131210" stroke-width="{1.5 * u:.1f}"/>'
              + text("tr", x + 7 * u, y + 5.5 * u, n, 15.5 * u, "start") for n, x, y in CITIES]
        s += [text("un", tx, ty, n, 17 * u) for *_, n, tx, ty in UNREST if n]
        s += [mark(k, x, y, n, side, 19 * u, 19 * u) for k, x, y, n, side in MARKS_INSET]
        s.append(badge("京", cx, cy, 25 * u) + text("nm", cx, cy + 35 * u, "낙양", 23 * u))
    else:
        s += [text("tr", x, y, n, 15.5 * u) for n, x, y in TRIBES + RIVERS]
        ix, iy, iw, ih = INSET
        s.append(f'<rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" fill="none" stroke="#fff" stroke-width="{4.6 * u:.1f}"/>'
                 f'<rect x="{ix}" y="{iy}" width="{iw}" height="{ih}" fill="none" stroke="#131210" stroke-width="{2 * u:.1f}" '
                 f'stroke-dasharray="{7 * u:.1f} {4 * u:.1f}"/>'
                 + text("nm", ix + iw - 5 * u, iy + ih - 8 * u, "중원 ▼", 16.5 * u, "end"))
        s += [mark(k, x, y, n, side, 17.5 * u, 18.5 * u) for k, x, y, n, side in MARKS_MAIN]
        s.append(badge("京", cx, cy, 19 * u) + text("nm", cx, cy + 27 * u, "낙양", 19 * u))
    return "".join(s) + "</svg>"


# ── 석 장 ────────────────────────────────────────────────────────────────────
def h2(kind, title, hanja=""):
    em = f"<em>{hanja}</em>" if hanja else ""
    return f'<h2><i class="bd k{kind}">{kind}</i>{title}{em}<span class="rule"></span></h2>'


def rows(kind, title, items):
    out = [h2(kind, title), '<div class="rows">']
    for who, where, what in items:
        cls = ' class="h"' if re.match(r"[\u4e00-\u9fff]", where) else ""
        tag = f"<span{cls}>{where}</span>" if where else ""
        out.append(f'<div><div class="who">{who}{tag}</div><p>{what}</p></div>')
    return "".join(out) + "</div>"


def foot(n, note=""):
    return f'<div class="foot"><span>{note}</span><b>{"一二三"[n - 1]} / 三</b></div>'


def run(title):
    return f'<div class="run">後漢十三州勢力圖<span>{title}</span></div>'


def sheets(src):
    legend = "".join(f'<span><i class="bd k{k}">{k}</i>{t}</span>' for k, t in
                     (("京", "도성"), ("軍", "군대"), ("牧", "주목·태수"), ("賊", "반군"), ("才", "재야·인재")))
    legend += ('<span><svg viewBox="0 0 30 24"><defs><pattern id="lh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
               '<rect width="1.7" height="5" fill="#131210" fill-opacity=".5"/></pattern></defs><ellipse cx="15" cy="12" rx="13" ry="10" fill="url(#lh)" '
               'stroke="#131210" stroke-width="1.5" stroke-dasharray="4 3"/></svg>도적 떼</span>')
    one = ('<header class="head"><span class="stamp">漢</span><div><small>後漢十三州勢力圖</small><h1>후한 13주 세력도</h1></div></header>'
           '<p class="when"><b>189년 음력 7월</b> · 하진이 지방 군벌을 부르기 직전</p>'
           + h2("京", "천하 13주", "天下") + map_svg(src, False) + f'<div class="legend">{legend}</div>'
           + h2("京", "중원 확대", "中原") + map_svg(src, True)
           + '<p class="cap">낙양을 둘러싼 군대와, 아직 세상에 나오지 않은 인재들.</p>' + foot(1))
    two = (run("189년 음력 7월") + h2("京", "낙양 정국", "洛陽") + "<dl>" + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in COURT) + "</dl>"
           + f'<p class="note">{COURT_NOTE}</p>' + rows(*ARMY) + foot(2, FOOT))
    three = run("189년 음력 7월") + "".join(rows(*sec) for sec in REALM) + foot(3, FOOT)
    return [("세력도 1 지도", one), ("세력도 2 낙양", two), ("세력도 3 천하", three)]


def font_faces():
    out = []
    for family, (name, sub, weight) in FONTS.items():
        path = os.path.abspath(os.path.join(FONT_DIR, name))
        if not os.path.exists(path):
            os.makedirs(FONT_DIR, exist_ok=True)
            subprocess.run(["curl", "-sSL", "--fail", "-o", path, FONT_URL + sub + name], check=True)
        out.append(f'@font-face{{font-family:"{family.strip()}";font-weight:{weight};src:url("file://{path}")}}')
    return "\n".join(out)


SHOOT = """
const {chromium} = require('playwright');
(async () => {
  const [src, out] = process.argv.slice(1);
  const browser = await chromium.launch();
  const p = await browser.newPage({viewport: {width: %d, height: 900}, deviceScaleFactor: %d});
  await p.goto('file://' + src);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.sheet').screenshot({path: out});
  await browser.close();
})();
""" % (PAGE_W, SCALE)


# ── 한지 바탕 ────────────────────────────────────────────────────────────────
def clean(bg):
    """한지 바탕 그림을 다듬는다: 테두리 선 둘레의 잔 티를 지우고, 찢긴 테두리 바깥은 투명하게 한다."""
    rgb = np.asarray(Image.open(bg).convert("RGB"), np.float32) / 255
    lab, _ = ndi.label(rgb.mean(2) < 0.6, np.ones((3, 3)))
    size = np.bincount(lab.ravel())
    speck = ndi.binary_dilation((lab > 0) & (size[lab] < 0.2 * size[1:].max()), iterations=3)    # 테두리 선에서 떨어진 점과 고리
    near = ndi.distance_transform_edt(speck | (rgb.mean(2) < 0.8), return_distances=False, return_indices=True)
    rgb[speck] = rgb[near[0][speck], near[1][speck]]
    lab, _ = ndi.label(rgb.mean(2) > 0.8)                        # 밝은 곳을 가장자리에서부터 채워 나가면 테두리 선 바깥이다
    size = np.bincount(lab.ravel())
    rim = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    outside = np.isin(lab, rim[rim > 0])
    if outside.mean() > 0.2:
        raise SystemExit(f"{bg}: 테두리 선이 끊겨 있어 바깥을 가려낼 수 없다")
    loops = np.unique(lab[ndi.binary_dilation(outside, iterations=5) & (lab > 0)])     # 선이 말려 생긴 작은 고리도 바깥으로 친다
    outside |= np.isin(lab, [k for k in loops if size[k] < 400])
    lab, _ = ndi.label(~outside)                                 # 종이 한 덩어리만 남기고, 떨어진 조각과 실오라기는 버린다
    body = lab == np.bincount(lab.ravel())[1:].argmax() + 1
    body = ndi.binary_opening(body, ndi.generate_binary_structure(2, 1), iterations=3)
    rgb[~ndi.binary_erosion(body, iterations=2)] = 0.07          # 다듬은 가장자리를 따라 먹선을 다시 긋는다
    alpha = np.clip(ndi.gaussian_filter(body.astype(np.float32), 0.7), 0, 1)
    return np.dstack([rgb * alpha[..., None], alpha])            # 알파를 미리 곱해 둔다


def mount(page, bg):
    """흰 바탕에 찍은 페이지를 한지 바탕 위에 먹처럼 곱해 올린다. 바탕은 페이지 크기에 맞춰 늘린다."""
    ink = 1 - np.asarray(page.convert("RGB"), np.float32) / 255
    h, w = ink.shape[:2]
    paper = Image.fromarray((clean(bg) * 255 + 0.5).astype(np.uint8), "RGBa").resize((w + 2 * MARGIN, h + 2 * MARGIN), Image.LANCZOS)
    paper = np.asarray(paper.convert("RGBA"), np.float32) / 255
    paper[MARGIN:MARGIN + h, MARGIN:MARGIN + w, :3] *= 1 - 0.94 * ink
    return Image.fromarray((paper * 255 + 0.5).astype(np.uint8), "RGBA")


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    faces = font_faces()
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "ground.png")
        ground(src)
        for i, (name, body) in enumerate(sheets(src)):
            page, shot = os.path.join(tmp, f"{i}.html"), os.path.join(tmp, f"{i}.png")
            open(page, "w", encoding="utf-8").write(
                f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>{name}</title><style>{faces}{CSS}</style></head>'
                f'<body>{DEFS}<div class="sheet">{body}</div></body></html>')
            subprocess.run(["node", "-e", SHOOT, page, shot], check=True)
            out = os.path.join(OUT_DIR, name + ".png")
            mount(Image.open(shot), os.path.join(HERE, f"bg{i + 1}.webp")).save(out)
            print(out, Image.open(out).size)

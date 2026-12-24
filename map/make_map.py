#!/usr/bin/env python3
"""후한 13주 세력도(189년 음력 7월)를 PNG 로 만든다.

    python3 map/make_map.py        ->  map/out/세력도.png (2400x1600)
    python3 map/make_map.py 2x     ->  세력도@2x.png (4800x3200, 13MB 쯤) 도 함께

바탕 그림 base.jpg 와 강줄기 rivers.json 은 voisei/Han_Rewritten 의 형세도에서 가져왔다.
지도 좌표는 그 형세도의 SVG 좌표(1880x1881)를 그대로 쓴다. 경위도에서 구할 때는
    x = 1034 + 64.7 * (경도 - 112.45),  y = 608 - 76.6 * (위도 - 34.62)      (낙양 기준)
글꼴은 cards/fonts 에 없으면 내려받는다. 그림은 페이지를 짜서 Chromium 으로 찍는다.
"""
import html
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "out")
FONT_DIR = os.path.join(HERE, "..", "cards", "fonts")
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONTS = {                       # CSS 이름: (파일, 내려받을 폴더, 굵기)
    "Brush": ("EastSeaDokdo-Regular.ttf", "eastseadokdo/", 400),
    "Hanja": ("YujiBoku-Regular.ttf", "yujiboku/", 400),
    "Body": ("GowunBatang-Regular.ttf", "gowunbatang/", 400),
    "Body ": ("GowunBatang-Bold.ttf", "gowunbatang/", 700),
}
W, H, MAP = 2400, 1600, 1600

# ── 지도 위에 놓는 것들 ────────────────────────────────────────────────────────
# 종류: 軍 군대를 쥔 장수 / 牧 주목·자사·태수 / 才 재야·차세대 / 賊 반군·도적
KIND = {"軍": "ink", "牧": "jade", "才": "ochre", "賊": "seal"}
# (종류, x, y, 이름, 덧말, 글자 놓는 쪽, dx, dy)
MARKS = [
    ("軍", 943, 566, "동탁", "하동 · 서량군", "left", 0, -14),
    ("軍", 1092, 566, "정원", "하내 · 여포", "up", 6, 0),
    ("軍", 736, 619, "황보숭", "부풍 · 정병 3만", "left", 0, 0),
    ("軍", 1413, 203, "공손찬", "우북평 · 항로교위", "right", 0, 0),
    ("牧", 1290, 206, "유우", "계 · 유주목", "left", 0, 0),
    ("牧", 499, 860, "유언", "면죽 · 익주목", "right", 0, 0),
    ("牧", 1066, 1101, "손견", "임상 · 장사태수", "right", 0, 0),
    ("牧", 1416, 609, "도겸", "담 · 서주자사", "right", 0, 0),
    ("牧", 607, 1649, "사섭", "용편 · 교지태수", "right", 0, 0),
    ("賊", 506, 527, "한수·마등", "양주 반군", "right", 0, 0),
    ("才", 1277, 440, "유비", "고당 · 관우·장비", "right", 0, 0),
    ("才", 1118, 652, "순욱·곽가", "영천", "right", 0, 0),
    ("才", 1316, 767, "손책·손권", "수춘", "right", 0, 0),
    ("才", 1325, 850, "주유", "여강 서", "right", 0, 0),
    ("才", 1423, 537, "제갈량", "낭야", "right", 0, 0),
    ("才", 1562, 864, "육의", "오", "left", 0, 0),
]
CAPITAL = (1034, 608)
# 조정의 손이 닿지 않는 곳: (cx, cy, rx, ry, 기울기, 이름, 글자 x, 글자 y)
UNREST = [
    (966, 443, 50, 64, 0, "백파적", 966, 365),
    (1128, 386, 44, 100, -10, "흑산적", 1128, 270),
    (1455, 526, 104, 58, -18, "황건 잔당", 1668, 520),
    (506, 527, 120, 78, -24, "", 0, 0),
]
TRIBES = [("선비 鮮卑", 1044, 42), ("오환 烏桓", 1452, 38), ("남흉노", 830, 233), ("강 羌", 266, 634), ("산월 山越", 1348, 1212)]
RIVER_NAMES = [("황하", 556, 283, "end"), ("장강", 739, 989, "middle"), ("회수", 1212, 833, "middle")]
PROVINCES = [
    ("사례", "司隸", 838, 690), ("예주", "豫州", 1228, 728), ("연주", "兗州", 1262, 530), ("서주", "徐州", 1492, 692),
    ("청주", "靑州", 1572, 424), ("기주", "冀州", 1238, 363), ("유주", "幽州", 1536, 96), ("병주", "幷州", 900, 300),
    ("양주", "涼州", 372, 380), ("익주", "益州", 545, 1013), ("형주", "荊州", 953, 998), ("양주", "揚州", 1387, 1005),
    ("교지", "交趾", 869, 1483),
]
CITIES = [
    ("장안", 806, 637, "middle", 0, -14), ("업", 1173, 482, "start", 13, 9), ("완", 1039, 734, "start", 13, 9),
    ("양양", 1014, 809, "start", 13, 9), ("강릉", 1018, 936, "end", -13, 9), ("성도", 491, 912, "end", -13, 9),
    ("한중", 681, 729, "middle", 0, 34), ("번우", 1087, 1488, "start", 13, 9), ("양평", 1731, 99, "middle", 0, 34),
]

# ── 오른쪽 설명 ───────────────────────────────────────────────────────────────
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
SECTIONS = [
    ("軍", "도성 밖의 군대", [
        ("동탁", "하동", "병주목에 임명되고도 부임하지 않고, 서량군을 쥔 채 낙양을 엿본다. 휘하에 이각 · 곽사 · 화웅, 명마 적토."),
        ("정원", "하내", "병주군을 거느린 기도위. 주부 여포."),
        ("황보숭", "부풍", "좌장군. 정병 3만을 거느리고 조정에 충직하다."),
        ("공손찬", "우북평", "항로교위. 백마의종을 이끌며 유우와 사이가 벌어지고 있다."),
    ]),
    ("牧", "지방의 주목과 태수", [
        ("유우", "유주목", "오환을 회유해 북방을 안정시켰다. 종친 가운데 명망이 가장 높다."),
        ("유언", "익주목", "조정의 힘이 약해질수록 익주를 제 땅으로 굳힌다."),
        ("손견", "장사태수", "형주 남부의 반란을 눌렀다. 처자는 수춘에 산다."),
        ("도겸", "서주자사", "서주의 황건 잔당을 몰아내 한숨 돌렸다."),
        ("사섭", "교지태수", "도성에서 가장 먼 남쪽 끝을 다스린다."),
    ]),
    ("賊", "조정의 손을 떠난 곳", [
        ("양주 涼州", "", "한수 · 마등의 반군. 올봄 진창에서 패한 뒤 내분 중."),
        ("병주", "", "백파적과 남흉노가 날뛰고, 자사는 싸우다 죽었다."),
        ("기주 서쪽", "", "장연의 흑산적. 조정은 벼슬을 주어 달랜다."),
        ("청주 · 서주", "", "다시 일어난 황건 무리."),
    ]),
    ("才", "재야와 다음 세대", [
        ("유비 · 관우 · 장비", "", "청주 고당 일대의 말단 관리*"),
        ("순욱 · 곽가", "", "영천. 스물일곱과 스무 살, 아직 출사 전"),
        ("손책 · 손권 · 주유", "", "수춘과 여강. 열다섯, 여덟, 열다섯 살"),
        ("제갈량 · 육의", "", "낭야와 오군. 아홉 살, 일곱 살"),
    ]),
]
FOOT = "* 소재는 추정. 주 경계는 군국 치소를 바탕으로 개략적으로 그렸다."

CSS = """
:root{
  /* 미색 화선지에 먹과 인주. 왼쪽은 지도, 오른쪽은 읽는 순서대로 낙양 → 도성 밖 → 지방 → 반란 → 인재. */
  --paper:#f7ecd8; --card:#fff8ea; --line:#d2c2a0; --ink:#1b1a17; --soft:#5b5243;
  --seal:#b3261e; --jade:#2a6455; --ochre:#96650f; --river:#4f8098;
  --brush:"Brush",cursive; --hanja:"Hanja",serif; --body:"Body",serif;
}
*{box-sizing:border-box}
html,body{margin:0;background:var(--paper)}
.sheet{display:flex;width:2400px;height:1600px;background:var(--paper);color:var(--ink);font-family:var(--body);word-break:keep-all}
.map{position:relative;flex:none;width:1600px;height:1600px;overflow:hidden}
.map img{display:block;width:1600px;height:1600px}
.map svg{position:absolute;inset:0;width:100%;height:100%}
.map text{font-family:var(--body);paint-order:stroke;stroke:rgba(250,243,226,.94);stroke-linejoin:round}
.river{fill:none;stroke:var(--river);stroke-opacity:.8;stroke-linecap:round;stroke-linejoin:round}
.river-t{font-size:26px;fill:#3f6c83;stroke-width:6px;letter-spacing:.2em}
.prov{font-size:50px;font-weight:700;fill:rgba(27,26,23,.46);text-anchor:middle;letter-spacing:.16em;stroke-width:9px;stroke:rgba(250,243,226,.6)}
.map .prov-h{font-family:var(--hanja);font-size:26px;fill:rgba(27,26,23,.40);text-anchor:middle;letter-spacing:.28em;stroke-width:6px;stroke:rgba(250,243,226,.6)}
.tribe{font-size:28px;fill:rgba(27,26,23,.6);text-anchor:middle;letter-spacing:.22em;stroke-width:7px}
.city{fill:var(--card);stroke:var(--ink);stroke-width:2.4}
.city-t{font-size:24px;fill:rgba(27,26,23,.74);stroke-width:6px}
.unrest{fill:url(#hatch);stroke:var(--seal);stroke-width:2.4;stroke-dasharray:9 7;stroke-opacity:.85}
.unrest-t{font-size:29px;font-weight:700;fill:var(--seal);text-anchor:middle;stroke-width:8px}
.badge rect{stroke:var(--card);stroke-width:3}
.map .badge text{font-family:var(--hanja);font-size:25px;fill:var(--card);text-anchor:middle;stroke:none}
.ink rect{fill:var(--ink)} .jade rect{fill:var(--jade)} .ochre rect{fill:var(--ochre)} .seal rect{fill:var(--seal)}
.name{font-size:35px;font-weight:700;fill:var(--ink);stroke-width:9px}
.sub{font-size:22px;fill:var(--soft);stroke-width:6px}
.cap-ring{fill:none;stroke:var(--seal);stroke-width:3}
.cap rect{fill:var(--seal);stroke:var(--card);stroke-width:4}
.map .cap text.h{font-family:var(--hanja);font-size:38px;fill:var(--card);text-anchor:middle;stroke:none}
.cap-t{font-size:46px;font-weight:700;fill:var(--ink);text-anchor:middle;stroke-width:11px}

.panel{flex:1;display:flex;flex-direction:column;gap:22px;padding:44px 46px 34px 42px;border-left:1px solid var(--line)}
.head{display:flex;align-items:center;gap:20px}
.stamp{flex:none;width:86px;height:86px;border-radius:9px;background:var(--seal);color:var(--card);font-family:var(--hanja);font-size:58px;line-height:86px;text-align:center}
.head h1{margin:0;font-family:var(--brush);font-weight:400;font-size:88px;line-height:.9}
.head p{margin:8px 0 0;font-size:21px;color:var(--soft)}
.head p b{color:var(--ink)}
.court{background:var(--card);border:1px solid var(--line);padding:20px 24px 18px}
h2{display:flex;align-items:center;gap:12px;margin:0 0 12px;font-size:27px;line-height:1.1}
h2 i{flex:none;width:36px;height:36px;border-radius:6px;color:var(--card);font:400 25px/36px var(--hanja);text-align:center}
h2 .rule{flex:1;height:1px;background:var(--line)}
i.seal{background:var(--seal)} i.ink{background:var(--ink)} i.jade{background:var(--jade)} i.ochre{background:var(--ochre)}
dl{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;margin:0;font-size:20.5px;line-height:1.45}
dt{color:var(--seal);font-weight:700;white-space:nowrap}
dd{margin:0;color:var(--soft)}
dd b{color:var(--ink)}
.court p{margin:13px 0 0;padding-top:12px;border-top:1px solid var(--line);font-size:19.5px;line-height:1.55;color:var(--ink)}
.rows{display:grid;grid-template-columns:auto 1fr;gap:7px 18px;font-size:20.5px;line-height:1.5}
.rows .who{font-weight:700;white-space:nowrap}
.rows .who span{margin-left:8px;font-weight:400;font-size:17px;color:var(--seal)}
.rows .what{color:var(--soft)}
.foot{margin:auto 0 0;font-size:16.5px;color:var(--soft)}
"""


def font_faces():
    out = []
    for family, (name, sub, weight) in FONTS.items():
        path = os.path.abspath(os.path.join(FONT_DIR, name))
        if not os.path.exists(path):
            os.makedirs(FONT_DIR, exist_ok=True)
            subprocess.run(["curl", "-sSL", "--fail", "-o", path, FONT_URL + sub + name], check=True)
        out.append(f'@font-face{{font-family:"{family.strip()}";font-weight:{weight};src:url("file://{path}")}}')
    return "\n".join(out)


def label(x, y, name, sub, side, dx, dy):
    """표지 옆에 이름과 덧말을 두 줄로 놓는다."""
    if side == "up":
        return (f'<text class="name" text-anchor="middle" x="{x + dx}" y="{y - 52 + dy}">{name}</text>'
                f'<text class="sub" text-anchor="middle" x="{x + dx}" y="{y - 26 + dy}">{sub}</text>')
    anchor, tx = ("start", x + 26 + dx) if side == "right" else ("end", x - 26 + dx)
    return (f'<text class="name" text-anchor="{anchor}" x="{tx}" y="{y + 4 + dy}">{name}</text>'
            f'<text class="sub" text-anchor="{anchor}" x="{tx}" y="{y + 31 + dy}">{sub}</text>')


def badge(kind, x, y):
    return (f'<g class="badge {KIND[kind]}" transform="translate({x},{y})"><rect x="-17" y="-17" width="34" height="34" rx="6"/>'
            f'<text y="9">{kind}</text></g>')


def map_svg():
    rivers = json.load(open(os.path.join(HERE, "rivers.json"), encoding="utf-8"))
    s = ['<svg viewBox="0 0 1880 1881" xmlns="http://www.w3.org/2000/svg">',
         '<defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
         '<rect width="3" height="10" fill="#b3261e" fill-opacity=".42"/></pattern></defs>']
    s += [f'<path class="river" style="stroke-width:{r["w"]}" d="{r["d"]}"/>' for r in rivers]
    s += [f'<text class="prov" x="{x}" y="{y}">{n}</text><text class="prov-h" x="{x}" y="{y + 34}">{h}</text>' for n, h, x, y in PROVINCES]
    for cx, cy, rx, ry, rot, name, tx, ty in UNREST:
        s.append(f'<ellipse class="unrest" cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" transform="rotate({rot} {cx} {cy})"/>')
    s += [f'<text class="river-t" text-anchor="{a}" x="{x}" y="{y}">{n}</text>' for n, x, y, a in RIVER_NAMES]
    s += [f'<text class="tribe" x="{x}" y="{y}">{n}</text>' for n, x, y in TRIBES]
    for n, x, y, a, dx, dy in CITIES:
        s.append(f'<circle class="city" cx="{x}" cy="{y}" r="5.5"/><text class="city-t" text-anchor="{a}" x="{x + dx}" y="{y + dy}">{n}</text>')
    s += [f'<text class="unrest-t" x="{tx}" y="{ty}">{name}</text>' for *_, name, tx, ty in UNREST if name]
    cx, cy = CAPITAL
    s.append(f'<circle class="cap-ring" cx="{cx}" cy="{cy}" r="40"/><g class="cap" transform="translate({cx},{cy})">'
             f'<rect x="-25" y="-25" width="50" height="50" rx="8"/><text class="h" y="13">京</text></g>'
             f'<text class="cap-t" x="{cx}" y="{cy + 88}">낙양</text>')
    for kind, x, y, name, sub, side, dx, dy in MARKS:
        s.append(badge(kind, x, y) + label(x, y, name, sub, side, dx, dy))
    return "".join(s) + "</svg>"


def panel():
    p = ['<aside class="panel">',
         '<header class="head"><span class="stamp">漢</span><div><h1>후한 13주 세력도</h1>'
         '<p><b>189년 음력 7월</b> · 하진이 지방 군벌을 부르기 직전</p></div></header>',
         '<section class="court"><h2><i class="seal">京</i>낙양 정국<span class="rule"></span></h2><dl>']
    p += [f"<dt>{k}</dt><dd>{v}</dd>" for k, v in COURT]
    p.append(f"</dl><p>{html.escape(COURT_NOTE)}</p></section>")
    for kind, title, rows in SECTIONS:
        p.append(f'<section><h2><i class="{KIND[kind]}">{kind}</i>{title}<span class="rule"></span></h2><div class="rows">')
        for who, where, what in rows:
            tag = f"<span>{where}</span>" if where else ""
            p.append(f'<div class="who">{who}{tag}</div><div class="what">{what}</div>')
        p.append("</div></section>")
    p.append(f'<p class="foot">{FOOT}</p></aside>')
    return "".join(p)


def page():
    base = "file://" + os.path.join(HERE, "base.jpg")
    return (f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>후한 13주 세력도</title>'
            f"<style>{font_faces()}{CSS}</style></head><body><div class=\"sheet\">"
            f'<div class="map"><img src="{base}" alt="">{map_svg()}</div>{panel()}</div></body></html>')


SHOOT = """
const {chromium} = require('playwright');
(async () => {
  const [src, out, scale] = process.argv.slice(1);
  const browser = await chromium.launch();
  const p = await browser.newPage({viewport: {width: %d, height: %d}, deviceScaleFactor: Number(scale)});
  await p.goto('file://' + src);
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => {
    const el = document.querySelector('.panel');
    return el.scrollHeight - el.clientHeight;
  });
  if (over > 0) console.log('설명이 ' + over + 'px 넘친다');
  await p.screenshot({path: out, clip: {x: 0, y: 0, width: %d, height: %d}});
  await browser.close();
})();
""" % (W, H, W, H)


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "map.html")
        open(src, "w", encoding="utf-8").write(page())
        for scale, name in ((1, "세력도.png"), (2, "세력도@2x.png"))[:2 if "2x" in sys.argv[1:] else 1]:
            out = os.path.join(OUT_DIR, name)
            subprocess.run(["node", "-e", SHOOT, src, out, str(scale)], check=True)
            print(out)

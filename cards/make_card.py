#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""수묵화풍 캐릭터 카드 생성기.

흰 종이 위에 먹으로 그린 듯한 배너 카드를 만든다. 붓자국, 테두리, 낙관은
코드로 그리고, 배경(cards/bg.webp)과 인물 그림만 외부 파일을 쓴다.
cards/bg/<이름>.webp 를 두면 그 인물만 전용 배경을 쓴다.

사용법
    python3 cards/make_card.py 유협 하진    # 고른 인물만
    python3 cards/make_card.py "장락궁 내전"  # 장소 그림에 붓글씨 제목 얹기
    python3 cards/make_card.py              # 그림이 있는 인물과 장소 전부

인물 그림은 흰 배경으로 뽑아 cards/src/<이름>.webp (또는 png, jpg) 로 둔다.
장소 그림은 cards/scene/<이름>.webp 로 두고 SCENES 에 한자와 낙관을 적는다.

결과물
    cards/out/<이름>.png      1536x512
    cards/out/<이름>@2x.png   3072x1024

필요 패키지: pillow, numpy, scipy
글꼴은 cards/fonts 에 없으면 구글 폰트 저장소에서 내려받는다.
"""
import functools
import os
import subprocess
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, "fonts")
SRC_DIR = os.path.join(HERE, "src")
OUT_DIR = os.path.join(HERE, "out")
BG_PATH = os.path.join(HERE, "bg.webp")   # 수묵 배경 그림. 없으면 달과 산을 코드로 그린다
BG_DIR = os.path.join(HERE, "bg")         # 인물 전용 배경: cards/bg/<이름>.webp 가 있으면 그것을 쓴다
SCENE_DIR = os.path.join(HERE, "scene")   # 장소 그림: cards/scene/<이름>.webp

FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONTS = {
    "hanja": ("YujiBoku-Regular.ttf", "yujiboku/"),             # 붓으로 쓴 해서체
    "small": ("YujiSyuku-Regular.ttf", "yujisyuku/"),
    "hangul": ("EastSeaDokdo-Regular.ttf", "eastseadokdo/"),    # 마른 붓 한글
}

# 붓글씨 글꼴에 없는 한자는 같은 글꼴의 다른 글자에서 부수를 잘라 붙여 만든다.
# 없는 글자: ((왼쪽 부수를 가져올 글자, 자를 구간), (오른쪽 부수를 가져올 글자, 자를 구간), 부수 사이 틈)
COMPOSE = {
    "詡": (("訓", 0.35, 0.60), ("翔", 0.35, 0.60), 0.03),   # 言 + 羽  (가후 賈詡)
    "瓚": (("環", 0.22, 0.48), ("讚", 0.28, 0.50), -0.02),   # 王 + 贊  (공손찬 公孫瓚)
    "傕": (("催", 0.20, 0.42), ("確", 0.30, 0.52), 0.03),   # 亻 + 隺  (이각 李傕)
    "蟬": (("蝉", 0.28, 0.48), ("彈", 0.25, 0.47), -0.06),  # 虫 + 單  (초선 貂蟬. 글꼴의 蟬 은 약자 蝉 꼴이다)
}

# 틀 안에 다른 글자를 넣어 만드는 글자.
# 없는 글자: (틀을 가져올 글자, 안에 넣을 글자, 크기를 맞출 글자, 틀 높이, 속 글자 너비, 속 글자 높이)
INSET = {
    "內": ("同", "入", "内", 0.76, 0.66, 0.76),            # 冂 + 入  (글꼴에는 약자 内 만 있다)
}
# 아랫부분만 다른 글자: (몸통 글자, 다리를 빌릴 글자, 몸통을 세로로 누르는 비율)
GRAFT = {
    "吳": ("呉", "天", 0.90),   # 긴 가로획 아래의 八 을 天 의 다리로 (오광. 글꼴에는 약자 呉 만 있다)
}
MADE = set(COMPOSE) | set(INSET) | set(GRAFT)

S = 2                      # 내부 작업 배율
W, H = 1536 * S, 512 * S   # 작업 캔버스
M = 32 * S                 # 테두리까지의 여백

INK = np.array([0.07, 0.07, 0.08], np.float32)
RED = np.array([0.74, 0.15, 0.11], np.float32)
WHITE = np.array([1.0, 1.0, 1.0], np.float32)

LABEL_STYLE = "underline"   # 이름표 방식: "underline"(먹글씨+붉은 밑줄) 또는 "slip"(세로 쪽지)

# 이름: (큰 한자 이름, 이름 띠의 직함, 낙관 글자 2자 또는 4자, 왼쪽 위 소속)
CARDS = {
    # 황실·외척
    "유변": ("劉辯", "황제", "皇帝之璽", "皇室"),
    "유협": ("劉協", "진류왕", "陳留王印", "皇室"),
    "하진": ("何進", "대장군", "大將軍印", "外戚"),
    "하묘": ("何苗", "거기장군", "車騎將軍", "外戚"),
    "무양군": ("舞陽君", "태후의 모친", "舞陽君印", "外戚"),
    "하씨": ("何氏", "장양의 며느리", "何氏", "外戚"),
    # 환관
    "장양": ("張讓", "중상시", "張讓之印", "宦官"),
    "조충": ("趙忠", "중상시", "趙忠之印", "宦官"),
    "곽승": ("郭勝", "중상시", "郭勝之印", "宦官"),
    "단규": ("段珪", "중상시", "段珪之印", "宦官"),
    "필람": ("畢嵐", "중상시", "畢嵐之印", "宦官"),
    "하운": ("夏惲", "중상시", "夏惲之印", "宦官"),
    "손장": ("孫璋", "중상시", "孫璋之印", "宦官"),
    # 조정·군부
    "조조": ("曹操", "전군교위", "典軍校尉", "朝廷"),
    "원소": ("袁紹", "중군교위", "中軍校尉", "朝廷"),
    "원술": ("袁術", "호분중랑장", "袁術之印", "朝廷"),
    "원외": ("袁隗", "태부", "太傅之印", "朝廷"),
    "노식": ("盧植", "상서", "尚書之印", "朝廷"),
    "왕윤": ("王允", "종사중랑", "王允之印", "朝廷"),
    "진림": ("陳琳", "대장군 주부", "陳琳之印", "朝廷"),
    "순유": ("荀攸", "황문시랑", "黃門侍郎", "朝廷"),
    "순우경": ("淳于瓊", "우교위", "右校尉印", "朝廷"),
    # 낙양 외부군
    "동탁": ("董卓", "병주목", "并州牧印", "邊軍"),
    "정원": ("丁原", "기도위", "騎都尉印", "邊軍"),
    "여포": ("呂布", "정원의 주부", "呂布之印", "邊軍"),
    "이각": ("李傕", "서량 장수", "李傕之印", "邊軍"),
    "곽사": ("郭汜", "서량 장수", "郭汜之印", "邊軍"),
    "화웅": ("華雄", "서량 장수", "華雄之印", "邊軍"),
    # 지방 군웅·무장
    "유비": ("劉備", "한실 종친", "劉備之印", "群雄"),
    "관우": ("關羽", "유비 휘하", "關羽之印", "群雄"),
    "장비": ("張飛", "유비 휘하", "張飛之印", "群雄"),
    "손견": ("孫堅", "장사태수", "長沙太守", "群雄"),
    "공손찬": ("公孫瓚", "항로교위", "降虜校尉", "群雄"),
    "유우": ("劉虞", "유주목", "幽州牧印", "群雄"),
    "유표": ("劉表", "종친 명사", "劉表之印", "群雄"),
    "유언": ("劉焉", "익주목", "益州牧印", "群雄"),
    "마등": ("馬騰", "서량 군벌", "馬騰之印", "群雄"),
    "한수": ("韓遂", "양주 군벌", "韓遂之印", "群雄"),
    # 재야·차세대
    "가후": ("賈詡", "무위 사람", "賈詡之印", "在野"),
    "순욱": ("荀彧", "영천 순씨", "荀彧之印", "在野"),
    "곽가": ("郭嘉", "영천 선비", "郭嘉之印", "在野"),
    "주유": ("周瑜", "여강 주씨", "周瑜之印", "在野"),
    "손책": ("孫策", "손견의 장남", "孫策之印", "在野"),
    "사마의": ("司馬懿", "하내 사마씨", "司馬懿印", "在野"),
    "제갈량": ("諸葛亮", "낭야 제갈씨", "諸葛亮印", "在野"),
    "손권": ("孫權", "손견의 차남", "孫權之印", "在野"),
    "육의": ("陸議", "오군 육씨", "陸議之印", "在野"),
    "적토마": ("赤兔馬", "천리마", "馬中赤兔", "名馬"),
    "민공": ("閔貢", "하남중부연", "閔貢之印", "朝廷"),
    "오광": ("吳匡", "대장군 부곡장", "吳匡之印", "朝廷"),
    "장장": ("張璋", "대장군 부곡장", "張璋之印", "朝廷"),
    "초선": ("貂蟬", "왕윤의 양녀", "閉月", "佳人"),
    "아란": ("阿蘭", "장락궁 궁녀", "阿蘭", "宮人"),
}

# 그림 배치를 손으로 고칠 인물만 적는다. 없으면 그림에서 머리 위치를 찾아 자동으로 놓는다.
#   scale   그림 배율(1536x512 기준)        cx  머리 중심을 둘 가로 위치(1536 기준, 기본 850)
#   top     테두리 윗선에 맞출 그림의 세로 위치(원본 픽셀)
#   head_x  그림에서 머리 중심의 가로 위치(원본 픽셀)
# 장소: (한자, 낙관). 그림은 cards/scene/<이름>.webp
SCENES = {
    "장락궁 내전": ("長樂宮 內殿", "長樂未央"),
}

PLACE = {
    "유협": dict(scale=0.68, top=28, head_x=416),
    "손권": dict(scale=0.58, head_x=360),     # 얼굴이 크게 잡힌 그림이라 줄여서 어깨까지 보이게
    "제갈량": dict(scale=0.55, head_x=433),   # 깃털을 든 손까지 보이게
    "사마의": dict(scale=0.56),        # 품에 안은 죽간 윗부분이 보이게
    "손책": dict(scale=0.50),          # 브이를 한 손까지 보이게
    "마등": dict(scale=0.58),          # 정사각 그림. 어깨 갑옷까지 보이게
    "한수": dict(head_x=408),
    "유언": dict(scale=0.58),          # 턱을 괸 손까지 보이게
    "손견": dict(scale=0.58),          # 정사각 그림. 어깨의 호랑이 머리까지 보이게
    "초선": dict(scale=0.56),                 # 정사각 그림(열세 살). 쪽머리부터 둥근 부채까지
    "적토마": dict(scale=0.55, head_x=470),   # 정사각 그림. 갸웃한 얼굴을 가운데로
    "하진": dict(scale=0.80),          # 정사각 그림. 붉은 깃까지 보이게
    "민공": dict(scale=0.50),          # 정사각 그림. 칼자루에 얹은 손까지
    "오광": dict(scale=0.55),          # 정사각 그림. 팔짱 낀 팔까지
    "장장": dict(scale=0.55),          # 정사각 그림. 옆구리에 낀 투구까지
    "아란": dict(scale=0.50),          # 가까이 그린 세로 그림. 땋은 머리와 허리띠까지
    "하묘": dict(scale=0.62),          # 옥 목걸이까지 보이게 조금 줄인다
    "무양군": dict(scale=0.58),        # 얼굴이 크게 잡힌 그림이라 줄인다. 옥 목걸이까지 보이게
    "하씨": dict(scale=0.52),          # 얼굴이 크게 잡힌 그림이라 줄인다. 목걸이 꽃 장식까지 보이게
    "조충": dict(scale=0.80),          # 정사각 그림. 금테 깃까지 보이게
    "단규": dict(scale=0.88),          # 정사각 그림에 인물이 멀어서 키운다
    "필람": dict(scale=0.72),          # 정사각 그림. 대나무 통을 쥔 손까지 보이게
    "손장": dict(scale=0.90),          # 정사각 그림에 인물이 멀어서 키운다
    "조조": dict(scale=0.80),          # 정사각 그림. 양쪽 어깨 갑옷까지 보이게
    "원소": dict(scale=0.92),          # 정사각 그림에 인물이 멀어서 키운다
    "원술": dict(scale=1.0),           # 정사각 그림에 인물이 멀어서 키운다
    "노식": dict(scale=0.88),          # 정사각 그림에 인물이 멀어서 키운다
    "왕윤": dict(scale=0.88),          # 정사각 그림에 인물이 멀어서 키운다
    "진림": dict(scale=0.72),          # 정사각 그림. 붓 든 손까지 보이게
    "순우경": dict(scale=0.64),        # 정사각 그림. 어깨 갑옷까지 보이게
    "동탁": dict(scale=0.72),          # 정사각 그림. 모피 깃과 어깨 갑옷까지 보이게
    "정원": dict(scale=0.64),          # 정사각 그림. 어깨 갑옷까지 보이게
    "여포": dict(scale=0.70),          # 정사각 그림. 어깨 갑옷까지 보이게
    "이각": dict(scale=0.58),          # 정사각 그림. 부적 목걸이까지 보이게
    "곽사": dict(scale=0.70),          # 정사각 그림. 목걸이와 어깨 갑옷까지 보이게
    "화웅": dict(scale=0.66),          # 정사각 그림. 품에 안은 닭 머리까지 보이게
    "관우": dict(scale=0.78),          # 정사각 그림. 수염을 쓰다듬는 손까지 보이게
    "장비": dict(scale=0.80),          # 인물이 작게 잡힌 정사각 그림. 얼굴을 키우되 고기 든 손까지 보이게
    "공손찬": dict(scale=0.58, head_x=515),   # 정사각 그림. 어깨 갑옷까지 보이게. 머리 뒤 끈은 빼고 얼굴을 가운데로
}

# 이름표 뒤 안개를 인물별로 조절. 전용 배경의 그림이 이름표 자리에 걸칠 때 쓴다.
# strength 는 지우는 정도(기본 0.80), rise 는 이름 위로 안개가 올라가는 높이(기본 70)
MIST = {
    "화웅": dict(strength=0.5, rise=18),      # 언덕 위 수탉의 발이 지워지지 않게 옅고 낮게
}


# ───────────────────────── 기본 도구 ─────────────────────────

def font_path(kind):
    name, sub = FONTS[kind]
    path = os.path.join(FONT_DIR, name)
    if not os.path.exists(path):
        os.makedirs(FONT_DIR, exist_ok=True)
        subprocess.run(["curl", "-sSL", "--fail", "-o", path, FONT_URL + sub + name], check=True)
    return path


def font(kind, size):
    return ImageFont.truetype(font_path(kind), int(size))


def find_src(name):
    for ext in ("webp", "png", "jpg", "jpeg"):
        path = os.path.join(SRC_DIR, f"{name}.{ext}")
        if os.path.exists(path):
            return path
    return None


def sstep(e0, e1, x):
    """부드러운 계단 함수. e0 > e1 이면 방향이 뒤집힌다."""
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def noise1d(rng, n, cell, octaves=2):
    out = np.zeros(n, np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = max(1.0, cell / 2 ** o)
        k = int(n / c) + 3
        out += amp * np.interp(np.arange(n) / c, np.arange(k), rng.random(k))
        tot += amp
        amp *= 0.5
    return (out / tot).astype(np.float32)


def noise2d(rng, w, h, cx, cy=None, octaves=2):
    """부드러운 2차원 잡음(0~1). cx, cy 는 무늬 한 칸의 크기(픽셀)."""
    cy = cy or cx
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        ax, ay = max(1.0, cx / 2 ** o), max(1.0, cy / 2 ** o)
        gw, gh = int(np.ceil(w / ax)) + 3, int(np.ceil(h / ay)) + 3
        grid = Image.fromarray(rng.random((gh, gw)).astype(np.float32))
        big = grid.resize((int(gw * ax) + 1, int(gh * ay) + 1), Image.BICUBIC)
        out += amp * np.asarray(big, np.float32)[:h, :w]
        tot += amp
        amp *= 0.5
    return out / tot


def paint(canvas, alpha, color, box=None):
    """canvas 위에 alpha 만큼 color 를 칠한다. box=(x, y) 면 그 위치에 작은 조각을 얹는다."""
    if box is None:
        canvas[:] = canvas * (1 - alpha[..., None]) + color * alpha[..., None]
        return
    x, y = int(round(box[0])), int(round(box[1]))
    h, w = alpha.shape
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
    if x1 <= x0 or y1 <= y0:
        return
    a = alpha[y0 - y:y1 - y, x0 - x:x1 - x][..., None]
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1 - a) + color * a


def roughen(alpha, rng, amp=2.0, cell=22):
    """윤곽을 살짝 흔들어 붓으로 쓴 듯 거칠게 만든다."""
    h, w = alpha.shape
    dx = (noise2d(rng, w, h, cell) - 0.5) * 2 * amp
    dy = (noise2d(rng, w, h, cell) - 0.5) * 2 * amp
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return ndi.map_coordinates(alpha, [yy + dy, xx + dx], order=1, mode="constant")


def find_bg(name):
    """인물 전용 배경이 있으면 그 경로를, 없으면 공용 배경(없으면 None)을 돌려준다."""
    for ext in (".webp", ".png", ".jpg", ".jpeg"):
        path = os.path.join(BG_DIR, name + ext)
        if os.path.exists(path):
            return path
    return BG_PATH if os.path.exists(BG_PATH) else None


def background(path):
    """수묵 배경 그림을 캔버스에 꽉 차게 맞춰 불러온다. 종이색은 순백으로 맞춘다."""
    im = Image.open(path).convert("RGB")
    k = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    a = np.asarray(im.crop((x, y, x + W, y + H)), np.float32) / 255
    paper = np.quantile(a.reshape(-1, 3)[::97], 0.80, axis=0)
    return np.clip(a / paper, 0, 1)


def inside():
    """테두리 안쪽만 1 인 마스크."""
    m = np.zeros((H, W), np.float32)
    m[M:H - M, M:W - M] = 1
    return m


# ───────────────────────── 붓자국 ─────────────────────────

def brush_stroke(w, h, seed, dry_start=0.5, head=14, edge=0.07):
    """왼쪽에서 오른쪽으로 그은 굵은 붓자국. 오른쪽으로 갈수록 먹이 말라 갈라진다."""
    rng = np.random.default_rng(seed)
    x = np.arange(w, dtype=np.float32)[None, :]
    y = np.arange(h, dtype=np.float32)[:, None]
    tx, ty = x / (w - 1), y / (h - 1)

    bristle = noise1d(rng, h, max(2.0, h / 26))[:, None]            # 붓털마다 다른 먹 양
    streak = noise2d(rng, w, h, cx=w / 5, cy=max(2.0, h / 30), octaves=3)
    grain = noise2d(rng, w, h, cx=h * 0.5, cy=max(1.5, h / 60))
    score = 0.50 * bristle + 0.38 * streak + 0.12 * grain
    score = score - 0.22 * (1 - np.sin(np.pi * ty)) ** 2             # 붓 가장자리는 먹이 적다
    lo, hi = np.quantile(score, [0.02, 0.98])
    score = np.clip((score - lo) / (hi - lo), 0, 1)

    t = np.clip((tx - dry_start) / (1 - dry_start), 0, 1)
    thr = -0.15 + 1.2 * t ** 1.15
    a = sstep(thr - 0.035, thr + 0.035, score)

    top = h * (edge + 0.05 * (noise1d(rng, w, w / 7) - 0.5) + 0.10 * t[0] ** 2)
    bot = h * (1 - edge - 0.05 * (noise1d(rng, w, w / 7) - 0.5) - 0.10 * t[0] ** 2)
    a = a * sstep(top[None, :] - 1.2, top[None, :] + 1.2, y) * sstep(bot[None, :] + 1.2, bot[None, :] - 1.2, y)

    if head:                                                         # 붓을 처음 댄 자리
        x0 = head * noise1d(rng, h, max(2.0, h / 12))[:, None]
        a = a * sstep(x0 - 1.5, x0 + 1.5, x)
    return a.astype(np.float32)


def brush_line(length, th, seed, wobble=1.6, dryness=0.30):
    """가는 붓선 한 줄. 굵기가 조금씩 변하고 끝에서 먹이 마른다."""
    rng = np.random.default_rng(seed)
    hh = int(th * 4) + 8
    x = np.arange(length, dtype=np.float32)
    y = np.arange(hh, dtype=np.float32)[:, None]
    tx = x / (length - 1)
    cy = hh / 2 + wobble * (noise1d(rng, length, length / 5) - 0.5) * 2
    half = th / 2 * (0.60 + 0.80 * noise1d(rng, length, length / 9, octaves=3))
    half = half * sstep(0.0, 0.010, tx) * (0.30 + 0.70 * sstep(1.0, 0.93, tx))
    a = sstep(half[None, :] + 0.8, half[None, :] - 0.8, np.abs(y - cy[None, :]))
    gaps = noise2d(rng, length, hh, cx=length / 40, cy=2.0)
    thr = dryness + 0.28 * sstep(0.80, 1.0, tx)[None, :]
    return (a * sstep(thr - 0.03, thr + 0.03, gaps)).astype(np.float32)


def splatter(rng, n, cx, cy, sx, sy, rmin, rmax):
    """붓을 털 때 튄 먹 점."""
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    for _ in range(n):
        px, py = rng.normal(cx, sx), rng.normal(cy, sy)
        r = rmin + (rmax - rmin) * rng.random() ** 3
        k = 0.7 + 0.6 * rng.random()
        d.ellipse([px - r, py - r * k, px + r, py + r * k], fill=255)
    return ndi.gaussian_filter(np.asarray(im, np.float32) / 255, 0.7)


def moon(cx, cy, r, seed):
    """인물 뒤의 옅은 먹 달. 가장자리에 먹이 고인 수채 번짐을 흉내 낸다."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.hypot(xx - cx, yy - cy) + (noise2d(rng, W, H, 70, octaves=3) - 0.5) * r * 0.06
    disc = sstep(r + 2.5, r - 2.5, d)
    rim = disc * sstep(r * 0.86, r, d)
    tex = noise2d(rng, W, H, 200, octaves=3)
    return disc * (0.075 + 0.07 * tex) + rim * 0.07


def mountains(seed, base_y, height, strength, x_fade):
    """옅은 먹으로 번지게 그린 먼 산. 능선은 또렷하고 아래로 갈수록 안개에 묻힌다."""
    rng = np.random.default_rng(seed)
    x = np.arange(W, dtype=np.float32)
    big = 1 - np.abs(2 * noise1d(rng, W, 300 * S, octaves=2) - 1)      # 뾰족한 봉우리
    small = 1 - np.abs(2 * noise1d(rng, W, 70 * S, octaves=3) - 1)
    ridge = ndi.gaussian_filter1d((0.70 * big + 0.30 * small) ** 1.5, 5 * S)   # 꺾인 능선을 둥글린다
    env = sstep(x_fade[1] * S, x_fade[0] * S, x)                        # 오른쪽으로 갈수록 사라진다
    top = base_y * S - height * S * ridge * (0.35 + 0.65 * env)
    y = np.arange(H, dtype=np.float32)[:, None]
    depth = y - top[None, :]
    wobble = (noise2d(rng, W, H, 26 * S, octaves=3) - 0.5) * 10 * S
    body = sstep(-1.5, 1.5, depth + wobble * 0.25) * np.exp(-np.clip(depth + wobble, 0, None) / (46 * S))
    tex = 0.65 + 0.35 * noise2d(rng, W, H, 90 * S, 30 * S, octaves=3)
    return body * tex * strength * env[None, :]


# ───────────────────────── 글자와 낙관 ─────────────────────────

def split_glyph(a, lo, hi):
    """글자를 좌우 부수로 나눈다. 글자 너비의 lo~hi 구간에서 먹을 가장 적게 지나는 세로 길을 따라 자른다."""
    xs = np.where((a > 0.5).any(0))[0]
    c0, c1 = int(xs[0] + (xs[-1] - xs[0]) * lo), int(xs[0] + (xs[-1] - xs[0]) * hi)
    cost = ndi.gaussian_filter(a, 1.0)[:, c0:c1] * 10
    cost = cost + 0.002 * np.abs(np.arange(c1 - c0) - (c1 - c0) / 2)[None, :]
    h, w = cost.shape
    acc, back = cost.copy(), np.zeros((h, w), int)
    for y in range(1, h):
        best, arg = np.full(w, np.inf), np.zeros(w, int)
        for k in (0, -1, 1, -2, 2):                      # 한 줄 내려갈 때 옆으로 두 칸까지 움직인다
            prev = np.full(w, np.inf)
            if k < 0:
                prev[-k:] = acc[y - 1, :w + k]
            elif k > 0:
                prev[:w - k] = acc[y - 1, k:]
            else:
                prev = acc[y - 1].copy()
            prev += abs(k) * 0.01
            better = prev < best
            best[better], arg[better] = prev[better], k
        acc[y] += best
        back[y] = arg
    path = np.zeros(h, int)
    path[-1] = int(np.argmin(acc[-1]))
    for y in range(h - 1, 0, -1):
        path[y - 1] = path[y] + back[y, path[y]]
    left = np.arange(a.shape[1])[None, :] < (path + c0)[:, None]
    return a * left, a * ~left


def ink_box(a):
    ys, xs = np.where(a > 0.3)
    return xs.min(), xs.max() + 1, ys.min(), ys.max() + 1


def wide_bars(a, frac):
    """잉크가 글자 너비의 frac 이상 이어지는 가로획들의 (윗줄, 아랫줄 다음)."""
    x0, x1, y0, y1 = ink_box(a)
    on = np.zeros(a.shape[0], bool)
    for y in range(y0, y1):
        lab, n = ndi.label(a[y, x0:x1] > 0.5)
        on[y] = n > 0 and np.bincount(lab[lab > 0]).max() >= frac * (x1 - x0)
    lab, n = ndi.label(on)
    return [(np.where(lab == i)[0][0], np.where(lab == i)[0][-1] + 1) for i in range(1, n + 1)]


def stretch(a, w, h):
    im = Image.fromarray((a * 255).astype(np.uint8)).resize((int(w), int(h)), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def graft(body, donor, squeeze, px):
    """body 의 맨 아래 긴 가로획 밑을 지우고, donor 의 맨 아래 가로획 밑(다리)을 그 자리에 붙인다."""
    x0, x1, y0, y1 = ink_box(body)
    bar = wide_bars(body, 0.80)[-1][1]
    rows = np.arange(body.shape[0])[:, None]
    keep, low = body.copy(), (body > 0.3) & (rows >= bar)
    lab, n = ndi.label(low)
    for i in range(1, n + 1):                             # 가로획의 처진 끝은 남기고 긴 획만 지운다
        if np.where(lab == i)[0].max() >= bar + 0.35 * (y1 - bar):
            keep[ndi.binary_dilation(lab == i, iterations=2) & (rows >= bar)] = 0
    end = np.where((keep > 0.3).any(1))[0].max() + 1
    top = stretch(keep[y0:end, x0:x1], x1 - x0, round((end - y0) * squeeze))
    out = np.zeros_like(body)
    out[y0:y0 + top.shape[0], x0:x1] = top
    bar = y0 + round((bar - y0) * squeeze)

    dx0, dx1, _, dy1 = ink_box(donor)
    legs = donor[wide_bars(donor, 0.55)[-1][1]:dy1, dx0:dx1].copy()
    lab, n = ndi.label(legs > 0.3)
    for i in range(1, n + 1):                             # 딸려 온 가로획 끝자락은 버린다
        if np.where(lab == i)[0].max() < 0.5 * legs.shape[0]:
            legs[ndi.binary_dilation(lab == i, iterations=2)] = 0
    lap = max(1, round(px / 100))
    legs = stretch(legs, x1 - x0, y1 - bar + lap)
    legs = ndi.maximum_filter(legs, size=(2 * round(px / 150) + 1, 1))   # 눌려서 가늘어진 획을 되살린다
    part = out[bar - lap:bar - lap + legs.shape[0], x0:x1]
    part[:] = np.maximum(part, legs)
    return out


@functools.lru_cache(maxsize=None)
def glyph(kind, ch, px):
    """글자 하나를 한 변 2*px 인 알파로 그린다. 기준선 왼쪽 끝이 (px/2, 1.4*px) 에 온다.
    글꼴에 없는 글자는 COMPOSE, INSET, GRAFT 에 적힌 대로 조합한다."""
    if ch in INSET:
        fsrc, isrc, ref, fh, iw, ih = INSET[ch]
        ys, xs = np.where(glyph(kind, ref, px) > 0.3)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1

        def fit(a, w, h):
            ys, xs = np.where(a > 0.3)
            a = Image.fromarray((a[ys.min():ys.max() + 1, xs.min():xs.max() + 1] * 255).astype(np.uint8))
            return np.asarray(a.resize((int(w), int(h)), Image.LANCZOS), np.float32) / 255

        whole = glyph(kind, fsrc, px)                     # 가장 큰 덩어리가 바깥 틀이다
        lab, n = ndi.label(whole > 0.3)
        big = 1 + int(np.argmax(ndi.sum(np.ones_like(lab), lab, np.arange(1, n + 1))))
        box = fit(whole * ndi.binary_dilation(lab == big, iterations=3), x1 - x0, fh * (y1 - y0))
        core = fit(glyph(kind, isrc, px), iw * (x1 - x0), ih * (y1 - y0))
        core = ndi.maximum_filter(core, size=2 * round(px / 150) + 1)   # 줄여서 가늘어진 획을 되살린다
        out = np.zeros((2 * px, 2 * px), np.float32)
        out[y1 - box.shape[0]:y1, x0:x0 + box.shape[1]] = box
        cx = int((x0 + x1) / 2 - core.shape[1] / 2)
        part = out[y0:y0 + core.shape[0], cx:cx + core.shape[1]]
        part[:] = np.maximum(part, core)
        return out
    if ch in GRAFT:
        bsrc, dsrc, squeeze = GRAFT[ch]
        return graft(glyph(kind, bsrc, px), glyph(kind, dsrc, px), squeeze, px)
    if ch in COMPOSE:
        (lsrc, l0, l1), (rsrc, r0, r1), gap = COMPOSE[ch]
        left = split_glyph(glyph(kind, lsrc, px), l0, l1)[0]
        right = split_glyph(glyph(kind, rsrc, px), r0, r1)[1]
        lx, rx = np.where((left > 0.5).any(0))[0], np.where((right > 0.5).any(0))[0]
        both = np.maximum(left, np.roll(right, int(lx[-1] + gap * px - rx[0]), axis=1))
        xs = np.where((both > 0.5).any(0))[0]             # 글자 칸의 가운데로 옮긴다
        return np.roll(both, int(px - (xs[0] + xs[-1]) / 2), axis=1)
    im = Image.new("L", (2 * px, 2 * px), 0)
    ImageDraw.Draw(im).text((px // 2, int(px * 1.4)), ch, font=font(kind, px), fill=255, anchor="ls")
    return np.asarray(im, np.float32) / 255


def hanja_alpha(text, kind, px, x, y, align="left", valign="center", stroke=0):
    """text_alpha 와 같되, 글꼴에 없는 한자가 섞여 있으면 조합한 글자로 그린다."""
    px = int(px)
    if not any(ch in MADE for ch in text):
        return text_alpha(text, font(kind, px), x, y, align, valign, stroke)
    adv = font(kind, px).getlength("訓")
    at = np.cumsum([0] + [adv * (0.45 if ch == " " else 1) for ch in text[:-1]])   # 띄어쓰기는 반 칸
    strip = np.zeros((2 * px, int(np.ceil(at[-1])) + 2 * px), np.float32)
    for x0, ch in zip(np.round(at).astype(int), text):
        if ch != " ":
            strip[:, x0:x0 + 2 * px] = np.maximum(strip[:, x0:x0 + 2 * px], glyph(kind, ch, px))
    if stroke:
        strip = ndi.maximum_filter(strip, size=2 * stroke + 1)
    ys, xs = np.where(strip > 0.02)
    l, r, t, b = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    ox = int(round({"left": x - l, "right": x - r, "center": x - (l + r) / 2}[align]))
    oy = int(round({"top": y - t, "bottom": y - b, "center": y - (t + b) / 2}[valign]))
    out = np.zeros((H, W), np.float32)
    ink = strip[t:b, l:r]
    out[oy + t:oy + b, ox + l:ox + r] = ink
    return out, (ox + l, oy + t, ox + r, oy + b)


def text_alpha(text, f, x, y, align="left", valign="center", stroke=0):
    """글자를 캔버스 크기 알파로 그린다. 글자의 실제 외곽 상자를 기준으로 맞춘다."""
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    l, t, r, b = d.textbbox((0, 0), text, font=f, anchor="ls", stroke_width=stroke)
    ox = {"left": x - l, "right": x - r, "center": x - (l + r) / 2}[align]
    oy = {"top": y - t, "bottom": y - b, "center": y - (t + b) / 2}[valign]
    d.text((ox, oy), text, font=f, fill=255, anchor="ls", stroke_width=stroke, stroke_fill=255)
    return np.asarray(im, np.float32) / 255, (ox + l, oy + t, ox + r, oy + b)


def seal(text, size, seed):
    """붉은 인주로 찍은 음각 낙관. 글자는 오른쪽 줄부터 세로로 읽는다."""
    rng = np.random.default_rng(seed)
    pad = 14
    n = size + pad * 2
    im = Image.new("L", (n, n), 0)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([pad, pad, pad + size, pad + size], radius=size * 0.08, fill=255)
    if len(text) == 4:
        scale, cells = 0.41, [(0.73, 0.27), (0.73, 0.73), (0.27, 0.27), (0.27, 0.73)]
    else:
        scale, cells = 0.44, [(0.5, 0.27), (0.5, 0.73)]
    cut = np.zeros((n, n), np.float32)                                # 글꼴에 없어 조합해 만든 글자
    for ch, (fx, fy) in zip(text, cells):
        cx, cy = pad + size * fx, pad + size * fy
        if ch in MADE:
            g = glyph("small", ch, int(size * scale))
            ys, xs = np.where(g > 0.02)
            g = g[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
            y0, x0 = int(round(cy - g.shape[0] / 2)), int(round(cx - g.shape[1] / 2))
            cut[y0:y0 + g.shape[0], x0:x0 + g.shape[1]] = g
            continue
        f = font("small", size * scale)
        l, t, r, b = d.textbbox((0, 0), ch, font=f, anchor="ls")
        d.text((cx - (l + r) / 2, cy - (t + b) / 2), ch, font=f, fill=0, anchor="ls")
    a = np.asarray(im, np.float32) / 255 * (1 - cut)
    a = roughen(a, rng, amp=1.3, cell=16)
    worn = noise2d(rng, n, n, 6, octaves=2)                          # 인주가 덜 묻은 자리
    thr = np.quantile(worn, 0.05)
    a = a * sstep(thr - 0.02, thr + 0.02, worn) * (0.88 + 0.12 * noise2d(rng, n, n, 30))
    return a


def vtext_alpha(text, f, cx, y, cell):
    """세로쓰기. 글자를 높이 cell 짜리 칸에 하나씩 넣어 위에서 아래로 쌓는다."""
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    for ch in text:
        if ch == " ":
            y += cell * 0.4
            continue
        l, t, r, b = d.textbbox((0, 0), ch, font=f, anchor="ls")
        d.text((cx - (l + r) / 2, y + cell / 2 - (t + b) / 2), ch, font=f, fill=255, anchor="ls")
        y += cell
    return np.asarray(im, np.float32) / 255, y


def label_mist(canvas, name, title, seed, strength=0.80, rise=70):
    """이름표가 놓일 왼쪽 아래 배경을 안개처럼 옅게 지운다. 글씨가 산 그림에 묻히지 않게 하려는 것.
    strength 는 지우는 정도, rise 는 이름 위로 안개가 올라가는 높이."""
    y = 392 * S
    _, box = text_alpha(name, font("hangul", 92 * S), 66 * S, y)
    _, tbox = text_alpha(title, font("hangul", 46 * S), box[2] + 22 * S, y + 12 * S)
    rng = np.random.default_rng(seed + 50)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    drift = (noise2d(rng, W, H, 120 * S, 60 * S, octaves=3) - 0.5) * 90 * S
    m = sstep(box[1] - rise * S, box[1] + 6 * S, yy + drift * 0.5) * sstep(tbox[2] + 200 * S, tbox[2] + 20 * S, xx + drift)
    canvas[:] = 1 - (1 - canvas) * (1 - strength * m[..., None])


def label_underline(canvas, name, title, group, seed, rng):
    """띠 없이 먹으로 쓴 이름과 직함, 그 아래 붉은 붓 밑줄. 밑줄 끝 위치를 돌려준다."""
    y = 392 * S
    name_a, box = text_alpha(name, font("hangul", 92 * S), 66 * S, y)
    title_a, tbox = text_alpha(title, font("hangul", 46 * S), box[2] + 22 * S, y + 12 * S)
    paint(canvas, roughen(name_a, rng, amp=1.0 * S, cell=18 * S), INK)
    paint(canvas, roughen(title_a, rng, amp=0.8 * S, cell=18 * S) * 0.82, INK)
    line_w = int(tbox[2] - 50 * S + 70 * S)
    line = brush_stroke(line_w, 11 * S, seed + 20, dry_start=0.62, head=8)
    paint(canvas, line, RED, (50 * S, 440 * S - 5 * S))
    return 50 * S + line_w, 440 * S


def label_slip(canvas, name, title, group, seed, rng):
    """족자의 제목 쪽지처럼 세로로 쓴 이름표. 위에 소속, 큰 이름, 옆줄에 작은 직함."""
    x0, y0 = M + 24 * S, M + 20 * S
    pad, head_h = 11 * S, 38 * S
    name_cell, title_cell = 76 * S, 36 * S
    name_w, title_w = 84 * S, 38 * S
    title_n = len(title.replace(" ", "")) + 0.4 * title.count(" ")
    body_h = max(name_cell * len(name), title_cell * title_n + 12 * S)
    w, h = int(pad + name_w + title_w + pad * 0.7), int(head_h + body_h + pad * 2.2)

    canvas[y0:y0 + h, x0:x0 + w] = 1.0                                 # 쪽지 종이
    th = 2.6 * S
    for i, (x, y, length, vertical) in enumerate([
            (x0 - 4 * S, y0, w + 8 * S, False), (x0 - 4 * S, y0 + h, w + 8 * S, False),
            (x0, y0 - 4 * S, h + 8 * S, True), (x0 + w, y0 - 4 * S, h + 8 * S, True)]):
        a = brush_line(int(length), th, seed + 20 + i, wobble=1.0, dryness=0.12)
        if vertical:
            paint(canvas, a.T, INK, (x - a.shape[0] / 2, y))
        else:
            paint(canvas, a, INK, (x, y - a.shape[0] / 2))

    g_a, _ = text_alpha(group, font("small", 23 * S), x0 + w / 2, y0 + head_h / 2 + 2 * S, align="center")
    paint(canvas, g_a * 0.9, INK)
    rule = brush_line(int(w - pad * 1.6), 1.5 * S, seed + 25)
    paint(canvas, rule, INK, (x0 + pad * 0.8, y0 + head_h - rule.shape[0] / 2))

    top = y0 + head_h + pad
    n_a, _ = vtext_alpha(name, font("hangul", 84 * S), x0 + pad + name_w / 2, top, name_cell)
    t_a, _ = vtext_alpha(title, font("hangul", 37 * S), x0 + pad + name_w + title_w / 2, top + 8 * S, title_cell)
    paint(canvas, roughen(n_a, rng, amp=1.0 * S, cell=18 * S), INK)
    paint(canvas, roughen(t_a, rng, amp=0.7 * S, cell=18 * S) * 0.85, INK)
    return None


# ───────────────────────── 인물 그림 ─────────────────────────

def load_portrait(path):
    """밝은 단색 배경의 인물 그림에서 인물 영역을 가려낸다.

    돌려주는 값: 그림, 인물 알파, 인물 바깥을 가장자리 번짐만 남기고 흰색으로 민 그림.
    """
    img = np.asarray(Image.open(path).convert("RGB"), np.float32) / 255
    h, w = img.shape[:2]
    strips = [img[:6].reshape(-1, 3), img[:, :6].reshape(-1, 3), img[:, -6:].reshape(-1, 3)]
    bgc = np.median(np.concatenate(strips), axis=0)                  # 위·좌·우 가장자리의 배경색
    blank = np.abs(img - bgc).max(axis=2) < 0.07
    if bgc.min() > 0.8:
        img = np.clip(img / bgc, 0, 1)                               # 배경을 순백으로 맞춘다
    core = ndi.binary_erosion(blank, iterations=3, border_value=1)   # 선이 끊긴 틈으로 새지 않게
    lab, _ = ndi.label(core)
    ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, ids[ids > 0])
    bg = ndi.binary_dilation(bg, iterations=6, mask=blank)
    # 인물에서 멀리 떨어진 작은 점(종이 티끌)은 배경으로 돌린다. 인물 가까이의 잔머리나 끈 조각은 둔다
    parts, n = ndi.label(~bg)
    if n > 1:
        ids = np.arange(1, n + 1)
        area = ndi.sum(np.ones_like(parts), parts, ids)
        away = ndi.distance_transform_edt(parts != ids[np.argmax(area)])
        gap = ndi.minimum(away, parts, ids)
        bg |= np.isin(parts, ids[(area < 1.5e-4 * w * h) & (gap > 0.05 * h)])
    fig = 1 - ndi.gaussian_filter(bg.astype(np.float32), 1.0)
    keep = sstep(18, 5, ndi.distance_transform_edt(bg))[..., None]
    soft = 1 - (1 - img) * keep if bgc.min() > 0.8 else np.ones_like(img)

    # 인물이 그림 좌우 끝에서 잘렸다면 그 자리를 물감이 번지다 만 것처럼 들쭉날쭉하게 흐린다
    rng = np.random.default_rng(zlib.crc32(os.path.basename(path).encode("utf-8")))
    edge = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :].astype(np.float32)
    wobble = noise2d(rng, w, h, 0.06 * w, octaves=3) * 0.09 * w
    feather = sstep(0, 1, (edge - wobble) / (0.05 * w))
    # 실제로 끝에 닿은 높이에서만 흐린다. 끝 가까이 왔을 뿐 닿지 않은 어깨·소매는 그대로 둔다
    reach = np.zeros((h, w), np.float32)
    for cols, side in ((slice(0, 3), slice(0, w // 2)), (slice(w - 3, w), slice(w // 2, w))):
        hit = (fig[:, cols] > 0.5).any(axis=1).astype(np.float32)
        reach[:, side] = np.clip(ndi.gaussian_filter1d(hit, 0.02 * h) * 3, 0, 1)[:, None]
    feather = 1 - reach * (1 - feather)
    return img, fig * feather, 1 - (1 - soft) * feather[..., None]


def place_portrait(canvas, name):
    img, fig, soft = load_portrait(find_src(name))
    h0, w0 = fig.shape
    cfg = PLACE.get(name, {})

    solid = fig > 0.5
    lab, n = ndi.label(solid)
    if n > 1:                                                        # 종이의 작은 얼룩 점은 빼고 위치를 잡는다
        area = ndi.sum(solid, lab, np.arange(1, n + 1))
        solid = np.isin(lab, 1 + np.where(area >= 1.5e-4 * h0 * w0)[0])
    rows = np.where(solid.sum(axis=1) > 3)[0]
    top_row = int(rows[0]) if len(rows) else 0
    cols = np.where(solid[top_row:top_row + int(0.22 * h0)].any(axis=0))[0]
    head_x = cfg.get("head_x", (cols[0] + cols[-1]) / 2 if len(cols) else w0 / 2)
    top = cfg.get("top", max(0.0, top_row - 34 * h0 / 1216))
    sc = cfg.get("scale", 0.68 * 1216 / h0) * S
    size = (round(w0 * sc), round(h0 * sc))

    def rs(a):
        if a.ndim == 3:
            return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize(size, Image.LANCZOS), np.float32) / 255
        return np.clip(np.asarray(Image.fromarray(a.astype(np.float32)).resize(size, Image.LANCZOS), np.float32), 0, 1)

    img, fig, soft = rs(img), rs(fig), rs(soft)
    x0 = round(cfg.get("cx", 850) * S - head_x * sc)
    y0 = round(M - top * sc)
    xa, xb = max(x0, M), min(x0 + size[0], W - M)                    # 테두리 안쪽만 보인다
    ya, yb = max(y0, M), min(y0 + size[1], H - M)
    sx, sy = slice(xa - x0, xb - x0), slice(ya - y0, yb - y0)
    region = canvas[ya:yb, xa:xb] * soft[sy, sx]                     # 바깥 번짐은 종이에 스민다
    f = fig[sy, sx][..., None]
    canvas[ya:yb, xa:xb] = region * (1 - f) + img[sy, sx] * f


# ───────────────────────── 카드 조립 ─────────────────────────

def draw_frame(canvas, seed):
    """붓으로 그은 네 변의 테두리."""
    th = 3.4 * S
    over = 9 * S
    for i, (x, y, length, vertical) in enumerate([
            (M - over, M, W - 2 * M + 2 * over, False),
            (M - over, H - M, W - 2 * M + 2 * over, False),
            (M, M - over, H - 2 * M + 2 * over, True),
            (W - M, M - over, H - 2 * M + 2 * over, True)]):
        a = brush_line(length, th, seed + 10 + i)
        if i == 1:
            a = a[:, ::-1]
        if vertical:
            a = a.T if i == 2 else a.T[::-1]
            paint(canvas, a, INK, (x - a.shape[1] / 2, y))
        else:
            paint(canvas, a, INK, (x, y - a.shape[0] / 2))


def save_card(canvas, name):
    os.makedirs(OUT_DIR, exist_ok=True)
    big = Image.fromarray((np.clip(canvas, 0, 1) * 255 + 0.5).astype(np.uint8))
    big.save(os.path.join(OUT_DIR, f"{name}@2x.png"), optimize=True)
    small = big.resize((W // S, H // S), Image.LANCZOS)
    small.save(os.path.join(OUT_DIR, f"{name}.png"), optimize=True)
    return os.path.join(OUT_DIR, f"{name}.png")


def find_scene(name):
    for ext in (".webp", ".png", ".jpg", ".jpeg"):
        path = os.path.join(SCENE_DIR, name + ext)
        if os.path.exists(path):
            return path
    return None


def make_scene(name):
    """장소 그림의 아래쪽 빈 바닥에 붓글씨 제목을 얹는다. 큰 한자, 낙관, 붉은 붓선 사이의 한글 이름."""
    hanja, seal_text = SCENES[name]
    seed = zlib.crc32(name.encode("utf-8"))
    rng = np.random.default_rng(seed)
    canvas = np.ones((H, W, 3), np.float32)
    frame = inside()[..., None]
    canvas = canvas * (1 - frame) + background(find_scene(name)) * frame

    cx = W / 2
    hanja_a, hbox = hanja_alpha(hanja, "hanja", 84 * S, cx, 345 * S,
                                align="center", valign="top", stroke=int(0.5 * S))
    cap_a, cbox = text_alpha(name, font("hangul", 40 * S), cx, 452 * S, align="center")

    # 제목 자리의 그림을 안개처럼 옅게 지운다
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    drift = (noise2d(np.random.default_rng(seed + 50), W, H, 120 * S, 60 * S, octaves=3) - 0.5) * 70 * S
    reach = np.hypot((xx - cx + drift) / ((hbox[2] - hbox[0]) / 2 + 190 * S),
                     (yy - 413 * S + drift * 0.4) / (105 * S))
    canvas[:] = 1 - (1 - canvas) * (1 - 0.78 * sstep(1.0, 0.45, reach)[..., None] * frame)

    draw_frame(canvas, seed)
    paint(canvas, roughen(hanja_a, rng, amp=0.7 * S, cell=14 * S), INK)
    seal_size = 50 * S
    paint(canvas, seal(seal_text, seal_size, seed + 30), RED,
          (hbox[2] + 16 * S - 14, hbox[3] - seal_size - 14 - 2 * S))
    paint(canvas, roughen(cap_a, rng, amp=0.8 * S, cell=18 * S) * 0.90, INK)

    # 한글 이름 양옆으로 바깥을 향해 그은 붉은 붓선
    reach_x = (hbox[2] - hbox[0]) / 2 + 30 * S
    for side, x_in in ((-1, cbox[0] - 20 * S), (1, cbox[2] + 20 * S)):
        length = int(reach_x - abs(x_in - cx))
        line = brush_stroke(length, 9 * S, seed + 20 + side, dry_start=0.45, head=8)
        y = 454 * S - line.shape[0] / 2
        paint(canvas, line if side > 0 else line[:, ::-1], RED, (x_in if side > 0 else x_in - length, y))
    paint(canvas, splatter(rng, 9, hbox[0] - 18 * S, hbox[3] - 14 * S, 14 * S, 18 * S, 0.7 * S, 2.6 * S), INK)
    paint(canvas, splatter(rng, 10, cx + reach_x + 16 * S, 454 * S, 20 * S, 9 * S, 0.7 * S, 3.0 * S), INK)
    return save_card(canvas, name)


def make_card(name, label=None):
    label = label or LABEL_STYLE
    hanja, title, seal_text, group = CARDS[name]
    seed = zlib.crc32(name.encode("utf-8"))
    rng = np.random.default_rng(seed)
    canvas = np.ones((H, W, 3), np.float32)

    # 1. 배경: 수묵 그림이 있으면 그것을, 없으면 코드로 그린 달과 먼 산을 테두리 안쪽에 깐다
    frame = inside()[..., None]
    bg_path = find_bg(name)
    if bg_path:
        canvas = canvas * (1 - frame) + background(bg_path) * frame
    else:
        head_x = PLACE.get(name, {}).get("cx", 850) * S
        wash = moon(head_x + 135 * S, 178 * S, 150 * S, seed + 1)
        wash = wash + mountains(seed + 2, 330, 170, 0.11, (760, 1120))
        wash = wash + mountains(seed + 3, 372, 120, 0.17, (560, 980))
        canvas *= 1 - np.clip(wash, 0, 0.6)[..., None] * frame * (1 - INK * 2.2)

    if label != "slip":
        label_mist(canvas, name, title, seed, **MIST.get(name, {}))

    # 2. 인물
    place_portrait(canvas, name)

    # 3. 붓으로 그은 테두리
    draw_frame(canvas, seed)

    # 4. 이름표
    tail = (label_slip if label == "slip" else label_underline)(canvas, name, title, group, seed, rng)

    # 5. 큰 한자 이름과 낙관
    hx = W - M - 46 * S
    hsize = (138 if len(hanja) <= 2 else 116) * S
    hanja_a, hbox = hanja_alpha(hanja, "hanja", hsize, hx, M + 36 * S,
                                align="right", valign="top", stroke=int(0.5 * S))
    paint(canvas, roughen(hanja_a, rng, amp=0.7 * S, cell=14 * S), INK)
    seal_size = 66 * S
    paint(canvas, seal(seal_text, seal_size, seed + 30), RED,
          (hx - seal_size - 14 + 2 * S, hbox[3] + 20 * S))

    # 6. 튄 먹 점
    if tail:
        paint(canvas, splatter(rng, 14, tail[0], tail[1], 26 * S, 12 * S, 0.7 * S, 3.6 * S), INK)
    paint(canvas, splatter(rng, 9, hbox[0] - 16 * S, hbox[3] - 10 * S, 14 * S, 22 * S, 0.7 * S, 2.6 * S), INK)

    # 7. 왼쪽 위 세로 소속 표기 (세로 쪽지는 소속을 쪽지 안에 넣는다)
    if label != "slip":
        f = font("small", 25 * S)
        gy = M + 34 * S
        for ch in group:
            a, b = text_alpha(ch, f, M + 40 * S, gy, align="center", valign="top")
            paint(canvas, a * 0.86, INK)
            gy = b[3] + 7 * S
        paint(canvas, brush_line(int(gy - M - 26 * S), 1.6 * S, seed + 40).T, INK, (M + 62 * S, M + 30 * S))

    return save_card(canvas, name)


if __name__ == "__main__":
    asked = sys.argv[1:]
    for who in asked:
        if who in SCENES:
            if not find_scene(who):
                sys.exit(f"그림이 없습니다: cards/scene/{who}.webp")
        elif who not in CARDS:
            sys.exit(f"등록되지 않은 이름: {who}")
        elif not find_src(who):
            sys.exit(f"그림이 없습니다: cards/src/{who}.webp")
    todo = asked or [n for n in CARDS if find_src(n)] + [n for n in SCENES if find_scene(n)]
    for who in todo:
        print(make_scene(who) if who in SCENES else make_card(who))
    if not asked:
        waiting = [n for n in CARDS if not find_src(n)]
        done = sum(n in CARDS for n in todo)
        print(f"완성 {done}명, 장소 {len(todo) - done}곳, 그림 대기 {len(waiting)}명: {' '.join(waiting)}")

# 앱에 넣을 글꼴(Galmuri, SIL OFL 1.1)을 가볍게 만든다: 한글 + 영문·숫자 + 소스에 실제로 나오는 한자·기호만 남긴다.
# 쓰는 법: python3 fonts/subset.py <Galmuri dist 폴더>   (pip install fonttools brotli)
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
base = set(range(0x20, 0x7F)) | set(range(0x3131, 0x318F)) | set(range(0xAC00, 0xD7A4))  # 영문·숫자, 자모, 한글 11,172자 전부
for path in glob.glob(root + '/src/**/*.*', recursive=True):
    base |= {ord(c) for c in open(path, encoding='utf8').read() if ord(c) > 0x7F}
base |= {ord(c) for c in '‘’“”…·•–—→←↑↓♥♡★☆※○●□■△▲▽▼◇◆×÷±°′″~'}
for name in ['Galmuri14', 'Galmuri11', 'Galmuri11-Bold']:
    chars = base
    opt = subset.Options()
    opt.flavor = 'woff2'
    opt.layout_features = []
    opt.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]
    opt.notdef_outline = True
    font = TTFont(f'{src}/{name}.woff2')
    have = set(font.getBestCmap())
    s = subset.Subsetter(opt)
    s.populate(unicodes=sorted(chars & have))
    s.subset(font)
    out = f'{here}/{name}.subset.woff2'
    font.save(out)
    print(name, len(chars & have), 'glyphs', os.path.getsize(out) // 1024, 'KB', 'missing hanja:', ''.join(chr(c) for c in sorted(chars - have) if 0x4E00 <= c <= 0x9FFF))

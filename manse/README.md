# 팔자좋냥

생년월일을 넣으면 사주팔자(만세력)와 서양 별자리 출생 차트를 계산해 고양이 말투로 풀어 주고,
계산값이 모두 담긴 프롬프트를 복사해 ChatGPT·Claude에 붙여 넣을 수 있게 해 주는 앱.

- `src/core` — 계산 (절기 기준 사주, 십성·12운성·신살·합충·대운, 행성 황경·상승점, 두 사람 궁합 `match.js`)
- `src/data` — 해석 문구 사전
- `src/prompt.js` — AI에 붙여 넣을 프롬프트 조립
- `src/ui` — 화면
- `android` — 웹 화면을 그대로 담는 안드로이드 껍데기

```sh
npm install
npm test          # 계산 검증 (독립 구현과 무작위 3,000개 날짜 대조 포함)
npm run build     # dist/index.html 한 파일 (브라우저에서 바로 열림)
TOOLS=<도구 폴더> sh android/build.sh   # android/out/paljajonyang.apk
```

APK 빌드에 필요한 도구: apktool 2.11.1, dalvik-dx 11.0.0_r3(+libcore-dex), android 4.1.1.4 스텁 jar, uber-apk-signer 1.3.0.
글꼴은 픽셀 글꼴 Galmuri(SIL OFL, `fonts/OFL.txt`)를 필요한 글자만 추려(`fonts/subset.py`) 페이지 안에 넣는다.

그림: `art/app-icon.png` 은 런처 아이콘(`android/make_icon.py`), `art/in-app.png` 은 앱 안 로고(`art/make_logo.py` → `src/ui/logo.js`). 화면의 작은 아이콘은 `src/ui/icons.js` 에 12×12 도트로 그려 둔다.

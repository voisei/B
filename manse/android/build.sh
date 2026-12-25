#!/bin/sh
# 웹 앱을 웹뷰 껍데기에 넣어 APK로 만든다.
# 필요한 도구(TOOLS 폴더): apktool.jar, dalvik-dx jar, android 스텁 jar, uber-apk-signer jar
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(dirname "$HERE"); TOOLS=${TOOLS:?TOOLS 폴더를 지정하세요}; OUT=${OUT:-$HERE/out}
rm -rf "$OUT" && mkdir -p "$OUT/classes" "$OUT/stubs" "$OUT/tree"
FONT_CSS='@font-face{font-family:"Nanum Gothic Coding";font-weight:400;src:url("fonts/NanumGothicCoding-Regular.ttf")}@font-face{font-family:"Nanum Gothic Coding";font-weight:700;src:url("fonts/NanumGothicCoding-Bold.ttf")}'
(cd "$ROOT" && FONT_CSS="$FONT_CSS" node build.mjs && cp dist/index.html "$OUT/index.apk.html" && node build.mjs)
cp -r "$HERE/tree/." "$OUT/tree/" && mkdir -p "$OUT/tree/assets" && mkdir -p "$OUT/tree/assets/fonts" && cp "$HERE"/fonts/*.ttf "$HERE/fonts/OFL.txt" "$OUT/tree/assets/fonts/" && mv "$OUT/index.apk.html" "$OUT/tree/assets/index.html"
javac -nowarn --release 8 -cp "$TOOLS/android-4.1.1.4.jar" -d "$OUT/stubs" $(find "$HERE/stub" -name '*.java') 2>&1 | grep -v "Picked up" || true
javac -nowarn --release 8 -cp "$TOOLS/android-4.1.1.4.jar:$OUT/stubs" -d "$OUT/classes" $(find "$HERE/src" -name '*.java') 2>&1 | grep -v "Picked up" || true
java -cp "$TOOLS/dalvik-dx-11.0.0_r3.jar:$TOOLS/libcore-dex-11.0.0_r3.jar" com.android.dx.command.Main --dex --min-sdk-version=26 --output="$OUT/classes.dex" "$OUT/classes" 2>&1 | grep -v "Picked up" || true
java -jar "$TOOLS/apktool.jar" b "$OUT/tree" -o "$OUT/unsigned.apk" 2>&1 | grep -v "Picked up"
(cd "$OUT" && zip -q -X unsigned.apk classes.dex)
java -jar "$TOOLS/uber-apk-signer-1.3.0.jar" -a "$OUT/unsigned.apk" -o "$OUT/signed" --allowResign 2>&1 | grep -E "success|verified|rror|Successfully"
cp "$OUT/signed/unsigned-aligned-debugSigned.apk" "$OUT/paljajonyang.apk" && ls -la "$OUT/paljajonyang.apk"

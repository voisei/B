#!/usr/bin/env bash
# APK를 만든다. 필요한 것: JDK 17+, ANDROID_HOME(build-tools 35.0.0, platforms/android-35), 서명 키.
#   KEYSTORE=내키.jks KEYPASS=비밀번호 ./build.sh 결과.apk
# 서명 키는 저장소에 올리지 않는다. 같은 키로 서명해야 설치된 앱을 업데이트할 수 있다.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?}" "${KEYSTORE:?}" "${KEYPASS:?}"
out=$(realpath -m "${1:-../bandeut-highlighter.apk}")
tools=$ANDROID_HOME/build-tools/35.0.0 jar=$ANDROID_HOME/platforms/android-35/android.jar
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{assets,gen,classes,dex}
cp ../index.html ../detect.js "$work/assets/"
"$tools/aapt2" compile --dir res -o "$work/res.zip"
"$tools/aapt2" link -I "$jar" --manifest AndroidManifest.xml --java "$work/gen" -A "$work/assets" -o "$work/base.apk" "$work/res.zip"
javac -nowarn --release 11 -cp "$jar" -d "$work/classes" $(find src "$work/gen" -name '*.java')
"$tools/d8" --release --min-api 26 --lib "$jar" --output "$work/dex" $(find "$work/classes" -name '*.class')
(cd "$work/dex" && zip -q "$work/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out "$out" "$work/aligned.apk"
rm -f "$out.idsig"
echo "$out"

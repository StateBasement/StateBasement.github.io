#!/usr/bin/env bash
# AR Shooter APK 빌드 (Gradle 없이 SDK 도구로 직접 빌드)
# 필요: JDK, aapt, dalvik-exchange(dx), zipalign, apksigner, android.jar
#   Ubuntu: sudo apt install default-jdk aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
# 사용: ./build.sh   -> ../ar-shooter-v<버전>.apk
set -euo pipefail
cd "$(dirname "$0")"

ANDROID_JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KS=${KS:-$HOME/.android-keys/arshooter.jks}   # 서명키는 저장소 밖에 보관
KS_PASS=${KS_PASS:-arshooter}

# 버전은 웹 코드(js/config.js)의 VERSION 하나로 관리
VERSION=$(sed -n "s/^export const VERSION = '\(.*\)';/\1/p" ../js/config.js)
IFS=. read -r MA MI PA <<< "$VERSION"
CODE=$((MA * 10000 + MI * 100 + PA))
echo "버전 $VERSION (versionCode $CODE)"

rm -rf build && mkdir -p build/gen build/obj build/assets/www
# 1) 웹 게임 파일을 앱 assets 로 복사
cp -r ../index.html ../css ../js ../img build/assets/www/

# 2) 리소스 -> R.java
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I "$ANDROID_JAR"

# 3) 자바 컴파일 -> dex
javac -nowarn -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d build/obj \
  $(find src build/gen -name '*.java') 2>&1 | grep -v "warning: \[options\]" || true
dalvik-exchange --dex --output=build/classes.dex build/obj

# 4) APK 묶기 -> 정렬 -> 서명
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I "$ANDROID_JAR" \
  --version-code "$CODE" --version-name "$VERSION" -F build/unaligned.apk
(cd build && aapt add unaligned.apk classes.dex >/dev/null)
zipalign -f 4 build/unaligned.apk build/aligned.apk

if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -keystore "$KS" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias arshooter \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AR Shooter" >/dev/null 2>&1
  echo "새 서명키 생성: $KS"
fi
OUT=../ar-shooter-v$VERSION.apk
apksigner sign --v4-signing-enabled false --ks "$KS" --ks-pass pass:"$KS_PASS" --ks-key-alias arshooter --out "$OUT" build/aligned.apk
apksigner verify "$OUT" && echo "완료: $OUT"

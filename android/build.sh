#!/usr/bin/env bash
set -euo pipefail

# Builds the Android host APK without Gradle, using the Android SDK
# command-line tools directly: aapt2 -> javac -> d8 -> zipalign -> apksigner.

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/mnt/Data/android-sdk}}"
BUILD_TOOLS="${BUILD_TOOLS:-$SDK/build-tools/35.0.0}"
PLATFORM="${PLATFORM:-$SDK/platforms/android-35/android.jar}"
MIN_SDK=24
TARGET_SDK=35
OUT="$HERE/build/mafia.apk"
ZXING_JAR="$HERE/libs/core-3.5.3.jar"

if [ ! -f "$ZXING_JAR" ]; then
  echo "missing ZXing jar: $ZXING_JAR" >&2
  exit 1
fi

for tool in aapt2 d8 zipalign apksigner; do
  if [ ! -x "$BUILD_TOOLS/$tool" ]; then
    echo "missing build tool: $BUILD_TOOLS/$tool" >&2
    exit 1
  fi
done
if [ ! -f "$PLATFORM" ]; then
  echo "missing android.jar: $PLATFORM" >&2
  exit 1
fi

echo "==> 1/7 نسخ واجهة الويب إلى assets"
rm -rf assets/www
mkdir -p assets/www
cp -a ../dist/. assets/www/

echo "==> 2/7 تجهيز مجلد البناء"
rm -rf build
mkdir -p build/classes build/dex build/gen

echo "==> 3/7 تجميع الموارد (aapt2 compile)"
"$BUILD_TOOLS/aapt2" compile --dir res -o build/resources.zip

echo "==> 4/7 ربط الموارد والمانيفست (aapt2 link)"
"$BUILD_TOOLS/aapt2" link \
  -o build/app-unsigned.apk \
  -I "$PLATFORM" \
  --manifest AndroidManifest.xml \
  -R build/resources.zip \
  -A assets \
  --java build/gen \
  --auto-add-overlay \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK"

echo "==> 5/7 ترجمة Java"
javac \
  -source 17 -target 17 \
  -encoding UTF-8 \
  -classpath "$PLATFORM:$ZXING_JAR" \
  -d build/classes \
  $(find java build/gen -name '*.java' | sort)

echo "==> 6/7 تحويل إلى DEX (d8)"
"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM" \
  --min-api "$MIN_SDK" \
  --output build/dex \
  $(find build/classes -name '*.class' | sort) \
  "$ZXING_JAR"

(cd build && zip -q -j app-unsigned.apk dex/classes.dex)

echo "==> 7/7 التوقيع والمحاذاة"
if [ ! -f debug.keystore ]; then
  keytool -genkeypair -v \
    -keystore debug.keystore \
    -storepass android \
    -alias androiddebugkey \
    -keypass android \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
fi

"$BUILD_TOOLS/zipalign" -f 4 build/app-unsigned.apk build/app-aligned.apk
"$BUILD_TOOLS/apksigner" sign \
  --ks debug.keystore \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT" \
  build/app-aligned.apk
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT"

echo
echo "تم البناء: $OUT"
echo "لتثبيته: adb install -r \"$OUT\""

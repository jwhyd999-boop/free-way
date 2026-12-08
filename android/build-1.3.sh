#!/bin/bash
set -e
SDK=/tmp/sdk
BT=$SDK/android-14
AJ=$SDK/android-34/android.jar
APP=$HOME/freeway-android
WEB=$HOME/myflow-scaffold/dist
cd "$APP"
rm -rf build
mkdir -p build/gen build/classes build/dex
rm -rf app/src/main/assets/www
mkdir -p app/src/main/assets/www
cp -r "$WEB"/. app/src/main/assets/www/
echo "== www vs dist =="
diff -r "$WEB" app/src/main/assets/www && echo "www matches dist"
sed -e 's|<manifest |<manifest package="com.minamonir.freeway" |' \
    -e 's|android:versionCode="1"|android:versionCode="4"|' \
    -e 's|android:versionName="1.0"|android:versionName="1.3"|' \
    app/src/main/AndroidManifest.xml > build/AndroidManifest.xml
$BT/aapt2 compile --dir app/src/main/res -o build/res.zip
$BT/aapt2 link -o build/app-unsigned.apk -I "$AJ" \
  --manifest build/AndroidManifest.xml -R build/res.zip \
  --auto-add-overlay -A app/src/main/assets --java build/gen \
  --min-sdk-version 23 --target-sdk-version 34 --version-code 4 --version-name 1.3
CP_ALL=$(find "$HOME/.gradle/caches/transforms-4" "$HOME/.gradle/caches/modules-2" -name '*.jar' | grep -v 'sources' | tr '\n' ':')
LIBS=$(find "$HOME/.gradle/caches/transforms-4" "$HOME/.gradle/caches/modules-2" -name '*.jar' \
  | grep -v 'instrumented' | grep -v '/lint.jar' | grep -v -- '-api.jar' | grep -v '/jars/classes.jar' \
  | grep -Ei 'credentials|googleid|activity-|core-1|core-ktx|androidx.annotation|annotation-|lifecycle|savedstate|collection|concurrent|versionedparcelable|profileinstaller|startup|play-services|kotlin-stdlib|jsr305|tracing|emoji2|vectordrawable|fragment|drawerlayout|error_prone|javax.annotation|kotlinx-coroutines' \
  | python3 "$HOME/dedup.py")
echo "== compiling =="
/tmp/jdk17/bin/javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath "$AJ" \
  -cp "$AJ:$CP_ALL" -d build/classes $(find app/src/main/java build/gen -name '*.java')
echo "== dexing =="
$BT/d8 --lib "$AJ" --min-api 23 --output build/dex $(find build/classes -name '*.class') $LIBS > build/d8.log 2>&1 || { echo "d8 failed"; tail -12 build/d8.log; exit 1; }
(cd build/dex && zip -q ../app-unsigned.apk classes*.dex)
$BT/zipalign -f 4 build/app-unsigned.apk build/app-aligned.apk
$BT/apksigner sign --ks "$HOME/yawmi/keystore.jks" --ks-pass pass:yawmi2026 --key-pass pass:yawmi2026 \
  --ks-key-alias yawmi --out build/freeway-1.3.apk build/app-aligned.apk
echo "== verify =="
$BT/apksigner verify --print-certs build/freeway-1.3.apk | head -4
echo "== badging =="
$BT/aapt2 dump badging build/freeway-1.3.apk | head -2
ls -la build/freeway-1.3.apk

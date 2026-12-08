#!/bin/bash
set -e
SDK=/tmp/sdk
BT=$SDK/android-14
AJ=$SDK/android-34/android.jar
APP=~/freeway-android
WEB=~/myflow-scaffold/dist
cd $APP
rm -rf build assets
mkdir -p build/gen build/classes build/dex assets/www
cp -r $WEB/* assets/www/
$BT/aapt2 compile --dir res -o build/res.zip
$BT/aapt2 link -o build/app-unsigned.apk -I $AJ --manifest AndroidManifest.xml -R build/res.zip \
  --auto-add-overlay -A assets --java build/gen \
  --min-sdk-version 23 --target-sdk-version 34 --version-code 4 --version-name 1.3
java -jar ~/yawmi/ecj.jar -nowarn -source 8 -target 8 -bootclasspath $AJ -cp $AJ \
  -d build/classes $(find java build/gen -name '*.java')
$BT/d8 --lib $AJ --min-api 23 --output build/dex $(find build/classes -name '*.class')
cd build/dex && zip -q ../app-unsigned.apk classes.dex && cd ../..
$BT/zipalign -f 4 build/app-unsigned.apk build/app-aligned.apk
# signing passwords come from local.properties (git-ignored); never hardcode them here
KS_PASS=$(grep -m1 '^fw.storePassword=' local.properties | cut -d= -f2-)
KEY_PASS=$(grep -m1 '^fw.keyPassword=' local.properties | cut -d= -f2-)
export KS_PASS KEY_PASS
$BT/apksigner sign --ks ~/yawmi/keystore.jks --ks-pass env:KS_PASS --key-pass env:KEY_PASS \
  --ks-key-alias yawmi --out build/freeway.apk build/app-aligned.apk
echo "=== verify ==="
$BT/apksigner verify --print-certs build/freeway.apk | head -5
echo "=== badging ==="
$BT/aapt2 dump badging build/freeway.apk | head -6
ls -la build/freeway.apk

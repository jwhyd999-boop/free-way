# BUILD — the Android release, step by step

Everything here runs on the machine that has the Android SDK and the release
keystore. Nothing in this file is run by the app.

## What the build needs

| Thing | Value used by this project |
| --- | --- |
| JDK | 17 (the module compiles `sourceCompatibility 17`) |
| Android SDK | platform 34 (`compileSdk 34`), build-tools 34.x |
| Gradle | the wrapper in `android/` |
| applicationId | `com.minamonir.freeway` — never change it, the store entry depends on it |
| versionCode / versionName | `23` / `2.8.4` (in `android/app/build.gradle`) |
| keystore | the existing release keystore. Its passwords live in `android/local.properties` (`fw.storeFile`, `fw.storePassword`, `fw.keyAlias`, `fw.keyPassword`). That file is git-ignored and must never be committed or pasted into a chat. |

## 1. Build the web app

```bash
npm ci
npm run build          # writes dist/
```

The build writes `dist/` at the repo root. It contains `index.html` (the app
that ships today) and `next.html` (the rebuilt shell) until the swap commit
lands; after the swap the rebuilt shell is `index.html` and the old app is
`legacy.html`.

## 2. Copy the web build into the APK

The APK serves the web app from its own assets:

```bash
rm -rf android/app/src/main/assets/www
mkdir -p android/app/src/main/assets/www
cp -r dist/* android/app/src/main/assets/www/
```

`android/app/src/main/assets/www/index.html` must exist after this step. If it
does not, the build will produce an APK that opens on a blank screen.

## 3. Build and sign the release

```bash
cd android
./gradlew clean bundleRelease     # or: ./gradlew assembleRelease for an APK
```

The release signing config reads `android/local.properties`. Without that file
the build fails on purpose rather than producing an unsigned artifact that
cannot be installed over the old version.

Output:

- APK: `android/app/build/outputs/apk/release/app-release.apk`
- AAB (if `bundleRelease`): `android/app/build/outputs/bundle/release/app-release.aab`

## 4. Check the artifact before sending it

```bash
$ANDROID_HOME/build-tools/34.0.0/aapt2 dump badging app-release.apk | head -3
$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs app-release.apk | head -3
shasum -a 256 app-release.apk
```

The badging line must say `versionCode='23' versionName='2.8.4' package
name='com.minamonir.freeway'`. The signer certificate must be the same one the
installed 2.8.3 was signed with, or Android refuses to update in place.

## 5. Install over the old version

```bash
adb install -r app-release.apk
```

`-r` keeps the app data, so the existing Dexie database (the user's real data)
stays. The Dexie schema history in `src/core.ts` only ever *adds* stores
(v2 attachments/templates, v3 syncQueue/syncDead, v4 syncMeta); no store or
index is renamed or dropped, so the upgrade does not touch existing rows.

## The older script

`android/build.sh` is the hand-rolled aapt2 path from before the Gradle
project and points at paths on the original build machine (`/tmp/sdk`,
`~/freeway-android`, `~/myflow-scaffold/dist`, `~/yawmi/keystore.jks`). Use the
Gradle path above; treat `build.sh` as history, not instructions.

## Device checks for the file picker and downloads

`MainActivity` now has a `WebChromeClient.onShowFileChooser` (opens the system file picker for
`<input type=file>`), a `DownloadListener` (blob links are read by the page and saved, other links
open outside), and a `FreeWayNative.saveFile(name, mime, base64)` bridge method that writes into
Downloads (MediaStore on Android 10+, the app's external Downloads folder before that).
This code was written without an Android SDK on the authoring machine: it parses, but it has not
been compiled or run. Before shipping, on a real device:

1. Settings, "نزّل نسخة احتياطية": a toast says the file is saved; the .json is in Downloads.
2. Settings, "رجّع من ملف": the system picker opens; picking that .json restores the rows.
3. Money, export CSV: the .csv is in Downloads and opens in a spreadsheet with Arabic intact.
4. Cancel the picker once, then open it again: it must open the second time.

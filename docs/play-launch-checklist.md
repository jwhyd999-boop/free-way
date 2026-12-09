# Play launch checklist (2.6)

## Ready
- Signed AAB, upload key `yawmi`, SHA-1 `46D13BCA5CACC493DB6E51F21049C1756819D8D0`
  (built from commit `626d55d`; versionCode 17 / versionName 2.6).
- Package `com.minamonir.freeway`, minSdk 23, targetSdk 36.
- App icon 512x512: `dist/icons/icon-512.png`.
- Listing copy, data safety and content rating answers: `docs/play-store.md`.
- Privacy policy and account deletion pages are live:
  https://jwhyd999-boop.github.io/free-way/privacy.html
  https://jwhyd999-boop.github.io/free-way/delete-account.html

## Missing before upload
- Feature graphic 1024x500 (PNG, no transparency).
- Phone screenshots on 2.6 (min 2, 16:9 or 9:16, 320-3840 px). Take fresh ones; the 2.5 set
  is not available in this environment.
- Reviewer sign-in: App access section needs a demo account (vault item "FREE WAY demo user").
  Never ship demo data inside the app itself.

## Account work (Mina)
- Play Console account: one-time 25 USD fee, then identity verification (government ID).
- Personal accounts created after 13 Nov 2023 must run a closed test with at least 12 testers
  opted in continuously for 14 days before production access can be requested
  (https://support.google.com/googleplay/android-developer/answer/14151465).
- Decide Play App Signing before the first upload:
  - Google-generated app signing key: Play builds are signed with a different key, so anyone who
    installed the direct APK from Drive/GitHub must uninstall (and lose local-only data) before
    they can install the Play version.
  - Upload the existing key as the app signing key: direct-APK users can update over their
    install, but the key then lives in Google's hands as well.

## Open repo issue
- `android/build.sh` still contains the store/key passwords in plain text, which contradicts
  `docs/keystore-decision.md` ("the passwords are out of the repository"). Needs a decision:
  strip it and commit, or leave the legacy script.

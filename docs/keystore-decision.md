# The signing key stays the same

The upload key (`yawmi`, SHA-1 `46D13BCA5CACC493DB6E51F21049C1756819D8D0`) is the one every
FREE WAY build from 1.1 to 2.3 was signed with, and we are keeping it.

Why: the key file itself was never committed to this repository. What was public for a while was
the password inside `android/app/build.gradle`. A password alone cannot sign anything, so no one
outside can produce a build that looks like ours. Changing the key now would break the one thing
that matters to the people who already installed the app: Android only lets an update install over
an existing app when the signature matches. A new key would force every user to uninstall and lose
their data first.

What changed instead:

- The passwords are out of the repository. They live in `android/local.properties`, which is
  git-ignored, and `build.gradle` reads them from there.
- A backup copy of the key file is kept outside the repository.
- If the key file ever leaks, the decision has to be revisited immediately: at that point the
  upload key is burned and Google Play App Signing becomes the only safe route.

## Update, 9 December 2026

The password was also still sitting in `android/build.sh`, the legacy manual build script, in
plain text on the `apksigner` line. That contradicted the claim above, so the script now reads
both passwords from `android/local.properties` (git-ignored) and the hardcoded values are gone.

The old value remains in this repository's git history. A password on its own cannot sign
anything without the key file, so the conclusion in this document is unchanged: the key file
never left the private backups, and the signing key stays as it is.

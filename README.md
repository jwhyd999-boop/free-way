# FREE WAY

A personal productivity workspace: tasks, boards, notes, calendar, habits, focus and
analytics in one app. Offline-first, Arabic RTL and English, installable on Android.

Designed by Mina Monir.

## Stack

- TypeScript + React + Vite
- Dexie (IndexedDB) for offline storage
- Zustand for state
- Android wrapper: WebView over a local asset server, native alarms for reminders

## Documents

- `docs/REPOSITORY-AUDIT.md` — evaluation of the open-source projects this app learns from
- `docs/LICENSE-REPORT.md` — what each licence allows us to ship
- `docs/ROADMAP.md` — phases, current state, next work
- `THIRD_PARTY_NOTICES.md` — dependencies and ported logic with attribution

## Run

```
npm install
npm run dev      # web
npm run build    # production bundle in dist/
```

## Build the APK

```
bash ~/freeway-android/build.sh
```

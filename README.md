# FREE WAY

A personal productivity workspace: tasks, boards, notes, calendar, habits, focus and
analytics in one app. Offline-first, Arabic RTL and English, installable on Android.

Designed by Mina Monir.

## What it does

Tasks, projects, notes, calendar, habits, goals and focus sessions, all usable with no network.
Arabic (RTL) and English, light and dark themes, and a Supabase sync that catches up when the
phone is back online.

- **App lock** — a 4-6 digit PIN hashed with SHA-256 on the device, asked again after a minute
  in the background. The PIN never leaves the phone; "forgot the PIN" signs the account out.
- **Backup** — one JSON file with everything the app holds, attachment rows included as metadata
  (the files themselves stay in the bucket and come back by path). Import replaces what is on the
  device. "Erase all data" clears the phone and the server rows too.

## Built on open source

FREE WAY stands on open-source projects, and their licences are respected in full:

- **Super Productivity** (MIT) — the overdue, deadline, schedule-conflict, capacity
  and reminder rules in `src/engine/sp/` are ports of its task utilities.
- **AFFiNE / BlockSuite** (MPL-2.0), **AppFlowy** (AGPL-3.0) and **Vikunja** (AGPL-3.0) —
  evaluated for the notes editor, recurrence and calendar work; see `NOTICE`.
- **dayGLANCE** (MIT) — day composition and habit ideas.
### Runtime libraries

| Library | Licence | What it does here |
| --- | --- | --- |
| React 19 + React DOM | MIT | the UI |
| TypeScript | Apache-2.0 | the language |
| Vite | MIT | build and dev server |
| Zustand | MIT | app state |
| Dexie | Apache-2.0 | IndexedDB, the offline copy |
| @supabase/supabase-js | MIT | sign-in, invite codes, sync |
| Framer Motion | MIT | screen and list motion |
| Tiptap (`@tiptap/react`, `@tiptap/pm`, StarterKit, Link, TaskList, TaskItem, Placeholder) | MIT | the notes editor |
| Recharts | MIT | the analytics charts |
| FullCalendar (`@fullcalendar/react`, core, daygrid, timegrid, interaction) | MIT | the calendar views |
| dnd-kit (`@dnd-kit/core`, sortable, utilities) | MIT | drag to reorder tasks |
| date-fns | MIT | date maths and labels |
| Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`) | MIT | utility classes next to the design tokens |
| Cairo typeface | SIL Open Font License 1.1 | the type |

Every one of them is open source and actively maintained. `NOTICE` lists each project
with its version, link and licence, and `THIRD_PARTY_LICENSES/` ships the licence texts.

`NOTICE` lists every project with its version, link and licence, and
`THIRD_PARTY_LICENSES/` ships the licence texts verbatim.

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

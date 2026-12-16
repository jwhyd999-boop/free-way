# Third-party notices

FREE WAY ships original code plus the following third-party work.

## Direct dependencies

- React, React DOM — MIT
- Vite — MIT
- TypeScript — Apache-2.0
- Dexie — Apache-2.0
- Zustand — MIT
- Cairo typeface — SIL Open Font License 1.1
- Noto Emoji (fallback glyphs only) — Apache-2.0

## Ported logic (with attribution)

Each entry names the upstream project, the licence and the files the logic came from.
Filled in as the integration lands.

| Module in FREE WAY | Upstream | Licence | Upstream files | Commit |
|---|---|---|---|---|
| `src/engine/sp/overdue.ts` | super-productivity/super-productivity | MIT | `src/app/features/tasks/util/is-task-overdue.ts` | `365f72f` |
| `src/engine/sp/deadline.ts` | super-productivity/super-productivity | MIT | `is-deadline-approaching.ts`, `is-deadline-overdue.ts` | `365f72f` |
| `src/engine/sp/schedule.ts` | super-productivity/super-productivity | MIT | `get-scheduled-task-interval.ts`, `get-time-conflict-task-ids.ts`, `is-task-outside-work-hours.ts`, `planner/util/calculate-available-hours.ts`, `planner/util/build-day-window.ts` | `365f72f` |
| `src/engine/sp/progress.ts` | super-productivity/super-productivity | MIT | `get-sub-task-progress.ts`, `sum-sub-task-time-left.ts`, `calc-total-time-spent.ts` | `365f72f` |
| `src/engine/sp/reminder.ts` | super-productivity/super-productivity | MIT | `remind-option-to-milliseconds.ts` | `365f72f` |
| `src/engine/sp/date.ts` | super-productivity/super-productivity | MIT | re-implemented to match `src/app/util/get-db-date-str.ts`, `date-str-to-utc-date.ts`, `get-date-time-from-clock-string.ts` | `365f72f` |
| `src/engine/sp/task.ts` | super-productivity/super-productivity | MIT | type shapes read from `tasks/task.model.ts` (no code copied) | `365f72f` |
| day composition + habits | krelltunez/dayGLANCE | MIT | not ported yet | — |

### super-productivity — MIT

Copyright holder: Johannes Millan. The upstream MIT licence text is shipped
verbatim at `THIRD_PARTY_LICENSES/super-productivity-MIT.txt` (fetched from the
project's LICENSE file) and applies to every file listed above.

## Not used

AppFlowy (AGPL-3.0), Vikunja (AGPL-3.0), AFFiNE (NOASSERTION) — read for ideas only.
No code, assets or snippets from these projects are included.

## Added with the rebuild foundation (16 Dec 2026)

| Package | Version | Licence | Used for |
|---|---|---|---|
| `react-router` | 8.5.4 | MIT | |
| `lucide-react` | 1.92.0 | ISC | |
| `zod` | 4.6.7 | MIT | |
| `dexie-react-hooks` | 4.4.0 | Apache-2.0 | |
| `vitest` | 5.1.2 | MIT | |
| `@playwright/test` | 1.66.0 | Apache-2.0 | |
| `jsdom` | 31.3.0 | MIT | |
| `fake-indexeddb` | 6.2.9 | Apache-2.0 | |

All are permissive (MIT / ISC / Apache-2.0). No GPL, AGPL or BSL dependency is added.

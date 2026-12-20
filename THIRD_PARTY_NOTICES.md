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

## Icon set (16 Dec 2026)

| Package | Version | Licence | Used for |
|---|---|---|---|
| `@phosphor-icons/react` | 2.1.10 | MIT | every icon in the rebuilt tree, duotone weight |

Verified from the npm registry and the project's own repository on 16 Dec 2026.
Icons are imported one by one (`src/design/icons.tsx`), so only the icons the app
actually uses end up in the bundle.

Rejected alternatives, recorded so the decision is not revisited blindly:

- **Solar Icon Set** (`solar-icon-set` 2.0.1 on npm): the published package is
  **GPL-3.0**, which cannot ship inside a product that is sold. The Iconify data
  package (`@iconify-json/solar` 1.2.18) is CC-BY-4.0, which would require a
  visible attribution in the app. Both are out for FREE WAY.

## Shelf icons are ours (16 Dec 2026)

The five bottom-bar icons (today, tasks, money, boards, knowledge) are drawn for
FREE WAY in `src/design/tab-icons.tsx`. They are not from any icon library, so
they carry no licence and no attribution. Every other icon in the app is
Phosphor (MIT).

## Icons — weight used per state (16 Dec 2026)

The active shelf tab uses the `fill` weight, every other icon uses `duotone`.
Same set, same licence (`@phosphor-icons/react`, MIT); no extra attribution.

## Added 21 Dec 2026 (invite gate + search)

| Package | Version | Licence | Used for |
|---|---|---|---|
| `fuse.js` | 7.5.0 | Apache-2.0 | typo-tolerant second pass in the search palette; exact Arabic matches still rank first |
| `canvas-confetti` | 1.9.4 | ISC | small celebration when an invite code is redeemed; dynamically imported only at that moment, respects reduced-motion |
| `@types/canvas-confetti` | 1.9.0 | MIT | types only, not shipped |

Upstream projects: https://github.com/krisk/Fuse and
https://github.com/catdad/canvas-confetti. Their licences and copyright stay
with their authors; FREE WAY only depends on the published packages.

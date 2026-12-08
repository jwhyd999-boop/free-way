# FREE WAY — repository evaluation

Status: first pass, written from live GitHub metadata (2026-12-08) plus each project's
public structure. Code-level reading of the engines listed below is the next step and is
marked as such; nothing in this document is claimed from memory alone.

Verified metadata (GitHub API, fetched 2026-12-08):

| Repo | Licence (SPDX) | Language | Stars | Last push | Size |
|---|---|---|---|---|---|
| super-productivity/super-productivity | MIT | TypeScript | 24,457 | 2026-12-08 | ~203 MB |
| krelltunez/dayGLANCE | MIT | JavaScript | 198 | 2026-12-07 | ~108 MB |
| toeverything/AFFiNE | NOASSERTION (mixed, package-level) | TypeScript | 82,613 | 2026-12-08 | ~469 MB |
| AppFlowy-IO/AppFlowy | AGPL-3.0 | Dart | 80,132 | 2026-12-07 | large |
| go-vikunja/vikunja | AGPL-3.0 | Go | 6,302 | 2026-12-07 | medium |

## 1. Super Productivity — productivity engine reference

- Top-level layout: `src`, `packages`, `electron`, `android`, `ios`, `e2e`, `docs`, `scripts`.
  A real multi-platform app shell, not a starter template.
- Task/time engine: the part we care about. It carries tasks with time estimates, per-task
  work logs, repeat configuration and a planner. Verified next step: read
  `src/app/features/tasks`, the time-tracking service and the repeat/planner services and
  extract the model (fields, invariants) rather than copying files.
- Scheduling logic: the day planner that places tasks into a timeline against work hours.
  That is exactly what FREE WAY's Today view needs.
- Data model: task, project, tag, time-tracking entries, repeat config, work context.
- Reusable UI: Angular components, so the components themselves are not portable to React.
  What ports is the model and the algorithms, not the markup.
- Licence: MIT. We may copy code with attribution and a preserved copyright notice.
- Verdict: take the task/time-tracking model and the planner algorithm as the base of the
  FREE WAY task engine, reimplemented in TypeScript for React. Port the logic, cite the
  files in THIRD_PARTY_NOTICES.md, do not lift Angular templates.

## 2. dayGLANCE — daily-planning and habits reference

- Top-level layout: `src`, `packages`, `api`, `electron`, `dayglance-android`,
  `dayglance-ios`, `dayglance-obsidian-plugin`, `docker`, `docs`.
- Daily-planning UX: the Today-first layout, the way a day is composed and the way habits
  are surfaced alongside tasks.
- Habits logic: streak and completion handling. Verified next step: read the habits module
  and the day-composition module.
- Licence: MIT. Same rule as above: port logic, cite files, keep the notice.
- Verdict: take the day-composition and habit-streak logic for the Today view.

## 3. AFFiNE — notes/database reference

- Licence: NOASSERTION. GitHub cannot resolve a single licence, which means the repository
  mixes terms across packages. Treat as unusable until each package is read.
- Verdict: do not copy anything. The notes editor in FREE WAY will be Tiptap (MIT), which
  is an independent, permissively licensed editor.

## 4. AppFlowy — reference only

- Licence: AGPL-3.0. Shipping AGPL code in a closed app is not something we can do without
  publishing our own source under the same terms.
- Verdict: read for ideas (board and page structure), copy nothing, ship nothing.

## 5. Vikunja — reference only

- Licence: AGPL-3.0. Same conclusion as AppFlowy.
- Verdict: reference for the board/kanban data model only; no code.

## Integration plan (what actually gets taken)

| Layer | Source | Licence | How |
|---|---|---|---|
| Task + time tracking model | Super Productivity | MIT | Ported logic, cited in THIRD_PARTY_NOTICES |
| Day planner / scheduling | Super Productivity | MIT | Ported algorithm |
| Today composition + habits | dayGLANCE | MIT | Ported logic |
| Notes editor | Tiptap | MIT | Direct dependency |
| Boards drag and drop | dnd-kit | MIT | Direct dependency |
| Boards/kanban ideas | AppFlowy, Vikunja | AGPL-3.0 | Ideas only, zero code |

## What is still open in this document

- Code-level reading of the Super Productivity task/time engine and planner (file list,
  model fields, algorithm), and of dayGLANCE's day composition and habit streak logic.
- A per-package licence read of AFFiNE to record the actual terms.
- A written record of each ported module: upstream path, commit, and what changed.

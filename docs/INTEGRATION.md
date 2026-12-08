# Integration record

Read at file level on 2026-12-08 from a sparse checkout of
`super-productivity/super-productivity` (MIT), commit at HEAD of that day.

## What the task engine actually is

`src/app/features/tasks/task.model.ts` defines the model as immutable data:

- `Task = Readonly<TaskCopy>`, with a separate `ArchiveTask` alias for archived rows.
- Time tracking lives on the task as `timeSpentOnDay: { [YYYY-MM-DD]: milliseconds }`.
  That single field is the whole time-tracking model: spent time is bucketed per day,
  not stored as session rows.
- Due dates come in two mutually exclusive shapes, and the file states the rule explicitly:
  `dueWithTime?: number` (timestamp) and `dueDay?: string` (day key). When both could be
  read, `dueWithTime` wins. Deadlines repeat the same pair as
  `deadlineWithTime` / `deadlineDay`.
- Reminders are `remindAt?: number` plus a `repeatCfgId?: string` for repeating tasks.
  `TaskReminderOptionId` is an enum of lead times: `DoNotRemind`, `AtStart`, `m5`, `m10`,
  `m15`, `m30`, `h1`, `d1`, `d3`, `w1`. The comment on the enum warns that the ids are
  persisted inside the repeat config, so they must not be renamed.
- Subtasks are a flat id list (`subTaskIds`) on the parent, not a tree of objects.
- Derived types rather than flags: `TaskWithDueTime`, `TaskWithDueDay`, `TaskWithReminder`,
  `TaskWithoutReminder`, `TaskWithSubTasks`. TypeScript narrows the state instead of the
  UI guessing.
- State is NgRx `EntityState<Task>`, so the store is an id-keyed map with an ordered id list.

## What the planner actually is

`src/app/features/planner/` holds the scheduling side: `planner-day`, `planner-calendar-nav`,
`planner-task`, `planner-repeat-projection`, `planner-today-sync`, `planner-group-drop.service`,
`dialog-schedule-task`. `planner.service.ts` handles day loading and scroll state rather than
the placement maths, which sits in the day/group-drop pieces.

## What we take, and how

| FREE WAY module | Upstream | Licence | Shape of the port |
|---|---|---|---|
| `src/core.ts` task model | `tasks/task.model.ts` | MIT | Same field semantics: per-day `timeSpentOnDay`, mutually exclusive due shapes, reminder lead-time enum, flat `subTaskIds` |
| Day planner | `features/planner/*` | MIT | Port the placement rules, not the Angular components |
| Repeat projection | `planner-repeat-projection` | MIT | Port the next-occurrence rules |

Each ported module gets a header naming the upstream file and licence, and a row in
`THIRD_PARTY_NOTICES.md` with the commit.

## Still open

- Read `planner-day` and `planner-group-drop.service.ts` in full to port the placement maths.
- Read `planner-repeat-projection` for the recurrence rules.
- Same file-level read for dayGLANCE's day composition and habit streaks.


## Integration landed (2026-12-08)

The port is real code in the app, not a plan. `src/engine/sp/` holds the ported
Super Productivity rules (MIT, upstream commit `365f72f`), each file carrying the
upstream filename in its header. `src/engine/index.ts` adapts FREE WAY's own
`Task` model to them, so the app runs the upstream rules instead of lookalikes.

What the app now does through the port:

| Behaviour in FREE WAY | Ported rule | Where it shows |
|---|---|---|
| A task counts as late only once its logical day has passed (string-safe date compare plus a timed compare against the shifted start of today) | `isTaskOverdue`, `isTaskOverdueByThreshold`, `getLogicalTodayStartMs` | Today's progress card and overdue count, task rows |
| A task with a passed deadline and no plan date is flagged separately from a late plan date | `isTaskDeadlineMissedUnplanned` | overdue set in Today |
| Deadlines two days out read as approaching, passed ones as overdue | `isDeadlineApproaching`, `isDeadlineOverdue` | `deadlineState()` in the engine, reserved for the deadline UI |
| Two scheduled tasks whose slots overlap are flagged | `getScheduledTaskInterval`, `getTimeConflictTaskIds` | the "فيه تعارض في المواعيد" pill on Today's plan and on task rows in Tasks |
| Free working time for a day is work hours minus lunch | `calculateAvailableHours` | Today's "دقيقة فاضلة النهاردة" and the ranking's capacity input |
| Subtask progress and remaining work (overrun clamps at zero) | `getSubTaskProgress`, `sumSubTaskTimeLeft` | `subTaskProgress()`, `remainingMinutes()` |
| Reminder lead times (5 min to 1 week) | `remindOptionToMilliseconds`, `millisecondsDiffToRemindOption` | Notifications screen lead chips, Android alarm scheduling |

Not ported yet: `planner-repeat-projection` (recurrence projection) and dayGLANCE's
day composition and habit streaks. The task/time model in `src/core.ts` still keeps
its own field names (`dueAt`, `estimateMin`, `actualMin`, `status`); the adapter maps
them onto the upstream shapes rather than rewriting the store.

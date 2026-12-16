/* ============================================================
   FREE WAY — live data
   Dexie is the single source of truth. Screens subscribe with
   live queries, so a write anywhere (this tab, the sync pull,
   another window) repaints every screen that shows it. No
   entity is mirrored into a store.
   ============================================================ */
import { useLiveQuery } from 'dexie-react-hooks'
import {
  db,
  defaultSettings,
  type Task,
  type CalEvent,
  type Habit,
  type HabitLog,
  type Settings,
  type Project,
  type Page
} from '../core'
import { moneyDb, type Budget, type Goal, type MoneyAccount, type Recurring, type Txn } from '../money'

export const useTasks = (): Task[] | undefined => useLiveQuery(() => db.tasks.toArray(), [], undefined)

export const useEvents = (): CalEvent[] | undefined => useLiveQuery(() => db.events.toArray(), [], undefined)

export const useHabits = (): Habit[] | undefined =>
  useLiveQuery(() => db.habits.filter(h => !h.archived).toArray(), [], undefined)

export const useHabitLogs = (): HabitLog[] | undefined =>
  useLiveQuery(() => db.habitLogs.toArray(), [], undefined)

/* The stored row is merged over the defaults: an older build (or a partial write)
   can leave a field out, and a missing field must not read as "off". */
export const useSettings = (): Settings | undefined =>
  useLiveQuery(
    async () => ({ ...defaultSettings, ...((await db.settings.get('app')) ?? {}), id: 'app' as const }),
    [],
    undefined
  )

export const useMoney = ():
  | { accounts: MoneyAccount[]; txns: Txn[]; budgets: Budget[]; recurring: Recurring[]; goals: Goal[] }
  | undefined =>
  useLiveQuery(async () => {
    const [accounts, txns, budgets, recurring, goals] = await Promise.all([
      moneyDb.accounts.toArray(),
      moneyDb.txns.toArray(),
      moneyDb.budgets.toArray(),
      moneyDb.recurring.toArray(),
      moneyDb.goals.toArray()
    ])
    return { accounts, txns, budgets, recurring, goals }
  }, [], undefined)

export const useProjects = (): Project[] | undefined =>
  useLiveQuery(() => db.projects.filter(p => !p.archived).toArray(), [], undefined)

export const useNotes = (): Page[] | undefined => useLiveQuery(() => db.pages.toArray(), [], undefined)

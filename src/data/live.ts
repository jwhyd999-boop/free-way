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
import { moneyDb, type Budget, type MoneyAccount, type Txn } from '../money'

export const useTasks = (): Task[] | undefined => useLiveQuery(() => db.tasks.toArray(), [], undefined)

export const useEvents = (): CalEvent[] | undefined => useLiveQuery(() => db.events.toArray(), [], undefined)

export const useHabits = (): Habit[] | undefined =>
  useLiveQuery(() => db.habits.filter(h => !h.archived).toArray(), [], undefined)

export const useHabitLogs = (): HabitLog[] | undefined =>
  useLiveQuery(() => db.habitLogs.toArray(), [], undefined)

export const useSettings = (): Settings | undefined =>
  useLiveQuery(async () => (await db.settings.get('app')) ?? defaultSettings, [], undefined)

export const useMoney = (): { accounts: MoneyAccount[]; txns: Txn[]; budgets: Budget[] } | undefined =>
  useLiveQuery(async () => {
    const [accounts, txns, budgets] = await Promise.all([
      moneyDb.accounts.toArray(),
      moneyDb.txns.toArray(),
      moneyDb.budgets.toArray()
    ])
    return { accounts, txns, budgets }
  }, [], undefined)

export const useProjects = (): Project[] | undefined =>
  useLiveQuery(() => db.projects.filter(p => !p.archived).toArray(), [], undefined)

export const useNotes = (): Page[] | undefined => useLiveQuery(() => db.pages.toArray(), [], undefined)

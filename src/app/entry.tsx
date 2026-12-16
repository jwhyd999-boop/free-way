import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router'
import Shell from './Shell'
import { ErrorBoundary, GlobalErrorLine } from './ErrorBoundary'
import { setAuthHost } from '../auth'
import { saveSettings } from '../data/repo'
import { startSync } from '../sync'
import '../design/tokens.css'
import '../design/base.css'
import '../design/primitives.css'

/* The rebuilt shell reads Dexie live, so a pull needs no reload: the screens
   repaint by themselves. Settings writes go through the same repo as everything else. */
setAuthHost({
  reload: async () => {},
  saveSettings: async patch => saveSettings(patch)
})

/* the outbox starts with the app: a write that never reaches the server is not saved.
   Wrapped, because a sync problem is not a reason to show a blank screen. */
try {
  startSync()
} catch (error) {
  console.warn('sync did not start', error)
}

const TodayScreen = lazy(() => import('../features/today/TodayScreen'))
const TasksScreen = lazy(() => import('../features/tasks/TasksScreen'))
const MoneyScreen = lazy(() => import('../features/money/MoneyScreen'))
const CalendarScreen = lazy(() => import('../features/calendar/CalendarScreen'))
const BoardsScreen = lazy(() => import('../features/boards/BoardsScreen'))
const NotesScreen = lazy(() => import('../features/notes/NotesScreen'))
const NoteEditor = lazy(() => import('../features/notes/NoteEditor'))
const HabitsScreen = lazy(() => import('../features/habits/HabitsScreen'))
const FocusScreen = lazy(() => import('../features/focus/FocusScreen'))
const SettingsScreen = lazy(() => import('../features/settings/SettingsScreen'))

const MODULE_LABEL: Record<string, string> = {
  notes: 'المعرفة'
}

/** A module that has not been ported yet says so. It never fakes a screen. */
function Pending() {
  const { tab } = useParams<{ tab: string }>()
  const label = MODULE_LABEL[tab ?? ''] ?? 'الشاشة'
  return (
    <div className="fw-pending">
      <span className="fw-pending__t">{label}</span>
      <span className="fw-pending__s">
        التاب ده لسه على الشكل القديم. جاري تحويله على النظام الجديد، وهيتفتح هنا أول ما يخلص.
      </span>
    </div>
  )
}

function Loading() {
  return (
    <div className="fw-pending">
      <span className="fw-pending__s">بتحمّل…</span>
    </div>
  )
}

function Root() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/today" replace />} />
        <Route
          path="/today"
          element={
            <Suspense fallback={<Loading />}>
              <TodayScreen />
            </Suspense>
          }
        />
        <Route
          path="/tasks"
          element={
            <Suspense fallback={<Loading />}>
              <TasksScreen />
            </Suspense>
          }
        />
        <Route
          path="/money"
          element={
            <Suspense fallback={<Loading />}>
              <MoneyScreen />
            </Suspense>
          }
        />
        <Route
          path="/calendar"
          element={
            <Suspense fallback={<Loading />}>
              <CalendarScreen />
            </Suspense>
          }
        />
        <Route
          path="/boards"
          element={
            <Suspense fallback={<Loading />}>
              <BoardsScreen />
            </Suspense>
          }
        />
        <Route
          path="/habits"
          element={
            <Suspense fallback={<Loading />}>
              <HabitsScreen />
            </Suspense>
          }
        />
        <Route
          path="/focus"
          element={
            <Suspense fallback={<Loading />}>
              <FocusScreen />
            </Suspense>
          }
        />
        <Route
          path="/settings"
          element={
            <Suspense fallback={<Loading />}>
              <SettingsScreen />
            </Suspense>
          }
        />
        <Route
          path="/notes"
          element={
            <Suspense fallback={<Loading />}>
              <NotesScreen />
            </Suspense>
          }
        />
        <Route
          path="/notes/:id"
          element={
            <Suspense fallback={<Loading />}>
              <NoteEditor />
            </Suspense>
          }
        />
        <Route path="/:tab" element={<Pending />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <Root />
      </HashRouter>
      <GlobalErrorLine />
    </ErrorBoundary>
  </StrictMode>
)

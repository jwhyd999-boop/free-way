import { useToast } from '../app/toast'
import './toast.css'

/** One line at a time, above the shelf, with an optional undo. */
export function Toasts() {
  const items = useToast(s => s.items)
  const dismiss = useToast(s => s.dismiss)

  if (items.length === 0) return null

  return (
    <div className="fw-toasts" role="status" aria-live="polite">
      {items.map(t => (
        <div className="fw-toast" key={t.id}>
          <span className="fw-toast__t">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="fw-toast__a"
              onClick={() => {
                t.action?.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

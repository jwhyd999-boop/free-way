import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import './crash.css'

/**
 * A blank screen tells nobody anything. If the shell throws, the app says what
 * happened and offers a way back, instead of leaving a black page on a phone
 * with no console in sight.
 */
interface State {
  error?: Error
  info?: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = {}

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // keep the component stack: it names the screen that broke
    this.setState({ error, info: info.componentStack ?? '' })
  }

  render() {
    const { error, info } = this.state
    if (!error) return this.props.children
    return (
      <div className="fw-crash" role="alert">
        <span className="fw-crash__k">FREE WAY</span>
        <h1 className="fw-crash__t">حصل خطأ والتطبيق وقف</h1>
        <p className="fw-crash__m">{error.message || String(error)}</p>
        {info && <pre className="fw-crash__s">{info.trim().split('\n').slice(0, 6).join('\n')}</pre>}
        <div className="fw-crash__acts">
          <button type="button" className="fw-crash__b" onClick={() => window.location.reload()}>
            جرّب تفتح تاني
          </button>
          <button type="button" className="fw-crash__b fw-crash__b--ghost" onClick={() => this.setState({})}>
            اكمل
          </button>
        </div>
        <p className="fw-crash__hint">
          بياناتك محفوظة على الجهاز. لو الخطأ رجع، ابعت الصورة دي وأنا أعرف السبب بالظبط.
        </p>
      </div>
    )
  }
}

/** Errors outside React's tree (a promise, a timer) still get a readable line. */
export function useGlobalError(): string {
  const [message, setMessage] = useState('')

  useEffect(() => {
    const onError = (e: ErrorEvent) => setMessage(e.message || 'خطأ غير متوقع')
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason
      setMessage(typeof reason === 'string' ? reason : reason?.message || 'خطأ في عملية غير متزامنة')
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  return message
}

export function GlobalErrorLine() {
  const message = useGlobalError()
  if (!message) return null
  return (
    <div className="fw-crashline" role="status">
      حصل خطأ: {message}
    </div>
  )
}

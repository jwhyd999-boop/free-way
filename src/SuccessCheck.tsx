import { useEffect, useState } from 'react'

/** A check mark drawn with stroke-dashoffset, then the number counts up. */
export function SuccessCheck({ size = 104 }: { size?: number }) {
  return (
    <span className="scheck" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 52 52">
        <circle className="ring" cx="26" cy="26" r="23" />
        <path className="tick" d="M15 27.5 22.5 35 37 19.5" />
      </svg>
    </span>
  )
}

export function useCountUp(target: number, duration = 650) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (target <= 0) { setValue(0); return }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(eased * target))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

export function haptic(pattern: number | number[] = 12) {
  try {
    const bridge = (window as unknown as { FreeWayNative?: { vibrate?: (ms: number) => void } }).FreeWayNative
    if (bridge?.vibrate) return bridge.vibrate(Array.isArray(pattern) ? pattern[0] : pattern)
    if (navigator.vibrate) navigator.vibrate(pattern)
  } catch { /* ignore */ }
}

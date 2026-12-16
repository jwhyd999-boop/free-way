import { describe, expect, it } from 'vitest'
import { toBase64 } from './saveFile'

describe('toBase64', () => {
  it('round-trips Arabic text', () => {
    const text = 'نسخة احتياطية ✓ {"a":1}'
    const bin = atob(toBase64(text))
    const back = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
    expect(back).toBe(text)
  })
  it('handles a body bigger than one chunk', () => {
    const text = 'م'.repeat(40000)
    const bin = atob(toBase64(text))
    expect(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))).toBe(text)
  })
})

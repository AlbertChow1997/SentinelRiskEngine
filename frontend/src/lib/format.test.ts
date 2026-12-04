import { describe, expect, it } from 'vitest'
import { formatDateTime, formatMoney } from './format'

describe('formatMoney', () => {
  it('uses the transaction currency', () => {
    expect(formatMoney(1234.5, 'EUR')).toBe('€1,234.50')
    expect(formatMoney(99, 'USD')).toBe('US$99.00')
  })

  it('respects currencies without minor units', () => {
    expect(formatMoney(1500, 'JPY')).toBe('JP¥1,500')
  })
})

describe('formatDateTime', () => {
  it('formats in the requested time zone', () => {
    expect(formatDateTime('2026-11-27T12:05:00Z', 'UTC')).toBe('27 Nov 2026, 12:05')
    expect(formatDateTime('2026-11-27T12:05:00Z', 'Europe/Stockholm')).toBe('27 Nov 2026, 13:05')
  })
})

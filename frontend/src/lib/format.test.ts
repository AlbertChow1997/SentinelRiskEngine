import { describe, expect, it } from 'vitest'
import {
  formatCount,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatPercent,
  formatUsd,
} from './format'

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

describe('formatCount', () => {
  it('writes counts in full below 10,000 and compact above', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(1284)).toBe('1,284')
    expect(formatCount(12_900)).toBe('12.9K')
  })
})

describe('formatPercent', () => {
  it('keeps at most one decimal', () => {
    expect(formatPercent(0.237)).toBe('23.7%')
    expect(formatPercent(0.5)).toBe('50%')
    expect(formatPercent(1 / 3)).toBe('33.3%')
  })
})

describe('formatUsd', () => {
  it('keeps fractions of a cent readable', () => {
    expect(formatUsd(0.000693)).toBe('US$0.000693')
    expect(formatUsd(0.0123456)).toBe('US$0.0123')
    expect(formatUsd(1.5)).toBe('US$1.50')
    expect(formatUsd(0)).toBe('US$0.00')
  })
})

describe('formatDuration', () => {
  it('switches from milliseconds to seconds at one second', () => {
    expect(formatDuration(850)).toBe('850 ms')
    expect(formatDuration(2400)).toBe('2.4 s')
    expect(formatDuration(10_000)).toBe('10 s')
  })
})

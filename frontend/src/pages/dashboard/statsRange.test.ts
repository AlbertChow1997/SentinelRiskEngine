import { describe, expect, it } from 'vitest'
import { DEFAULT_RANGE, parseRange, rangeWindow } from './statsRange'

describe('parseRange', () => {
  it('accepts the two ranges and falls back to 24 hours', () => {
    expect(parseRange('7d')).toBe('7d')
    expect(parseRange('24h')).toBe('24h')
    expect(parseRange(null)).toBe(DEFAULT_RANGE)
    expect(parseRange('30d')).toBe(DEFAULT_RANGE)
  })
})

describe('rangeWindow', () => {
  it('ends now and spans the range', () => {
    const now = Date.parse('2026-12-09T10:00:00Z')
    expect(rangeWindow('24h', now)).toEqual({
      from: '2026-12-08T10:00:00.000Z',
      to: '2026-12-09T10:00:00.000Z',
    })
    expect(rangeWindow('7d', now).from).toBe('2026-12-02T10:00:00.000Z')
  })
})

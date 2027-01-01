import { describe, expect, it } from 'vitest'
import { parseInvocationSearch, toInvocationParams } from './invocationSearch'

describe('invocation search', () => {
  it('round-trips every filter through the URL', () => {
    const search = {
      range: '7d' as const,
      page: 2,
      status: 'INVALID_OUTPUT' as const,
      model: 'stub-v1',
      promptVersion: 'v2',
      assessmentId: '11111111-1111-4111-8111-111111111111',
    }
    const params = toInvocationParams(search)
    expect(params.get('page')).toBe('3')
    expect(parseInvocationSearch(params)).toEqual(search)
  })

  it('drops malformed values instead of sending them to the API', () => {
    const search = parseInvocationSearch(
      new URLSearchParams('range=1y&page=-1&status=DONE&promptVersion=2&assessmentId=abc'),
    )
    expect(search).toEqual({ range: '24h', page: 0 })
    expect(toInvocationParams(search).toString()).toBe('')
  })
})

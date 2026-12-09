import { describe, expect, it } from 'vitest'
import { DEFAULT_SORT, parseAssessmentSearch, toSearchParams } from './assessmentSearch'

describe('parseAssessmentSearch', () => {
  it('defaults to the newest first, first page, no filters', () => {
    expect(parseAssessmentSearch(new URLSearchParams())).toEqual({
      page: 0,
      sort: DEFAULT_SORT,
      decision: undefined,
      status: undefined,
      customerId: undefined,
      minScore: undefined,
    })
  })

  it('reads filters, sort and a 1-based page', () => {
    const search = parseAssessmentSearch(
      new URLSearchParams(
        'decision=REVIEW&status=PENDING_REVIEW&customerId=cust-7&minScore=40&sort=riskScore,asc&page=3',
      ),
    )
    expect(search).toEqual({
      page: 2,
      sort: { field: 'riskScore', descending: false },
      decision: 'REVIEW',
      status: 'PENDING_REVIEW',
      customerId: 'cust-7',
      minScore: 40,
    })
  })

  it('ignores values the API would reject', () => {
    const search = parseAssessmentSearch(
      new URLSearchParams('decision=MAYBE&status=x&minScore=101&sort=merchantId,asc&page=-2'),
    )
    expect(search).toMatchObject({ page: 0, sort: DEFAULT_SORT })
    expect(search.decision).toBeUndefined()
    expect(search.status).toBeUndefined()
    expect(search.minScore).toBeUndefined()
  })
})

describe('toSearchParams', () => {
  it('round-trips and leaves defaults out of the URL', () => {
    expect(toSearchParams(parseAssessmentSearch(new URLSearchParams()))).toHaveProperty('size', 0)
    const url = 'decision=DECLINE&minScore=0&sort=amount%2Cdesc&page=2'
    expect(toSearchParams(parseAssessmentSearch(new URLSearchParams(url))).toString()).toBe(url)
  })
})

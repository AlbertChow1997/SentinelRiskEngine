import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { startMockServer } from '@/test/mockServer'
import { riskEngineApi } from './client'

const server = startMockServer()

describe('riskEngineApi', () => {
  it('sends a fresh X-Request-Id with every request', async () => {
    const seen: (string | null)[] = []
    server.use(
      http.get('*/api/v1/stats/summary', ({ request }) => {
        seen.push(request.headers.get('X-Request-Id'))
        return HttpResponse.json({})
      }),
    )

    await riskEngineApi.GET('/api/v1/stats/summary')
    await riskEngineApi.GET('/api/v1/stats/summary')

    expect(seen).toHaveLength(2)
    expect(seen[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(seen[1]).not.toBe(seen[0])
  })

  it('keeps a correlation ID the caller already set', async () => {
    let seen: string | null = null
    server.use(
      http.get('*/api/v1/stats/summary', ({ request }) => {
        seen = request.headers.get('X-Request-Id')
        return HttpResponse.json({})
      }),
    )

    await riskEngineApi.GET('/api/v1/stats/summary', { headers: { 'X-Request-Id': 'req-42' } })

    expect(seen).toBe('req-42')
  })

  it('serialises typed query parameters', async () => {
    const { data } = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { status: 'PENDING_REVIEW', sort: 'assessedAt,asc', size: 5 } },
    })

    expect(data?.content.length).toBeGreaterThan(0)
    expect(data?.content.every((a) => a.status === 'PENDING_REVIEW')).toBe(true)
    expect(data?.page.size).toBe(5)
  })

  it('returns Problem Details as a typed error', async () => {
    const { data, error, response } = await riskEngineApi.GET(
      '/api/v1/risk-assessments/{assessmentId}',
      { params: { path: { assessmentId: '00000000-0000-4000-a000-000000000000' } } },
    )

    expect(data).toBeUndefined()
    expect(response.status).toBe(404)
    expect(error?.title).toBe('Not found')
  })
})

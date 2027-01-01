import { describe, expect, it } from 'vitest'
import { llmInsightsApi } from '@/api/client'
import { startMockServer } from '@/test/mockServer'
import { createAssessmentFixtures } from './fixtures/assessments'
import { buildInsightOutput, createInvocationFixtures, renderPrompt } from './fixtures/invocations'

startMockServer()

const CARD_NUMBER = /\b\d{12,19}\b/
const assessments = createAssessmentFixtures()
const invocations = createInvocationFixtures(assessments)
const WIDE = { from: '2026-01-01T00:00:00Z', to: '2027-12-31T00:00:00Z' }

describe('invocation fixtures', () => {
  it('cover every REVIEW case and only a sample of the others', () => {
    const covered = new Set(invocations.map((row) => row.assessmentId))
    for (const a of assessments.filter((x) => x.decision === 'REVIEW')) {
      expect(covered.has(a.assessmentId)).toBe(true)
    }
    const others = assessments.filter((x) => x.decision !== 'REVIEW')
    const sampled = others.filter((x) => covered.has(x.assessmentId))
    expect(sampled.length).toBeGreaterThan(0)
    expect(sampled.length).toBeLessThan(others.length)
  })

  it('include every status, with output only on SUCCESS', () => {
    expect(new Set(invocations.map((row) => row.status))).toEqual(
      new Set(['SUCCESS', 'INVALID_OUTPUT', 'ERROR']),
    )
    for (const row of invocations) {
      expect(row.parsedOutput === null).toBe(row.status !== 'SUCCESS')
    }
  })

  it('ground the summary in the assessment and carry no card numbers', () => {
    const a = assessments.find((x) => x.ruleHits.length > 0)
    if (!a) throw new Error('no fixture with rule hits')
    const output = buildInsightOutput(a)
    expect(output.summary).toContain(String(a.riskScore))
    expect(output.summary).toContain(a.ruleHits[0]?.code ?? '')
    expect(renderPrompt(a, 'v2')).not.toMatch(CARD_NUMBER)
    expect(JSON.stringify(invocations)).not.toMatch(CARD_NUMBER)
  })
})

describe('mock llm-insights API', () => {
  it('returns the latest valid insight, labelled advisory', async () => {
    const row = invocations.find((x) => x.status === 'SUCCESS')
    if (!row) throw new Error('no SUCCESS fixture')
    const { data } = await llmInsightsApi.GET('/api/v1/insights/{assessmentId}', {
      params: { path: { assessmentId: row.assessmentId } },
    })
    expect(data?.invocationId).toBe(row.invocationId)
    expect(data?.advisory).toBe(true)
  })

  it('answers 404 when an assessment has no valid insight', async () => {
    const invalidOnly = invocations.find(
      (x) =>
        x.status !== 'SUCCESS' &&
        !invocations.some((y) => y.assessmentId === x.assessmentId && y.status === 'SUCCESS'),
    )
    if (!invalidOnly) throw new Error('no fixture without a valid insight')
    const { response } = await llmInsightsApi.GET('/api/v1/insights/{assessmentId}', {
      params: { path: { assessmentId: invalidOnly.assessmentId } },
    })
    expect(response.status).toBe(404)
  })

  it('pages and filters invocations, newest first', async () => {
    const { data } = await llmInsightsApi.GET('/api/v1/llm/invocations', {
      params: { query: { ...WIDE, status: 'ERROR', size: 2 } },
    })
    const errors = invocations.filter((x) => x.status === 'ERROR')
    expect(data?.totalElements).toBe(errors.length)
    expect(data?.content.every((row) => row.status === 'ERROR')).toBe(true)
    const times = (data?.content ?? []).map((row) => Date.parse(row.createdAt))
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(data?.content[0]).not.toHaveProperty('renderedPrompt')
  })

  it('rejects a window whose start is not before its end', async () => {
    const { response } = await llmInsightsApi.GET('/api/v1/llm/invocations', {
      params: { query: { from: WIDE.to, to: WIDE.from } },
    })
    expect(response.status).toBe(400)
  })

  it('computes stats that add up', async () => {
    const { data } = await llmInsightsApi.GET('/api/v1/llm/stats', { params: { query: WIDE } })
    if (!data) throw new Error('no stats')
    expect(data.totalCalls).toBe(invocations.length)
    const { SUCCESS, INVALID_OUTPUT, ERROR } = data.statusCounts
    expect(SUCCESS + INVALID_OUTPUT + ERROR).toBe(data.totalCalls)
    expect(data.successRate).toBeCloseTo(SUCCESS / data.totalCalls)
    const days = data.breakdowns.filter((b) => b.dimension === 'DAY')
    expect(days.reduce((sum, b) => sum + b.calls, 0)).toBe(data.totalCalls)
    expect(data.latencyMs.p50).not.toBeNull()
  })

  it('records feedback, and refuses it for an invalid output', async () => {
    const ok = invocations.find((x) => x.status === 'SUCCESS')
    const invalid = invocations.find((x) => x.status === 'INVALID_OUTPUT')
    if (!ok || !invalid) throw new Error('fixtures missing')

    const created = await llmInsightsApi.POST('/api/v1/llm/invocations/{id}/feedback', {
      params: { path: { id: ok.invocationId } },
      body: { rating: 'UP', comment: 'Clear.' },
    })
    expect(created.response.status).toBe(201)
    expect(created.data?.userId).toBe('analyst-sub-mock')

    const refused = await llmInsightsApi.POST('/api/v1/llm/invocations/{id}/feedback', {
      params: { path: { id: invalid.invocationId } },
      body: { rating: 'DOWN' },
    })
    expect(refused.response.status).toBe(409)
  })
})

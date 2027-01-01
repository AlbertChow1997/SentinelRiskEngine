import { describe, expect, it } from 'vitest'
import { riskEngineApi } from '@/api/client'
import type { BlocklistEntry, RiskAssessment, RiskAssessmentRequest } from '@/api/types'
import { startMockServer } from '@/test/mockServer'
import { createAssessmentFixtures, FIXTURE_COUNT, FIXTURES_NOW } from './fixtures/assessments'

startMockServer()

const CARD_NUMBER = /\b\d{12,19}\b/

describe('assessment fixtures', () => {
  const fixtures = createAssessmentFixtures()

  it('are deterministic', () => {
    expect(createAssessmentFixtures()).toEqual(fixtures)
  })

  it('cover every state the analyst pages must handle', () => {
    const statuses = new Set(fixtures.map((a) => a.status))
    expect(statuses).toEqual(new Set(['AUTO_DECIDED', 'PENDING_REVIEW', 'REVIEWED']))
    expect(new Set(fixtures.map((a) => a.decision))).toEqual(
      new Set(['APPROVE', 'REVIEW', 'DECLINE']),
    )
    expect(fixtures.some((a) => a.degraded && a.mlScore === null)).toBe(true)
    expect(fixtures.some((a) => a.ruleHits.some((hit) => hit.hardDecline))).toBe(true)
  })

  it('follow the score model and status rules', () => {
    for (const a of fixtures) {
      const band = a.riskScore >= 70 ? 'DECLINE' : a.riskScore >= 40 ? 'REVIEW' : 'APPROVE'
      expect(a.decision).toBe(a.ruleHits.some((hit) => hit.hardDecline) ? 'DECLINE' : band)
      expect(a.status === 'PENDING_REVIEW').toBe(a.decision === 'REVIEW' && a.review === null)
      expect(a.finalDecision === null).toBe(a.status === 'PENDING_REVIEW')
    }
  })

  it('contain no card numbers', () => {
    expect(JSON.stringify(fixtures)).not.toMatch(CARD_NUMBER)
  })
})

describe('mock risk engine', () => {
  it('pages through all assessments, newest first by default', async () => {
    const first = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { size: 20 } },
    })
    const last = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { size: 20, page: 2 } },
    })

    expect(first.data?.page).toEqual({
      number: 0,
      size: 20,
      totalElements: FIXTURE_COUNT,
      totalPages: 3,
    })
    expect(last.data?.content).toHaveLength(FIXTURE_COUNT - 40)
    const times = first.data?.content.map((a) => Date.parse(a.assessedAt)) ?? []
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it('filters by decision and minimum score, and sorts by score', async () => {
    const { data } = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { minScore: 40, sort: 'riskScore,asc', size: 100 } },
    })

    const scores = data?.content.map((a) => a.riskScore) ?? []
    expect(scores.length).toBeGreaterThan(0)
    expect(scores.every((score) => score >= 40)).toBe(true)
    expect(scores).toEqual([...scores].sort((a, b) => a - b))
  })

  it('rejects an unknown sort field with 400', async () => {
    const { response } = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { sort: 'customerId,asc' } },
    })
    expect(response.status).toBe(400)
  })

  it('records a review once, then answers 409', async () => {
    const queue = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { status: 'PENDING_REVIEW', size: 1 } },
    })
    const assessmentId = queue.data?.content[0]?.assessmentId ?? ''
    const review = () =>
      riskEngineApi.POST('/api/v1/risk-assessments/{assessmentId}/review', {
        params: { path: { assessmentId } },
        body: { decision: 'APPROVE', reviewer: 'analyst-01', note: 'Known customer.' },
      })

    const first = await review()
    expect(first.data?.status).toBe('REVIEWED')
    expect(first.data?.finalDecision).toBe('APPROVE')

    const audit = await riskEngineApi.GET('/api/v1/risk-assessments/{assessmentId}/audit-events', {
      params: { path: { assessmentId } },
    })
    expect(audit.data?.map((event) => event.eventType)).toEqual(['ASSESSED', 'REVIEWED'])

    const second = await review()
    expect(second.response.status).toBe(409)
    expect(second.error?.code).toBe('INVALID_STATUS_TRANSITION')
  })

  it('validates the review body like the contract', async () => {
    const queue = await riskEngineApi.GET('/api/v1/risk-assessments', {
      params: { query: { status: 'PENDING_REVIEW', size: 1 } },
    })
    const { response } = await riskEngineApi.POST(
      '/api/v1/risk-assessments/{assessmentId}/review',
      {
        params: { path: { assessmentId: queue.data?.content[0]?.assessmentId ?? '' } },
        body: { decision: 'APPROVE', reviewer: ' ' },
      },
    )
    expect(response.status).toBe(400)
  })

  it('summarises the dashboard KPIs from the same data', async () => {
    const { data } = await riskEngineApi.GET('/api/v1/stats/summary')

    expect(data?.totalAssessments).toBe(FIXTURE_COUNT)
    const { APPROVE = 0, REVIEW = 0, DECLINE = 0 } = data?.decisions ?? {}
    expect(APPROVE + REVIEW + DECLINE).toBe(FIXTURE_COUNT)
    expect(data?.scoreHistogram.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(FIXTURE_COUNT)
  })

  it('limits the summary to the requested window like the API', async () => {
    const to = new Date(Date.parse(FIXTURES_NOW) + 60_000).toISOString()
    const from = new Date(Date.parse(to) - 24 * 3_600_000).toISOString()
    const inWindow = createAssessmentFixtures().filter(
      (a) =>
        Date.parse(a.assessedAt) >= Date.parse(from) && Date.parse(a.assessedAt) < Date.parse(to),
    )

    const { data } = await riskEngineApi.GET('/api/v1/stats/summary', {
      params: { query: { from, to } },
    })

    expect(inWindow.length).toBeGreaterThan(0)
    expect(inWindow.length).toBeLessThan(FIXTURE_COUNT)
    expect(data).toMatchObject({ from, to, totalAssessments: inWindow.length })
  })

  it('anchors the fixtures at any time, keeping the same cases', () => {
    const anchored = createAssessmentFixtures('2027-01-01T00:00:00Z')
    expect(anchored[0]?.assessedAt).toBe('2027-01-01T00:00:00.000Z')
    expect(anchored.map((a) => a.transactionId)).toEqual(
      createAssessmentFixtures().map((a) => a.transactionId),
    )
    for (const a of anchored) {
      if (a.review)
        expect(Date.parse(a.review.reviewedAt)).toBeLessThanOrEqual(
          Date.parse('2027-01-01T00:00:00Z'),
        )
    }
  })
})

describe('mock risk engine: new assessments', () => {
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
  const request = (overrides: Partial<RiskAssessmentRequest> = {}): RiskAssessmentRequest => ({
    transactionId: `tx-test-${crypto.randomUUID().slice(0, 8)}`,
    customerId: 'cust-901',
    merchantId: 'merch-001',
    amount: 49.99,
    currency: 'EUR',
    countryCode: 'IE',
    transactionTime: minutesAgo(1),
    ...overrides,
  })
  const assess = (body: RiskAssessmentRequest) =>
    riskEngineApi.POST('/api/v1/risk-assessments', { body })

  it('scores and stores a new transaction, replays the same one and refuses a changed one', async () => {
    const body = request()
    const created = await assess(body)
    expect(created.response.status).toBe(200)
    expect(created.data).toMatchObject({
      decision: 'APPROVE',
      status: 'AUTO_DECIDED',
      review: null,
    })
    expect(created.data?.riskScore).toBeLessThan(40)

    const id = created.data?.assessmentId ?? ''
    const stored = await riskEngineApi.GET('/api/v1/risk-assessments/{assessmentId}', {
      params: { path: { assessmentId: id } },
    })
    expect(stored.data?.transactionId).toBe(body.transactionId)

    const replay = await assess(body)
    expect(replay.data?.assessmentId).toBe(id)

    const changed = await assess({ ...body, amount: 50 })
    expect(changed.response.status).toBe(409)
    expect(changed.error?.code).toBe('IDEMPOTENCY_CONFLICT')
  })

  it('validates the body like the contract', async () => {
    const invalid = {
      ...request({ amount: 0, currency: 'eu', transactionTime: minutesAgo(-10) }),
      customerId: ' ',
    }
    const { response, error } = await assess(invalid)

    expect(response.status).toBe(400)
    expect(error).toMatchObject({
      errors: {
        customerId: 'must not be blank',
        amount: 'must be greater than 0',
        currency: 'must match "^[A-Z]{3}$"',
        transactionTime: 'must be a date in the past or in the present',
      },
    })
  })

  it('applies the designed rules', async () => {
    const high = await assess(request({ customerId: 'cust-902', amount: 7500 }))
    expect(high.data?.ruleHits.map((hit) => hit.code)).toEqual(['AMOUNT_ABOVE_THRESHOLD'])
    expect(high.data?.decision).toBe('REVIEW')

    const country = await assess(request({ customerId: 'cust-903', countryCode: 'KP' }))
    expect(country.data?.ruleHits.map((hit) => hit.code)).toEqual(['HIGH_RISK_COUNTRY'])

    const blocked = await assess(request({ customerId: 'cust-blocked-001' }))
    expect(blocked.data).toMatchObject({ decision: 'DECLINE', riskScore: 100 })
    expect(blocked.data?.ruleHits[0]?.hardDecline).toBe(true)
  })

  it('flags the sixth payment in an hour with VELOCITY_1H', async () => {
    const codes: string[][] = []
    for (let index = 0; index < 6; index += 1) {
      const { data } = await assess(
        request({ customerId: 'cust-904', transactionTime: minutesAgo(6 - index) }),
      )
      codes.push(data?.ruleHits.map((hit) => hit.code) ?? [])
    }
    expect(codes.slice(0, 5).flat()).toEqual([])
    expect(codes[5]).toEqual(['VELOCITY_1H'])
  })
})

describe('blocklist handlers', () => {
  const assess = (customerId: string) =>
    fetch('http://localhost/api/v1/risk-assessments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionId: `txn-${customerId}`,
        merchantId: 'merch-001',
        customerId,
        amount: 20,
        currency: 'EUR',
        countryCode: 'IE',
        transactionTime: '2026-12-01T10:00:00Z',
      }),
    }).then((response) => response.json() as Promise<RiskAssessment>)

  it('applies a new entry to the next assessment and forgets it after delete', async () => {
    const created = await fetch('http://localhost/api/v1/blocklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'CUSTOMER', value: 'cust-new-9' }),
    })
    expect(created.status).toBe(201)
    const entry = (await created.json()) as BlocklistEntry
    expect((await assess('cust-new-9')).ruleHits.map((hit) => hit.code)).toContain(
      'BLOCKLISTED_CUSTOMER',
    )

    const duplicate = await fetch('http://localhost/api/v1/blocklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'CUSTOMER', value: 'cust-new-9' }),
    })
    expect(duplicate.status).toBe(409)

    const removed = await fetch(`http://localhost/api/v1/blocklist/${entry.id}`, {
      method: 'DELETE',
    })
    expect(removed.status).toBe(204)
    const again = await fetch(`http://localhost/api/v1/blocklist/${entry.id}`, { method: 'DELETE' })
    expect(again.status).toBe(404)
  })

  it('filters by type and validates the body', async () => {
    const merchants = (await (
      await fetch('http://localhost/api/v1/blocklist?type=MERCHANT')
    ).json()) as BlocklistEntry[]
    expect(merchants.every((e) => e.type === 'MERCHANT')).toBe(true)
    const invalid = await fetch('http://localhost/api/v1/blocklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'IP', value: '' }),
    })
    expect(invalid.status).toBe(400)
  })
})

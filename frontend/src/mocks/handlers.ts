import { http, HttpResponse } from 'msw'
import type {
  AssessmentPage,
  BlocklistEntry,
  BlocklistEntryRequest,
  ProblemDetail,
  ReviewRequest,
  RiskAssessment,
  RiskAssessmentRequest,
  StatsSummary,
  ValidationProblem,
} from '@/api/types'
import { auditEventsFor, createAssessmentFixtures } from './fixtures/assessments'
import { createBlocklistFixtures } from './fixtures/blocklist'
import { assessRequest, samePayload, validateRequest } from './riskModel'

// Mock risk engine (contracts/openapi-risk-engine-v1.yaml) for `VITE_USE_MOCKS=true` and tests.
// Handlers follow the contract's behaviour: paging, filters, sort, 404 and 409 Problem Details,
// and new assessments scored by `riskModel.ts` (validation, idempotent replay, conflicts).
// LLM insights handlers live in llmHandlers.ts; gateway handlers follow with RISK-90.

const SORT_FIELDS = ['assessedAt', 'riskScore', 'amount'] as const
type SortField = (typeof SORT_FIELDS)[number]

function problem(status: number, title: string, detail: string, code?: string) {
  const body: ProblemDetail = { type: 'about:blank', title, status, detail, code }
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function validationProblem(errors: Record<string, string>) {
  const body: ValidationProblem = {
    type: 'about:blank',
    title: 'Validation failed',
    status: 400,
    detail: 'One or more fields are invalid.',
    errors,
  }
  return HttpResponse.json(body, {
    status: 400,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function parseSort(value: string | null): { field: SortField; descending: boolean } | null {
  const [field = 'assessedAt', direction = 'desc'] = (value ?? 'assessedAt,desc').split(',')
  if (!(SORT_FIELDS as readonly string[]).includes(field)) return null
  if (direction !== 'asc' && direction !== 'desc') return null
  return { field: field as SortField, descending: direction === 'desc' }
}

function compare(a: RiskAssessment, b: RiskAssessment, field: SortField): number {
  if (field === 'assessedAt') return Date.parse(a.assessedAt) - Date.parse(b.assessedAt)
  return a[field] - b[field]
}

/** Builds handlers over one in-memory store; each call starts from the original fixtures. */
export function createRiskEngineHandlers(
  store: RiskAssessment[] = createAssessmentFixtures(),
  blocklist: BlocklistEntry[] = createBlocklistFixtures(),
) {
  const blockedIds = () => ({
    customers: blocklist.filter((e) => e.type === 'CUSTOMER').map((e) => e.value),
    merchants: blocklist.filter((e) => e.type === 'MERCHANT').map((e) => e.value),
  })
  const find = (id: string | readonly string[] | undefined) =>
    store.find((assessment) => assessment.assessmentId === id)

  return [
    http.get('*/api/health', () => HttpResponse.json({ status: 'UP' })),

    http.post('*/api/v1/risk-assessments', async ({ request }) => {
      const body: unknown = await request.json().catch(() => null)
      const errors = validateRequest(body)
      if (Object.keys(errors).length > 0) return validationProblem(errors)
      const assessmentRequest = body as RiskAssessmentRequest

      // Idempotent on transactionId: the same payload replays the original assessment (200).
      const existing = store.find((a) => a.transactionId === assessmentRequest.transactionId)
      if (existing) {
        return samePayload(assessmentRequest, existing)
          ? HttpResponse.json(existing)
          : problem(
              409,
              'Conflict',
              `Transaction ${assessmentRequest.transactionId} was already assessed with different details.`,
              'IDEMPOTENCY_CONFLICT',
            )
      }
      const assessment = assessRequest(assessmentRequest, store, Date.now(), blockedIds())
      store.unshift(assessment)
      return HttpResponse.json(assessment)
    }),

    http.get('*/api/v1/risk-assessments', ({ request }) => {
      const query = new URL(request.url).searchParams
      const sort = parseSort(query.get('sort'))
      const page = Number(query.get('page') ?? 0)
      const size = Number(query.get('size') ?? 20)
      if (!sort || !Number.isInteger(page) || page < 0 || !(size >= 1 && size <= 100)) {
        return problem(400, 'Bad request', 'Invalid paging or sort parameter.')
      }

      const decision = query.get('decision')
      const status = query.get('status')
      const customerId = query.get('customerId')
      const minScore = query.get('minScore')
      const from = query.get('from')
      const to = query.get('to')

      const matching = store
        .filter((a) => !decision || a.decision === decision)
        .filter((a) => !status || a.status === status)
        .filter((a) => !customerId || a.customerId === customerId)
        .filter((a) => !minScore || a.riskScore >= Number(minScore))
        .filter((a) => !from || Date.parse(a.assessedAt) >= Date.parse(from))
        .filter((a) => !to || Date.parse(a.assessedAt) < Date.parse(to))
        .sort((a, b) => compare(a, b, sort.field) * (sort.descending ? -1 : 1))

      const body: AssessmentPage = {
        content: matching.slice(page * size, page * size + size),
        page: {
          number: page,
          size,
          totalElements: matching.length,
          totalPages: Math.ceil(matching.length / size),
        },
      }
      return HttpResponse.json(body)
    }),

    http.get('*/api/v1/risk-assessments/:assessmentId', ({ params }) => {
      const assessment = find(params.assessmentId)
      return assessment
        ? HttpResponse.json(assessment)
        : problem(404, 'Not found', 'Assessment not found.')
    }),

    http.get('*/api/v1/risk-assessments/:assessmentId/audit-events', ({ params }) => {
      const assessment = find(params.assessmentId)
      return assessment
        ? HttpResponse.json(auditEventsFor(assessment))
        : problem(404, 'Not found', 'Assessment not found.')
    }),

    http.post('*/api/v1/risk-assessments/:assessmentId/review', async ({ params, request }) => {
      const assessment = find(params.assessmentId)
      if (!assessment) return problem(404, 'Not found', 'Assessment not found.')
      const body = (await request.json()) as Partial<ReviewRequest>
      if ((body.decision !== 'APPROVE' && body.decision !== 'DECLINE') || !body.reviewer?.trim()) {
        return validationProblem({
          ...(body.decision ? {} : { decision: 'must be APPROVE or DECLINE' }),
          ...(body.reviewer?.trim() ? {} : { reviewer: 'must not be blank' }),
        })
      }
      if (assessment.status !== 'PENDING_REVIEW') {
        return problem(
          409,
          'Conflict',
          'Assessment is not pending review.',
          'INVALID_STATUS_TRANSITION',
        )
      }
      assessment.status = 'REVIEWED'
      assessment.finalDecision = body.decision
      assessment.review = {
        decision: body.decision,
        reviewer: body.reviewer,
        note: body.note ?? null,
        reviewedAt: new Date().toISOString(),
      }
      return HttpResponse.json(assessment)
    }),

    http.get('*/api/v1/stats/summary', ({ request }) => {
      // Like the API, `from` is inclusive and `to` exclusive. Without them the mock summarises
      // every fixture (the real API defaults to the last 24 hours before now).
      const query = new URL(request.url).searchParams
      const from = query.get('from')
      const to = query.get('to')
      if ((from && Number.isNaN(Date.parse(from))) || (to && Number.isNaN(Date.parse(to)))) {
        return problem(400, 'Bad request', 'Invalid from or to parameter.')
      }
      const inWindow = store
        .filter((a) => !from || Date.parse(a.assessedAt) >= Date.parse(from))
        .filter((a) => !to || Date.parse(a.assessedAt) < Date.parse(to))
      const count = (decision: RiskAssessment['decision']) =>
        inWindow.filter((a) => a.decision === decision).length
      const body: StatsSummary = {
        from: from ?? store.at(-1)?.assessedAt ?? new Date().toISOString(),
        to: to ?? store[0]?.assessedAt ?? new Date().toISOString(),
        totalAssessments: inWindow.length,
        decisions: {
          APPROVE: count('APPROVE'),
          REVIEW: count('REVIEW'),
          DECLINE: count('DECLINE'),
        },
        pendingReview: inWindow.filter((a) => a.status === 'PENDING_REVIEW').length,
        averageRiskScore:
          inWindow.length === 0
            ? 0
            : Math.round(
                (inWindow.reduce((sum, a) => sum + a.riskScore, 0) / inWindow.length) * 10,
              ) / 10,
        degradedCount: inWindow.filter((a) => a.degraded).length,
        scoreHistogram: Array.from({ length: 10 }, (_, bucket) => ({
          bucketStart: bucket * 10,
          count: inWindow.filter((a) => Math.min(9, Math.floor(a.riskScore / 10)) === bucket)
            .length,
        })),
      }
      return HttpResponse.json(body)
    }),

    // Blocklist (Should-have, RISK-38). New entries apply to the next assessment scored.
    http.get('*/api/v1/blocklist', ({ request }) => {
      const type = new URL(request.url).searchParams.get('type')
      if (type && type !== 'CUSTOMER' && type !== 'MERCHANT') {
        return problem(400, 'Bad request', 'type must be CUSTOMER or MERCHANT.')
      }
      return HttpResponse.json(blocklist.filter((entry) => !type || entry.type === type))
    }),

    http.post('*/api/v1/blocklist', async ({ request }) => {
      const body = ((await request.json().catch(() => null)) ??
        {}) as Partial<BlocklistEntryRequest>
      const value = body.value?.trim() ?? ''
      const errors: Record<string, string> = {}
      if (body.type !== 'CUSTOMER' && body.type !== 'MERCHANT') {
        errors.type = 'must be CUSTOMER or MERCHANT'
      }
      if (value.length < 1 || value.length > 64) errors.value = 'must be 1 to 64 characters'
      if ((body.reason?.length ?? 0) > 255) errors.reason = 'must be at most 255 characters'
      if (Object.keys(errors).length > 0) return validationProblem(errors)
      if (blocklist.some((entry) => entry.type === body.type && entry.value === value)) {
        return problem(409, 'Conflict', `${value} is already on the blocklist.`, 'DUPLICATE_ENTRY')
      }
      const entry: BlocklistEntry = {
        id: crypto.randomUUID(),
        type: body.type as BlocklistEntry['type'],
        value,
        reason: body.reason?.trim() || undefined,
        createdBy: body.createdBy,
        createdAt: new Date().toISOString(),
      }
      blocklist.unshift(entry)
      return HttpResponse.json(entry, {
        status: 201,
        headers: { Location: `/api/v1/blocklist/${entry.id}` },
      })
    }),

    http.delete('*/api/v1/blocklist/:entryId', ({ params }) => {
      const index = blocklist.findIndex((entry) => entry.id === params.entryId)
      if (index === -1) return problem(404, 'Not found', 'Blocklist entry not found.')
      blocklist.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}

import { http, HttpResponse } from 'msw'
import type {
  Feedback,
  FeedbackRequest,
  Insight,
  InvocationDetail,
  InvocationPage,
  InvocationStats,
  InvocationStatus,
  InvocationSummary,
  ProblemDetail,
  RiskAssessment,
} from '@/api/types'
import { createAssessmentFixtures } from './fixtures/assessments'
import { createInvocationFixtures } from './fixtures/invocations'

// Mock llm-insights (contracts/openapi-llm-insights-v1.yaml) for `VITE_USE_MOCKS=true` and tests.
// The store is derived from the same assessment fixtures as the mock risk engine, so every
// insight links to an assessment that exists.

const STATUSES: readonly InvocationStatus[] = ['SUCCESS', 'INVALID_OUTPUT', 'ERROR']
const DAY_MS = 24 * 60 * 60_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MOCK_USER = 'analyst-sub-mock'

function problem(status: number, title: string, detail: string) {
  const body: ProblemDetail = { type: 'about:blank', title, status, detail }
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function summaryOf(detail: InvocationDetail): InvocationSummary {
  return {
    invocationId: detail.invocationId,
    assessmentId: detail.assessmentId,
    model: detail.model,
    promptName: detail.promptName,
    promptVersion: detail.promptVersion,
    status: detail.status,
    latencyMs: detail.latencyMs,
    inputTokens: detail.inputTokens,
    outputTokens: detail.outputTokens,
    estCostUsd: detail.estCostUsd,
    createdAt: detail.createdAt,
  }
}

/** The contract's window: `to` defaults to now, `from` to 24 hours before `to`. */
function parseWindow(url: URL, now: number): { from: number; to: number } | null {
  const toParam = url.searchParams.get('to')
  const fromParam = url.searchParams.get('from')
  const to = toParam ? Date.parse(toParam) : now
  const from = fromParam ? Date.parse(fromParam) : to - DAY_MS
  if (Number.isNaN(to) || Number.isNaN(from) || from >= to) return null
  return { from, to }
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null
  const rank = Math.ceil((p / 100) * sorted.length) - 1
  return sorted[Math.max(0, Math.min(sorted.length - 1, rank))] ?? null
}

const ratio = (part: number, whole: number) => (whole === 0 ? null : part / whole)
const round6 = (usd: number) => Math.round(usd * 1_000_000) / 1_000_000

export function computeStats(rows: InvocationDetail[], from: number, to: number): InvocationStats {
  const statusCounts = { SUCCESS: 0, INVALID_OUTPUT: 0, ERROR: 0 }
  let inputTokens = 0
  let outputTokens = 0
  let estCostUsd = 0
  let up = 0
  let down = 0
  const latencies: number[] = []
  const groups = new Map<string, InvocationStats['breakdowns'][number]>()

  for (const row of rows) {
    statusCounts[row.status] += 1
    inputTokens += row.inputTokens ?? 0
    outputTokens += row.outputTokens ?? 0
    estCostUsd += row.estCostUsd ?? 0
    if (row.latencyMs != null) latencies.push(row.latencyMs)
    for (const feedback of row.feedback) {
      if (feedback.rating === 'UP') up += 1
      else down += 1
    }
    const keys = [
      ['DAY', row.createdAt.slice(0, 10)],
      ['MODEL', row.model],
      ['PROMPT', `${row.promptName}/${row.promptVersion}`],
    ] as const
    for (const [dimension, key] of keys) {
      const id = `${dimension}:${key}`
      const group = groups.get(id) ?? {
        dimension,
        key,
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        estCostUsd: 0,
      }
      group.calls += 1
      group.inputTokens += row.inputTokens ?? 0
      group.outputTokens += row.outputTokens ?? 0
      group.estCostUsd = round6(group.estCostUsd + (row.estCostUsd ?? 0))
      groups.set(id, group)
    }
  }

  latencies.sort((a, b) => a - b)
  const total = rows.length
  return {
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    totalCalls: total,
    statusCounts,
    successRate: ratio(statusCounts.SUCCESS, total),
    invalidOutputRate: ratio(statusCounts.INVALID_OUTPUT, total),
    errorRate: ratio(statusCounts.ERROR, total),
    latencyMs: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    inputTokens,
    outputTokens,
    estCostUsd: round6(estCostUsd),
    feedback: { up, down, positiveRatio: ratio(up, up + down) },
    breakdowns: [...groups.values()].sort(
      (a, b) => a.dimension.localeCompare(b.dimension) || a.key.localeCompare(b.key),
    ),
  }
}

interface LlmHandlerOptions {
  /** "Now" for the default 24-hour window; the newest fixture by default. */
  now?: () => number
}

/** Builds handlers over one in-memory store; each call starts from the original fixtures. */
export function createLlmInsightsHandlers(
  assessments: RiskAssessment[] = createAssessmentFixtures(),
  { now }: LlmHandlerOptions = {},
) {
  const store = createInvocationFixtures(assessments)
  const newest = Math.max(...store.map((row) => Date.parse(row.createdAt)))
  const clock = now ?? (() => newest + 60_000)
  const find = (id: unknown) => store.find((row) => row.invocationId === id)

  return [
    http.get('*/api/v1/insights/:assessmentId', ({ params }) => {
      if (!UUID.test(String(params.assessmentId))) {
        return problem(400, 'Validation failed', 'assessmentId must be a UUID.')
      }
      const latest = store
        .filter((row) => row.assessmentId === params.assessmentId && row.status === 'SUCCESS')
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]
      if (!latest?.parsedOutput) {
        return problem(404, 'Not Found', 'No valid insight exists for this assessment.')
      }
      const insight: Insight = {
        ...latest.parsedOutput,
        assessmentId: latest.assessmentId,
        invocationId: latest.invocationId,
        generatedAt: latest.createdAt,
        model: latest.model,
        promptName: latest.promptName,
        promptVersion: latest.promptVersion,
        advisory: true,
      }
      return HttpResponse.json(insight)
    }),

    http.get('*/api/v1/llm/invocations', ({ request }) => {
      const url = new URL(request.url)
      const window = parseWindow(url, clock())
      if (!window) return problem(400, 'Validation failed', 'from must be earlier than to.')
      const page = Number(url.searchParams.get('page') ?? 0)
      const size = Number(url.searchParams.get('size') ?? 20)
      if (
        !Number.isInteger(page) ||
        page < 0 ||
        !Number.isInteger(size) ||
        size < 1 ||
        size > 100
      ) {
        return problem(400, 'Validation failed', 'page or size is out of range.')
      }
      const status = url.searchParams.get('status')
      if (status && !(STATUSES as readonly string[]).includes(status)) {
        return problem(400, 'Validation failed', 'status is not a known invocation status.')
      }
      const filters = {
        assessmentId: url.searchParams.get('assessmentId'),
        model: url.searchParams.get('model'),
        promptName: url.searchParams.get('promptName'),
        promptVersion: url.searchParams.get('promptVersion'),
      }
      const rows = store
        .filter((row) => {
          const created = Date.parse(row.createdAt)
          if (created < window.from || created >= window.to) return false
          if (status && row.status !== status) return false
          return Object.entries(filters).every(
            ([key, value]) => !value || row[key as keyof typeof filters] === value,
          )
        })
        .sort(
          (a, b) =>
            Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
            a.invocationId.localeCompare(b.invocationId),
        )
      const body: InvocationPage = {
        content: rows.slice(page * size, page * size + size).map(summaryOf),
        page,
        size,
        totalElements: rows.length,
        totalPages: Math.ceil(rows.length / size),
      }
      return HttpResponse.json(body)
    }),

    http.get('*/api/v1/llm/invocations/:id', ({ params }) => {
      const row = find(params.id)
      return row
        ? HttpResponse.json(row)
        : problem(404, 'Not Found', `Invocation ${String(params.id)} was not found.`)
    }),

    http.get('*/api/v1/llm/stats', ({ request }) => {
      const window = parseWindow(new URL(request.url), clock())
      if (!window) return problem(400, 'Validation failed', 'from must be earlier than to.')
      const rows = store.filter((row) => {
        const created = Date.parse(row.createdAt)
        return created >= window.from && created < window.to
      })
      return HttpResponse.json(computeStats(rows, window.from, window.to))
    }),

    http.post('*/api/v1/llm/invocations/:id/feedback', async ({ params, request }) => {
      const row = find(params.id)
      if (!row) return problem(404, 'Not Found', `Invocation ${String(params.id)} was not found.`)
      if (row.status !== 'SUCCESS') {
        return problem(409, 'Conflict', 'This invocation has no valid insight to rate.')
      }
      const body = (await request.json().catch(() => null)) as FeedbackRequest | null
      if (!body || (body.rating !== 'UP' && body.rating !== 'DOWN')) {
        return problem(400, 'Validation failed', 'rating must be UP or DOWN.')
      }
      if (body.comment !== undefined && body.comment.length > 1000) {
        return problem(400, 'Validation failed', 'comment must be at most 1000 characters.')
      }
      const feedback: Feedback = {
        id: crypto.randomUUID(),
        invocationId: row.invocationId,
        userId: MOCK_USER,
        rating: body.rating,
        ...(body.comment ? { comment: body.comment } : {}),
        createdAt: new Date().toISOString(),
      }
      row.feedback.push(feedback)
      return HttpResponse.json(feedback, { status: 201 })
    }),
  ]
}

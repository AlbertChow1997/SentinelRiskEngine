import type { AssessmentStatus, RiskDecision } from '@/api/types'

// The list's filters, sort and page live in the URL, so a view can be bookmarked, shared and
// restored with the Back button. This module is the only place that reads or writes them.

export const SORT_FIELDS = ['assessedAt', 'riskScore', 'amount'] as const
export type SortField = (typeof SORT_FIELDS)[number]

export const DECISIONS: readonly RiskDecision[] = ['APPROVE', 'REVIEW', 'DECLINE']
export const STATUSES: readonly AssessmentStatus[] = ['AUTO_DECIDED', 'PENDING_REVIEW', 'REVIEWED']
export const PAGE_SIZE = 20

export interface AssessmentSearch {
  page: number
  sort: { field: SortField; descending: boolean }
  decision?: RiskDecision
  status?: AssessmentStatus
  customerId?: string
  minScore?: number
}

export const DEFAULT_SORT: AssessmentSearch['sort'] = { field: 'assessedAt', descending: true }

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value)
}

/** Reads the URL leniently: an unknown or malformed value falls back to its default. */
export function parseAssessmentSearch(params: URLSearchParams): AssessmentSearch {
  const page = Number(params.get('page'))
  const [field, direction] = (params.get('sort') ?? '').split(',')
  const sortField = oneOf(field ?? null, SORT_FIELDS)
  const minScore = Number(params.get('minScore'))
  const customerId = params.get('customerId')?.trim()

  return {
    page: Number.isInteger(page) && page > 0 ? page - 1 : 0,
    sort: sortField ? { field: sortField, descending: direction !== 'asc' } : DEFAULT_SORT,
    decision: oneOf(params.get('decision'), DECISIONS),
    status: oneOf(params.get('status'), STATUSES),
    customerId: customerId || undefined,
    minScore:
      params.has('minScore') && Number.isInteger(minScore) && minScore >= 0 && minScore <= 100
        ? minScore
        : undefined,
  }
}

/** Writes only non-default values, so the plain list URL stays clean. Pages are 1-based. */
export function toSearchParams(search: AssessmentSearch): URLSearchParams {
  const params = new URLSearchParams()
  if (search.decision) params.set('decision', search.decision)
  if (search.status) params.set('status', search.status)
  if (search.customerId) params.set('customerId', search.customerId)
  if (search.minScore !== undefined) params.set('minScore', String(search.minScore))
  const { field, descending } = search.sort
  if (field !== DEFAULT_SORT.field || descending !== DEFAULT_SORT.descending) {
    params.set('sort', `${field},${descending ? 'desc' : 'asc'}`)
  }
  if (search.page > 0) params.set('page', String(search.page + 1))
  return params
}

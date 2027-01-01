import type { InvocationStatus } from '@/api/types'
import { DEFAULT_RANGE, parseRange, type StatsRange } from '@/pages/dashboard/statsRange'

// The LLM Console's range, filters and page live in the URL, like the assessment list, so a
// developer can share a link to "every INVALID_OUTPUT from prompt v2 in the last 7 days".

export const INVOCATION_STATUSES: readonly InvocationStatus[] = [
  'SUCCESS',
  'INVALID_OUTPUT',
  'ERROR',
]
export const INVOCATION_PAGE_SIZE = 20
const PROMPT_VERSION = /^v[1-9][0-9]*$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface InvocationSearch {
  range: StatsRange
  page: number
  status?: InvocationStatus
  model?: string
  promptVersion?: string
  assessmentId?: string
}

/** Reads the URL leniently: an unknown or malformed value falls back to its default. */
export function parseInvocationSearch(params: URLSearchParams): InvocationSearch {
  const page = Number(params.get('page'))
  const model = params.get('model')?.trim()
  const promptVersion = params.get('promptVersion')?.trim()
  const assessmentId = params.get('assessmentId')?.trim()
  return {
    range: parseRange(params.get('range')),
    page: Number.isInteger(page) && page > 0 ? page - 1 : 0,
    status: INVOCATION_STATUSES.find((s) => s === params.get('status')),
    model: model ? model.slice(0, 200) : undefined,
    promptVersion: promptVersion && PROMPT_VERSION.test(promptVersion) ? promptVersion : undefined,
    assessmentId: assessmentId && UUID.test(assessmentId) ? assessmentId : undefined,
  }
}

/** Writes only non-default values. Pages are 1-based in the URL and 0-based in the API. */
export function toInvocationParams(search: InvocationSearch): URLSearchParams {
  const params = new URLSearchParams()
  if (search.range !== DEFAULT_RANGE) params.set('range', search.range)
  if (search.status) params.set('status', search.status)
  if (search.model) params.set('model', search.model)
  if (search.promptVersion) params.set('promptVersion', search.promptVersion)
  if (search.assessmentId) params.set('assessmentId', search.assessmentId)
  if (search.page > 0) params.set('page', String(search.page + 1))
  return params
}

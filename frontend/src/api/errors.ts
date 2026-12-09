import type { ValidationProblem } from './types'

/** A failed API call, carrying the HTTP status and the Problem Details `detail` when present. */
export class ApiError extends Error {
  readonly status: number
  /** Machine-readable Problem Details code, e.g. INVALID_STATUS_TRANSITION. */
  readonly code?: string
  /** Field errors from a ValidationProblem (400), keyed by request field. */
  readonly fieldErrors: Record<string, string>

  constructor(
    status: number,
    message: string,
    details: { code?: string; fieldErrors?: Record<string, string> } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = details.code
    this.fieldErrors = details.fieldErrors ?? {}
  }
}

/** Unwraps an openapi-fetch result: returns the data or throws an ApiError. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.error === undefined && result.data !== undefined) return result.data
  const problem = result.error as ValidationProblem | undefined
  throw new ApiError(
    result.response.status,
    problem?.detail ?? `Request failed (${result.response.status})`,
    { code: problem?.code, fieldErrors: problem?.errors },
  )
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

export function isConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
}

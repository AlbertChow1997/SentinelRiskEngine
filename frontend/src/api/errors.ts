import type { ProblemDetail } from './types'

/** A failed API call, carrying the HTTP status and the Problem Details `detail` when present. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Unwraps an openapi-fetch result: returns the data or throws an ApiError. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.error === undefined && result.data !== undefined) return result.data
  const detail = (result.error as ProblemDetail | undefined)?.detail
  throw new ApiError(result.response.status, detail ?? `Request failed (${result.response.status})`)
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

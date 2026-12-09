import { describe, expect, it } from 'vitest'
import { ApiError, isNotFound, unwrap } from './errors'

describe('unwrap', () => {
  it('returns the data of a successful call', () => {
    expect(unwrap({ data: { ok: true }, response: new Response(null, { status: 200 }) })).toEqual({
      ok: true,
    })
  })

  it('throws the Problem Details detail with the status', () => {
    const call = () =>
      unwrap({
        error: { type: 'about:blank', detail: 'Assessment not found.' },
        response: new Response(null, { status: 404 }),
      })
    expect(call).toThrow(new ApiError(404, 'Assessment not found.'))
    try {
      call()
    } catch (error) {
      expect(isNotFound(error)).toBe(true)
    }
  })

  it('falls back to the status when the body has no detail', () => {
    expect(() => unwrap({ error: 'oops', response: new Response(null, { status: 502 }) })).toThrow(
      'Request failed (502)',
    )
  })
})

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { checkHealth } from './health'

let fetchSpy: MockInstance<typeof fetch>

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, 'fetch')
})
afterEach(() => fetchSpy.mockRestore())

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('checkHealth', () => {
  it('is true when the risk engine reports UP', async () => {
    fetchSpy.mockResolvedValue(json({ status: 'UP' }))

    await expect(checkHealth()).resolves.toBe(true)
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ headers: { Accept: 'application/json' }, cache: 'no-store' }),
    )
  })

  it('is false for an error status, another status or a page that is not JSON', async () => {
    fetchSpy.mockResolvedValueOnce(json({ status: 'DOWN' }, 503))
    await expect(checkHealth()).resolves.toBe(false)

    fetchSpy.mockResolvedValueOnce(json({ status: 'OUT_OF_SERVICE' }))
    await expect(checkHealth()).resolves.toBe(false)

    fetchSpy.mockResolvedValueOnce(new Response('<!doctype html><title>502</title>'))
    await expect(checkHealth()).resolves.toBe(false)
  })

  it('is false when the network fails', async () => {
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(checkHealth()).resolves.toBe(false)
  })

  it('stops waiting after the timeout, as when CloudFront cannot reach a stopped host', async () => {
    fetchSpy.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )

    await expect(checkHealth(20)).resolves.toBe(false)
  })
})

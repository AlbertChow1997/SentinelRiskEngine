import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { createRiskEngineHandlers } from '@/mocks/handlers'

/**
 * Starts the mock risk engine for one test file. Every test gets a fresh copy of the
 * fixtures, so a review recorded in one test never leaks into the next.
 */
export function startMockServer() {
  const server = setupServer()
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  beforeEach(() => server.resetHandlers(...createRiskEngineHandlers()))
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())
  return server
}

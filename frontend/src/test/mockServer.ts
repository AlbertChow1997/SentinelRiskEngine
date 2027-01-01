import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import { createGatewayHandlers } from '@/mocks/gatewayHandlers'
import { createRiskEngineHandlers } from '@/mocks/handlers'
import { createLlmInsightsHandlers } from '@/mocks/llmHandlers'

/**
 * Starts the mock risk engine, LLM insights service and payment gateway for one test file. Every test gets a fresh copy of the
 * fixtures, so a review recorded in one test never leaks into the next.
 */
export function startMockServer() {
  const server = setupServer()
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  beforeEach(() =>
    server.resetHandlers(
      ...createRiskEngineHandlers(),
      ...createLlmInsightsHandlers(),
      ...createGatewayHandlers(),
    ),
  )
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())
  return server
}

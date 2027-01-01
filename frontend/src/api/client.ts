import createClient, { type Middleware } from 'openapi-fetch'
import { bearerTokenMiddleware } from './auth'
import type { paths as LlmInsightsPaths } from './generated/llm-insights'
import type { paths as GatewayPaths } from './generated/payment-gateway'
import type { paths as RiskEnginePaths } from './generated/risk-engine'

/**
 * Every request carries a correlation ID, so one click can be followed through nginx and the
 * backend logs. A caller that already set one keeps it.
 */
export const requestIdMiddleware: Middleware = {
  onRequest({ request }) {
    if (!request.headers.has('X-Request-Id')) {
      request.headers.set('X-Request-Id', crypto.randomUUID())
    }
    return request
  },
}

// Same origin: nginx (staging) and the Vite proxy (local) route /api by path to the right
// service (api-proxy.ts). An absolute origin keeps the clients usable in Node-based tests.
const baseUrl = globalThis.location?.origin ?? ''

function createApiClient<Paths extends object>() {
  // Look fetch up on every call rather than once at import, so MSW (tests and mock mode) can
  // install its interceptor after this module loads.
  const client = createClient<Paths>({ baseUrl, fetch: (request) => globalThis.fetch(request) })
  client.use(requestIdMiddleware, bearerTokenMiddleware)
  return client
}

// Each request carries the signed-in user's Cognito access token (auth.ts, RISK-124).
export const riskEngineApi = createApiClient<RiskEnginePaths>()
export const gatewayApi = createApiClient<GatewayPaths>()
export const llmInsightsApi = createApiClient<LlmInsightsPaths>()

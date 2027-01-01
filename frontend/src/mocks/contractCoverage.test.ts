import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { HttpHandler } from 'msw'
import { describe, expect, it } from 'vitest'
import { createGatewayHandlers } from './gatewayHandlers'
import { createRiskEngineHandlers } from './handlers'
import { createLlmInsightsHandlers } from './llmHandlers'

// Keeps the MSW mocks and the contracts in step, so a backend owner can trust src/mocks/README.md:
// every mock answers a real contract operation, and every browser-facing operation has a mock.
// The ML scorer is called by the risk engine only, never by the browser, so it is not mocked.

const CONTRACTS = resolve(process.cwd(), '..', 'contracts')
const BROWSER_CONTRACTS = {
  'openapi-risk-engine-v1.yaml': 'risk',
  'openapi-payment-gateway-v1.yaml': 'gateway',
  'openapi-llm-insights-v1.yaml': 'llm',
} as const

/** `METHOD /path/{param}` for every operation under `/api/` in a contract. */
function contractOperations(file: string): string[] {
  const operations: string[] = []
  let inPaths = false
  let path = ''
  for (const line of readFileSync(resolve(CONTRACTS, file), 'utf8').split('\n')) {
    if (/^\S/.test(line)) inPaths = line.startsWith('paths:')
    if (!inPaths) continue
    const pathMatch = /^ {2}(\/\S*):\s*$/.exec(line)
    if (pathMatch?.[1]) path = pathMatch[1]
    const method = /^ {4}(get|post|put|patch|delete):/.exec(line)
    if (method?.[1] && path.startsWith('/api/')) {
      operations.push(`${method[1].toUpperCase()} ${path}`)
    }
  }
  return operations
}

/** `METHOD /path/{param}` for an MSW handler such as `http.get('*\/api/v1/x/:id')`. */
function mockOperation(handler: HttpHandler): string {
  const { method, path } = handler.info
  const normalised = String(path)
    .replace(/^\*/, '')
    .replace(/:(\w+)/g, '{$1}')
  return `${method} ${normalised}`
}

// The browser calls /api/health; nginx and the dev proxy rewrite it to the risk engine's actuator.
const PROXY_ONLY = ['GET /api/health']

const mocked = [
  ...createRiskEngineHandlers(),
  ...createGatewayHandlers(),
  ...createLlmInsightsHandlers(),
].map(mockOperation)

const contracted = Object.keys(BROWSER_CONTRACTS).flatMap(contractOperations)

describe('MSW mocks and contracts', () => {
  it('finds operations in every browser-facing contract', () => {
    for (const file of Object.keys(BROWSER_CONTRACTS)) {
      expect(contractOperations(file).length, file).toBeGreaterThan(0)
    }
  })

  it('mock only operations that exist in a contract', () => {
    const unknown = mocked.filter((op) => !contracted.includes(op) && !PROXY_ONLY.includes(op))
    expect(unknown).toEqual([])
  })

  it('mock every browser-facing contract operation', () => {
    expect(contracted.filter((op) => !mocked.includes(op))).toEqual([])
  })

  it('list every mocked operation in src/mocks/README.md', () => {
    const readme = readFileSync(resolve(process.cwd(), 'src', 'mocks', 'README.md'), 'utf8')
    const missing = mocked.filter((op) => {
      const [method, path] = op.split(' ')
      return !readme.includes(`| \`${method}\` | \`${path}\``)
    })
    expect(missing).toEqual([])
  })
})

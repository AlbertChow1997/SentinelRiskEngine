import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import openapiTS, { astToString } from 'openapi-typescript'

// The OpenAPI contracts the browser calls, and the generated schema file for each.
// ml-scorer is internal (risk engine → ML scorer), so the frontend has no client for it.
export const apiContracts = {
  'risk-engine': 'openapi-risk-engine-v1.yaml',
  'payment-gateway': 'openapi-payment-gateway-v1.yaml',
  'llm-insights': 'openapi-llm-insights-v1.yaml',
} as const

export type ApiName = keyof typeof apiContracts

// npm scripts and Vitest both run from frontend/.
export const contractsDir = resolve(process.cwd(), '..', 'contracts')
export const generatedDir = resolve(process.cwd(), 'src', 'api', 'generated')

/** Renders the TypeScript schema for one contract, exactly as committed under src/api/generated. */
export async function generateSchema(name: ApiName): Promise<string> {
  const contract = apiContracts[name]
  // The contracts only use internal $refs, so the YAML text is enough (no file URL needed).
  const ast = await openapiTS(readFileSync(resolve(contractsDir, contract), 'utf8'))
  return (
    `// Generated from contracts/${contract} by \`npm run generate:api\`. Do not edit by hand.\n\n` +
    astToString(ast)
  )
}

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { apiContracts, generatedDir, generateSchema, type ApiName } from './api-codegen.ts'

// A contract change without `npm run generate:api` fails here, so the types the UI compiles
// against can never drift from contracts/ (CI runs this suite whenever contracts/ changes).
describe('generated API types', () => {
  for (const name of Object.keys(apiContracts) as ApiName[]) {
    it(`src/api/generated/${name}.ts matches contracts/${apiContracts[name]}`, async () => {
      const committed = readFileSync(resolve(generatedDir, `${name}.ts`), 'utf8')
      expect(committed).toBe(await generateSchema(name))
    })
  }
})

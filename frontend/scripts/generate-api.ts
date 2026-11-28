import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { apiContracts, generatedDir, generateSchema, type ApiName } from '../api-codegen.ts'

for (const name of Object.keys(apiContracts) as ApiName[]) {
  writeFileSync(resolve(generatedDir, `${name}.ts`), await generateSchema(name))
  console.log(`src/api/generated/${name}.ts ← contracts/${apiContracts[name]}`)
}

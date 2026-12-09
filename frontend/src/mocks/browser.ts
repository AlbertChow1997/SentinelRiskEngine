import { setupWorker } from 'msw/browser'
import { createAssessmentFixtures } from './fixtures/assessments'
import { createRiskEngineHandlers } from './handlers'

// Anchor the fixtures at page load, so time windows such as the dashboard's "last 24 hours"
// contain data in mock mode. Tests use the fixed anchor instead (see startMockServer).
export const worker = setupWorker(
  ...createRiskEngineHandlers(createAssessmentFixtures(new Date().toISOString())),
)

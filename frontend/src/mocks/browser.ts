import { setupWorker } from 'msw/browser'
import { createAssessmentFixtures } from './fixtures/assessments'
import { createGatewayHandlers } from './gatewayHandlers'
import { createRiskEngineHandlers } from './handlers'
import { createLlmInsightsHandlers } from './llmHandlers'

// Anchor the fixtures at page load, so time windows such as the dashboard's "last 24 hours"
// contain data in mock mode. Tests use the fixed anchor instead (see startMockServer).
const assessments = createAssessmentFixtures(new Date().toISOString())

export const worker = setupWorker(
  ...createRiskEngineHandlers(assessments),
  ...createLlmInsightsHandlers(assessments, { now: () => Date.now() }),
  ...createGatewayHandlers(assessments),
)

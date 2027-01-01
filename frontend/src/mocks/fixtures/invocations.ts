import type {
  Feedback,
  InsightOutput,
  InvocationDetail,
  InvocationStatus,
  RiskAssessment,
} from '@/api/types'
import { formatMoney } from '@/lib/format'

// Mock LLM invocations (contracts/openapi-llm-insights-v1.yaml) derived from the assessment
// fixtures, as llm-insights would write them (CLAUDE.md §4.1): every REVIEW case plus a sample
// of the others. The summaries quote the assessment's own values (amount, score, rule hits, ML
// factors), so the mock shows what a grounded insight looks like. No names, emails or card data.

export const MOCK_MODELS = ['stub-v1', 'bedrock:claude-haiku-5-5'] as const
export const PROMPT_NAME = 'case_summary'

// Illustrative per-token prices for the estimate only (USD per million tokens).
const PRICE_IN_PER_M = 1
const PRICE_OUT_PER_M = 5

/** Sample one in four of the APPROVE / DECLINE decisions for quality monitoring. */
const SAMPLE_EVERY = 4

export interface InvocationRecord {
  detail: InvocationDetail
}

function statusFor(index: number): InvocationStatus {
  if (index % 11 === 4) return 'INVALID_OUTPUT'
  if (index % 13 === 9) return 'ERROR'
  return 'SUCCESS'
}

function hexId(prefix: string, index: number): string {
  // Stable, valid v4-shaped UUIDs so links survive reloads in mock mode.
  const n = index.toString(16).padStart(12, 'c')
  return `${prefix}-cafe-4000-8000-${n}`
}

/** What the prompt is allowed to see: an allow-list of assessment fields, never free text. */
export function renderPrompt(a: RiskAssessment, version: string): string {
  const rules = a.ruleHits.map((hit) => `- ${hit.code}: ${hit.description} (+${hit.scoreImpact})`)
  const factors = a.mlFactors.map(
    (f) => `- ${f.feature}: ${f.description} (${f.contribution > 0 ? '+' : ''}${f.contribution})`,
  )
  return [
    `# ${PROMPT_NAME} ${version}`,
    'You are assisting a fraud analyst. Summarise the case in 2-4 sentences. You are advisory only:',
    'never approve or decline the payment. Answer with JSON matching the InsightOutput schema.',
    '',
    '## Case',
    `amount: ${a.amount} ${a.currency}`,
    `country: ${a.countryCode}`,
    `riskScore: ${a.riskScore} (rules ${a.ruleScore}, ML ${a.mlScore ?? 'unavailable'})`,
    `decision: ${a.decision}`,
    `degraded: ${a.degraded}`,
    '',
    '## Rule hits',
    ...(rules.length > 0 ? rules : ['- none']),
    '',
    '## ML factors',
    ...(factors.length > 0 ? factors : ['- none']),
  ].join('\n')
}

/** A deterministic, grounded insight for one assessment. */
export function buildInsightOutput(a: RiskAssessment): InsightOutput {
  const amount = formatMoney(a.amount, a.currency)
  const topFactor = [...a.mlFactors].sort(
    (x, y) => Math.abs(y.contribution) - Math.abs(x.contribution),
  )[0]
  const keySignals = [
    ...a.ruleHits.map((hit) => hit.description),
    ...(topFactor && topFactor.contribution > 0
      ? [`${topFactor.description} raises the ML score (+${topFactor.contribution.toFixed(2)})`]
      : []),
  ]
  const hardDecline = a.ruleHits.some((hit) => hit.hardDecline)

  const sentences = [
    `This ${amount} payment from ${a.countryCode} scored ${a.riskScore} (rules ${a.ruleScore}, ML ${a.mlScore ?? 'unavailable'}).`,
    a.ruleHits.length > 0
      ? `${a.ruleHits.length === 1 ? 'One rule' : `${a.ruleHits.length} rules`} fired, led by ${a.ruleHits[0]?.code ?? ''}.`
      : 'No rules fired, so the score comes from the ML model.',
    topFactor
      ? `The strongest ML factor is "${topFactor.description.toLowerCase()}".`
      : 'The ML scorer was unavailable, so only the rules were used.',
  ]

  const suggestedAction: InsightOutput['suggestedAction'] = hardDecline
    ? 'DECLINE'
    : a.riskScore >= 60
      ? 'DECLINE'
      : a.riskScore < 45 && a.ruleHits.length <= 1
        ? 'APPROVE'
        : 'NEEDS_MORE_INFO'

  return {
    summary: sentences.join(' '),
    keySignals: keySignals.length > 0 ? keySignals : ['No individual signal stands out'],
    suggestedAction,
    confidence: a.degraded ? 'LOW' : a.ruleHits.length >= 2 || hardDecline ? 'HIGH' : 'MEDIUM',
    caveats: [
      'Synthetic portfolio data',
      ...(a.degraded ? ['The ML score was unavailable for this case'] : []),
    ],
  }
}

function feedbackFor(invocationId: string, index: number, createdAt: number): Feedback[] {
  if (index % 3 !== 0) return []
  const up = index % 2 === 0
  return [
    {
      id: hexId('44444444', index),
      invocationId,
      userId: `analyst-sub-00${1 + (index % 2)}`,
      rating: up ? 'UP' : 'DOWN',
      ...(up
        ? { comment: 'Matches the rule hits.' }
        : { comment: 'Missed that the customer is new.' }),
      createdAt: new Date(createdAt + 15 * 60_000).toISOString(),
    },
  ]
}

function buildInvocation(a: RiskAssessment, index: number): InvocationDetail {
  const status = statusFor(index)
  const model = MOCK_MODELS[index % MOCK_MODELS.length] ?? 'stub-v1'
  const promptVersion = index % 3 === 1 ? 'v1' : 'v2'
  const invocationId = hexId('22222222', index)
  const createdAt = Date.parse(a.assessedAt) + (2 + (index % 7)) * 1_000
  const renderedPrompt = renderPrompt(a, promptVersion)
  const inputTokens = Math.round(renderedPrompt.length / 4)
  const output = buildInsightOutput(a)

  const base = {
    invocationId,
    assessmentId: a.assessmentId,
    model,
    promptName: PROMPT_NAME,
    promptVersion,
    createdAt: new Date(createdAt).toISOString(),
    renderedPrompt,
  }

  if (status === 'ERROR') {
    return {
      ...base,
      status,
      latencyMs: 10_000,
      inputTokens: null,
      outputTokens: null,
      estCostUsd: null,
      rawResponse: null,
      parsedOutput: null,
      validationErrors: [],
      errorMessage: 'Provider timed out after 10 s (2 retries)',
      feedback: [],
    }
  }

  const latencyMs = 600 + ((index * 379) % 2_400)
  if (status === 'INVALID_OUTPUT') {
    const outputTokens = 90
    // The model dropped a required field and invented an action the schema does not allow.
    const invalid = {
      summary: output.summary,
      keySignals: output.keySignals,
      suggestedAction: 'BLOCK_CUSTOMER',
      confidence: output.confidence,
    }
    return {
      ...base,
      status,
      latencyMs,
      inputTokens,
      outputTokens,
      estCostUsd: cost(inputTokens, outputTokens),
      rawResponse: JSON.stringify(invalid, null, 2),
      parsedOutput: null,
      validationErrors: [
        'caveats: Field required',
        "suggestedAction: Input should be 'APPROVE', 'DECLINE' or 'NEEDS_MORE_INFO'",
      ],
      errorMessage: null,
      feedback: [],
    }
  }

  const rawResponse = JSON.stringify(output, null, 2)
  const outputTokens = Math.round(rawResponse.length / 4)
  return {
    ...base,
    status,
    latencyMs,
    inputTokens,
    outputTokens,
    estCostUsd: cost(inputTokens, outputTokens),
    rawResponse,
    parsedOutput: output,
    validationErrors: [],
    errorMessage: null,
    feedback: feedbackFor(invocationId, index, createdAt),
  }
}

function cost(inputTokens: number, outputTokens: number): number {
  const usd = (inputTokens * PRICE_IN_PER_M + outputTokens * PRICE_OUT_PER_M) / 1_000_000
  return Math.round(usd * 1_000_000) / 1_000_000
}

/** One invocation per selected assessment, newest first like the assessments themselves. */
export function createInvocationFixtures(assessments: RiskAssessment[]): InvocationDetail[] {
  let sampled = 0
  return assessments.flatMap((a, index) => {
    if (a.decision !== 'REVIEW') {
      sampled += 1
      if (sampled % SAMPLE_EVERY !== 1) return []
    }
    return [buildInvocation(a, index)]
  })
}

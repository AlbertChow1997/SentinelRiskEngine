// Short names for the generated contract schemas. Aliases only: never redeclare a contract shape.
import type { components as RiskEngine } from './generated/risk-engine'
import type { components as LlmInsights } from './generated/llm-insights'
import type { components as Gateway } from './generated/payment-gateway'

type RiskSchemas = RiskEngine['schemas']

export type RiskAssessment = RiskSchemas['RiskAssessment']
export type RiskAssessmentRequest = RiskSchemas['RiskAssessmentRequest']
export type AssessmentPage = RiskSchemas['AssessmentPage']
export type AssessmentStatus = RiskSchemas['AssessmentStatus']
export type RiskDecision = RiskSchemas['RiskDecision']
export type RuleHit = RiskSchemas['RuleHit']
export type MlFactor = RiskSchemas['MlFactor']
export type AuditEvent = RiskSchemas['AuditEvent']
export type ReviewRequest = RiskSchemas['ReviewRequest']
export type StatsSummary = RiskSchemas['StatsSummary']
export type ProblemDetail = RiskSchemas['ProblemDetail']
export type ValidationProblem = RiskSchemas['ValidationProblem']
export type BlocklistType = RiskSchemas['BlocklistType']
export type BlocklistEntry = RiskSchemas['BlocklistEntry']
export type BlocklistEntryRequest = RiskSchemas['BlocklistEntryRequest']

type LlmSchemas = LlmInsights['schemas']

export type Insight = LlmSchemas['Insight']
export type InsightOutput = LlmSchemas['InsightOutput']
export type SuggestedAction = InsightOutput['suggestedAction']
export type InsightConfidence = InsightOutput['confidence']
export type InvocationStatus = LlmSchemas['InvocationStatus']
export type InvocationSummary = LlmSchemas['InvocationSummary']
export type InvocationPage = LlmSchemas['InvocationPage']
export type InvocationDetail = LlmSchemas['InvocationDetail']
export type InvocationStats = LlmSchemas['InvocationStats']
export type FeedbackRequest = LlmSchemas['FeedbackRequest']
export type Feedback = LlmSchemas['Feedback']

type GatewaySchemas = Gateway['schemas']

export type Payment = GatewaySchemas['Payment']
export type PaymentDetail = GatewaySchemas['PaymentDetail']
export type PaymentPage = GatewaySchemas['PaymentPage']
export type PaymentStatus = GatewaySchemas['PaymentStatus']
export type PaymentStats = GatewaySchemas['PaymentStats']
export type StatusChange = GatewaySchemas['StatusChange']
export type LedgerEntry = GatewaySchemas['LedgerEntry']
export type Refund = GatewaySchemas['Refund']
export type CreatePaymentRequest = GatewaySchemas['CreatePaymentRequest']
export type CreateRefundRequest = GatewaySchemas['CreateRefundRequest']
export type PaymentMethodToken = GatewaySchemas['PaymentMethodToken']
export type DeclineReason = GatewaySchemas['DeclineReason']
export type GatewayProblem = GatewaySchemas['ProblemDetail']

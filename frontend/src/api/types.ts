// Short names for the generated contract schemas. Aliases only: never redeclare a contract shape.
import type { components as RiskEngine } from './generated/risk-engine'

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

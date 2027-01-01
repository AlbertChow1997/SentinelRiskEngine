import type { Payment } from '@/api/types'

// Counts for the merchant views, from the merchant's latest payments. Counts only: money totals
// need a merchant stats endpoint, because the UI never adds up amounts (frontend CLAUDE.md).

const APPROVED = new Set(['AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'])
const DECIDED_OUT = new Set(['DECLINED', 'FAILED', 'CANCELED'])

export interface MerchantSummary {
  total: number
  approved: number
  /** Approved among payments that reached a decision; null when none has. */
  approvalRate: number | null
  held: number
  refunded: number
  declinesByReason: { reason: string; count: number }[]
}

export function summarise(payments: readonly Payment[]): MerchantSummary {
  const approved = payments.filter((p) => APPROVED.has(p.status)).length
  const decided = approved + payments.filter((p) => DECIDED_OUT.has(p.status)).length
  const reasons = new Map<string, number>()
  for (const p of payments) {
    if (p.status === 'DECLINED') {
      const reason = p.declineReason ?? 'UNKNOWN'
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    }
  }
  return {
    total: payments.length,
    approved,
    approvalRate: decided === 0 ? null : approved / decided,
    held: payments.filter((p) => p.status === 'PENDING_RISK_REVIEW').length,
    refunded: payments.filter((p) => p.status === 'REFUNDED' || p.status === 'PARTIALLY_REFUNDED')
      .length,
    declinesByReason: [...reasons]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)),
  }
}

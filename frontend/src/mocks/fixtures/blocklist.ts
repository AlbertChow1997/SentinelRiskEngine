import type { BlocklistEntry } from '@/api/types'
import { MOCK_BLOCKLIST } from '../riskModel'

const ANCHOR = Date.parse('2026-12-01T09:00:00Z')
const DAY_MS = 86_400_000

/**
 * Blocklist entries for the mock risk engine (RISK-38). They start from the IDs the scoring
 * model already blocks, so the simulator's "blocklisted customer" preset matches the page.
 */
export function createBlocklistFixtures(): BlocklistEntry[] {
  const seeds: Array<Pick<BlocklistEntry, 'type' | 'value' | 'reason'>> = [
    ...MOCK_BLOCKLIST.customers.map((value) => ({
      type: 'CUSTOMER' as const,
      value,
      reason: 'Confirmed fraud after chargebacks',
    })),
    ...MOCK_BLOCKLIST.merchants.map((value) => ({
      type: 'MERCHANT' as const,
      value,
      reason: 'Merchant account under investigation',
    })),
    { type: 'CUSTOMER', value: 'cust-blocked-002', reason: 'Card testing pattern' },
  ]
  return seeds.map((seed, index) => ({
    ...seed,
    id: `b10c0000-0000-4000-8000-${String(index + 1).padStart(12, 'b')}`,
    createdBy: 'demo-analyst',
    createdAt: new Date(ANCHOR - index * DAY_MS).toISOString(),
  }))
}

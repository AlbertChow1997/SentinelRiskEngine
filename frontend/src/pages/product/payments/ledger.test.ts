import { describe, expect, it } from 'vitest'
import type { LedgerEntry } from '@/api/types'
import { groupJournals } from './ledger'

function line(journalId: string, direction: LedgerEntry['direction'], amount: number): LedgerEntry {
  return {
    entryId: `${journalId}-${direction}-${amount}`,
    journalId,
    account: direction === 'DEBIT' ? 'ACQUIRER_RECEIVABLE' : 'MERCHANT_PAYABLE',
    direction,
    amount,
    currency: 'EUR',
    entryType: 'CAPTURE',
    createdAt: '2026-11-27T12:00:00Z',
  }
}

describe('groupJournals', () => {
  it('groups lines by journal and checks each balances', () => {
    const journals = groupJournals([
      line('j1', 'DEBIT', 0.1),
      line('j1', 'DEBIT', 0.2),
      line('j1', 'CREDIT', 0.3),
      line('j2', 'DEBIT', 10),
      line('j2', 'CREDIT', 9.99),
    ])
    expect(journals.map((j) => [j.journalId, j.entries.length, j.balanced])).toEqual([
      ['j1', 3, true], // 0.1 + 0.2 is not 0.3 in floating point, but it is in cents
      ['j2', 2, false],
    ])
  })
})

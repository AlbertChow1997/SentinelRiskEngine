import type { LedgerEntry } from '@/api/types'

export interface Journal {
  journalId: string
  entries: LedgerEntry[]
  /** Debits equal credits. */
  balanced: boolean
}

/**
 * Groups ledger lines by journal and checks that each balances. This is a verification, not a
 * displayed amount: it compares in integer minor units (cents) so floating point cannot make a
 * balanced journal look unbalanced. The UI still shows every amount exactly as the API sent it.
 */
export function groupJournals(entries: readonly LedgerEntry[]): Journal[] {
  const byJournal = new Map<string, LedgerEntry[]>()
  for (const entry of entries) {
    const key = entry.journalId ?? entry.entryId
    byJournal.set(key, [...(byJournal.get(key) ?? []), entry])
  }
  return [...byJournal].map(([journalId, lines]) => {
    const cents = (direction: LedgerEntry['direction']) =>
      lines
        .filter((line) => line.direction === direction)
        .reduce((sum, line) => sum + Math.round(line.amount * 100), 0)
    return { journalId, entries: lines, balanced: cents('DEBIT') === cents('CREDIT') }
  })
}

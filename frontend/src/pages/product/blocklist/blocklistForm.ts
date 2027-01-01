import type { BlocklistType } from '@/api/types'

export const BLOCKLIST_TYPES: readonly BlocklistType[] = ['CUSTOMER', 'MERCHANT']

export const blocklistTypeLabel: Record<BlocklistType, string> = {
  CUSTOMER: 'Customer',
  MERCHANT: 'Merchant',
}

export function parseBlocklistType(value: string | null): BlocklistType | undefined {
  return BLOCKLIST_TYPES.find((type) => type === value)
}

const PSEUDONYMOUS_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/
const LONG_DIGIT_RUN = /\d{12,}/

/**
 * Checks a value before it is sent. IDs are pseudonymous (CLAUDE.md golden rule 4), so the form
 * refuses anything that looks like an email, a name with spaces or a card number.
 */
export function blocklistValueError(raw: string): string | null {
  const value = raw.trim()
  if (value.length === 0) return 'Enter a customer or merchant ID.'
  if (value.length > 64) return 'IDs are at most 64 characters.'
  if (LONG_DIGIT_RUN.test(value)) return 'That looks like a card number. Use the pseudonymous ID.'
  if (!PSEUDONYMOUS_ID.test(value)) {
    return 'Use the pseudonymous ID (letters, digits, dot, dash, underscore or colon), not a name or email.'
  }
  return null
}

import { describe, expect, it } from 'vitest'
import { blocklistValueError, parseBlocklistType } from './blocklistForm'

describe('blocklistValueError', () => {
  it('accepts pseudonymous IDs', () => {
    expect(blocklistValueError('cust-123')).toBeNull()
    expect(blocklistValueError(' merch_9.a:b ')).toBeNull()
  })

  it.each([
    ['', 'Enter a customer or merchant ID.'],
    ['a'.repeat(65), 'IDs are at most 64 characters.'],
    ['4111111111111111', 'That looks like a card number. Use the pseudonymous ID.'],
  ])('refuses %j', (value, message) => {
    expect(blocklistValueError(value)).toBe(message)
  })

  it('refuses emails and names', () => {
    expect(blocklistValueError('jane@example.com')).toMatch(/not a name or email/)
    expect(blocklistValueError('Jane Doe')).toMatch(/not a name or email/)
  })
})

describe('parseBlocklistType', () => {
  it('reads known types only', () => {
    expect(parseBlocklistType('MERCHANT')).toBe('MERCHANT')
    expect(parseBlocklistType('other')).toBeUndefined()
    expect(parseBlocklistType(null)).toBeUndefined()
  })
})

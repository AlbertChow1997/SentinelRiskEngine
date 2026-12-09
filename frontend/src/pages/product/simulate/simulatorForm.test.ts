import { describe, expect, it } from 'vitest'
import {
  BURST_SIZE,
  NORMAL_PRESET,
  PRESETS,
  presetValues,
  simulatorSchema,
  toLocalInput,
  toRequests,
  type SimulatorValues,
} from './simulatorForm'

// A fixed local time in the past, so "not in the future" always holds.
const NOW = new Date(2026, 10, 27, 10, 30, 15)

function values(overrides: Partial<SimulatorValues> = {}): SimulatorValues {
  return { ...presetValues(NORMAL_PRESET, NOW), transactionId: 'sim-1', ...overrides }
}

// The first message for each field, as React Hook Form shows it.
function errorsOf(input: SimulatorValues): Record<string, string> {
  const result = simulatorSchema.safeParse(input)
  if (result.success) return {}
  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) errors[issue.path.join('.')] ??= issue.message
  return errors
}

describe('simulator form', () => {
  it('accepts every preset as it fills the form', () => {
    for (const preset of PRESETS) {
      expect(simulatorSchema.safeParse(presetValues(preset, NOW)).success).toBe(true)
    }
  })

  it('checks each field like the contract', () => {
    expect(
      errorsOf(
        values({
          customerId: '  ',
          merchantId: 'm'.repeat(65),
          amount: '12.345',
          currency: 'EURO',
          countryCode: 'I',
        }),
      ),
    ).toEqual({
      customerId: 'Enter a customer ID',
      merchantId: 'Use 64 characters or fewer',
      amount: 'Use digits, with up to 2 decimals',
      currency: 'Enter a three-letter code',
      countryCode: 'Enter a two-letter code',
    })
    expect(errorsOf(values({ amount: '0.00' }))).toEqual({
      amount: 'Enter an amount greater than 0',
    })
    expect(errorsOf(values({ amount: ' ' }))).toEqual({ amount: 'Enter an amount' })
  })

  it('refuses a transaction time in the future', () => {
    const later = toLocalInput(new Date(Date.now() + 10 * 60_000))
    expect(errorsOf(values({ transactionTime: later }))).toEqual({
      transactionTime: 'The transaction time cannot be in the future',
    })
    expect(errorsOf(values({ transactionTime: '' }))).toEqual({
      transactionTime: 'Enter a date and time',
    })
  })

  it('upper-cases codes and trims IDs before sending', () => {
    const parsed = simulatorSchema.parse(
      values({ customerId: ' cust-7 ', currency: 'gbp', countryCode: 'ie' }),
    )
    expect(toRequests(parsed)).toEqual([
      {
        transactionId: 'sim-1',
        customerId: 'cust-7',
        merchantId: 'merch-001',
        amount: 49.99,
        currency: 'GBP',
        countryCode: 'IE',
        transactionTime: NOW.toISOString(),
      },
    ])
  })

  it(`turns a burst into ${String(BURST_SIZE)} payments one minute apart`, () => {
    const requests = toRequests(values({ burst: true }))

    expect(requests.map((r) => r.transactionId)).toEqual(
      Array.from({ length: BURST_SIZE }, (_, i) => `sim-1-${String(i + 1)}`),
    )
    const times = requests.map((r) => Date.parse(r.transactionTime))
    expect(times.at(-1)).toBe(NOW.getTime())
    expect(times.slice(1).map((time, i) => time - (times[i] ?? 0))).toEqual(
      Array.from({ length: BURST_SIZE - 1 }, () => 60_000),
    )
    expect(errorsOf(values({ burst: true, transactionId: 'x'.repeat(63) }))).toEqual({
      transactionId: 'Use 62 characters or fewer for a burst',
    })
  })
})

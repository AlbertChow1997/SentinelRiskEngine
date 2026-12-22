import { z } from 'zod'
import type { RiskAssessmentRequest } from '@/api/types'

// The simulator form (RISK-32). The schema mirrors `RiskAssessmentRequest` in
// contracts/openapi-risk-engine-v1.yaml, so most mistakes are caught before a request is sent.
// The API stays the authority: its 400 field errors are shown next to the same fields.

/** A burst sends this many payments from one customer, one minute apart (scenario E4). */
export const BURST_SIZE = 6
const BURST_SPACING_MS = 60_000

const MAX_ID = 64
// A burst adds "-1" … "-6" to the transaction ID.
const MAX_BURST_ID = MAX_ID - 2

const id = (label: string) =>
  z.string().trim().min(1, `Enter a ${label}`).max(MAX_ID, `Use ${MAX_ID} characters or fewer`)

export const simulatorSchema = z
  .object({
    transactionId: id('transaction ID'),
    customerId: id('customer ID'),
    merchantId: id('merchant ID'),
    amount: z
      .string()
      .trim()
      .min(1, 'Enter an amount')
      .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Use digits, with up to 2 decimals')
      .refine((value) => Number(value) > 0, 'Enter an amount greater than 0'),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Enter a three-letter code'),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Enter a two-letter code'),
    transactionTime: z
      .string()
      .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a date and time')
      .refine(
        // A missing time is reported once, by the check above.
        (value) => !(Date.parse(value) > Date.now()),
        'The transaction time cannot be in the future',
      ),
    burst: z.boolean(),
  })
  .refine((values) => !values.burst || values.transactionId.length <= MAX_BURST_ID, {
    path: ['transactionId'],
    error: `Use ${MAX_BURST_ID} characters or fewer for a burst`,
  })

export type SimulatorValues = z.infer<typeof simulatorSchema>
export type SimulatorField = Exclude<keyof SimulatorValues, 'burst'>

export const fieldLabel: Record<SimulatorField, string> = {
  transactionId: 'Transaction ID',
  customerId: 'Customer ID',
  merchantId: 'Merchant ID',
  amount: 'Amount',
  currency: 'Currency',
  countryCode: 'Country',
  transactionTime: 'Transaction time',
}

export function isSimulatorField(field: string): field is SimulatorField {
  return field in fieldLabel
}

type PresetValues = Omit<SimulatorValues, 'transactionId' | 'transactionTime'>

export interface Preset {
  id: string
  label: string
  description: string
  values: PresetValues
}

const everyday = { merchantId: 'merch-001', currency: 'EUR', countryCode: 'IE', burst: false }

// E1: approved, risk score under 40.
export const NORMAL_PRESET: Preset = {
  id: 'normal',
  label: 'Normal',
  description: 'An everyday €49.99 purchase in Ireland.',
  values: { ...everyday, customerId: 'cust-201', amount: '49.99' },
}

/** DESIGN.md §8.2 presets; the end-to-end scenario each one matches is in its comment. */
export const PRESETS: Preset[] = [
  NORMAL_PRESET,
  {
    // E2: AMOUNT_ABOVE_THRESHOLD and a high ML score.
    id: 'high-amount',
    label: 'High amount',
    description: '€7,500.00, far above what this customer usually spends.',
    values: { ...everyday, customerId: 'cust-202', amount: '7500.00' },
  },
  {
    id: 'high-risk-country',
    label: 'High-risk country',
    description: 'A €120.00 payment from a country on the high-risk list.',
    values: { ...everyday, customerId: 'cust-203', amount: '120.00', countryCode: 'KP' },
  },
  {
    // E3: hard decline, risk score 100. The mock blocklist holds this customer, and the
    // backend seed data (RISK-20) should too.
    id: 'blocklisted',
    label: 'Blocklisted customer',
    description: 'A customer on the blocklist, which always declines.',
    values: { ...everyday, customerId: 'cust-blocked-001', amount: '25.00' },
  },
  {
    // E4: the sixth payment has VELOCITY_1H.
    id: 'burst',
    label: `Burst ×${BURST_SIZE}`,
    description: `${BURST_SIZE} payments from one customer, one minute apart.`,
    values: { ...everyday, customerId: 'cust-206', amount: '25.00', burst: true },
  },
]

/** A fresh pseudonymous transaction ID, so a new request is never an idempotent replay. */
export function newTransactionId(): string {
  return `sim-${crypto.randomUUID().slice(0, 8)}`
}

/** A `datetime-local` input value (local time, to the second) for a moment in time. */
export function toLocalInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** The form's values for a preset, with a new transaction ID and the current time. */
export function presetValues(preset: Preset, now: Date = new Date()): SimulatorValues {
  return { ...preset.values, transactionId: newTransactionId(), transactionTime: toLocalInput(now) }
}

/**
 * The request bodies to send. A burst becomes six requests with their own transaction IDs,
 * one minute apart and ending at the chosen time, so the last one sees five recent payments.
 */
export function toRequests(values: SimulatorValues): RiskAssessmentRequest[] {
  const last = Date.parse(values.transactionTime)
  const request = (transactionId: string, time: number): RiskAssessmentRequest => ({
    transactionId,
    customerId: values.customerId,
    merchantId: values.merchantId,
    amount: Number(values.amount),
    currency: values.currency,
    countryCode: values.countryCode,
    transactionTime: new Date(time).toISOString(),
  })
  if (!values.burst) return [request(values.transactionId, last)]
  return Array.from({ length: BURST_SIZE }, (_, index) =>
    request(
      `${values.transactionId}-${String(index + 1)}`,
      last - (BURST_SIZE - 1 - index) * BURST_SPACING_MS,
    ),
  )
}

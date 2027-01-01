import { z } from 'zod'
import type { CreatePaymentRequest, PaymentMethodToken } from '@/api/types'

// The demo checkout form (RISK-93). The schema mirrors `CreatePaymentRequest` in
// contracts/openapi-payment-gateway-v1.yaml; the gateway stays the authority (400 field errors
// are shown next to the same fields). Test tokens only: there is never a card number.

export const TEST_TOKENS: readonly { token: PaymentMethodToken; label: string }[] = [
  { token: 'tok_visa_success', label: 'Visa, approved' },
  { token: 'tok_mastercard_success', label: 'Mastercard, approved' },
  { token: 'tok_insufficient_funds', label: 'Declined: insufficient funds' },
  { token: 'tok_card_declined', label: 'Declined: card declined' },
  { token: 'tok_expired_card', label: 'Declined: expired card' },
  { token: 'tok_acquirer_timeout', label: 'Fails: acquirer timeout' },
]

const tokens = TEST_TOKENS.map((t) => t.token) as [PaymentMethodToken, ...PaymentMethodToken[]]

export const checkoutSchema = z.object({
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
  customerId: z.string().trim().min(1, 'Enter a customer ID').max(64, 'Use 64 characters or fewer'),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Enter a two-letter code'),
  paymentMethodToken: z.enum(tokens),
  captureMethod: z.enum(['AUTOMATIC', 'MANUAL']),
  merchantReference: z.string().trim().max(64, 'Use 64 characters or fewer'),
})

export type CheckoutValues = z.infer<typeof checkoutSchema>
export type CheckoutField = keyof CheckoutValues

export const checkoutDefaults: CheckoutValues = {
  amount: '49.99',
  currency: 'EUR',
  customerId: 'cust-001',
  countryCode: 'IE',
  paymentMethodToken: 'tok_visa_success',
  captureMethod: 'AUTOMATIC',
  merchantReference: '',
}

export function toPaymentRequest(values: CheckoutValues): CreatePaymentRequest {
  return {
    // The form holds the amount as text so no float rounding happens while typing; the API
    // takes a JSON number, and the value is sent exactly as entered.
    amount: Number(values.amount),
    currency: values.currency,
    customerId: values.customerId,
    countryCode: values.countryCode,
    paymentMethodToken: values.paymentMethodToken,
    captureMethod: values.captureMethod,
    ...(values.merchantReference ? { merchantReference: values.merchantReference } : {}),
  }
}

export function isCheckoutField(name: string): name is CheckoutField {
  return name in checkoutDefaults
}

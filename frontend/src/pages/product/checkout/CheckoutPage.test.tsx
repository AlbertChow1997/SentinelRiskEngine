import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'
import { checkoutDefaults, checkoutSchema, toPaymentRequest } from './checkoutForm'

startMockServer()

async function openCheckout() {
  const view = renderRoute('/product/checkout', { roles: ['merchant'] })
  await screen.findByRole('heading', { level: 1, name: 'Demo checkout' })
  return view
}

const result = () => screen.getByRole('region', { name: 'Result' })

describe('checkout form', () => {
  it('mirrors the contract and sends the amount as entered', () => {
    expect(toPaymentRequest(checkoutSchema.parse(checkoutDefaults))).toEqual({
      amount: 49.99,
      currency: 'EUR',
      customerId: 'cust-001',
      countryCode: 'IE',
      paymentMethodToken: 'tok_visa_success',
      captureMethod: 'AUTOMATIC',
    })
    expect(checkoutSchema.safeParse({ ...checkoutDefaults, amount: '1.999' }).success).toBe(false)
  })
})

describe('CheckoutPage', () => {
  it('takes a payment and replays it when sent again with the same key', async () => {
    const user = userEvent.setup()
    const { container } = await openCheckout()

    await user.click(screen.getByRole('button', { name: 'Pay' }))
    expect(
      await within(result()).findByText('Captured', { selector: '[data-slot=badge]' }),
    ).toBeInTheDocument()
    const paymentId = within(result()).getByText(/^pay_/).textContent

    await user.click(screen.getByRole('button', { name: 'Send again with the same key' }))
    expect(await within(result()).findByText(/Replayed: same answer/)).toBeInTheDocument()
    expect(within(result()).getByText(/^pay_/).textContent).toBe(paymentId)
    await expectNoAxeViolations(container)
  })

  it('authorises only, then captures and refunds', async () => {
    const user = userEvent.setup()
    await openCheckout()

    await user.click(screen.getByRole('radio', { name: /Authorise only/ }))
    await user.click(screen.getByRole('button', { name: 'Pay' }))
    expect(
      await within(result()).findByText('Authorised', { selector: '[data-slot=badge]' }),
    ).toBeInTheDocument()
    expect(within(result()).getByRole('button', { name: 'Refund' })).toBeDisabled()

    await user.click(within(result()).getByRole('button', { name: 'Capture' }))
    expect(
      await within(result()).findByText('Captured', { selector: '[data-slot=badge]' }),
    ).toBeInTheDocument()

    await user.click(within(result()).getByRole('button', { name: 'Refund' }))
    expect(
      await within(result()).findByText('Refunded', { selector: '[data-slot=badge]' }),
    ).toBeInTheDocument()
  })

  it('shows why the acquirer declined a test card', async () => {
    const user = userEvent.setup()
    await openCheckout()
    await user.selectOptions(screen.getByLabelText('Test card'), 'tok_insufficient_funds')
    await user.click(screen.getByRole('button', { name: 'Pay' }))
    expect(await within(result()).findByText('Insufficient funds')).toBeInTheDocument()
  })

  it('validates the amount before sending', async () => {
    const user = userEvent.setup()
    await openCheckout()
    const amount = screen.getByLabelText('Amount')
    await user.clear(amount)
    await user.type(amount, '0')
    await user.click(screen.getByRole('button', { name: 'Pay' }))
    expect(await screen.findByText('Enter an amount greater than 0')).toBeInTheDocument()
    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(amount).toHaveFocus()
  })

  it('is for merchants and admins', async () => {
    renderRoute('/product/checkout', { roles: ['analyst'] })
    expect(await screen.findByText(/You don't have access/)).toBeInTheDocument()
  })
})

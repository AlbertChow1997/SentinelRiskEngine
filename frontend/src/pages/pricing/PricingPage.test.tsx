import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { renderRoute } from '@/test/renderRoute'

describe('/pricing', () => {
  it('labels the prices as demo pricing and lists three plans', () => {
    renderRoute('/pricing')

    expect(screen.getByText('Demo pricing')).toBeInTheDocument()
    for (const name of ['Starter', 'Growth', 'Enterprise']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
    }
  })

  it('updates the estimate and the cheapest plan as volume changes', async () => {
    const user = userEvent.setup()
    renderRoute('/pricing')
    const calculator = screen.getByRole('region', { name: 'Fee calculator' })

    expect(within(calculator).getByText('€200.00')).toBeInTheDocument()
    expect(within(calculator).getByText('Lowest estimate').closest('div')).toHaveTextContent(
      'Starter',
    )

    const volume = within(calculator).getByLabelText('Monthly volume (EUR)')
    await user.clear(volume)
    await user.type(volume, '50000')
    const payments = within(calculator).getByLabelText('Payments per month')
    await user.clear(payments)
    await user.type(payments, '1000')

    expect(within(calculator).getByText('€849.00')).toBeInTheDocument()
    expect(within(calculator).getByText('Lowest estimate').closest('div')).toHaveTextContent(
      'Growth',
    )
  })

  it('has no axe violations', async () => {
    const { container } = renderRoute('/pricing')
    await expectNoAxeViolations(container)
  })
})

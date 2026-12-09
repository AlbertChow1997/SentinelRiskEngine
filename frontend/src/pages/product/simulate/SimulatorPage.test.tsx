import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { RiskAssessmentRequest } from '@/api/types'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()
afterEach(() => server.events.removeAllListeners())

function recordPosts(): RiskAssessmentRequest[] {
  const bodies: RiskAssessmentRequest[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'POST') {
      bodies.push((await request.clone().json()) as RiskAssessmentRequest)
    }
  })
  return bodies
}

async function openSimulator() {
  const view = renderRoute('/product/simulate')
  await screen.findByRole('heading', { name: 'Transaction simulator' })
  return view
}

const result = () => screen.getByRole('region', { name: 'Result' })
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

describe('SimulatorPage', () => {
  it('assesses the normal preset and shows the decision and its reasons', async () => {
    const user = userEvent.setup()
    const bodies = recordPosts()
    await openSimulator()
    const transactionId = input('Transaction ID').value

    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    const status = await within(result()).findByRole('status')
    await waitFor(() =>
      expect(status).toHaveTextContent(
        new RegExp(`^Transaction ${transactionId}: Approve, risk score \\d+\\.$`),
      ),
    )
    expect(within(result()).getByText('No rules fired.')).toBeInTheDocument()
    expect(
      within(result()).getByRole('link', { name: 'Open the full assessment' }),
    ).toHaveAttribute('href', expect.stringMatching(/^\/product\/assessments\/[0-9a-f-]{36}$/))
    expect(bodies).toEqual([
      {
        transactionId,
        customerId: 'cust-201',
        merchantId: 'merch-001',
        amount: 49.99,
        currency: 'EUR',
        countryCode: 'IE',
        transactionTime: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/),
      },
    ])
  })

  it('fills the form from a preset, with a new transaction ID', async () => {
    const user = userEvent.setup()
    await openSimulator()
    const before = input('Transaction ID').value

    await user.click(screen.getByRole('button', { name: 'High amount' }))

    expect(input('Customer ID')).toHaveValue('cust-202')
    expect(input('Amount')).toHaveValue('7500.00')
    expect(input('Transaction ID').value).toMatch(/^sim-/)
    expect(input('Transaction ID')).not.toHaveValue(before)
    expect(screen.getByText(/^High amount: €7,500.00/)).toBeInTheDocument()
  })

  it('declines a blocklisted customer with a hard decline', async () => {
    const user = userEvent.setup()
    await openSimulator()

    await user.click(screen.getByRole('button', { name: 'Blocklisted customer' }))
    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    expect(await within(result()).findByText('BLOCKLISTED_CUSTOMER')).toBeInTheDocument()
    expect(within(result()).getByText('Hard decline')).toBeInTheDocument()
    expect(within(result()).getByRole('status')).toHaveTextContent('Decline, risk score 100.')
  })

  it('checks the fields before sending anything', async () => {
    const user = userEvent.setup()
    const bodies = recordPosts()
    await openSimulator()

    await user.clear(input('Customer ID'))
    await user.clear(input('Currency'))
    await user.type(input('Currency'), 'EURO')
    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    expect(await screen.findByText('Enter a customer ID')).toBeInTheDocument()
    expect(screen.getByText('Enter a three-letter code')).toBeInTheDocument()
    expect(input('Customer ID')).toHaveFocus()
    expect(input('Customer ID')).toHaveAttribute('aria-invalid', 'true')
    expect(input('Customer ID')).toHaveAccessibleDescription('Enter a customer ID')
    expect(input('Currency')).toHaveAccessibleDescription(
      'Three letters, like EUR Enter a three-letter code',
    )
    expect(bodies).toEqual([])
  })

  it("shows the API's validation errors next to the fields", async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/risk-assessments', () =>
        HttpResponse.json(
          {
            title: 'Validation failed',
            status: 400,
            detail: 'One or more fields are invalid.',
            errors: { amount: 'must be greater than 0' },
          },
          { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    await openSimulator()

    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    expect(await screen.findByText('Amount must be greater than 0.')).toBeInTheDocument()
    expect(input('Amount')).toHaveAttribute('aria-invalid', 'true')
    expect(input('Amount')).toHaveFocus()
    expect(within(result()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('recognises a replay, and asks for a new ID when the details change', async () => {
    const user = userEvent.setup()
    await openSimulator()
    const send = () => user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    await send()
    await within(result()).findByText('No rules fired.')
    await send()
    expect(await within(result()).findByText(/idempotent replay/)).toBeInTheDocument()

    await user.clear(input('Amount'))
    await user.type(input('Amount'), '50.00')
    await send()
    const conflict =
      'This transaction ID was already used with different details. Generate a new ID.'
    expect(await screen.findByText(conflict)).toBeInTheDocument()
    expect(input('Transaction ID')).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'New ID' }))
    await waitFor(() => expect(screen.queryByText(conflict)).not.toBeInTheDocument())
    await send()
    await waitFor(() => expect(within(result()).queryByText(/idempotent replay/)).toBeNull())
  })

  it('sends a burst of six and flags the sixth payment', async () => {
    const user = userEvent.setup()
    const bodies = recordPosts()
    await openSimulator()

    await user.click(screen.getByRole('button', { name: 'Burst ×6' }))
    expect(screen.getByRole('checkbox', { name: /Send as a burst/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Send 6 payments' }))

    const table = await within(result()).findByRole('table', { name: /^Burst: 6 payments/ })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(6)
    expect(rows.slice(0, 5).map((row) => row.lastElementChild?.textContent)).toEqual(
      Array.from({ length: 5 }, () => '—'),
    )
    expect(rows[5]).toHaveTextContent('VELOCITY_1H')
    expect(within(result()).getByRole('status')).toHaveTextContent(
      /^6 payments assessed\. The last one: /,
    )
    expect(new Set(bodies.map((body) => body.customerId))).toEqual(new Set(['cust-206']))
    expect(new Set(bodies.map((body) => body.transactionId)).size).toBe(6)
  })

  it('reports a failure that is not about one field', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/risk-assessments', () =>
        HttpResponse.json(
          { title: 'Internal error', status: 500, detail: 'The risk engine is unavailable.' },
          { status: 500, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    await openSimulator()

    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))

    const alert = await within(result()).findByRole('alert')
    expect(alert).toHaveTextContent('The transaction could not be assessed.')
    expect(alert).toHaveTextContent('The risk engine is unavailable.')
  })

  it('has no axe violations with field errors or with a result', async () => {
    const user = userEvent.setup()
    const { container } = await openSimulator()

    await user.clear(input('Amount'))
    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))
    await screen.findByText('Enter an amount')
    await expectNoAxeViolations(container)

    await user.click(screen.getByRole('button', { name: 'High-risk country' }))
    await user.click(screen.getByRole('button', { name: 'Assess transaction' }))
    await within(result()).findByText('HIGH_RISK_COUNTRY')
    await expectNoAxeViolations(container)
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()
afterEach(() => server.events.removeAllListeners())

/** Records the query string of every list request the page makes. */
function recordListRequests(): URLSearchParams[] {
  const seen: URLSearchParams[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/v1/risk-assessments') seen.push(url.searchParams)
  })
  return seen
}

function bodyRows() {
  const [, body] = screen.getAllByRole('rowgroup')
  if (!body) throw new Error('table body not rendered')
  return within(body).getAllByRole('row')
}

async function waitForRows() {
  await screen.findByText(/^Showing 1–/)
}

describe('AssessmentsPage', () => {
  it('loads the first page, newest first', async () => {
    const requests = recordListRequests()
    renderRoute('/product/assessments')

    expect(screen.getByRole('heading', { level: 1, name: 'Risk assessments' })).toBeInTheDocument()
    await waitForRows()
    expect(screen.getByText('Showing 1–20 of 50 assessments')).toBeInTheDocument()
    expect(bodyRows()).toHaveLength(20)
    expect(requests.at(-1)?.toString()).toBe('page=0&size=20&sort=assessedAt%2Cdesc')
    expect(screen.getByRole('columnheader', { name: /Assessed/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
  })

  it('links each transaction to its assessment detail', async () => {
    renderRoute('/product/assessments')
    await waitForRows()

    const [firstRow] = bodyRows()
    if (!firstRow) throw new Error('no rows')
    const [link] = within(firstRow).getAllByRole('link')
    expect(link?.getAttribute('href')).toMatch(/^\/product\/assessments\/[0-9a-f-]{36}$/)
  })

  it('sends the filters to the server and resets to the first page', async () => {
    const user = userEvent.setup()
    const requests = recordListRequests()
    renderRoute('/product/assessments?page=2')
    await screen.findByText(/^Showing 21–/)

    const filters = screen.getByRole('search', { name: 'Filter assessments' })
    await user.selectOptions(within(filters).getByLabelText('Decision'), 'REVIEW')
    await user.type(within(filters).getByLabelText('Minimum risk score'), '50')
    await user.click(within(filters).getByRole('button', { name: 'Apply' }))

    await waitFor(() => {
      const last = requests.at(-1)
      expect(last?.get('decision')).toBe('REVIEW')
      expect(last?.get('minScore')).toBe('50')
      expect(last?.get('page')).toBe('0')
    })
    for (const row of bodyRows()) {
      expect(within(row).getByText('Review')).toBeInTheDocument()
    }
  })

  it('sorts on the server when a sortable header is used from the keyboard', async () => {
    const user = userEvent.setup()
    const requests = recordListRequests()
    renderRoute('/product/assessments')
    await waitForRows()

    screen.getByRole('button', { name: /Risk score/ }).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(requests.at(-1)?.get('sort')).toBe('riskScore,desc'))
    expect(screen.getByRole('columnheader', { name: /Risk score/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    )

    await user.click(screen.getByRole('button', { name: /Risk score/ }))
    await waitFor(() => expect(requests.at(-1)?.get('sort')).toBe('riskScore,asc'))
  })

  it('pages forwards and backwards', async () => {
    const user = userEvent.setup()
    renderRoute('/product/assessments')
    await waitForRows()

    const pagination = screen.getByRole('navigation', { name: 'Pagination' })
    expect(within(pagination).getByRole('button', { name: 'Previous' })).toBeDisabled()
    await user.click(within(pagination).getByRole('button', { name: 'Next' }))
    await screen.findByText('Page 2 of 3')
    await screen.findByText('Showing 21–40 of 50 assessments')

    await user.click(within(pagination).getByRole('button', { name: 'Next' }))
    await screen.findByText('Showing 41–50 of 50 assessments')
    expect(within(pagination).getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('restores filters from the URL', async () => {
    const requests = recordListRequests()
    renderRoute('/product/assessments?status=PENDING_REVIEW&customerId=nobody')

    expect(await screen.findByText('No assessments match these filters.')).toBeInTheDocument()
    expect(requests.at(-1)?.get('status')).toBe('PENDING_REVIEW')
    expect(screen.getByLabelText('Status')).toHaveValue('PENDING_REVIEW')
    expect(screen.getByLabelText('Customer ID')).toHaveValue('nobody')
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
  })

  it('shows the server error and lets the user retry', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        '*/api/v1/risk-assessments',
        () =>
          HttpResponse.json(
            { type: 'about:blank', title: 'Unavailable', status: 503, detail: 'Engine is asleep.' },
            { status: 503 },
          ),
        { once: true },
      ),
      http.get(
        '*/api/v1/risk-assessments',
        () =>
          HttpResponse.json(
            { type: 'about:blank', title: 'Unavailable', status: 503, detail: 'Engine is asleep.' },
            { status: 503 },
          ),
        { once: true },
      ),
    )
    renderRoute('/product/assessments')

    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert).toHaveTextContent('Engine is asleep.')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    await waitForRows()
  })

  it('has no axe violations once loaded', async () => {
    const { container } = renderRoute('/product/assessments')
    await waitForRows()
    await expectNoAxeViolations(container)
  })
})

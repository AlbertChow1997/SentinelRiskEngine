import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAssessmentFixtures, FIXTURES_NOW } from '@/mocks/fixtures/assessments'
import { createInvocationFixtures } from '@/mocks/fixtures/invocations'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()

// Just after the newest fixture, so both the 24 h and 7 d windows hold invocations.
const NOW = Date.parse(FIXTURES_NOW) + 60_000
const invocations = createInvocationFixtures(createAssessmentFixtures())
const inLastDay = invocations.filter((x) => Date.parse(x.createdAt) >= NOW - 24 * 3_600_000)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

function record(pathname: string): URLSearchParams[] {
  const seen: URLSearchParams[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === pathname) seen.push(url.searchParams)
  })
  return seen
}

describe('LlmConsolePage', () => {
  it('shows the overview for the last 24 hours', async () => {
    const { container } = renderRoute('/internal/llm')
    await screen.findByRole('heading', { level: 1, name: 'LLM Console' })

    const calls = await screen.findByText('Calls', { selector: 'dt' })
    expect(calls.closest('div')).toHaveTextContent(String(inLastDay.length))
    expect(screen.getByText('Invalid output rate')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'By prompt version' })).toBeInTheDocument()
    await expectNoAxeViolations(container)
  })

  it('lists invocations newest first, linking to their detail', async () => {
    renderRoute('/internal/llm')
    const links = await screen.findAllByRole('link', { name: /open invocation/ })
    expect(links).toHaveLength(Math.min(20, inLastDay.length))
    const newest = [...inLastDay].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    )[0]
    expect(links[0]).toHaveAttribute('href', `/internal/llm/invocations/${newest?.invocationId}`)
  })

  it('sends the filters to the API and keeps them in the URL', async () => {
    const seen = record('/api/v1/llm/invocations')
    const user = userEvent.setup()
    renderRoute('/internal/llm')
    await screen.findAllByRole('link', { name: /open invocation/ })

    await user.selectOptions(screen.getByLabelText('Status'), 'ERROR')
    await user.type(screen.getByLabelText('Prompt version'), 'v1')
    await user.click(screen.getByRole('button', { name: 'Filter' }))

    await waitFor(() => {
      const last = seen.at(-1)
      expect(last?.get('status')).toBe('ERROR')
      expect(last?.get('promptVersion')).toBe('v1')
      expect(last?.get('page')).toBe('0')
    })
    const table = await screen.findByRole('table', { name: 'Invocations' })
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect(row).toHaveTextContent('Error')
    }
  })

  it('widens both the stats and the table to 7 days', async () => {
    const stats = record('/api/v1/llm/stats')
    const user = userEvent.setup()
    renderRoute('/internal/llm')
    await screen.findByText('Calls', { selector: 'dt' })

    await user.click(screen.getByRole('radio', { name: 'Last 7 days' }))
    await waitFor(() => {
      const last = stats.at(-1)
      const from = Date.parse(last?.get('from') ?? '')
      expect(NOW - from).toBe(7 * 24 * 3_600_000)
    })
    const calls = screen.getByText('Calls', { selector: 'dt' }).closest('div')
    await waitFor(() => expect(calls).toHaveTextContent(String(invocations.length)))
  })
})

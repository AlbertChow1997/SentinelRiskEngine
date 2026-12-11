import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RiskAssessment } from '@/api/types'
import { createAssessmentFixtures, FIXTURES_NOW } from '@/mocks/fixtures/assessments'
import { formatPercent } from '@/lib/format'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()

// One minute after the newest fixture, so both windows hold data and differ.
const NOW = Date.parse(FIXTURES_NOW) + 60_000
const HOUR = 3_600_000

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
  server.events.removeAllListeners()
})

function fixturesWithin(hours: number): RiskAssessment[] {
  return createAssessmentFixtures().filter(
    (a) => Date.parse(a.assessedAt) >= NOW - hours * HOUR && Date.parse(a.assessedAt) < NOW,
  )
}

function record(pathname: string): URLSearchParams[] {
  const seen: URLSearchParams[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === pathname) seen.push(url.searchParams)
  })
  return seen
}

function kpi(label: string): string | null | undefined {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
}

async function openDashboard(path = '/dashboard') {
  const view = renderRoute(path)
  await screen.findByText('Assessments', { selector: 'dt' })
  return view
}

describe('DashboardPage', () => {
  it('summarises the last 24 hours by default', async () => {
    const requests = record('/api/v1/stats/summary')
    await openDashboard()
    const inWindow = fixturesWithin(24)
    const declined = inWindow.filter((a) => a.decision === 'DECLINE').length

    const [query] = requests
    expect(query?.get('to')).toBe(new Date(NOW).toISOString())
    expect(query?.get('from')).toBe(new Date(NOW - 24 * HOUR).toISOString())
    expect(screen.getByRole('radio', { name: 'Last 24 hours' })).toBeChecked()

    expect(kpi('Assessments')).toBe(String(inWindow.length))
    expect(kpi('Decline rate')).toBe(formatPercent(declined / inWindow.length))
    expect(kpi('Pending review')).toBe(
      String(inWindow.filter((a) => a.status === 'PENDING_REVIEW').length),
    )
    expect(kpi('Rules only')).toBe(String(inWindow.filter((a) => a.degraded).length))
  })

  it('switches to the last 7 days', async () => {
    const user = userEvent.setup()
    const requests = record('/api/v1/stats/summary')
    await openDashboard()

    await user.click(screen.getByRole('radio', { name: 'Last 7 days' }))

    await waitFor(() => expect(kpi('Assessments')).toBe(String(fixturesWithin(7 * 24).length)))
    const last = requests.at(-1)
    expect(Date.parse(last?.get('to') ?? '') - Date.parse(last?.get('from') ?? '')).toBe(
      7 * 24 * HOUR,
    )
  })

  it('reads the range from the URL', async () => {
    await openDashboard('/dashboard?range=7d')

    expect(screen.getByRole('radio', { name: 'Last 7 days' })).toBeChecked()
    await waitFor(() => expect(kpi('Assessments')).toBe(String(fixturesWithin(7 * 24).length)))
  })

  it('charts every decision and the score bands with text labels', async () => {
    await openDashboard()
    const inWindow = fixturesWithin(24)

    const decisions = screen.getByRole('region', { name: 'Decisions' })
    for (const [decision, label] of [
      ['APPROVE', 'Approve'],
      ['REVIEW', 'Review'],
      ['DECLINE', 'Decline'],
    ] as const) {
      const count = inWindow.filter((a) => a.decision === decision).length
      expect(
        within(decisions).getByRole('img', { name: new RegExp(`^${label}: ${count} \\(`) }),
      ).toBeInTheDocument()
    }

    const scores = screen.getByRole('region', { name: 'Risk score distribution' })
    for (const [band, range] of [
      ['Low', '0–39'],
      ['Medium', '40–69'],
      ['High', '70–100'],
    ] as const) {
      const label = within(scores).getByText(band, { selector: 'li span' })
      expect(label.closest('li')).toHaveTextContent(range)
    }
    const high = inWindow.filter((a) => a.riskScore >= 90).length
    expect(within(scores).getByRole('img', { name: `Score 90–100: ${high}` })).toBeInTheDocument()
    // The table view holds every bucket.
    expect(within(scores).getAllByRole('row')).toHaveLength(11)
  })

  it('places the average score on a meter, hidden from assistive technology', async () => {
    const { container } = await openDashboard()

    const fill = container.querySelector<HTMLElement>('[data-meter] > div')
    expect(Number.parseFloat(fill?.style.width ?? '')).toBeCloseTo(
      Number(kpi('Average risk score')),
      0,
    )
    expect(fill?.closest('dd')).toHaveAttribute('aria-hidden', 'true')
  })

  it('moves between bars with the arrow keys from a single Tab stop', async () => {
    const user = userEvent.setup()
    await openDashboard()
    const decisions = screen.getByRole('region', { name: 'Decisions' })
    const [approve, review] = within(decisions).getAllByRole('img')

    expect(approve).toHaveAttribute('tabindex', '0')
    expect(review).toHaveAttribute('tabindex', '-1')
    approve?.focus()
    await user.keyboard('{ArrowDown}')
    expect(review).toHaveFocus()
    await user.keyboard('{End}')
    expect(within(decisions).getAllByRole('img')[2]).toHaveFocus()
  })

  it('lists the latest high-risk cases of the same period', async () => {
    const requests = record('/api/v1/risk-assessments')
    await openDashboard()
    const highRisk = fixturesWithin(24).filter((a) => a.riskScore >= 70)

    const card = screen.getByRole('region', { name: 'Latest high-risk cases' })
    const links = await within(card).findAllByRole('link', { name: /^tx-/ })
    expect(links).toHaveLength(Math.min(5, highRisk.length))
    expect(links[0]).toHaveTextContent(highRisk[0]?.transactionId ?? '')

    const query = requests.at(-1)
    expect(query?.get('minScore')).toBe('70')
    expect(query?.get('size')).toBe('5')
    expect(query?.get('sort')).toBe('assessedAt,desc')
    expect(query?.get('to')).toBe(new Date(NOW).toISOString())
    expect(within(card).getByRole('link', { name: /All assessments scored 70/ })).toHaveAttribute(
      'href',
      '/product/assessments?minScore=70',
    )
  })

  it('says when the period is empty', async () => {
    server.use(
      http.get('*/api/v1/stats/summary', ({ request }) => {
        const query = new URL(request.url).searchParams
        return HttpResponse.json({
          from: query.get('from') ?? '',
          to: query.get('to') ?? '',
          totalAssessments: 0,
          decisions: { APPROVE: 0, REVIEW: 0, DECLINE: 0 },
          pendingReview: 0,
          averageRiskScore: 0,
          degradedCount: 0,
          scoreHistogram: Array.from({ length: 10 }, (_, i) => ({ bucketStart: i * 10, count: 0 })),
        })
      }),
    )
    await openDashboard()

    expect(screen.getByText('No assessments in this period.')).toBeInTheDocument()
    expect(kpi('Decline rate')).toBe('—')
    expect(kpi('Average risk score')).toBe('—')
  })

  it('shows the error and retries', async () => {
    const user = userEvent.setup()
    const unavailable = () =>
      HttpResponse.json(
        { type: 'about:blank', title: 'Unavailable', status: 503, detail: 'Engine is asleep.' },
        { status: 503 },
      )
    server.use(
      http.get('*/api/v1/stats/summary', unavailable, { once: true }),
      http.get('*/api/v1/stats/summary', unavailable, { once: true }),
    )
    renderRoute('/dashboard')

    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert).toHaveTextContent('Engine is asleep.')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    await screen.findByText('Assessments', { selector: 'dt' })
  })

  it('has no axe violations', async () => {
    const { container } = await openDashboard()
    await within(screen.getByRole('region', { name: 'Latest high-risk cases' })).findAllByRole(
      'link',
      { name: /^tx-/ },
    )
    await expectNoAxeViolations(container)
  })
})

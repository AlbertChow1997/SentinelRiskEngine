import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import type { ReviewRequest } from '@/api/types'
import { DEMO_REVIEWER } from '@/auth/useReviewer'
import { expectNoAxeViolations } from '@/test/axe'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'

const server = startMockServer()
afterEach(() => server.events.removeAllListeners())

function cases() {
  return within(screen.getByRole('list', { name: 'Cases waiting for review' })).getAllByRole(
    'article',
  )
}

async function openQueue() {
  const view = renderRoute('/product/review')
  await screen.findByText(/cases? waiting$/)
  return view
}

function firstTransactionId(): string {
  const [first] = cases()
  const link = first && within(first).getAllByRole('link')[0]
  if (!link?.textContent) throw new Error('no case')
  return link.textContent
}

describe('ReviewQueuePage', () => {
  it('asks for pending cases, oldest first', async () => {
    const requests: URLSearchParams[] = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      if (url.pathname === '/api/v1/risk-assessments') requests.push(url.searchParams)
    })
    await openQueue()

    expect(requests.at(-1)?.get('status')).toBe('PENDING_REVIEW')
    expect(requests.at(-1)?.get('sort')).toBe('assessedAt,asc')
    expect(cases().length).toBeGreaterThan(0)
  })

  it('approves a case with a note and removes it from the queue', async () => {
    const user = userEvent.setup()
    const bodies: ReviewRequest[] = []
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'POST') bodies.push((await request.clone().json()) as ReviewRequest)
    })
    await openQueue()
    const before = cases().length
    const tx = firstTransactionId()

    await user.click(screen.getByRole('button', { name: `Approve ${tx}` }))
    const dialog = screen.getByRole('dialog', { name: `Review transaction ${tx}` })
    expect(within(dialog).getByRole('radio', { name: 'Approve the payment' })).toBeChecked()
    await user.type(within(dialog).getByLabelText(/Note/), 'Known customer.')
    await user.click(within(dialog).getByRole('button', { name: 'Approve payment' }))

    expect(await screen.findByText(`Transaction ${tx} approved.`)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(cases()).toHaveLength(before - 1))
    expect(bodies).toEqual([
      { decision: 'APPROVE', reviewer: DEMO_REVIEWER, note: 'Known customer.' },
    ])
  })

  it('lets the analyst switch to decline inside the dialog', async () => {
    const user = userEvent.setup()
    await openQueue()
    const tx = firstTransactionId()

    await user.click(screen.getByRole('button', { name: `Approve ${tx}` }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Decline the payment' }))
    await user.click(within(dialog).getByRole('button', { name: 'Decline payment' }))

    expect(await screen.findByText(`Transaction ${tx} declined.`)).toBeInTheDocument()
  })

  it('cancelling sends nothing and keeps the case', async () => {
    const user = userEvent.setup()
    let posted = false
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') posted = true
    })
    await openQueue()
    const before = cases().length
    const tx = firstTransactionId()

    await user.click(screen.getByRole('button', { name: `Decline ${tx}` }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(cases()).toHaveLength(before)
    expect(posted).toBe(false)
    expect(screen.getByRole('button', { name: `Decline ${tx}` })).toHaveFocus()
  })

  it('explains a 409 when someone else reviewed the case first', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/risk-assessments/:id/review', () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Conflict',
            status: 409,
            detail: 'Assessment is not pending review.',
            code: 'INVALID_STATUS_TRANSITION',
          },
          { status: 409 },
        ),
      ),
    )
    await openQueue()
    const tx = firstTransactionId()

    await user.click(screen.getByRole('button', { name: `Approve ${tx}` }))
    await user.click(screen.getByRole('button', { name: 'Approve payment' }))

    const alert = await within(screen.getByRole('dialog')).findByRole('alert')
    expect(alert).toHaveTextContent('This case was already reviewed.')
  })

  it('shows field errors from a validation problem', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('*/api/v1/risk-assessments/:id/review', () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Validation failed',
            status: 400,
            detail: 'One or more fields are invalid.',
            errors: { note: 'must be at most 500 characters' },
          },
          { status: 400 },
        ),
      ),
    )
    await openQueue()

    await user.click(screen.getByRole('button', { name: `Approve ${firstTransactionId()}` }))
    await user.click(screen.getByRole('button', { name: 'Approve payment' }))

    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Note must be at most 500 characters.')).toBeVisible()
    expect(within(dialog).getByRole('alert')).toHaveTextContent('One or more fields are invalid.')
  })

  it('says when the queue is empty', async () => {
    server.use(
      http.get('*/api/v1/risk-assessments', () =>
        HttpResponse.json({
          content: [],
          page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
        }),
      ),
    )
    renderRoute('/product/review')

    expect(await screen.findByText('The queue is empty.')).toBeInTheDocument()
  })

  it('has no axe violations with the dialog open', async () => {
    const user = userEvent.setup()
    await openQueue()
    await expectNoAxeViolations(document.body)

    await user.click(screen.getByRole('button', { name: `Approve ${firstTransactionId()}` }))
    await expectNoAxeViolations(screen.getByRole('dialog'))
  })
})

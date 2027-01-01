import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { riskEngineApi } from '@/api/client'
import { setAccessTokenGetter } from '@/api/auth'
import { startMockServer } from '@/test/mockServer'
import { renderRoute } from '@/test/renderRoute'
import { readOidcConfig } from './config'
import { rolesFromClaims } from './roles'
import { safeReturnTo } from './session'

const server = startMockServer()

afterEach(() => {
  setAccessTokenGetter(() => undefined)
  sessionStorage.clear()
})

describe('route guards', () => {
  it('sends a signed-out visitor to log in, then back to the page they asked for', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/product/review?page=2', { roles: null })

    await screen.findByRole('heading', { name: 'Log in to Sentinel Pay' })
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe(
      `?returnTo=${encodeURIComponent('/product/review?page=2')}`,
    )

    await user.click(screen.getByRole('radio', { name: /Risk analyst/ }))
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    await screen.findByRole('heading', { level: 1, name: 'Review queue' })
    expect(router.state.location.search).toBe('?page=2')
  })

  it('shows a 403 page to a merchant on an analyst page', async () => {
    renderRoute('/product/review', { roles: ['merchant'] })
    expect(
      await screen.findByRole('heading', { name: "You don't have access to this page" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/risk analyst or admin accounts/)).toBeInTheDocument()
  })

  it('keeps the LLM Console for developers and admins', async () => {
    const { unmount } = renderRoute('/internal/llm', { roles: ['analyst'] })
    expect(await screen.findByText(/You don't have access/)).toBeInTheDocument()
    unmount()

    renderRoute('/internal/llm', { roles: ['admin'] })
    expect(await screen.findByRole('heading', { name: 'LLM Console' })).toBeInTheDocument()
  })

  it('signs up new demo users as merchants', async () => {
    const user = userEvent.setup()
    renderRoute('/signup', { roles: null })
    await screen.findByRole('heading', { name: 'Create your account' })
    expect(screen.getAllByRole('radio')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Create demo account' }))
    expect(
      await screen.findByRole('heading', { name: 'Welcome, demo-merchant' }),
    ).toBeInTheDocument()
  })
})

describe('account menu', () => {
  it('shows the role, links to settings and logs out', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/dashboard', { roles: ['analyst'] })

    await user.click(await screen.findByRole('button', { name: /Account menu for demo-analyst/ }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Risk analyst')).toBeInTheDocument()
    expect(within(menu).queryByText('LLM Console')).not.toBeInTheDocument()

    await user.click(within(menu).getByRole('menuitem', { name: 'Log out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(screen.getAllByRole('link', { name: 'Log in' }).length).toBeGreaterThan(0)
  })
})

describe('API credentials', () => {
  it('adds the access token as a bearer header', async () => {
    let seen: string | null = null
    server.events.on('request:start', ({ request }) => {
      seen = request.headers.get('Authorization')
    })
    setAccessTokenGetter(() => 'token-123')
    await riskEngineApi.GET('/api/v1/stats/summary', {
      params: { query: { from: '2026-11-26T00:00:00Z', to: '2026-11-27T00:00:00Z' } },
    })
    expect(seen).toBe('Bearer token-123')
    server.events.removeAllListeners()
  })

  it('signs the user out when the API answers 401', async () => {
    server.use(
      http.get('*/api/v1/stats/summary', () =>
        HttpResponse.json(
          { type: 'about:blank', title: 'Unauthorized', status: 401 },
          { status: 401 },
        ),
      ),
    )
    const { router } = renderRoute('/dashboard', { roles: ['analyst'] })
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.search).toBe(`?returnTo=${encodeURIComponent('/dashboard')}`)
  })
})

describe('helpers', () => {
  it('only returns to same-site paths', () => {
    expect(safeReturnTo('/product/review?page=2')).toBe('/product/review?page=2')
    expect(safeReturnTo('https://evil.example')).toBe('/product')
    expect(safeReturnTo('//evil.example')).toBe('/product')
    expect(safeReturnTo(null)).toBe('/product')
  })

  it('reads roles from cognito:groups and ignores unknown groups', () => {
    expect(rolesFromClaims({ 'cognito:groups': ['analyst', 'beta-testers', 'admin'] })).toEqual([
      'analyst',
      'admin',
    ])
    expect(rolesFromClaims({})).toEqual([])
  })

  it('uses Cognito only when all three settings are present', () => {
    expect(readOidcConfig({})).toBeNull()
    expect(
      readOidcConfig({
        VITE_COGNITO_AUTHORITY: 'https://cognito-idp.eu-north-1.amazonaws.com/pool',
        VITE_COGNITO_CLIENT_ID: 'client',
        VITE_COGNITO_DOMAIN: 'https://auth.example.com/',
      }),
    ).toEqual({
      authority: 'https://cognito-idp.eu-north-1.amazonaws.com/pool',
      clientId: 'client',
      domain: 'https://auth.example.com',
    })
  })
})

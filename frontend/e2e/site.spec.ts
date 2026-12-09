import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './a11y.ts'

const BASE = 'http://localhost:4173'
// Every page shows the sleeping banner except /sample, which never calls the backend.
const routes = ['/', '/about', '/pricing', '/does-not-exist']

// The preview build has no backend behind /api, so whether the "Demo environment is sleeping"
// banner shows depends on what happens to run locally. Each test answers the health probe itself.
async function answerHealth(page: Page, backend: 'up' | 'sleeping'): Promise<void> {
  await page.route('**/api/health', (route) =>
    backend === 'up' ? route.fulfill({ json: { status: 'UP' } }) : route.abort('connectionrefused'),
  )
}

const sleepingBanner = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Demo environment is sleeping.' })

/** Opens a page while the backend sleeps, the usual state outside the demo hours. */
async function openWhileSleeping(page: Page, route: string): Promise<void> {
  await answerHealth(page, 'sleeping')
  await page.goto(BASE + route)
  // Wait for the banner, so the page no longer shifts under the checks that follow.
  await expect(sleepingBanner(page)).toBeVisible()
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Element is not visible')
  return box
}

for (const route of routes) {
  test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
    await openWhileSleeping(page, route)
    await expect(page.getByRole('contentinfo')).toContainText(
      'Portfolio project — not a real payment service.',
    )
    await expectNoAxeViolations(page)
  })
}

test('/sample has no WCAG A/AA violations and never calls the backend', async ({ page }) => {
  const apiCalls: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) apiCalls.push(request.url())
  })
  await answerHealth(page, 'sleeping')
  await page.goto(BASE + '/sample')
  await expect(page.getByRole('contentinfo')).toContainText(
    'Portfolio project — not a real payment service.',
  )
  await expectNoAxeViolations(page)
  expect(apiCalls).toEqual([])
  await expect(sleepingBanner(page)).toHaveCount(0)
})

test('homepage calls to action lead to sign-up and the sample', async ({ page }) => {
  await openWhileSleeping(page, '/')
  await page.getByRole('link', { name: 'See a sample' }).click()
  await expect(page).toHaveURL(/\/sample$/)
  // The sample works while the backend sleeps, so the banner steps aside there.
  await expect(sleepingBanner(page)).toHaveCount(0)
})

test('mobile menu is keyboard operable and has no violations when open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openWhileSleeping(page, '/')
  const toggle = page.getByRole('button', { name: 'Menu' })
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('navigation', { name: 'Mobile' })).toBeVisible()
  await expectNoAxeViolations(page)
})

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`sleeping banner sits above the homepage header at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await openWhileSleeping(page, '/')

    // The homepage header floats over the hero, so it must start below the banner, not cover it.
    const banner = await boxOf(sleepingBanner(page))
    const header = await boxOf(page.getByRole('banner'))
    expect(header.y).toBeGreaterThanOrEqual(banner.y + banner.height)
    // Short enough not to push the hero far down on a phone.
    expect(banner.height).toBeLessThanOrEqual(viewport.width < 640 ? 96 : 48)
  })
}

test('no sleeping banner while the backend is up', async ({ page }) => {
  await answerHealth(page, 'up')
  const probed = page.waitForResponse('**/api/health')
  await page.goto(BASE + '/')
  expect((await probed).ok()).toBe(true)

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('status')).toBeEmpty()
})

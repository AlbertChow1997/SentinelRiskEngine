import { expect, test } from '@playwright/test'
import { expectNoAxeViolations } from './a11y.ts'

const BASE = 'http://localhost:4173'

test('a sample scenario plays through to a decision with the keyboard only', async ({ page }) => {
  const apiCalls: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) apiCalls.push(request.url())
  })

  await page.goto(BASE + '/sample')
  await page.getByRole('radio', { name: /Normal payment/ }).focus()
  // Arrow keys move between radio buttons; the third scenario is the blocklisted customer.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: /Blocklisted customer/ })).toBeChecked()

  const next = page.getByRole('button', { name: 'Next step' })
  await next.focus()
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Enter')

  await expect(page.getByRole('status')).toHaveText('Blocklisted customer: Declined automatically.')
  await expect(page.getByText('BLOCKLISTED_CUSTOMER')).toBeVisible()
  // Let the fade-in finish: axe measures contrast on partly transparent text otherwise.
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  )
  await expectNoAxeViolations(page)
  expect(apiCalls).toEqual([])
})

test('autoplay reaches the analyst review step', async ({ page }) => {
  await page.goto(BASE + '/sample')
  await page.getByText('Review, then approve').click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(
    'Review, then approve: Approved after analyst review.',
    { timeout: 15_000 },
  )
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
})

test('reduced motion still shows every step', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(BASE + '/sample')
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: 'Next step' }).click()
  await expect(page.getByText('round(0.5 × 0 + 0.5 × 8) = 4')).toBeVisible()
  await context.close()
})

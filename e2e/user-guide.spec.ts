import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { TIME_ZONE, person, registerByApi, signIn } from './helpers'

// Practice mode must leave the database alone, so every test here counts the
// requests that could change it. Only the session's own upkeep may go.

const ana = person('Ana Reyes', 'guide-a')
const ben = person('Ben Cruz', 'guide-b')

test.use({ timezoneId: TIME_ZONE })

function watchWrites(page: Page) {
  const writes: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (request.method() === 'GET' || !url.includes('/api/')) return
    if (/\/auth\/(refresh|logout)/.test(url)) return
    writes.push(`${request.method()} ${new URL(url).pathname}`)
  })
  return writes
}

const guide = (page: Page) => page.locator('.driver-popover')
const guideTitle = (page: Page) => page.locator('.driver-popover-title')
const next = (page: Page) => page.locator('.driver-popover-next-btn').click()
// The banner's own line: the refusal toast also starts with Practice mode.
const banner = (page: Page) => page.getByText('Nothing you do here is saved.')

async function startPractice(page: Page, title: string) {
  await page.getByRole('link', { name: 'User guide' }).click()
  await page.getByRole('button', { name: `Start practice: ${title}` }).click()
  await expect(banner(page)).toBeVisible()
  await expect(guide(page)).toBeVisible()
}

test.beforeAll(async ({ request }) => {
  await registerByApi(request, ana)
  await registerByApi(request, ben)
})

test('practices a weekly entry on several days without saving one', async ({
  page,
}) => {
  await signIn(page, ana)
  const writes = watchWrites(page)
  await startPractice(page, 'Add a class or a shift')
  await expect(page).toHaveURL(/\/schedule$/)
  await next(page)

  await expect(guideTitle(page)).toHaveText('Open the form')
  await page.getByRole('button', { name: 'Add entry' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add to my schedule' })

  await expect(guideTitle(page)).toHaveText('Title')
  await dialog.getByLabel('Title').fill('Math class')
  await next(page)
  await next(page)

  // The highlighted day toggles take clicks during the practice.
  await expect(guideTitle(page)).toHaveText('Days')
  await dialog.getByRole('button', { name: 'Wednesday' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Wednesday' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await next(page)
  await next(page)
  await next(page)

  await expect(guideTitle(page)).toHaveText('Saving')
  // The practice shows the button and keeps it from being pressed.
  await dialog.getByRole('button', { name: 'Add entry' }).click({ force: true })
  await expect(dialog).toBeVisible()
  await next(page)

  await expect(guide(page)).toBeHidden()
  await expect(dialog).toBeHidden()
  await expect(banner(page)).toBeHidden()
  await expect(page.getByRole('button', { name: /Math class/ })).toHaveCount(0)
  expect(writes).toEqual([])

  // Walked to the end, so the guide ticks it.
  await page.getByRole('link', { name: 'User guide' }).click()
  await expect(
    page.getByRole('button', {
      name: 'Start practice: Add a class or a shift (finished)',
    }),
  ).toBeVisible()
})

test('a save tried during a practice is refused, and real work goes on after it', async ({
  page,
}) => {
  await signIn(page, ben)
  const writes = watchWrites(page)
  // Without a group, the practices on a group's page are not offered.
  await page.getByRole('link', { name: 'User guide' }).click()
  await expect(
    page.getByText(
      'Practices on a group’s page show here once you are in a group.',
    ),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start practice: Book an event' }),
  ).toHaveCount(0)

  await startPractice(page, 'Start a group')
  await next(page)
  await page.getByRole('button', { name: 'New group' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(guideTitle(page)).toHaveText('Group name')
  // Enter submits the form; the request layer stops it.
  await dialog.getByLabel('Group name').fill('Practice group')
  await dialog.getByLabel('Group name').press('Enter')
  await expect(
    page.getByText('Practice mode: nothing was saved.'),
  ).toBeVisible()
  expect(writes).toEqual([])

  // Escape ends the practice and closes the half-filled form.
  await page.keyboard.press('Escape')
  await expect(guide(page)).toBeHidden()
  await expect(dialog).toBeHidden()
  await expect(banner(page)).toBeHidden()

  // Out of practice mode, the same form saves for real.
  await page.getByRole('link', { name: 'My groups' }).click()
  await page.getByRole('button', { name: 'New group' }).first().click()
  await page.getByLabel('Group name').fill('Real group')
  await page.getByRole('button', { name: 'Create group' }).click()
  await expect(page).toHaveURL(/\/groups\/\d+$/)
  expect(writes).toEqual(['POST /api/v1/groups'])

  // Now a group's practices are offered, on that group.
  await page.getByRole('link', { name: 'User guide' }).click()
  await expect(
    page.getByRole('button', { name: 'Start practice: Book an event' }),
  ).toBeVisible()
  await expect(page.getByText('Runs on Real group.').first()).toBeVisible()
})

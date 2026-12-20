import { expect, test } from '@playwright/test'
import {
  PASSWORD,
  TIME_ZONE,
  clickSlot,
  nextMonday,
  nextWeekAt,
  person,
} from './helpers'

const ana = person('Ana Reyes', 'schedule-a')
const ben = person('Ben Cruz', 'schedule-b')
const cara = person('Cara Lim', 'schedule-c')

// Registration takes the browser's zone, so every account here is in Manila.
test.use({ timezoneId: TIME_ZONE })
// One group is carried through the steps, so they run in order.
test.describe.configure({ mode: 'serial' })

let groupPath = ''

async function register(
  page: import('@playwright/test').Page,
  who: typeof ana,
) {
  await page.goto('/register')
  await page.getByLabel('Name').fill(who.name)
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/groups$/)
}

test('a member adds a weekly Monday 9:00 entry named Dentist', async ({
  page,
}) => {
  await register(page, ana)
  await page.getByRole('link', { name: 'My schedule' }).click()
  await expect(page.getByRole('heading', { name: 'My schedule' })).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()

  await clickSlot(page, 'Mon', 9)
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('heading', { name: 'Add to my schedule' }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('checkbox', { name: 'Repeats every week' }),
  ).toBeChecked()
  await expect(dialog.getByText('9:00 AM')).toBeVisible()
  await expect(dialog.getByText('10:00 AM')).toBeVisible()
  await dialog.getByLabel('Title').fill('Dentist')
  await dialog.getByRole('button', { name: 'Add entry' }).click()
  await expect(page.getByText('Added to your schedule.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Dentist/ })).toBeVisible()

  // A group with a member who has a schedule (Ana) and one with none (Cara).
  await page.getByRole('link', { name: 'My groups' }).click()
  await page.getByRole('button', { name: 'New group' }).click()
  await page.getByLabel('Group name').fill('Study group')
  await page.getByRole('button', { name: 'Create group' }).click()
  await expect(page).toHaveURL(/\/groups\/\d+$/)
  groupPath = new URL(page.url()).pathname
  await page.getByRole('button', { name: 'Invite', exact: true }).click()
  await page.getByRole('button', { name: 'Create invite link' }).click()
  const invitePath = new URL(
    await page.getByLabel('New invite link').inputValue(),
  ).pathname

  for (const who of [ben, cara]) {
    const context = await page.context().browser()!.newContext({
      timezoneId: TIME_ZONE,
    })
    const other = await context.newPage()
    await register(other, who)
    await other.goto(invitePath)
    await other.getByRole('button', { name: 'Join group' }).click()
    await expect(other).toHaveURL(new RegExp(`${groupPath}$`))
    await context.close()
  }
})

test('another member sees Monday 9:00 as not free, without the title', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(ben.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/groups$/)
  await page.goto(groupPath)

  const answer = page.waitForResponse((response) =>
    response.url().includes(`/availability?week=${nextMonday()}`),
  )
  await page.getByRole('button', { name: 'Next week' }).click()
  const response = await answer
  const body = await response.text()
  expect(body).not.toContain('Dentist')
  const { members } = JSON.parse(body) as {
    members: Array<{
      name: string
      status: string
      blocks: Array<{ start: string; end: string }>
    }>
  }
  const anaWeek = members.find((member) => member.name === ana.name)
  expect(anaWeek).toMatchObject({
    status: 'ok',
    blocks: [{ start: nextWeekAt(0, 540), end: nextWeekAt(0, 600) }],
  })
  expect(members.find((member) => member.name === cara.name)).toMatchObject({
    status: 'no_schedule',
  })

  // Asking for Monday 9:00 lists Ana as not free, and Cara as having no
  // schedule yet.
  await clickSlot(page, 'Mon', 9)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Can go (0)')).toBeVisible()
  const cannotGo = dialog.getByRole('region', { name: /Cannot go/ })
  await expect(cannotGo.getByText(ana.name, { exact: true })).toBeVisible()
  await expect(
    cannotGo.getByText(`${cara.name} - no schedule yet`),
  ).toBeVisible()
  await expect(page.getByText('Dentist')).toHaveCount(0)
})

test('one weekly entry can fall on several days', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(cara.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/groups$/)
  await page.getByRole('link', { name: 'My schedule' }).click()
  await page.getByRole('button', { name: 'Next week' }).click()

  await page.getByRole('button', { name: 'Add entry' }).click()
  const dialog = page.getByRole('dialog')
  const day = (name: string) => dialog.getByRole('button', { name })
  // The week on show starts on Monday, so Monday comes picked.
  await expect(day('Monday')).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByLabel('Title').fill('Gym')

  await day('Monday').click()
  await dialog.getByRole('button', { name: 'Add entry' }).click()
  await expect(dialog.getByText('Choose at least one day')).toBeVisible()

  for (const name of ['Monday', 'Wednesday', 'Friday']) await day(name).click()
  await dialog.getByRole('button', { name: 'Add entry' }).click()
  await expect(
    page.getByText('Added to your schedule on 3 days.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /Gym/ })).toHaveCount(3)
})

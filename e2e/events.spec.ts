import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  TIME_ZONE,
  clickSlot,
  groupWith,
  nextWeekAt,
  person,
  registerByApi,
  signIn,
} from './helpers'

const ana = person('Ana Reyes', 'events-a')
const ben = person('Ben Cruz', 'events-b')
const cara = person('Cara Lim', 'events-c')
const dan = person('Dan Tan', 'events-d')

test.use({ timezoneId: TIME_ZONE })
// The accounts and groups are carried through the steps, so they run in order.
test.describe.configure({ mode: 'serial' })

const auth: Record<string, Record<string, string>> = {}
let studyGroup = 0
let labGroup = 0

async function openNextWeek(page: Page, groupId: number) {
  await page.goto(`/groups/${groupId}`)
  await page.getByRole('button', { name: 'Next week' }).click()
}

test.beforeAll(async ({ request }) => {
  for (const [key, who] of Object.entries({ ana, ben, cara, dan }))
    auth[key] = await registerByApi(request, who)
  // Ana has a schedule: busy on Monday mornings only. Cara has none.
  const entry = await request.post('/api/v1/schedule', {
    headers: auth.ana,
    data: {
      title: 'Dentist',
      kind: 'weekly',
      weekdays: [0],
      startMinute: 540,
      endMinute: 600,
    },
  })
  expect(entry.status()).toBe(201)
  studyGroup = await groupWith(
    request,
    'Study group',
    auth.ben,
    auth.ana,
    auth.cara,
  )
  labGroup = await groupWith(request, 'Lab partners', auth.dan, auth.ana)
})

test('an organizer books Thursday 10:00 with the member who is free', async ({
  page,
}) => {
  await signIn(page, ben)
  await openNextWeek(page, studyGroup)
  await clickSlot(page, 'Thu', 10)

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'New event' })).toBeVisible()
  await expect(dialog.getByText('Can go (1)')).toBeVisible()
  await expect(dialog.getByRole('checkbox', { name: ana.name })).toBeChecked()
  await expect(
    dialog
      .getByRole('region', { name: /Cannot go/ })
      .getByText(`${cara.name} - no schedule yet`),
  ).toBeVisible()

  await dialog.getByLabel('Title').fill('Review')
  await dialog.getByLabel('Location').fill('Rm 204')
  await dialog.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByText('Review is booked.')).toBeVisible()

  const card = page.getByRole('button', { name: /Review/ })
  await expect(card).toContainText('Rm 204')
  await card.click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('Thursday')).toBeVisible()
  await expect(detail.getByText('10:00 AM - 11:00 AM')).toBeVisible()
  await expect(detail.getByText('Rm 204')).toBeVisible()
  await expect(detail.getByText('Going (2)')).toBeVisible()
  await expect(detail.getByText(ana.name)).toBeVisible()
  await expect(detail.getByText(ben.name)).toHaveCount(2)
})

test('the guest sees the event with its place and both names', async ({
  page,
}) => {
  await signIn(page, ana)
  await openNextWeek(page, studyGroup)
  await page.getByRole('button', { name: /Review/ }).click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('Rm 204')).toBeVisible()
  await expect(detail.getByText('Going (2)')).toBeVisible()
  await expect(detail.getByText(ana.name)).toBeVisible()
  await expect(detail.getByText(ben.name)).toHaveCount(2)
  await page.keyboard.press('Escape')

  // Her own schedule shows it too, with the group it belongs to.
  await page.getByRole('link', { name: 'My schedule' }).click()
  await expect(
    page.getByRole('heading', { name: 'My schedule', level: 1 }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()
  const own = page.getByRole('button', { name: /Review/ })
  await expect(own).toContainText('Study group')
  await own.click()
  await expect(page.getByRole('dialog').getByText('Rm 204')).toBeVisible()
})

test('the guest cannot be booked at that time in another group', async ({
  page,
  request,
}) => {
  await signIn(page, dan)
  await openNextWeek(page, labGroup)
  await clickSlot(page, 'Thu', 10)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Can go (0)')).toBeVisible()
  await expect(
    dialog
      .getByRole('region', { name: /Cannot go/ })
      .getByText(ana.name, { exact: true }),
  ).toBeVisible()

  // Asking for her anyway is refused, and nothing is saved.
  const response = await request.post(`/api/v1/groups/${labGroup}/events`, {
    headers: auth.dan,
    data: {
      title: 'Lab',
      location: 'Lab 3',
      start: nextWeekAt(3, 600),
      end: nextWeekAt(3, 660),
      guestIds: [await userId(request, auth.ana)],
    },
  })
  expect(response.status()).toBe(409)
  expect(await response.json()).toMatchObject({
    code: 'attendees_changed',
    canGo: [],
  })
})

async function userId(
  request: import('@playwright/test').APIRequestContext,
  headers: Record<string, string>,
) {
  const me = (await (
    await request.get('/api/v1/user/me', { headers })
  ).json()) as { id: number }
  return me.id
}

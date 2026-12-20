import { mkdir, rm, writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'
import {
  FAKE_CALENDAR_DIR,
  fakeCalendarFile,
} from '../src/server/calendar/fake'
import type { FakeCalendar } from '../src/server/calendar/fake'
import { addDays } from '../src/lib/timezone'
import {
  TIME_ZONE,
  clickSlot,
  groupWith,
  nextMonday,
  nextWeekAt,
  person,
  registerByApi,
  signIn,
} from './helpers'

// Runs against CALENDAR_PROVIDER=fake: each fake calendar is a file the test
// writes, keyed by the email the account connected from.
const ana = person('Ana Reyes', 'connect-a')
const ben = person('Ben Cruz', 'connect-b')

test.use({ timezoneId: TIME_ZONE })
test.describe.configure({ mode: 'serial' })

const hours = (day: number, from: number, to: number) => ({
  start: nextWeekAt(day, from * 60),
  end: nextWeekAt(day, to * 60),
})

const files: string[] = []

async function fakeCalendar(
  provider: 'google' | 'microsoft',
  calendar: FakeCalendar,
) {
  const file = fakeCalendarFile(provider, ana.email)
  await mkdir(FAKE_CALENDAR_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(calendar))
  files.push(file)
}

let anaHeaders: Record<string, string>
let benHeaders: Record<string, string>
let groupId = 0

type Week = {
  members: Array<{
    name: string
    status: string
    blocks: Array<{ start: string; end: string }>
  }>
}

async function anaWeek(request: APIRequestContext, week = nextMonday()) {
  const response = await request.get(
    `/api/v1/groups/${groupId}/availability?week=${week}`,
    { headers: benHeaders },
  )
  expect(response.status()).toBe(200)
  const { members } = (await response.json()) as Week
  return members.find((member) => member.name === ana.name)!
}

const row = (page: Page, label: string) =>
  page.getByRole('listitem', { name: label })

test.beforeAll(async ({ request }) => {
  anaHeaders = await registerByApi(request, ana)
  benHeaders = await registerByApi(request, ben)
  groupId = await groupWith(request, 'Study group', benHeaders, anaHeaders)
  // Ana's own entry, Monday 9:00; Ben is busy early on Sundays only.
  for (const [headers, weekday, startMinute] of [
    [anaHeaders, 0, 540],
    [benHeaders, 6, 360],
  ] as const)
    expect(
      (
        await request.post('/api/v1/schedule', {
          headers,
          data: {
            title: 'Own entry',
            kind: 'weekly',
            weekdays: [weekday],
            startMinute,
            endMinute: startMinute + 60,
          },
        })
      ).status(),
    ).toBe(201)
  await fakeCalendar('google', { busy: [hours(1, 13, 14)] })
  await fakeCalendar('microsoft', { busy: [hours(2, 15, 16)] })
})

test.afterAll(async () => {
  await Promise.all(files.map((file) => rm(file, { force: true })))
})

test('connects the fake Google and the fake Microsoft to one account', async ({
  page,
}) => {
  await signIn(page, ana)
  await page.goto('/settings')
  await expect(
    page.getByRole('heading', { name: 'Connected calendars' }),
  ).toBeVisible()

  for (const label of ['Google', 'Microsoft']) {
    await expect(row(page, label).getByText('Not connected')).toBeVisible()
    await row(page, label)
      .getByRole('button', { name: `Connect ${label}` })
      .click()
    await expect(page.getByText(`${label} connected.`)).toBeVisible()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(
      row(page, label).getByText(
        'Connected. Its busy times count toward your schedule.',
      ),
    ).toBeVisible()
  }
})

test('their busy blocks show in the group week beside her own entries', async ({
  page,
  request,
}) => {
  expect((await anaWeek(request)).blocks).toEqual([
    hours(0, 9, 10),
    hours(1, 13, 14),
    hours(2, 15, 16),
  ])

  await signIn(page, ben)
  await page.goto(`/groups/${groupId}`)
  const answer = page.waitForResponse((response) =>
    response.url().includes(`/availability?week=${nextMonday()}`),
  )
  await page.getByRole('button', { name: 'Next week' }).click()
  await answer
  await clickSlot(page, 'Tue', 13)
  const dialog = page.getByRole('dialog')
  const cannotGo = dialog.getByRole('region', { name: /Cannot go/ })
  await expect(cannotGo.getByText(ana.name, { exact: true })).toBeVisible()
})

test('an event is refused for her inside a fake busy block', async ({
  request,
}) => {
  const book = (day: number, hour: number) =>
    request.post(`/api/v1/groups/${groupId}/events`, {
      headers: benHeaders,
      data: {
        title: 'Review',
        location: 'Rm 204',
        ...hours(day, hour, hour + 1),
        guestIds: [],
      },
    })
  const anaId = (
    (await (
      await request.get('/api/v1/user/me', { headers: anaHeaders })
    ).json()) as { id: number }
  ).id
  const bookWithAna = (day: number, hour: number) =>
    request.post(`/api/v1/groups/${groupId}/events`, {
      headers: benHeaders,
      data: {
        title: 'Review',
        location: 'Rm 204',
        ...hours(day, hour, hour + 1),
        guestIds: [anaId],
      },
    })

  const inside = await bookWithAna(1, 13)
  expect(inside.status()).toBe(409)
  expect(await inside.json()).toMatchObject({ code: 'attendees_changed' })

  // A block added after the week was read is still caught: booking asks
  // the calendar fresh.
  await fakeCalendar('google', { busy: [hours(1, 13, 14), hours(3, 10, 11)] })
  const added = await bookWithAna(3, 10)
  expect(added.status()).toBe(409)
  expect(await added.json()).toMatchObject({ code: 'attendees_changed' })

  expect((await book(3, 10)).status()).toBe(201)
})

test('Disconnect removes the blocks', async ({ page, request }) => {
  await signIn(page, ana)
  await page.goto('/settings')
  await row(page, 'Google')
    .getByRole('button', { name: 'Disconnect Google' })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Disconnect', exact: true })
    .click()
  await expect(page.getByText('Google disconnected.')).toBeVisible()
  await expect(row(page, 'Google').getByText('Not connected')).toBeVisible()

  expect((await anaWeek(request)).blocks).toEqual([
    hours(0, 9, 10),
    hours(2, 15, 16),
  ])
})

test('a revoked token shows the Settings notice', async ({ page, request }) => {
  await fakeCalendar('microsoft', { refused: true })
  // A week not read yet, so Microsoft is asked and refuses.
  const weekAfter = addDays(nextMonday(), 7)
  expect((await anaWeek(request, weekAfter)).blocks).toHaveLength(1)

  await signIn(page, ana)
  await page.goto('/settings')
  const microsoft = row(page, 'Microsoft')
  await expect(microsoft.getByText('Stopped working')).toBeVisible()
  await expect(
    microsoft.getByText(
      "Microsoft no longer accepts CoCalendar's access, so its busy times are not counted.",
      { exact: false },
    ),
  ).toBeVisible()
  await expect(
    microsoft.getByRole('button', { name: 'Connect Microsoft again' }),
  ).toBeVisible()
  // Its blocks no longer count, in any week.
  expect((await anaWeek(request)).blocks).toEqual([hours(0, 9, 10)])
})

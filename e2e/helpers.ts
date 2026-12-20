import { expect } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'
import { addDays, mondayOf, todayIn, zonedToUtc } from '../src/lib/timezone'

export const PASSWORD = 'week test password'
export const TIME_ZONE = 'Asia/Manila'

// The cookie routes need the app's own origin and this header.
export const AUTH_HEADERS = {
  Origin: 'http://localhost:3000',
  'X-Requested-With': 'XMLHttpRequest',
}

export type Person = { name: string; email: string }

export const person = (name: string, tag: string): Person => ({
  name,
  email: `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`,
})

/** Next week's Monday where the tests live, so no slot is in the past. */
export const nextMonday = () => addDays(mondayOf(todayIn(TIME_ZONE)), 7)

/** A moment next week, as UTC ISO text. */
export const nextWeekAt = (day: number, minute: number) =>
  zonedToUtc(addDays(nextMonday(), day), minute, TIME_ZONE).toISOString()

/** Makes the account and answers with headers that carry its access token. */
export async function registerByApi(request: APIRequestContext, who: Person) {
  const response = await request.post('/api/v1/auth/register', {
    headers: AUTH_HEADERS,
    data: { ...who, password: PASSWORD, timeZone: TIME_ZONE },
  })
  expect(response.status()).toBe(201)
  const { accessToken } = (await response.json()) as { accessToken: string }
  return { Authorization: `Bearer ${accessToken}` }
}

export async function signIn(page: Page, who: Person) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/groups$/)
}

/** A group owned by `owner` with the others in it. Answers its id. */
export async function groupWith(
  request: APIRequestContext,
  name: string,
  owner: Record<string, string>,
  ...members: Array<Record<string, string>>
) {
  const group = (await (
    await request.post('/api/v1/groups', { headers: owner, data: { name } })
  ).json()) as { id: number }
  const invite = (await (
    await request.post(`/api/v1/groups/${group.id}/invites`, {
      headers: owner,
    })
  ).json()) as { url: string }
  const token = invite.url.split('/join/')[1]
  for (const headers of members)
    expect(
      (
        await request.post(`/api/v1/invites/${token}/accept`, { headers })
      ).status(),
    ).toBe(200)
  return group.id
}

/**
 * Clicks the week grid at a day and hour. The grid runs 7:00 to 21:00, so
 * the hour's place is read from the column's own height.
 */
export async function clickSlot(page: Page, day: string, hour: number) {
  const column = page.locator(`[data-day="${day}"]`)
  const box = await column.boundingBox()
  if (!box) throw new Error(`No ${day} column on the page`)
  await column.click({
    position: { x: 20, y: ((hour - 7) * box.height) / 14 + 8 },
  })
}

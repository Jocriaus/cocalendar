import { expect, test } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'
import {
  AUTH_HEADERS,
  PASSWORD,
  TIME_ZONE,
  groupWith,
  nextMonday,
  person,
  registerByApi,
  signIn,
} from './helpers'

const olivia = person('Olivia Santos', 'delete-a')
const mia = person('Mia Torres', 'delete-b')

test.use({ timezoneId: TIME_ZONE })
test.describe.configure({ mode: 'serial' })

let oliviaHeaders: Record<string, string>
let groupId = 0

test.beforeAll(async ({ request }) => {
  oliviaHeaders = await registerByApi(request, olivia)
  const miaHeaders = await registerByApi(request, mia)
  groupId = await groupWith(request, 'Book club', oliviaHeaders, miaHeaders)
})

async function deleteAccount(page: Page) {
  await page.goto('/settings')
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page
    .getByRole('button', { name: 'Delete account', exact: true })
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete account', exact: true })
    .click()
}

async function names(request: APIRequestContext) {
  const members = (await (
    await request.get(`/api/v1/groups/${groupId}/members`, {
      headers: oliviaHeaders,
    })
  ).json()) as Array<{ name: string }>
  const week = (await (
    await request.get(
      `/api/v1/groups/${groupId}/availability?week=${nextMonday()}`,
      { headers: oliviaHeaders },
    )
  ).json()) as { members: Array<{ name: string }> }
  return {
    members: members.map((member) => member.name),
    availability: week.members.map((member) => member.name),
  }
}

test('an owner is told to hand the group over first', async ({
  page,
  request,
}) => {
  await signIn(page, olivia)
  await deleteAccount(page)
  await expect(
    page.getByText(
      'Hand Book club to another member or delete it before you delete your account.',
    ),
  ).toBeVisible()
  await expect(page).toHaveURL(/\/settings$/)
  expect((await names(request)).members).toContain(olivia.name)
})

test('a member deletes their account and leaves the group', async ({
  page,
  request,
}) => {
  expect(await names(request)).toEqual({
    members: expect.arrayContaining([olivia.name, mia.name]),
    availability: expect.arrayContaining([olivia.name, mia.name]),
  })

  await signIn(page, mia)
  await deleteAccount(page)
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Your account was deleted.')).toBeVisible()

  expect(await names(request)).toEqual({
    members: [olivia.name],
    availability: [olivia.name],
  })
  const login = await request.post('/api/v1/auth/login', {
    headers: AUTH_HEADERS,
    data: { email: mia.email, password: PASSWORD, remember: false },
  })
  expect(login.status()).toBe(401)

  await signIn(page, olivia)
  await page.goto(`/groups/${groupId}/members`)
  await expect(page.getByText(olivia.name).first()).toBeVisible()
  await expect(page.getByText(mia.name)).toHaveCount(0)
})

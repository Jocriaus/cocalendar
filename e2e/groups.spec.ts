import { expect, test } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
const PASSWORD = 'group test password'
const owner = { name: 'Avery Owner', email: `groups-a-${stamp}@example.com` }
const joiner = { name: 'Blake Joiner', email: `groups-b-${stamp}@example.com` }
const outsider = {
  name: 'Casey Outsider',
  email: `groups-c-${stamp}@example.com`,
}

// The cookie routes need the app's own origin and this header.
const AUTH_HEADERS = {
  Origin: 'http://localhost:3000',
  'X-Requested-With': 'XMLHttpRequest',
}

// One group is carried through the steps, so they run in order.
test.describe.configure({ mode: 'serial' })

let groupPath = ''
let invitePath = ''

async function register(page: Page, person: { name: string; email: string }) {
  await page.goto('/register')
  await page.getByLabel('Name').fill(person.name)
  await page.getByLabel('Email').fill(person.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/groups$/)
}

async function bearer(request: APIRequestContext, email: string) {
  const response = await request.post('/api/v1/auth/login', {
    headers: AUTH_HEADERS,
    data: { email, password: PASSWORD, remember: false },
  })
  expect(response.ok()).toBe(true)
  const { accessToken } = (await response.json()) as { accessToken: string }
  return { Authorization: `Bearer ${accessToken}` }
}

test('the owner creates a group and an invite link', async ({ page }) => {
  await register(page, owner)
  await page.getByRole('button', { name: 'New group' }).click()
  await page.getByLabel('Group name').fill('Book club')
  await page.getByRole('button', { name: 'Create group' }).click()

  await expect(page).toHaveURL(/\/groups\/\d+$/)
  groupPath = new URL(page.url()).pathname
  await expect(page.getByRole('heading', { name: 'Book club' })).toBeVisible()

  await page.getByRole('button', { name: 'Invite', exact: true }).click()
  await page.getByRole('button', { name: 'Create invite link' }).click()
  const link = await page.getByLabel('New invite link').inputValue()
  expect(link).toMatch(/\/join\/[\w-]+$/)
  invitePath = new URL(link).pathname
})

test('a member joins through the link and cannot invite', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await register(page, joiner)

  await page.goto(invitePath)
  await expect(
    page.getByRole('heading', { name: 'Join Book club' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Join group' }).click()
  await expect(page).toHaveURL(new RegExp(`${groupPath}$`))
  await expect(page.getByRole('heading', { name: 'Book club' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Members' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Invite', exact: true }),
  ).toHaveCount(0)

  const groupId = groupPath.split('/').at(-1)
  const response = await request.post(`/api/v1/groups/${groupId}/invites`, {
    headers: await bearer(request, joiner.email),
  })
  expect(response.status()).toBe(403)
  expect(await response.json()).toMatchObject({
    code: 'permission_required',
    permission: 'GROUP.invite',
  })
  await context.close()
})

test('someone outside the group gets the not-found page', async ({
  browser,
}) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await register(page, outsider)
  await page.goto(groupPath)
  await expect(
    page.getByRole('heading', { name: 'Group not found' }),
  ).toBeVisible()
  await expect(page.getByText('Book club')).toHaveCount(0)
  await context.close()
})

test('one account joins three groups without being refused', async ({
  browser,
  request,
}) => {
  const ownerAuth = await bearer(request, owner.email)
  const joinerAuth = await bearer(request, joiner.email)
  for (const name of ['Choir', 'Climbing']) {
    const group = (await (
      await request.post('/api/v1/groups', {
        headers: ownerAuth,
        data: { name },
      })
    ).json()) as { id: number }
    const invite = (await (
      await request.post(`/api/v1/groups/${group.id}/invites`, {
        headers: ownerAuth,
      })
    ).json()) as { url: string }
    const token = invite.url.split('/join/')[1]
    const joined = await request.post(`/api/v1/invites/${token}/accept`, {
      headers: joinerAuth,
    })
    expect(joined.status()).toBe(200)
  }

  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/login')
  await page.getByLabel('Email').fill(joiner.email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/groups$/)
  for (const name of ['Book club', 'Choir', 'Climbing'])
    await expect(
      page.getByRole('link', { name: new RegExp(name) }),
    ).toBeVisible()
  await context.close()
})

import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Outside production the mailer writes each message here instead of sending it.
const MAIL_DIR = path.join(process.cwd(), '.tmp', 'mail')

const NAME = 'Test Person'
const EMAIL = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
const PASSWORD = 'first password 1'
const NEW_PASSWORD = 'second password 2'

// One account is carried through the steps, so they run in order.
test.describe.configure({ mode: 'serial' })

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

async function expectMyGroups(page: Page) {
  await expect(page).toHaveURL(/\/groups$/)
  await expect(page.getByRole('heading', { name: 'My groups' })).toBeVisible()
}

async function confirmDialog(page: Page, label: string) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: label, exact: true })
    .click()
}

/** The link in the newest reset mail sent to `email`. */
async function readResetLink(email: string) {
  let link: string | undefined
  await expect
    .poll(async () => {
      const files = (await readdir(MAIL_DIR).catch(() => []))
        .filter((file) => file.endsWith(`-${email}.json`))
        .sort()
      const newest = files.at(-1)
      if (!newest) return undefined
      const mail = JSON.parse(
        await readFile(path.join(MAIL_DIR, newest), 'utf8'),
      ) as { text: string }
      link = mail.text.match(
        /https?:\/\/\S+\/reset-password\?token=[\w-]+/,
      )?.[0]
      return link
    })
    .toBeTruthy()
  const url = new URL(link!)
  return url.pathname + url.search
}

test('register and land on My groups, then stay signed in after a reload', async ({
  page,
}) => {
  await page.goto('/register')
  await page.getByLabel('Name').fill(NAME)
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expectMyGroups(page)

  await page.reload()
  await expectMyGroups(page)
})

test('sign out, then a wrong password shows an error', async ({ page }) => {
  await signIn(page, EMAIL, PASSWORD)
  await expectMyGroups(page)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await confirmDialog(page, 'Sign out')
  await expect(page).toHaveURL(/\/login$/)

  await signIn(page, EMAIL, 'not the password')
  await expect(page.getByText('Wrong email or password.')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})

test('signing out in one tab signs out the other', async ({ context }) => {
  const first = await context.newPage()
  await signIn(first, EMAIL, PASSWORD)
  await expectMyGroups(first)

  const second = await context.newPage()
  await second.goto('/groups')
  await expectMyGroups(second)

  await first.getByRole('button', { name: 'Sign out' }).click()
  await confirmDialog(first, 'Sign out')
  await expect(first).toHaveURL(/\/login$/)
  await expect(second).toHaveURL(/\/login$/)
})

test('reset the password through the mailed link and sign in with it', async ({
  page,
}) => {
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(
    page.getByRole('heading', { name: 'Check your email' }),
  ).toBeVisible()

  await page.goto(await readResetLink(EMAIL))
  // The token leaves the address once it has been read.
  await expect(page).toHaveURL(/\/reset-password$/)
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD)
  await page.getByLabel('Confirm new password').fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Set new password' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await signIn(page, EMAIL, PASSWORD)
  await expect(page.getByText('Wrong email or password.')).toBeVisible()

  await signIn(page, EMAIL, NEW_PASSWORD)
  await expectMyGroups(page)
})

test('sign out everywhere ends a second browser context', async ({
  page,
  browser,
}) => {
  await signIn(page, EMAIL, NEW_PASSWORD)
  await expectMyGroups(page)

  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signIn(otherPage, EMAIL, NEW_PASSWORD)
  await expectMyGroups(otherPage)

  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out everywhere' }).click()
  await confirmDialog(page, 'Sign out everywhere')
  await expect(page).toHaveURL(/\/login$/)

  // Its session ended elsewhere, so it is sent to sign in and back to the page.
  await otherPage.reload()
  await expect(otherPage).toHaveURL(/\/login\?redirect=%2Fgroups$/)
  await other.close()
})

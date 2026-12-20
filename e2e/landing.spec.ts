import { expect, test } from '@playwright/test'
import { person, registerByApi, signIn } from './helpers'

test('the landing page leads to registration and to sign-in', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Find the hour your whole group is free.',
    }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Create a free account' }).click()
  await expect(page).toHaveURL(/\/register$/)

  await page.goto('/')
  await page
    .getByRole('navigation', { name: 'Account' })
    .getByRole('link', { name: 'Sign in' })
    .click()
  await expect(page).toHaveURL(/\/login$/)
})

test('someone signed in goes on to their groups', async ({ page, request }) => {
  const who = person('Lia Landing', 'landing')
  await registerByApi(request, who)
  await signIn(page, who)
  await page.goto('/')
  await expect(page).toHaveURL(/\/groups$/)
})

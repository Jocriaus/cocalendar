import { expect, test } from '@playwright/test'

test('sign-in page shows the email and password form', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('health check reaches the database', async ({ request }) => {
  const response = await request.get('/api/v1/health')
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual({ ok: true })
})

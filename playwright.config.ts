import { defineConfig, devices } from '@playwright/test'

const PORT = 3000
const baseURL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'e2e',
  // One at a time: "sign out everywhere" ends every session of an account,
  // and the tests share one local database.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Applies migrations, then starts Next unless it is already running.
  webServer: {
    command: 'bun run db:migrate && bun run dev',
    url: `${baseURL}/api/v1/health`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      TURSO_DATABASE_URL: 'file:local.db',
      APP_URL: baseURL,
      JWT_SECRET: 'e2e-jwt-secret-at-least-32-characters-long',
      REFRESH_TOKEN_PEPPER: 'e2e-refresh-pepper-at-least-32-characters',
      TOKEN_ENC_KEY: 'AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=',
      CALENDAR_PROVIDER: 'fake',
    },
  },
})

import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const src = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '#': src, '@': src },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    // Gives each test file its own database file.
    setupFiles: ['tests/unit/setup.ts'],
    globalSetup: ['tests/unit/globalSetup.ts'],
    // Test-only values so modules that read env can load.
    env: {
      NODE_ENV: 'test',
      TURSO_DATABASE_URL: 'file::memory:',
      APP_URL: 'http://localhost:3000',
      JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
      REFRESH_TOKEN_PEPPER: 'test-refresh-pepper-at-least-32-characters',
      TOKEN_ENC_KEY: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=',
      CALENDAR_PROVIDER: 'fake',
    },
  },
})

import { loadEnvConfig } from '@next/env'
import { defineConfig } from 'drizzle-kit'

// Reads .env.local and friends the same way Next does.
loadEnvConfig(process.cwd())

export default defineConfig({
  dialect: 'turso',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL ?? 'file:local.db',
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
})

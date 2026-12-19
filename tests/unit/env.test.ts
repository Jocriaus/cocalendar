import { describe, expect, it } from 'vitest'
import { parseEnv } from '#/lib/env'

const valid = {
  NODE_ENV: 'development',
  TURSO_DATABASE_URL: 'file:local.db',
  APP_URL: 'http://localhost:3000/',
  JWT_SECRET: 'x'.repeat(32),
  REFRESH_TOKEN_PEPPER: 'y'.repeat(32),
}

describe('parseEnv', () => {
  it('accepts a complete local setup', () => {
    const env = parseEnv(valid)
    expect(env.APP_URL).toBe('http://localhost:3000')
    expect(env.CALENDAR_PROVIDER).toBe('real')
  })

  it('names JWT_SECRET when it is missing', () => {
    const { JWT_SECRET: _removed, ...rest } = valid
    expect(() => parseEnv(rest)).toThrow(/JWT_SECRET is required/)
  })

  it('refuses a short secret', () => {
    expect(() => parseEnv({ ...valid, REFRESH_TOKEN_PEPPER: 'short' })).toThrow(
      /REFRESH_TOKEN_PEPPER must be at least 32 characters/,
    )
  })

  it('refuses the fake calendar provider in production', () => {
    expect(() =>
      parseEnv({ ...valid, NODE_ENV: 'production', CALENDAR_PROVIDER: 'fake' }),
    ).toThrow(/CALENDAR_PROVIDER=fake is not allowed in production/)
  })
})

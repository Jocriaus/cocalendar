import { describe, expect, test } from 'vitest'
import {
  hashPassword,
  passwordSchema,
  verifyPassword,
} from '#/server/auth/password'

describe('password', () => {
  test('a correct password matches its hash and a wrong one does not', async () => {
    const hash = await hashPassword('correct horse')
    expect(hash).toMatch(/^\$2[aby]\$12\$/)
    expect(await verifyPassword('correct horse', hash)).toBe(true)
    expect(await verifyPassword('correct horse ', hash)).toBe(false)
    expect(await verifyPassword('wrong horse', hash)).toBe(false)
  })

  test('at least 8 characters, whitespace kept', () => {
    expect(passwordSchema.safeParse('short').success).toBe(false)
    expect(passwordSchema.parse('  spaced  ')).toBe('  spaced  ')
    expect(passwordSchema.safeParse('x'.repeat(73)).success).toBe(false)
  })
})

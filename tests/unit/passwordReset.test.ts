import { describe, expect, test } from 'vitest'
import {
  RESET_TTL_MS,
  hashResetToken,
  mintResetToken,
  resetRefusal,
} from '#/server/auth/passwordReset'

const NOW = new Date('2026-12-20T10:00:00Z')
const fresh = {
  usedAt: null,
  expiresAt: new Date(NOW.getTime() + RESET_TTL_MS).toISOString(),
}

describe('password reset tokens', () => {
  test('only a keyed hash of the random token is stored', () => {
    const token = mintResetToken()
    expect(Buffer.from(token, 'base64url').length).toBe(32)
    const hash = hashResetToken(token, 'p'.repeat(32))
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).not.toContain(token)
    expect(hashResetToken(token, 'q'.repeat(32))).not.toBe(hash)
  })

  test('a fresh token works; a used, expired or unknown one is refused', () => {
    expect(resetRefusal(fresh, NOW)).toBeNull()
    expect(resetRefusal({ ...fresh, usedAt: NOW.toISOString() }, NOW)).toBe(
      'used',
    )
    expect(
      resetRefusal({ usedAt: null, expiresAt: NOW.toISOString() }, NOW),
    ).toBe('expired')
    expect(
      resetRefusal(fresh, new Date(NOW.getTime() + RESET_TTL_MS + 1)),
    ).toBe('expired')
    expect(resetRefusal(null, NOW)).toBe('not_found')
  })
})

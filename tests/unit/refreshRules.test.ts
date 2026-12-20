import { describe, expect, test } from 'vitest'
import {
  decideRefresh,
  expiryFor,
  hashToken,
  loadSessionConfig,
  mintToken,
  parseToken,
} from '#/server/auth/refreshRules'

const PEPPER = 'p'.repeat(48)
const config = loadSessionConfig({ REFRESH_TOKEN_PEPPER: PEPPER })
const at = (iso: string) => new Date(iso)

describe('refreshRules', () => {
  test('the settings: defaults, cookie names, and the pepper is required', () => {
    expect({
      idle: config.idleHours,
      absolute: config.absoluteDays,
      grace: config.graceSeconds,
      access: config.accessMinutes,
      cookie: config.cookieName,
    }).toEqual({
      idle: { standard: 8, extended: 168 },
      absolute: { standard: 1, extended: 30 },
      grace: 10,
      access: 10,
      cookie: 'cocal_rt',
    })
    expect(
      loadSessionConfig({
        REFRESH_TOKEN_PEPPER: PEPPER,
        NODE_ENV: 'production',
      }).cookieName,
    ).toBe('__Secure-cocal_rt')
    expect(() => loadSessionConfig({})).toThrow(/REFRESH_TOKEN_PEPPER/)
    expect(() => loadSessionConfig({ REFRESH_TOKEN_PEPPER: 'short' })).toThrow(
      /at least 32/,
    )
  })

  test('a minted token is v1.<userId>.<48 random bytes>.<mac>, different every time', () => {
    const raw = mintToken(42, config)
    const [version, userId, random, mac, ...extra] = raw.split('.')
    expect([version, userId, extra.length]).toEqual(['v1', '42', 0])
    expect(Buffer.from(random, 'base64url').length).toBe(48)
    expect(mac).toMatch(/^[\w-]{16}$/)
    expect(mintToken(42, config)).not.toBe(raw)
    expect(() => mintToken(0, config)).toThrow()
    expect(() => mintToken('7; DROP', config)).toThrow()
  })

  test('only an HMAC-SHA256 of the token is stored, keyed by the pepper', () => {
    const raw = mintToken(42, config)
    const hash = hashToken(raw, config)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken(raw, config)).toBe(hash)
    expect(hash.includes(raw.split('.')[2])).toBe(false)
    expect(
      hashToken(
        raw,
        loadSessionConfig({ REFRESH_TOKEN_PEPPER: 'q'.repeat(48) }),
      ),
    ).not.toBe(hash)
  })

  test('parseToken names the account only when the mac checks out', () => {
    const raw = mintToken(42, config)
    expect(parseToken(raw, config)).toEqual({ userId: 42 })
    const [v, , random, mac] = raw.split('.')
    expect(parseToken([v, '1', random, mac].join('.'), config)).toBeNull()
    expect(
      parseToken([v, '42', random, 'A'.repeat(16)].join('.'), config),
    ).toBeNull()
    expect(
      parseToken(
        mintToken(
          42,
          loadSessionConfig({ REFRESH_TOKEN_PEPPER: 'q'.repeat(48) }),
        ),
        config,
      ),
    ).toBeNull()
    for (const bad of [
      '',
      'v1.42',
      'v2.42.x.y',
      `${raw}.extra`,
      null,
      undefined,
      42,
    ])
      expect(parseToken(bad, config)).toBeNull()
  })

  test('expiry: the idle limit from now, never past the absolute cap', () => {
    const start = at('2026-11-28T00:00:00Z')
    expect(
      expiryFor(
        { now: start, sessionStartedAt: start, remember: false },
        config,
      ),
    ).toEqual(at('2026-11-28T08:00:00Z'))
    expect(
      expiryFor(
        {
          now: at('2026-11-28T20:00:00Z'),
          sessionStartedAt: start,
          remember: false,
        },
        config,
      ),
    ).toEqual(at('2026-11-29T00:00:00Z'))
    expect(
      expiryFor(
        { now: start, sessionStartedAt: start, remember: true },
        config,
      ),
    ).toEqual(at('2026-12-05T00:00:00Z'))
    expect(
      expiryFor(
        {
          now: at('2026-12-25T00:00:00Z'),
          sessionStartedAt: start,
          remember: true,
        },
        config,
      ),
    ).toEqual(at('2026-12-28T00:00:00Z'))
  })

  const row = (fields = {}) => ({
    revokedAt: null,
    rotatedAt: null,
    expiresAt: '2026-11-28T16:00:00.000Z',
    ...fields,
  })
  const NOW = at('2026-11-28T10:00:00Z')

  test('decideRefresh: a live row is refreshed', () => {
    expect(decideRefresh(row(), NOW, 10)).toEqual({ outcome: 'ok' })
  })

  test('decideRefresh: an unknown, revoked or expired token is a plain reject', () => {
    expect(decideRefresh(null, NOW, 10)).toEqual({
      outcome: 'reject',
      reason: 'not_found',
    })
    expect(
      decideRefresh(row({ revokedAt: '2026-11-28T09:00:00.000Z' }), NOW, 10),
    ).toEqual({
      outcome: 'reject',
      reason: 'revoked',
    })
    expect(
      decideRefresh(row({ expiresAt: '2026-11-28T10:00:00.000Z' }), NOW, 10),
    ).toEqual({
      outcome: 'reject',
      reason: 'expired',
    })
  })

  test('decideRefresh: a replay within the grace window is a conflict, after it a reuse', () => {
    expect(
      decideRefresh(row({ rotatedAt: '2026-11-28T09:59:52.000Z' }), NOW, 10),
    ).toEqual({
      outcome: 'conflict',
    })
    expect(
      decideRefresh(row({ rotatedAt: '2026-11-28T09:59:50.000Z' }), NOW, 10),
    ).toEqual({
      outcome: 'conflict',
    })
    expect(
      decideRefresh(row({ rotatedAt: '2026-11-28T09:59:49.000Z' }), NOW, 10),
    ).toEqual({
      outcome: 'reuse',
    })
    expect(
      decideRefresh(
        row({
          rotatedAt: '2026-11-28T09:00:00.000Z',
          expiresAt: '2026-11-28T09:30:00.000Z',
        }),
        NOW,
        10,
      ),
    ).toEqual({ outcome: 'reuse' })
    expect(
      decideRefresh(
        row({
          rotatedAt: '2026-11-28T09:00:00.000Z',
          revokedAt: '2026-11-28T09:10:00.000Z',
        }),
        NOW,
        10,
      ),
    ).toEqual({ outcome: 'reject', reason: 'revoked' })
  })
})

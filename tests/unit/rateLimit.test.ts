import { describe, expect, test } from 'vitest'
import { LIMITS, createRateLimiter } from '#/server/auth/rateLimit'
import type { RateLimitStore } from '#/server/auth/rateLimit'

const memoryStore = (): RateLimitStore => {
  const counts = new Map<string, number>()
  return {
    async increment(key, windowStart) {
      const id = `${key}|${windowStart}`
      const next = (counts.get(id) ?? 0) + 1
      counts.set(id, next)
      return next
    },
  }
}

describe('rate limiter', () => {
  test('the 11th sign-in attempt in 15 minutes is refused, and the next window opens again', async () => {
    let clock = new Date('2026-12-20T10:00:00Z')
    const limiter = createRateLimiter(memoryStore(), () => clock)
    const { limit, windowMs } = LIMITS.login
    const key = 'login:ana@example.com:1.2.3.4'
    for (let i = 1; i <= 10; i++)
      expect(await limiter.consume(key, limit, windowMs)).toBe(true)
    expect(await limiter.consume(key, limit, windowMs)).toBe(false)
    expect(
      await limiter.consume('login:ana@example.com:5.6.7.8', limit, windowMs),
    ).toBe(true)
    clock = new Date(clock.getTime() + windowMs)
    expect(await limiter.consume(key, limit, windowMs)).toBe(true)
  })

  test('3 reset requests per email an hour', async () => {
    const limiter = createRateLimiter(
      memoryStore(),
      () => new Date('2026-12-20T10:00:00Z'),
    )
    const { limit, windowMs } = LIMITS.passwordReset
    const results = []
    for (let i = 0; i < 4; i++)
      results.push(
        await limiter.consume('reset:ana@example.com', limit, windowMs),
      )
    expect(results).toEqual([true, true, true, false])
  })
})

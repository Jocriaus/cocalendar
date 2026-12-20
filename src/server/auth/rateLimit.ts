/**
 * A fixed-window counter in the database: memory counters reset on every
 * cold start. The store is injected so the unit tests use a memory one.
 */
export interface RateLimitStore {
  /** Adds one to the key's window and answers the new count. */
  increment(key: string, windowStart: string): Promise<number>
}

export const createRateLimiter = (
  store: RateLimitStore,
  now: () => Date = () => new Date(),
) => ({
  /** True while the key is within `limit` hits in the current window. */
  async consume(
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<boolean> {
    const start = new Date(
      Math.floor(now().getTime() / windowMs) * windowMs,
    ).toISOString()
    const count = await store.increment(key, start)
    return count <= limit
  },
})

export const LIMITS = {
  login: { limit: 10, windowMs: 15 * 60_000 },
  passwordReset: { limit: 3, windowMs: 60 * 60_000 },
} as const

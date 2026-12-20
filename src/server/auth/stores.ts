import { and, eq, sql } from 'drizzle-orm'
import { db } from '#/server/db/client'
import { passwordResets, rateLimits } from '#/server/db/schema'
import type { RateLimitStore } from './rateLimit'

export const drizzleRateLimitStore: RateLimitStore = {
  async increment(key, windowStart) {
    const [row] = await db
      .insert(rateLimits)
      .values({ key, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count })
    return row.count
  },
}

export const resetStore = {
  async insert(userId: number, tokenHash: string, expiresAt: string) {
    await db.insert(passwordResets).values({ userId, tokenHash, expiresAt })
  },
  async findByHash(tokenHash: string) {
    const [row] = await db
      .select()
      .from(passwordResets)
      .where(eq(passwordResets.tokenHash, tokenHash))
      .limit(1)
    return row ?? null
  },
  /** True when this call marked it used; false when another request did. */
  async markUsed(id: number, at: string) {
    const rows = await db
      .update(passwordResets)
      .set({ usedAt: at })
      .where(
        and(eq(passwordResets.id, id), sql`${passwordResets.usedAt} is null`),
      )
      .returning({ id: passwordResets.id })
    return rows.length === 1
  },
}

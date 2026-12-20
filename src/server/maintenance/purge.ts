import { isNotNull, lt, or } from 'drizzle-orm'
import { LIMITS } from '#/server/auth/rateLimit'
import { sessions } from '#/server/auth/sessions'
import { db } from '#/server/db/client'
import { busyCache, passwordResets, rateLimits } from '#/server/db/schema'
import { writeTransaction } from '#/server/db/writeTransaction'

// A cached answer stands in when a provider fails for a moment; one a day
// old is no longer worth keeping for that.
export const CACHE_KEEP_MS = 24 * 60 * 60 * 1000

const LONGEST_WINDOW_MS = Math.max(
  ...Object.values(LIMITS).map((limit) => limit.windowMs),
)

/**
 * The daily clean-up: refresh sessions ended more than 30 days ago, reset
 * links used or expired, rate-limit windows that have closed, and busy cache
 * rows older than a day. Answers how many rows each lost.
 */
export async function purgeOldRows(now = new Date()) {
  const at = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString()
  const refreshSessions = await sessions.purge()
  return writeTransaction(async (tx) => {
    const resets = await tx
      .delete(passwordResets)
      .where(
        or(
          isNotNull(passwordResets.usedAt),
          lt(passwordResets.expiresAt, now.toISOString()),
        ),
      )
      .returning({ id: passwordResets.id })
    const limits = await tx
      .delete(rateLimits)
      .where(lt(rateLimits.windowStart, at(LONGEST_WINDOW_MS)))
      .returning({ key: rateLimits.key })
    const cache = await tx
      .delete(busyCache)
      .where(lt(busyCache.fetchedAt, at(CACHE_KEEP_MS)))
      .returning({ accountId: busyCache.accountId })
    return {
      refreshSessions,
      passwordResets: resets.length,
      rateLimits: limits.length,
      busyCache: cache.length,
    }
  })
}

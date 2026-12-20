import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#/server/db/client'
import { busyCache, calendarAccounts } from '#/server/db/schema'
import { writeTransaction } from '#/server/db/writeTransaction'
import { markRevoked, openAccount } from './connections'
import { TokenRefusedError } from './http'
import { providerFor } from './provider'
import type { BusyBlock } from './provider'

/** Busy times from a provider are kept this long. */
export const CACHE_MS = 5 * 60 * 1000

type AccountRow = typeof calendarAccounts.$inferSelect

async function saveCache(
  accountId: number,
  from: Date,
  to: Date,
  blocks: BusyBlock[],
  now: Date,
) {
  const row = {
    accountId,
    windowStart: from.toISOString(),
    windowEnd: to.toISOString(),
    blocks: JSON.stringify(blocks),
    fetchedAt: now.toISOString(),
  }
  await writeTransaction((tx) =>
    tx
      .insert(busyCache)
      .values(row)
      .onConflictDoUpdate({
        target: [
          busyCache.accountId,
          busyCache.windowStart,
          busyCache.windowEnd,
        ],
        set: { blocks: row.blocks, fetchedAt: row.fetchedAt },
      }),
  )
}

/** One account's busy blocks, or null when it gives none. */
async function accountBusy(
  row: AccountRow,
  from: Date,
  to: Date,
  fresh: boolean,
  now: Date,
): Promise<BusyBlock[] | null> {
  const [cached] = await db
    .select({ blocks: busyCache.blocks, fetchedAt: busyCache.fetchedAt })
    .from(busyCache)
    .where(
      and(
        eq(busyCache.accountId, row.id),
        eq(busyCache.windowStart, from.toISOString()),
        eq(busyCache.windowEnd, to.toISOString()),
      ),
    )
    .limit(1)
  const cachedBlocks = cached
    ? (JSON.parse(cached.blocks) as BusyBlock[])
    : null
  if (
    !fresh &&
    cached &&
    now.getTime() - Date.parse(cached.fetchedAt) < CACHE_MS
  )
    return cachedBlocks

  try {
    const blocks = await providerFor(row.provider).busyBetween(
      openAccount(row),
      from,
      to,
    )
    await saveCache(row.id, from, to, blocks, now).catch((error: unknown) =>
      console.error('Saving busy times failed:', error),
    )
    return blocks
  } catch (error) {
    if (error instanceof TokenRefusedError) {
      await markRevoked(row.id)
      return null
    }
    // A passing outage keeps the last known blocks for this window.
    console.error(`Busy times from ${row.provider} failed:`, error)
    return cachedBlocks
  }
}

/**
 * Busy blocks from each person's connected calendars between `from` and
 * `to`, keyed by user. A person is in the map only when a connection gave
 * an answer, so a revoked one stops counting as a schedule. `fresh` skips
 * the cache, as booking does.
 */
export async function outsideBusy(
  userIds: readonly number[],
  from: Date,
  to: Date,
  { fresh = false, now = new Date() } = {},
) {
  const result = new Map<number, BusyBlock[]>()
  if (!userIds.length) return result
  const accounts = await db
    .select()
    .from(calendarAccounts)
    .where(
      and(
        inArray(calendarAccounts.userId, [...userIds]),
        eq(calendarAccounts.status, 'active'),
      ),
    )
  const answers = await Promise.all(
    accounts.map(async (row) => ({
      userId: row.userId,
      blocks: await accountBusy(row, from, to, fresh, now),
    })),
  )
  for (const { userId, blocks } of answers)
    if (blocks) result.set(userId, [...(result.get(userId) ?? []), ...blocks])
  return result
}

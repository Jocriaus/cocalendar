import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { db } from '#/server/db/client'
import {
  busyCache,
  calendarAccounts,
  passwordResets,
  rateLimits,
  refreshSessions,
} from '#/server/db/schema'
import { purgeOldRows } from '#/server/maintenance/purge'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

const DAY_MS = 86_400_000
const now = new Date()
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()
const ahead = (ms: number) => new Date(now.getTime() + ms).toISOString()

async function session(userId: number, label: string, row: object) {
  await db.insert(refreshSessions).values({
    userId,
    familyId: label,
    tokenHash: randomUUID(),
    remember: false,
    sessionStartedAt: ago(40 * DAY_MS),
    expiresAt: ahead(DAY_MS),
    ...row,
  })
}

describe('the daily purge', () => {
  it('deletes old rows and keeps live ones', async () => {
    const userId = await makeUser()
    await session(userId, 'expired', { expiresAt: ago(31 * DAY_MS) })
    await session(userId, 'revoked', { revokedAt: ago(31 * DAY_MS) })
    await session(userId, 'recently revoked', { revokedAt: ago(DAY_MS) })
    await session(userId, 'live', {})

    await db.insert(passwordResets).values([
      { userId, tokenHash: 'used', expiresAt: ahead(60_000), usedAt: ago(1) },
      { userId, tokenHash: 'expired', expiresAt: ago(60_000) },
      { userId, tokenHash: 'live', expiresAt: ahead(60_000) },
    ])

    await db.insert(rateLimits).values([
      { key: 'login:old', windowStart: ago(2 * 60 * 60_000), count: 3 },
      { key: 'reset:open', windowStart: ago(10 * 60_000), count: 1 },
    ])

    const [account] = await db
      .insert(calendarAccounts)
      .values({
        userId,
        provider: 'google',
        providerUserId: randomUUID(),
        refreshToken: 'sealed',
        scopes: 'busy',
      })
      .returning({ id: calendarAccounts.id })
    await db.insert(busyCache).values([
      {
        accountId: account.id,
        windowStart: 'old',
        windowEnd: 'old',
        blocks: '[]',
        fetchedAt: ago(2 * DAY_MS),
      },
      {
        accountId: account.id,
        windowStart: 'fresh',
        windowEnd: 'fresh',
        blocks: '[]',
        fetchedAt: ago(60_000),
      },
    ])

    expect(await purgeOldRows(now)).toEqual({
      refreshSessions: 2,
      passwordResets: 2,
      rateLimits: 1,
      busyCache: 1,
    })
    const families = await db
      .select({ familyId: refreshSessions.familyId })
      .from(refreshSessions)
    expect(families.map((row) => row.familyId).sort()).toEqual([
      'live',
      'recently revoked',
    ])
    expect(
      await db
        .select({ tokenHash: passwordResets.tokenHash })
        .from(passwordResets),
    ).toEqual([{ tokenHash: 'live' }])
    expect(await db.select({ key: rateLimits.key }).from(rateLimits)).toEqual([
      { key: 'reset:open' },
    ])
    expect(
      await db.select({ windowStart: busyCache.windowStart }).from(busyCache),
    ).toEqual([{ windowStart: 'fresh' }])
  })
})

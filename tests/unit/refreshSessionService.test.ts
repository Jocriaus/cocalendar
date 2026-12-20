import { describe, expect, test } from 'vitest'
import { createRefreshSessionService } from '#/server/auth/refreshSessionService'
import type { RevokeReason } from '#/server/auth/refreshSessionService'
import {
  hashToken,
  loadSessionConfig,
  mintToken,
} from '#/server/auth/refreshRules'
import { memorySessionStore } from './helpers/memorySessionStore'

const config = loadSessionConfig({ REFRESH_TOKEN_PEPPER: 'p'.repeat(48) })
const ALICE = { id: 7, status: 'active' }
const BOB = { id: 8, status: 'active' }

// 2026-11-28 10:00 UTC; tick() moves the clock forward.
const setup = ({ users = [ALICE, BOB] } = {}) => {
  const store = memorySessionStore({ users })
  let clock = new Date('2026-11-28T10:00:00Z')
  const reuses: unknown[] = []
  const service = createRefreshSessionService({
    store,
    config,
    now: () => new Date(clock),
    onReuse: async (event) => {
      reuses.push(event)
    },
  })
  const tick = (ms: number) => {
    clock = new Date(clock.getTime() + ms)
  }
  return { store, service, tick, reuses }
}
const SECOND = 1000
const HOUR = 3_600_000

describe('refreshSessionService', () => {
  test("a login stores only the token's hash, in a new family that starts now", async () => {
    const { store, service } = setup()
    const issued = await service.issueForLogin(ALICE, {
      remember: false,
      ip: '10.0.0.1',
      userAgent: 'x'.repeat(300),
    })
    const [row] = store.rows()
    expect(row.tokenHash).toBe(hashToken(issued.refreshToken, config))
    expect(
      Object.values(row).some(
        (v) =>
          typeof v === 'string' &&
          v.includes(issued.refreshToken.split('.')[2]),
      ),
    ).toBe(false)
    expect(row.familyId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(issued.familyId).toBe(row.familyId)
    expect([
      row.userId,
      row.remember,
      row.sessionStartedAt,
      row.expiresAt,
    ]).toEqual([
      7,
      false,
      '2026-11-28T10:00:00.000Z',
      '2026-11-28T18:00:00.000Z',
    ])
    expect([row.ip, row.userAgent?.length]).toEqual(['10.0.0.1', 255])
    const remembered = await service.issueForLogin(ALICE, { remember: true })
    expect(store.rows()[1].expiresAt).toBe('2026-12-05T10:00:00.000Z')
    expect(remembered.familyId).not.toBe(issued.familyId)
  })

  test('a refresh rotates: a new token in the same family, the old row linked to it', async () => {
    const { store, service, tick } = setup()
    const first = await service.issueForLogin(ALICE)
    tick(6 * HOUR)
    const result = await service.rotate(first.refreshToken, { ip: '10.0.0.2' })
    expect(result.outcome).toBe('ok')
    if (result.outcome !== 'ok') return
    expect(result.refreshToken).not.toBe(first.refreshToken)
    expect(result.familyId).toBe(first.familyId)
    expect(result.user).toEqual(ALICE)
    const [old, fresh] = store.rows()
    expect([old.rotatedAt, old.replacedById]).toEqual([
      '2026-11-28T16:00:00.000Z',
      fresh.id,
    ])
    expect([fresh.familyId, fresh.sessionStartedAt, fresh.tokenHash]).toEqual([
      first.familyId,
      '2026-11-28T10:00:00.000Z',
      hashToken(result.refreshToken, config),
    ])
    expect(fresh.expiresAt).toBe('2026-11-29T00:00:00.000Z')
    tick(4 * HOUR)
    const again = await service.rotate(result.refreshToken)
    expect(again.outcome).toBe('ok')
    expect(store.rows()[2].expiresAt).toBe('2026-11-29T04:00:00.000Z')
    if (again.outcome !== 'ok') return
    tick(8 * HOUR)
    expect(await service.rotate(again.refreshToken)).toEqual({
      outcome: 'reject',
      reason: 'expired',
    })
  })

  test('the absolute cap ends a busy session one day after its login', async () => {
    const { service, tick } = setup()
    let token = (await service.issueForLogin(ALICE)).refreshToken
    for (let i = 0; i < 4; i++) {
      tick(6 * HOUR)
      const result = await service.rotate(token)
      if (i < 3) {
        expect(result.outcome).toBe('ok')
        if (result.outcome === 'ok') token = result.refreshToken
      } else expect(result).toEqual({ outcome: 'reject', reason: 'expired' })
    }
  })

  test('a replay within the grace window is a conflict, and the session survives', async () => {
    const { store, service, tick } = setup()
    const first = await service.issueForLogin(ALICE)
    const rotated = await service.rotate(first.refreshToken)
    expect(rotated.outcome).toBe('ok')
    tick(5 * SECOND)
    expect(await service.rotate(first.refreshToken)).toEqual({
      outcome: 'conflict',
    })
    expect(store.rows().some((r) => r.revokedAt)).toBe(false)
    if (rotated.outcome === 'ok')
      expect((await service.rotate(rotated.refreshToken)).outcome).toBe('ok')
  })

  test('a replay after the grace window is reuse: the family is revoked, other logins untouched', async () => {
    const { store, service, tick, reuses } = setup()
    const first = await service.issueForLogin(ALICE)
    const other = await service.issueForLogin(ALICE)
    const rotated = await service.rotate(first.refreshToken)
    expect(rotated.outcome).toBe('ok')
    tick(11 * SECOND)
    expect(await service.rotate(first.refreshToken, { ip: '6.6.6.6' })).toEqual(
      {
        outcome: 'reject',
        reason: 'reuse_detected',
      },
    )
    expect(
      store
        .rows()
        .filter((r) => r.familyId === first.familyId)
        .map((r) => r.revokeReason),
    ).toEqual(['reuse_detected', 'reuse_detected'])
    expect(reuses).toEqual([
      { userId: 7, familyId: first.familyId, ip: '6.6.6.6' },
    ])
    if (rotated.outcome === 'ok')
      expect(await service.rotate(rotated.refreshToken)).toEqual({
        outcome: 'reject',
        reason: 'revoked',
      })
    expect((await service.rotate(other.refreshToken)).outcome).toBe('ok')
  })

  test('a forged or unknown token is refused without a lookup', async () => {
    const { store, service } = setup()
    const forged = mintToken(
      7,
      loadSessionConfig({ REFRESH_TOKEN_PEPPER: 'q'.repeat(48) }),
    )
    for (const raw of [undefined, '', 'garbage', forged])
      expect(await service.rotate(raw)).toEqual({
        outcome: 'reject',
        reason: 'not_found',
      })
    expect(store.calls).toEqual([])
    expect(await service.rotate(mintToken(7, config))).toEqual({
      outcome: 'reject',
      reason: 'not_found',
    })
  })

  test('a token naming another account than its row is refused', async () => {
    const { store, service } = setup()
    const issued = await service.issueForLogin(ALICE)
    store.rows()[0].userId = 8
    expect(await service.rotate(issued.refreshToken)).toEqual({
      outcome: 'reject',
      reason: 'not_found',
    })
  })

  test('an inactive or deleted user is refused and the family revoked', async () => {
    const { store, service } = setup()
    const issued = await service.issueForLogin(ALICE)
    store.users.get(7)!.status = 'deactivated'
    expect(await service.rotate(issued.refreshToken)).toEqual({
      outcome: 'reject',
      reason: 'inactive',
    })
    expect(store.rows()[0].revokeReason).toBe('deactivated')
    const bob = await service.issueForLogin(BOB)
    store.users.delete(8)
    expect(await service.rotate(bob.refreshToken)).toEqual({
      outcome: 'reject',
      reason: 'inactive',
    })
  })

  test('two refreshes racing on one token: the loser gets a conflict and adds no row', async () => {
    const { store, service } = setup()
    const issued = await service.issueForLogin(ALICE)
    store.rotate = async () => false // another request rotated it first
    expect(await service.rotate(issued.refreshToken)).toEqual({
      outcome: 'conflict',
    })
    expect(store.rows().length).toBe(1)
  })

  test('isFamilyActive: true for a live family, false once revoked or expired', async () => {
    const { service, tick } = setup()
    const issued = await service.issueForLogin(ALICE)
    expect(await service.isFamilyActive(issued.familyId)).toBe(true)
    expect(
      await service.isFamilyActive('00000000-0000-4000-8000-000000000000'),
    ).toBe(false)
    expect(await service.isFamilyActive(undefined)).toBe(false)
    tick(8 * HOUR)
    expect(await service.isFamilyActive(issued.familyId)).toBe(false)
  })

  test('logout revokes the family of the token at once; a bad token is a no-op', async () => {
    const { store, service } = setup()
    const issued = await service.issueForLogin(ALICE)
    await service.logout(issued.refreshToken)
    expect(store.rows()[0].revokeReason).toBe('logout')
    expect(await service.isFamilyActive(issued.familyId)).toBe(false)
    await service.logout('garbage')
    await service.logout(undefined)
    await service.logout(issued.refreshToken)
    expect(store.rows()[0].revokeReason).toBe('logout')
  })

  test('revokeAllForUser ends every family of the account but the one it keeps', async () => {
    const { store, service } = setup()
    const here = await service.issueForLogin(ALICE)
    const there = await service.issueForLogin(ALICE)
    const bob = await service.issueForLogin(BOB)
    expect(
      await service.revokeAllForUser(7, 'password_change', {
        exceptFamilyId: here.familyId,
      }),
    ).toBe(1)
    expect(
      await Promise.all(
        [here, there, bob].map((s) => service.isFamilyActive(s.familyId)),
      ),
    ).toEqual([true, false, true])
    expect(store.rows()[1].revokeReason).toBe('password_change')
    expect(await service.revokeAllForUser(7, 'logout_all')).toBe(1)
    expect(await service.isFamilyActive(here.familyId)).toBe(false)
    await expect(
      service.revokeAllForUser(7, 'because' as RevokeReason),
    ).rejects.toThrow(/reason/)
  })

  test('purge deletes rows expired or revoked more than 30 days ago and keeps the rest', async () => {
    const { store, service, tick } = setup()
    await service.issueForLogin(ALICE)
    const loggedOut = await service.issueForLogin(BOB)
    await service.logout(loggedOut.refreshToken)
    const remembered = await service.issueForLogin(ALICE, { remember: true })
    tick(31 * 24 * HOUR)
    const live = await service.issueForLogin(BOB)
    expect(await service.purge()).toBe(2)
    expect(store.rows().map((r) => r.familyId)).toEqual([
      remembered.familyId,
      live.familyId,
    ])
  })
})

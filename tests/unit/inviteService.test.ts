import { describe, expect, it } from 'vitest'
import { createGroup } from '#/server/groups/groupService'
import {
  INVITE_TTL_MS,
  MAX_MEMBERS,
  acceptInvite,
  createInvite,
  inviteRefusal,
  listInvites,
  revokeInvite,
} from '#/server/groups/inviteService'
import { db } from '#/server/db/client'
import { groupInvites } from '#/server/db/schema'
import { findRole } from '#/server/permissions/requirePermission'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

const tokenOf = (url: string) => url.split('/join/')[1]

describe('inviteRefusal', () => {
  const now = new Date('2026-12-20T10:00:00Z')
  it('refuses a missing, revoked or expired link', () => {
    expect(inviteRefusal(undefined, now)).toBe('not_found')
    expect(
      inviteRefusal(
        {
          revokedAt: '2026-12-20T09:00:00Z',
          expiresAt: '2026-12-27T00:00:00Z',
        },
        now,
      ),
    ).toBe('revoked')
    expect(
      inviteRefusal({ revokedAt: null, expiresAt: now.toISOString() }, now),
    ).toBe('expired')
    expect(
      inviteRefusal(
        { revokedAt: null, expiresAt: '2026-12-20T10:00:01Z' },
        now,
      ),
    ).toBeNull()
  })
})

describe('inviteService', () => {
  it('stores only a hash and lasts 7 days', async () => {
    const owner = await makeUser()
    const group = await createGroup(owner, 'Band')
    const now = new Date('2026-12-20T10:00:00Z')
    const invite = await createInvite(group.id, owner, now)
    const token = tokenOf(invite.url)
    const rows = await db.select().from(groupInvites)
    expect(rows.some((row) => row.tokenHash.includes(token))).toBe(false)
    expect(new Date(invite.expiresAt).getTime() - now.getTime()).toBe(
      INVITE_TTL_MS,
    )
  })

  it('refuses an expired link', async () => {
    const owner = await makeUser()
    const joiner = await makeUser()
    const group = await createGroup(owner, 'Band')
    const created = new Date('2026-12-01T10:00:00Z')
    const invite = await createInvite(group.id, owner, created)
    const later = new Date(created.getTime() + INVITE_TTL_MS + 1)
    await expect(
      acceptInvite(tokenOf(invite.url), joiner, later),
    ).rejects.toMatchObject({
      status: 410,
      code: 'invite_invalid',
      details: { reason: 'expired' },
    })
    expect(await findRole(joiner, group.id)).toBeNull()
  })

  it('refuses a revoked link and stops listing it', async () => {
    const owner = await makeUser()
    const joiner = await makeUser()
    const group = await createGroup(owner, 'Band')
    const invite = await createInvite(group.id, owner)
    expect((await listInvites(group.id)).map((i) => i.id)).toEqual([invite.id])
    await revokeInvite(group.id, invite.id)
    expect(await listInvites(group.id)).toEqual([])
    await expect(
      acceptInvite(tokenOf(invite.url), joiner),
    ).rejects.toMatchObject({ status: 410, details: { reason: 'revoked' } })
  })

  it('lets a person join once and treats a second join as done', async () => {
    const owner = await makeUser()
    const joiner = await makeUser()
    const group = await createGroup(owner, 'Band')
    const token = tokenOf((await createInvite(group.id, owner)).url)
    await expect(acceptInvite(token, joiner)).resolves.toEqual({
      groupId: group.id,
      alreadyMember: false,
    })
    await expect(acceptInvite(token, joiner)).resolves.toEqual({
      groupId: group.id,
      alreadyMember: true,
    })
    expect(await findRole(joiner, group.id)).toBe('member')
  })

  it(`holds at most ${MAX_MEMBERS} members`, async () => {
    const owner = await makeUser()
    const group = await createGroup(owner, 'Big group')
    const token = tokenOf((await createInvite(group.id, owner)).url)
    for (let i = 1; i < MAX_MEMBERS; i += 1)
      await acceptInvite(token, await makeUser())
    await expect(acceptInvite(token, await makeUser())).rejects.toMatchObject({
      status: 409,
      code: 'group_full',
    })
  })

  it('lets one account join three groups', async () => {
    const owner = await makeUser()
    const joiner = await makeUser()
    for (const name of ['One', 'Two', 'Three']) {
      const group = await createGroup(owner, name)
      const token = tokenOf((await createInvite(group.id, owner)).url)
      await acceptInvite(token, joiner)
      expect(await findRole(joiner, group.id)).toBe('member')
    }
  })
})

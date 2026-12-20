import { describe, expect, it } from 'vitest'
import {
  changeRole,
  createGroup,
  deleteGroup,
  leaveGroup,
  listGroups,
  listMembers,
  removeMember,
} from '#/server/groups/groupService'
import { acceptInvite, createInvite } from '#/server/groups/inviteService'
import { findRole } from '#/server/permissions/requirePermission'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

const tokenOf = (url: string) => url.split('/join/')[1]

async function groupWith(...names: string[]) {
  const owner = await makeUser('Owner')
  const group = await createGroup(owner, 'Hiking club')
  const invite = await createInvite(group.id, owner)
  const members: number[] = []
  for (const name of names) {
    const id = await makeUser(name)
    await acceptInvite(tokenOf(invite.url), id)
    members.push(id)
  }
  return { owner, group, members }
}

describe('groupService', () => {
  it('makes the creator the owner', async () => {
    const { owner, group } = await groupWith()
    expect(group).toMatchObject({ role: 'owner', memberCount: 1 })
    expect(await listGroups(owner)).toEqual([group])
  })

  it('refuses an owner who tries to leave', async () => {
    const { owner, group } = await groupWith()
    await expect(leaveGroup(owner, group.id, 'owner')).rejects.toMatchObject({
      status: 409,
      code: 'owner_must_transfer',
    })
    expect(await findRole(owner, group.id)).toBe('owner')
  })

  it('lets a member leave', async () => {
    const {
      group,
      members: [member],
    } = await groupWith('Member')
    await leaveGroup(member, group.id, 'member')
    expect(await findRole(member, group.id)).toBeNull()
  })

  it('hands the group over, keeping the old owner as an admin', async () => {
    const {
      owner,
      group,
      members: [member],
    } = await groupWith('Member')
    await changeRole(owner, group.id, member, 'owner')
    expect(await findRole(member, group.id)).toBe('owner')
    expect(await findRole(owner, group.id)).toBe('admin')
    await leaveGroup(owner, group.id, 'admin')
    expect(await findRole(owner, group.id)).toBeNull()
  })

  it('never removes the owner, and only the owner removes an admin', async () => {
    const {
      owner,
      group,
      members: [admin, otherAdmin, member],
    } = await groupWith('Admin', 'Other admin', 'Member')
    await changeRole(owner, group.id, admin, 'admin')
    await changeRole(owner, group.id, otherAdmin, 'admin')

    await expect(
      removeMember({ userId: admin, role: 'admin' }, group.id, owner),
    ).rejects.toMatchObject({ code: 'cannot_remove_owner' })
    await expect(
      removeMember({ userId: admin, role: 'admin' }, group.id, otherAdmin),
    ).rejects.toMatchObject({ code: 'cannot_remove_admin' })

    await removeMember({ userId: admin, role: 'admin' }, group.id, member)
    await removeMember({ userId: owner, role: 'owner' }, group.id, otherAdmin)
    expect((await listMembers(group.id)).map((m) => m.userId)).toEqual([
      owner,
      admin,
    ])
  })

  it('deletes the group with its members', async () => {
    const {
      owner,
      group,
      members: [member],
    } = await groupWith('Member')
    await deleteGroup(group.id)
    expect(await listGroups(owner)).toEqual([])
    expect(await findRole(member, group.id)).toBeNull()
  })
})

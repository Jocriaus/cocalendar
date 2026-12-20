import { and, asc, count, eq, gt, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/server/db/client'
import { writeTransaction } from '#/server/db/writeTransaction'
import {
  eventAttendees,
  events,
  groupInvites,
  groupMembers,
  groups,
  users,
} from '#/server/db/schema'
import { HttpError } from '#/server/http'
import { permissionsFor } from '#/server/permissions/catalogue'
import type { GroupRole, PermissionCode } from '#/server/permissions/catalogue'

export const GroupNameSchema = z.object({
  name: z
    .string({ required_error: 'Enter a group name' })
    .trim()
    .min(1, 'Enter a group name')
    .max(60, 'Use at most 60 characters'),
})

export const ChangeRoleSchema = z.object({
  role: z.enum(['owner', 'admin', 'member'], {
    errorMap: () => ({ message: 'Choose owner, admin or member' }),
  }),
})

export type GroupSummary = {
  id: number
  name: string
  role: GroupRole
  memberCount: number
}

export type GroupDetail = GroupSummary & {
  timeZone: string
  permissions: PermissionCode[]
}

export type Membership = {
  groupId: number
  name: string
  role: GroupRole
  permissions: PermissionCode[]
}

export type Member = {
  userId: number
  name: string
  email: string
  role: GroupRole
  joinedAt: string
}

const memberCounts = db
  .select({ groupId: groupMembers.groupId, memberCount: count().as('n') })
  .from(groupMembers)
  .groupBy(groupMembers.groupId)
  .as('member_counts')

const notAMember = () =>
  new HttpError(404, 'not_found', 'That person is not in this group.')

/** Creates a group with its creator as the owner. */
export async function createGroup(
  userId: number,
  name: string,
): Promise<GroupSummary> {
  return writeTransaction(async (tx) => {
    const [owner] = await tx
      .select({ timeZone: users.timeZone })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    const [group] = await tx
      .insert(groups)
      .values({ name, ownerId: userId, timeZone: owner?.timeZone ?? 'UTC' })
      .returning({ id: groups.id, name: groups.name })
    await tx
      .insert(groupMembers)
      .values({ groupId: group.id, userId, role: 'owner' })
    return { ...group, role: 'owner', memberCount: 1 }
  })
}

/** The groups a person is in, by name. */
export async function listGroups(userId: number): Promise<GroupSummary[]> {
  const rows = await db
    .select({
      id: groups.id,
      name: groups.name,
      role: groupMembers.role,
      memberCount: memberCounts.memberCount,
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .innerJoin(memberCounts, eq(memberCounts.groupId, groups.id))
    .where(eq(groupMembers.userId, userId))
    .orderBy(asc(groups.name))
  return rows
}

export async function getGroup(
  groupId: number,
  role: GroupRole,
): Promise<GroupDetail> {
  const [row] = await db
    .select({
      id: groups.id,
      name: groups.name,
      timeZone: groups.timeZone,
      memberCount: memberCounts.memberCount,
    })
    .from(groups)
    .innerJoin(memberCounts, eq(memberCounts.groupId, groups.id))
    .where(eq(groups.id, groupId))
    .limit(1)
  if (!row) throw new HttpError(404, 'not_found', 'This group does not exist.')
  return { ...row, role, permissions: permissionsFor(role) }
}

/** Each membership with its role and permission codes, for GET /user/me. */
export async function membershipsFor(userId: number): Promise<Membership[]> {
  const rows = await db
    .select({
      groupId: groups.id,
      name: groups.name,
      role: groupMembers.role,
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(asc(groups.name))
  return rows.map((row) => ({ ...row, permissions: permissionsFor(row.role) }))
}

export async function renameGroup(groupId: number, name: string) {
  await db
    .update(groups)
    .set({ name, updatedAt: new Date().toISOString() })
    .where(eq(groups.id, groupId))
}

/** Deletes the group with its members, invite links and events. */
export async function deleteGroup(groupId: number) {
  // Foreign keys are not enforced in SQLite by default, so children go first.
  await writeTransaction(async (tx) => {
    await tx
      .delete(eventAttendees)
      .where(
        inArray(
          eventAttendees.eventId,
          tx
            .select({ id: events.id })
            .from(events)
            .where(eq(events.groupId, groupId)),
        ),
      )
    await tx.delete(events).where(eq(events.groupId, groupId))
    await tx.delete(groupInvites).where(eq(groupInvites.groupId, groupId))
    await tx.delete(groupMembers).where(eq(groupMembers.groupId, groupId))
    await tx.delete(groups).where(eq(groups.id, groupId))
  })
}

export async function leaveGroup(
  userId: number,
  groupId: number,
  role: GroupRole,
) {
  if (role === 'owner')
    throw new HttpError(
      409,
      'owner_must_transfer',
      'Hand the group to another member before you leave it.',
    )
  await dropMember(groupId, userId)
}

/**
 * Takes someone out of a group and off its events still to come, which would
 * otherwise keep their time busy with no way for them to see it.
 */
async function dropMember(groupId: number, userId: number) {
  await writeTransaction(async (tx) => {
    await tx.delete(eventAttendees).where(
      and(
        eq(eventAttendees.userId, userId),
        inArray(
          eventAttendees.eventId,
          tx
            .select({ id: events.id })
            .from(events)
            .where(
              and(
                eq(events.groupId, groupId),
                gt(events.endsAt, new Date().toISOString()),
              ),
            ),
        ),
      ),
    )
    await tx
      .delete(groupMembers)
      .where(
        and(eq(groupMembers.userId, userId), eq(groupMembers.groupId, groupId)),
      )
  })
}

export async function listMembers(groupId: number): Promise<Member[]> {
  return db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: groupMembers.role,
      joinedAt: groupMembers.joinedAt,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.id))
}

async function memberRole(groupId: number, userId: number) {
  const [row] = await db
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)),
    )
    .limit(1)
  return row?.role ?? null
}

/**
 * Removes someone from the group. Nobody removes the owner, and only the
 * owner removes an admin. Removing yourself is leaving.
 */
export async function removeMember(
  actor: { userId: number; role: GroupRole },
  groupId: number,
  targetUserId: number,
) {
  if (targetUserId === actor.userId)
    return leaveGroup(actor.userId, groupId, actor.role)
  const targetRole = await memberRole(groupId, targetUserId)
  if (!targetRole) throw notAMember()
  if (targetRole === 'owner')
    throw new HttpError(
      403,
      'cannot_remove_owner',
      'The owner cannot be removed.',
    )
  if (targetRole === 'admin' && actor.role !== 'owner')
    throw new HttpError(
      403,
      'cannot_remove_admin',
      'Only the owner can remove an admin.',
    )
  await dropMember(groupId, targetUserId)
}

/**
 * Sets a member's role. Making someone the owner hands the group over: the
 * old owner stays on as an admin.
 */
export async function changeRole(
  ownerId: number,
  groupId: number,
  targetUserId: number,
  role: GroupRole,
) {
  if (targetUserId === ownerId)
    throw new HttpError(
      422,
      'cannot_change_own_role',
      'Make another member the owner to change your own role.',
    )
  await writeTransaction(async (tx) => {
    const [target] = await tx
      .select({ id: groupMembers.id })
      .from(groupMembers)
      .where(
        and(
          eq(groupMembers.groupId, groupId),
          eq(groupMembers.userId, targetUserId),
        ),
      )
      .limit(1)
    if (!target) throw notAMember()
    await tx
      .update(groupMembers)
      .set({ role })
      .where(eq(groupMembers.id, target.id))
    if (role !== 'owner') return
    await tx
      .update(groupMembers)
      .set({ role: 'admin' })
      .where(
        and(
          eq(groupMembers.groupId, groupId),
          eq(groupMembers.userId, ownerId),
        ),
      )
    await tx
      .update(groups)
      .set({ ownerId: targetUserId, updatedAt: new Date().toISOString() })
      .where(eq(groups.id, groupId))
  })
}

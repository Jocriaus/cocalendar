import { and, eq } from 'drizzle-orm'
import { db } from '#/server/db/client'
import { groupMembers } from '#/server/db/schema'
import { HttpError } from '#/server/http'
import { ROLE_PERMISSIONS } from './catalogue'
import type { GroupRole, PermissionCode } from './catalogue'

export const groupNotFound = () =>
  new HttpError(404, 'not_found', 'This group does not exist.')

export async function findRole(
  userId: number,
  groupId: number,
): Promise<GroupRole | null> {
  const [row] = await db
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.userId, userId), eq(groupMembers.groupId, groupId)),
    )
    .limit(1)
  return row?.role ?? null
}

// Non-members get 404 so group ids cannot be probed.
export async function requirePermission(
  userId: number,
  groupId: number,
  code: PermissionCode,
) {
  const role = await findRole(userId, groupId)
  if (!role) throw groupNotFound()
  if (!ROLE_PERMISSIONS[role].has(code))
    throw new HttpError(
      403,
      'permission_required',
      `This needs the permission ${code}.`,
      { permission: code, groupId },
    )
  return { role }
}

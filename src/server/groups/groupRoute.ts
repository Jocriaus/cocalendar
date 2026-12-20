import { requireUser } from '#/server/auth/requireUser'
import { HttpError } from '#/server/http'
import type { PermissionCode } from '#/server/permissions/catalogue'
import { requirePermission } from '#/server/permissions/requirePermission'

/** A positive whole-number id from the URL; anything else is not found. */
export function parseId(value: string, what = 'group') {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== value)
    throw new HttpError(404, 'not_found', `This ${what} does not exist.`)
  return id
}

/** The signed-in member of the group in the URL, holding `code`. */
export async function groupAccess(
  request: Request,
  params: Promise<{ groupId: string }>,
  code: PermissionCode,
) {
  const { userId } = await requireUser(request)
  const groupId = parseId((await params).groupId)
  const { role } = await requirePermission(userId, groupId, code)
  return { userId, groupId, role }
}

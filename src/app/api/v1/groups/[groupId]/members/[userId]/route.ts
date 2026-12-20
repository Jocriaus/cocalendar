import { groupAccess, parseId } from '#/server/groups/groupRoute'
import {
  ChangeRoleSchema,
  changeRole,
  removeMember,
} from '#/server/groups/groupService'
import { handle, readBody } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]/members/[userId]'>

export const PATCH = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(
    request,
    params,
    'GROUP.manage_roles',
  )
  const target = parseId((await params).userId, 'member')
  const { role } = await readBody(request, ChangeRoleSchema)
  await changeRole(userId, groupId, target, role)
  return Response.json({
    message: role === 'owner' ? 'Ownership handed over.' : 'Role changed.',
  })
})

export const DELETE = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId, role } = await groupAccess(
    request,
    params,
    'GROUP.remove_member',
  )
  const target = parseId((await params).userId, 'member')
  await removeMember({ userId, role }, groupId, target)
  return Response.json({ message: 'Member removed.' })
})

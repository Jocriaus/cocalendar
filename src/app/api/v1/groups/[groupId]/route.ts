import { groupAccess } from '#/server/groups/groupRoute'
import {
  GroupNameSchema,
  deleteGroup,
  getGroup,
  renameGroup,
} from '#/server/groups/groupService'
import { handle, readBody } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]'>

export const GET = handle(async (request: Request, { params }: Context) => {
  const { groupId, role } = await groupAccess(request, params, 'GROUP.view')
  return Response.json(await getGroup(groupId, role))
})

export const PATCH = handle(async (request: Request, { params }: Context) => {
  const { groupId } = await groupAccess(request, params, 'GROUP.update')
  const { name } = await readBody(request, GroupNameSchema)
  await renameGroup(groupId, name)
  return Response.json({ message: 'Group renamed.' })
})

export const DELETE = handle(async (request: Request, { params }: Context) => {
  const { groupId } = await groupAccess(request, params, 'GROUP.delete')
  await deleteGroup(groupId)
  return Response.json({ message: 'Group deleted.' })
})

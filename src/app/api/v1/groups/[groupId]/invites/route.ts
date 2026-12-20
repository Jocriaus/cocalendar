import { groupAccess } from '#/server/groups/groupRoute'
import { createInvite, listInvites } from '#/server/groups/inviteService'
import { handle } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]/invites'>

export const GET = handle(async (request: Request, { params }: Context) => {
  const { groupId } = await groupAccess(request, params, 'GROUP.invite')
  return Response.json(await listInvites(groupId))
})

export const POST = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(request, params, 'GROUP.invite')
  return Response.json(await createInvite(groupId, userId), { status: 201 })
})

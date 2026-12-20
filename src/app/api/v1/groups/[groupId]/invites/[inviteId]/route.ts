import { groupAccess, parseId } from '#/server/groups/groupRoute'
import { revokeInvite } from '#/server/groups/inviteService'
import { handle } from '#/server/http'

export const DELETE = handle(
  async (
    request: Request,
    { params }: RouteContext<'/api/v1/groups/[groupId]/invites/[inviteId]'>,
  ) => {
    const { groupId } = await groupAccess(request, params, 'GROUP.invite')
    await revokeInvite(groupId, parseId((await params).inviteId, 'invite link'))
    return Response.json({ message: 'Invite link turned off.' })
  },
)

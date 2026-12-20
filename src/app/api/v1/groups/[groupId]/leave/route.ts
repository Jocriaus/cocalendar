import { groupAccess } from '#/server/groups/groupRoute'
import { leaveGroup } from '#/server/groups/groupService'
import { handle } from '#/server/http'

export const POST = handle(
  async (
    request: Request,
    { params }: RouteContext<'/api/v1/groups/[groupId]/leave'>,
  ) => {
    const { userId, groupId, role } = await groupAccess(
      request,
      params,
      'GROUP.view',
    )
    await leaveGroup(userId, groupId, role)
    return Response.json({ message: 'You left the group.' })
  },
)

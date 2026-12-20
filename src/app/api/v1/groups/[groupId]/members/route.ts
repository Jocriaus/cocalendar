import { groupAccess } from '#/server/groups/groupRoute'
import { listMembers } from '#/server/groups/groupService'
import { handle } from '#/server/http'

export const GET = handle(
  async (
    request: Request,
    { params }: RouteContext<'/api/v1/groups/[groupId]/members'>,
  ) => {
    const { groupId } = await groupAccess(request, params, 'GROUP.view')
    return Response.json(await listMembers(groupId))
  },
)

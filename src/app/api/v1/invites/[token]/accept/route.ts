import { requireUser } from '#/server/auth/requireUser'
import { acceptInvite } from '#/server/groups/inviteService'
import { handle } from '#/server/http'

export const POST = handle(
  async (
    request: Request,
    { params }: RouteContext<'/api/v1/invites/[token]/accept'>,
  ) => {
    const { userId } = await requireUser(request)
    return Response.json(await acceptInvite((await params).token, userId))
  },
)

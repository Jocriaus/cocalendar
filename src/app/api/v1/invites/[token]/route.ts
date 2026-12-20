import { requireUser } from '#/server/auth/requireUser'
import { previewInvite } from '#/server/groups/inviteService'
import { handle } from '#/server/http'

// The person is not a member yet, so there is no permission to check: the
// link itself is the grant.
export const GET = handle(
  async (
    request: Request,
    { params }: RouteContext<'/api/v1/invites/[token]'>,
  ) => {
    const { userId } = await requireUser(request)
    return Response.json(await previewInvite((await params).token, userId))
  },
)

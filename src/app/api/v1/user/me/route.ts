import { findUser } from '#/server/auth/authService'
import { requireUser } from '#/server/auth/requireUser'
import { membershipsFor } from '#/server/groups/groupService'
import { HttpError, handle } from '#/server/http'

export const GET = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  const user = await findUser(userId)
  if (!user)
    throw new HttpError(401, 'unauthorized', 'Invalid or expired token.')
  return Response.json(
    { ...user, memberships: await membershipsFor(userId) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
})

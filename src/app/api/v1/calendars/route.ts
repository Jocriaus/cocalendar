import { requireUser } from '#/server/auth/requireUser'
import { listConnections } from '#/server/calendar/connections'
import { handle } from '#/server/http'

// The person's own connections, so a signed-in account is all this needs.
export const GET = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  return Response.json(await listConnections(userId))
})

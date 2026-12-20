import { requireUser } from '#/server/auth/requireUser'
import { disconnect, listConnections } from '#/server/calendar/connections'
import { parseProvider } from '#/server/calendar/oauth'
import { handle } from '#/server/http'

type Context = RouteContext<'/api/v1/calendars/[provider]/disconnect'>

// Deletes the stored token and the cached busy times.
export const POST = handle(async (request: Request, { params }: Context) => {
  const { userId } = await requireUser(request)
  await disconnect(userId, parseProvider((await params).provider))
  return Response.json(await listConnections(userId))
})

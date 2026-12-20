import { z } from 'zod'
import { requireUser } from '#/server/auth/requireUser'
import { parseProvider, startConnect } from '#/server/calendar/oauth'
import { handle, readBody } from '#/server/http'

type Context = RouteContext<'/api/v1/calendars/[provider]/connect'>

const ConnectSchema = z.object({ write: z.boolean().default(false) })

// Answers the provider's address; the browser goes there next. The state
// and PKCE verifier wait in a short-lived cookie for the callback.
export const POST = handle(async (request: Request, { params }: Context) => {
  const { userId } = await requireUser(request)
  const provider = parseProvider((await params).provider)
  const { write } = await readBody(request, ConnectSchema)
  const { url, cookie } = await startConnect(userId, provider, write)
  return Response.json(
    { redirect: url },
    { headers: { 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } },
  )
})

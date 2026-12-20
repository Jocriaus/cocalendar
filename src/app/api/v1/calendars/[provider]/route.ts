import { z } from 'zod'
import { requireUser } from '#/server/auth/requireUser'
import { listConnections, setAddEvents } from '#/server/calendar/connections'
import { parseProvider, startConnect } from '#/server/calendar/oauth'
import { handle, readBody } from '#/server/http'

type Context = RouteContext<'/api/v1/calendars/[provider]'>

const SettingsSchema = z.object({ addEvents: z.boolean() })

// Turns adding events to this calendar on or off. The first time it is
// turned on the provider must grant the write scope, so the answer carries
// the address to send the person to.
export const PATCH = handle(async (request: Request, { params }: Context) => {
  const { userId } = await requireUser(request)
  const provider = parseProvider((await params).provider)
  const { addEvents } = await readBody(request, SettingsSchema)
  const { needsConsent } = await setAddEvents(userId, provider, addEvents)
  if (!needsConsent) return Response.json(await listConnections(userId))
  const { url, cookie } = await startConnect(userId, provider, true)
  return Response.json(
    { redirect: url },
    { headers: { 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } },
  )
})

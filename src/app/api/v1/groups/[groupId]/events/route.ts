import {
  parseWeek,
  timeZoneOf,
} from '#/server/availability/availabilityService'
import {
  NewEventSchema,
  createEvent,
  listEvents,
} from '#/server/events/bookingService'
import { groupAccess } from '#/server/groups/groupRoute'
import { handle, readBody } from '#/server/http'
import { weekBounds } from '#/lib/timezone'

type Context = RouteContext<'/api/v1/groups/[groupId]/events'>

export const GET = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(request, params, 'GROUP.view')
  const week = parseWeek(new URL(request.url).searchParams.get('week'))
  const { from, to } = weekBounds(week, await timeZoneOf(userId))
  return Response.json(await listEvents(groupId, from, to))
})

export const POST = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(
    request,
    params,
    'EVENTS.create',
  )
  const input = await readBody(request, NewEventSchema)
  return Response.json(await createEvent(groupId, userId, input), {
    status: 201,
  })
})

import { retryCopy } from '#/server/calendar/connections'
import { readEvent } from '#/server/events/bookingService'
import { groupAccess, parseId } from '#/server/groups/groupRoute'
import { handle } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]/events/[eventId]/outside'>

// The organizer tries again to add an event to their outside calendar.
export const POST = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(
    request,
    params,
    'EVENTS.create',
  )
  const eventId = parseId((await params).eventId, 'event')
  await retryCopy(userId, groupId, eventId)
  return Response.json(await readEvent(eventId))
})

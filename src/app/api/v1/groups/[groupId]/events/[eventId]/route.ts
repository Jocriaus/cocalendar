import { cancelEvent } from '#/server/events/bookingService'
import { groupAccess, parseId } from '#/server/groups/groupRoute'
import { handle } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]/events/[eventId]'>

// The organizer cancels with EVENTS.cancel_own; anyone else's event also
// needs EVENTS.cancel_any, checked in cancelEvent.
export const DELETE = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(
    request,
    params,
    'EVENTS.cancel_own',
  )
  const eventId = parseId((await params).eventId, 'event')
  await cancelEvent(userId, groupId, eventId)
  return Response.json({ message: 'Event cancelled.' })
})

import {
  parseWeek,
  timeZoneOf,
} from '#/server/availability/availabilityService'
import { requireUser } from '#/server/auth/requireUser'
import { listOwnEvents } from '#/server/events/bookingService'
import { handle } from '#/server/http'
import { weekBounds } from '#/lib/timezone'

// The events the signed-in person is going to, across their groups.
export const GET = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  const week = parseWeek(new URL(request.url).searchParams.get('week'))
  const { from, to } = weekBounds(week, await timeZoneOf(userId))
  return Response.json(await listOwnEvents(userId, from, to))
})

import {
  groupAvailability,
  parseWeek,
  timeZoneOf,
} from '#/server/availability/availabilityService'
import { groupAccess } from '#/server/groups/groupRoute'
import { handle } from '#/server/http'

type Context = RouteContext<'/api/v1/groups/[groupId]/availability'>

// Busy blocks only: start and end times, never what they are.
export const GET = handle(async (request: Request, { params }: Context) => {
  const { userId, groupId } = await groupAccess(request, params, 'GROUP.view')
  const week = parseWeek(new URL(request.url).searchParams.get('week'))
  return Response.json(
    await groupAvailability(groupId, week, await timeZoneOf(userId)),
  )
})

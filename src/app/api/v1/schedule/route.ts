import { requireUser } from '#/server/auth/requireUser'
import { handle, readBody } from '#/server/http'
import {
  ScheduleEntrySchema,
  addEntry,
  listEntries,
} from '#/server/schedule/scheduleService'

// A person's own schedule, so a signed-in account is all these need.
export const GET = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  return Response.json(await listEntries(userId))
})

export const POST = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  const entry = await readBody(request, ScheduleEntrySchema)
  return Response.json(await addEntry(userId, entry), { status: 201 })
})

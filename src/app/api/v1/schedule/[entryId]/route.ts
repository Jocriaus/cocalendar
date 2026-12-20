import { requireUser } from '#/server/auth/requireUser'
import { parseId } from '#/server/groups/groupRoute'
import { handle, readBody } from '#/server/http'
import {
  ScheduleEntrySchema,
  deleteEntry,
  editEntries,
} from '#/server/schedule/scheduleService'

type Context = RouteContext<'/api/v1/schedule/[entryId]'>

// Only the person's own entries are found; anyone else's answers 404.
export const PATCH = handle(async (request: Request, { params }: Context) => {
  const { userId } = await requireUser(request)
  const entryId = parseId((await params).entryId, 'schedule entry')
  const entries = await readBody(request, ScheduleEntrySchema)
  return Response.json(await editEntries(userId, entryId, entries))
})

export const DELETE = handle(async (request: Request, { params }: Context) => {
  const { userId } = await requireUser(request)
  const entryId = parseId((await params).entryId, 'schedule entry')
  await deleteEntry(userId, entryId)
  return Response.json({ message: 'Entry deleted.' })
})

import { requireUser } from '#/server/auth/requireUser'
import {
  GroupNameSchema,
  createGroup,
  listGroups,
} from '#/server/groups/groupService'
import { handle, readBody } from '#/server/http'

// Not tied to one group, so a signed-in account is all these need.
export const GET = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  return Response.json(await listGroups(userId))
})

export const POST = handle(async (request: Request) => {
  const { userId } = await requireUser(request)
  const { name } = await readBody(request, GroupNameSchema)
  return Response.json(await createGroup(userId, name), { status: 201 })
})

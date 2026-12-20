import { ChangePasswordSchema, authService } from '#/server/auth/authService'
import { requireUser } from '#/server/auth/requireUser'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  const { userId, familyId } = await requireUser(request)
  const input = await readBody(request, ChangePasswordSchema)
  return Response.json(
    await authService.changePassword(userId, input, familyId),
  )
})

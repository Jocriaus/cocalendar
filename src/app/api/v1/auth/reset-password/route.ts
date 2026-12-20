import { ResetPasswordSchema, authService } from '#/server/auth/authService'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  const input = await readBody(request, ResetPasswordSchema)
  return Response.json(await authService.resetPassword(input))
})

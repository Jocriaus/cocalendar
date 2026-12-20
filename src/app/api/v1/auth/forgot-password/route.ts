import { ForgotPasswordSchema, authService } from '#/server/auth/authService'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  const { email } = await readBody(request, ForgotPasswordSchema)
  return Response.json(await authService.forgotPassword(email))
})

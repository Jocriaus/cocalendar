import { LoginSchema, authService } from '#/server/auth/authService'
import { cookieRoute, meta, tokenResponse } from '#/server/auth/routeHelpers'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  const input = await readBody(request, LoginSchema)
  const result = await authService.login(input, meta(request))
  return tokenResponse(result.body, result.refresh)
})

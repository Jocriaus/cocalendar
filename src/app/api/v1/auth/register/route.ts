import { RegisterSchema, authService } from '#/server/auth/authService'
import { cookieRoute, meta, tokenResponse } from '#/server/auth/routeHelpers'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  const input = await readBody(request, RegisterSchema)
  const result = await authService.register(input, meta(request))
  return tokenResponse(result.body, result.refresh, 201)
})

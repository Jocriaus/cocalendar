import { authService } from '#/server/auth/authService'
import { cookieRoute } from '#/server/auth/routeHelpers'
import { clearRefreshCookie, readRefreshCookie } from '#/server/auth/sessions'
import { handle } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  await authService.logout(readRefreshCookie(request))
  const headers = new Headers()
  clearRefreshCookie(headers)
  return Response.json({ message: 'Signed out on this device.' }, { headers })
})

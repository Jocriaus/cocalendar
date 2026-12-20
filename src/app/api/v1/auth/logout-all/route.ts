import { authService } from '#/server/auth/authService'
import { requireUser } from '#/server/auth/requireUser'
import { cookieRoute } from '#/server/auth/routeHelpers'
import { clearRefreshCookie } from '#/server/auth/sessions'
import { handle } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  const { userId } = await requireUser(request)
  await authService.logoutAll(userId)
  const headers = new Headers()
  clearRefreshCookie(headers)
  return Response.json({ message: 'Signed out on every device.' }, { headers })
})

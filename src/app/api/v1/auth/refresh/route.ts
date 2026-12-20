import { authService } from '#/server/auth/authService'
import { cookieRoute, meta } from '#/server/auth/routeHelpers'
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from '#/server/auth/sessions'
import { handle } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  const result = await authService.refresh(
    readRefreshCookie(request),
    meta(request),
  )
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (result.cookie === 'set' && result.refresh)
    setRefreshCookie(headers, result.refresh.token, result.refresh.expiresAt)
  if (result.cookie === 'clear') clearRefreshCookie(headers)
  return Response.json(result.body, { status: result.status, headers })
})

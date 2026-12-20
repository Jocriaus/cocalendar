import { env } from '#/lib/env'
import { clientIp } from '#/server/http'
import { assertCookieRoute } from './csrfGuard'
import { setRefreshCookie } from './sessions'

export const meta = (request: Request) => ({
  ip: clientIp(request),
  userAgent: request.headers.get('user-agent'),
})

export const cookieRoute = (request: Request) =>
  assertCookieRoute(request, env.APP_URL)

// Answers that carry a token are never cached.
export const tokenResponse = (
  body: unknown,
  refresh?: { token: string; expiresAt: Date },
  status = 200,
) => {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (refresh) setRefreshCookie(headers, refresh.token, refresh.expiresAt)
  return Response.json(body, { status, headers })
}

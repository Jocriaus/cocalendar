import { env } from '#/lib/env'
import { loadSessionConfig } from './refreshRules'
import { createRefreshSessionService } from './refreshSessionService'
import { drizzleSessionStore } from './refreshSessionStore'

export const sessionConfig = loadSessionConfig(process.env)

export const sessions = createRefreshSessionService({
  store: drizzleSessionStore,
  config: sessionConfig,
  onReuse: async ({ userId, familyId }) => {
    console.warn(
      `Refresh token reuse: user ${userId}, family ${familyId}; family revoked.`,
    )
  },
})

// Sent only to the auth routes.
export const REFRESH_COOKIE_PATH = '/api/v1/auth'

const cookieAttributes = (expires?: Date) =>
  [
    `Path=${REFRESH_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Strict',
    sessionConfig.secureCookie ? 'Secure' : null,
    expires ? `Expires=${expires.toUTCString()}` : null,
  ]
    .filter(Boolean)
    .join('; ')

export const setRefreshCookie = (
  headers: Headers,
  token: string,
  expiresAt: Date,
) =>
  headers.append(
    'Set-Cookie',
    `${sessionConfig.cookieName}=${token}; ${cookieAttributes(expiresAt)}`,
  )

export const clearRefreshCookie = (headers: Headers) =>
  headers.append(
    'Set-Cookie',
    `${sessionConfig.cookieName}=; ${cookieAttributes(new Date(0))}; Max-Age=0`,
  )

export const readRefreshCookie = (request: Request): string | undefined => {
  const header = request.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === sessionConfig.cookieName) return rest.join('=')
  }
  return undefined
}

export const jwtSecret = () => env.JWT_SECRET

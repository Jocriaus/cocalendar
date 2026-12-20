import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { env } from '#/lib/env'
import { sessionConfig } from '#/server/auth/sessions'
import { db } from '#/server/db/client'
import { users } from '#/server/db/schema'
import { HttpError } from '#/server/http'
import { saveConnection } from './connections'
import {
  PROVIDER_LABELS,
  isAvailable,
  isProviderName,
  providerFor,
} from './provider'
import type { ProviderName } from './provider'
import { openText, sealText } from './tokenCrypto'

const COOKIE_PATH = '/api/v1/calendars'
const TTL_MS = 10 * 60 * 1000

export const OAUTH_COOKIE = sessionConfig.secureCookie
  ? '__Secure-cocal_oauth'
  : 'cocal_oauth'

/** A connection that has gone to the provider and not come back yet. */
type Pending = {
  userId: number
  provider: ProviderName
  state: string
  verifier: string
  write: boolean
  expiresAt: number
}

export function parseProvider(value: string): ProviderName {
  if (!isProviderName(value))
    throw new HttpError(
      404,
      'not_found',
      'This calendar provider is not offered.',
    )
  return value
}

export const redirectUri = (provider: ProviderName) =>
  `${env.APP_URL}/api/v1/calendars/${provider}/callback`

// Lax, not Strict: the provider sends the person back from its own site.
export const oauthCookie = (value: string, maxAgeSeconds: number) =>
  [
    `${OAUTH_COOKIE}=${value}`,
    `Path=${COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    sessionConfig.secureCookie ? 'Secure' : null,
    `Max-Age=${maxAgeSeconds}`,
  ]
    .filter(Boolean)
    .join('; ')

export const clearOauthCookie = () => oauthCookie('', 0)

export function readOauthCookie(request: Request) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === OAUTH_COOKIE) return rest.join('=')
  }
  return undefined
}

/**
 * The address that sends the signed-in person to the provider, and the
 * cookie that holds the state and PKCE verifier until they come back. The
 * cookie is sealed, so it cannot be read or changed in the browser.
 */
export async function startConnect(
  userId: number,
  provider: ProviderName,
  write: boolean,
  now = Date.now(),
) {
  if (!isAvailable(provider))
    throw new HttpError(
      503,
      'provider_not_configured',
      `${PROVIDER_LABELS[provider]} cannot be connected yet.`,
    )
  const [user] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  const pending: Pending = {
    userId,
    provider,
    state: randomBytes(24).toString('base64url'),
    verifier: randomBytes(32).toString('base64url'),
    write,
    expiresAt: now + TTL_MS,
  }
  const calendar = providerFor(provider)
  const url = calendar.authorizeUrl({
    state: pending.state,
    codeChallenge: createHash('sha256')
      .update(pending.verifier)
      .digest('base64url'),
    redirectUri: redirectUri(provider),
    scopes: calendar.scopes(write),
    loginHint: user?.email ?? '',
  })
  return {
    url,
    cookie: oauthCookie(sealText(JSON.stringify(pending)), TTL_MS / 1000),
  }
}

const sameText = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

const startOver = (code: string) =>
  new HttpError(
    400,
    code,
    'That connection did not start here or took too long. Try connecting again.',
  )

/** Checks the provider's answer against the cookie the connect step set. */
export function checkCallback(
  provider: ProviderName,
  cookie: string | undefined,
  query: URLSearchParams,
  now = Date.now(),
) {
  if (query.get('error'))
    throw new HttpError(
      400,
      'calendar_denied',
      `${PROVIDER_LABELS[provider]} was not connected.`,
    )
  if (!cookie) throw startOver('oauth_state_missing')
  let pending: Pending
  try {
    pending = JSON.parse(openText(cookie)) as Pending
  } catch {
    throw startOver('oauth_state_invalid')
  }
  if (pending.provider !== provider || pending.expiresAt < now)
    throw startOver('oauth_state_invalid')
  if (!sameText(query.get('state') ?? '', pending.state))
    throw startOver('oauth_state_mismatch')
  const code = query.get('code')
  if (!code) throw startOver('oauth_code_missing')
  return { ...pending, code }
}

/** Finishes a connection: checks the answer, gets the token and stores it. */
export async function finishConnect(
  provider: ProviderName,
  cookie: string | undefined,
  query: URLSearchParams,
) {
  const pending = checkCallback(provider, cookie, query)
  const calendar = providerFor(provider)
  const grant = await calendar.exchangeCode({
    code: pending.code,
    codeVerifier: pending.verifier,
    redirectUri: redirectUri(provider),
    scopes: calendar.scopes(pending.write),
  })
  await saveConnection(pending.userId, provider, grant, pending.write)
  return pending
}

/**
 * Refresh-session rules, pure (no database, no clock of their own): the
 * settings, the token format, its hash, the expiry of a session, and what a
 * refresh attempt with a given row means. Times are UTC.
 *
 *   token   v1.<userId>.<48 random bytes, base64url>.<mac>
 *           The mac is a short HMAC over the rest, so a token whose id was
 *           edited names no one, and no lookup is needed to know that.
 *   stored  only HMAC-SHA256(REFRESH_TOKEN_PEPPER, token) in hex: a database
 *           dump yields no usable token, and changing the pepper signs
 *           everyone out.
 *   expiry  min(now + idle limit, session start + absolute cap), by the
 *           "remember me" pair.
 */
import crypto from 'node:crypto'
import { z } from 'zod'

const TOKEN_VERSION = 'v1'
const RANDOM_BYTES = 48
const MAC_LENGTH = 16 // base64url characters: 96 bits
const MIN_PEPPER_LENGTH = 32
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

// An unset or blank variable counts as absent so the default applies.
const text = <S extends z.ZodTypeAny>(schema: S) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined),
    schema,
  )
const positive = (fallback: number) =>
  text(z.coerce.number().positive().default(fallback))

const schema = z.object({
  REFRESH_TOKEN_PEPPER: text(
    z
      .string({
        required_error:
          'REFRESH_TOKEN_PEPPER is required: it keys the refresh token hashes.',
      })
      .min(
        MIN_PEPPER_LENGTH,
        `REFRESH_TOKEN_PEPPER must be at least ${MIN_PEPPER_LENGTH} characters.`,
      ),
  ),
  REFRESH_TOKEN_IDLE_HOURS_STANDARD: positive(8),
  REFRESH_TOKEN_IDLE_HOURS_EXTENDED: positive(168),
  REFRESH_TOKEN_DAYS_STANDARD: positive(1),
  REFRESH_TOKEN_DAYS_EXTENDED: positive(30),
  REFRESH_TOKEN_REUSE_GRACE_SECONDS: text(
    z.coerce.number().nonnegative().default(10),
  ),
  ACCESS_TOKEN_MINUTES: positive(10),
  NODE_ENV: z.string().optional(),
})

/** The session settings from an env object. */
export const loadSessionConfig = (
  env: Record<string, string | undefined> = process.env,
) => {
  const parsed = schema.safeParse(env)
  if (!parsed.success) {
    throw new Error(
      `Invalid session configuration: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
    )
  }
  const e = parsed.data
  return Object.freeze({
    pepper: e.REFRESH_TOKEN_PEPPER,
    idleHours: Object.freeze({
      standard: e.REFRESH_TOKEN_IDLE_HOURS_STANDARD,
      extended: e.REFRESH_TOKEN_IDLE_HOURS_EXTENDED,
    }),
    absoluteDays: Object.freeze({
      standard: e.REFRESH_TOKEN_DAYS_STANDARD,
      extended: e.REFRESH_TOKEN_DAYS_EXTENDED,
    }),
    graceSeconds: e.REFRESH_TOKEN_REUSE_GRACE_SECONDS,
    accessMinutes: e.ACCESS_TOKEN_MINUTES,
    // The __Secure- prefix makes browsers refuse the cookie unless it is
    // Secure, which it is in production.
    cookieName: e.NODE_ENV === 'production' ? '__Secure-cocal_rt' : 'cocal_rt',
    secureCookie: e.NODE_ENV === 'production',
  })
}

export type SessionConfig = ReturnType<typeof loadSessionConfig>

/** The parts of a refresh-session row the rules read (UTC ISO text). */
export type SessionRowFacts = {
  revokedAt: string | null
  rotatedAt: string | null
  expiresAt: string
}

/** What a refresh attempt means; see decideRefresh. */
export type RefreshDecision =
  | { outcome: 'ok' }
  | { outcome: 'conflict' }
  | { outcome: 'reuse' }
  | { outcome: 'reject'; reason: 'not_found' | 'revoked' | 'expired' }

type PepperConfig = Pick<SessionConfig, 'pepper'>

const hmac = (pepper: string, purpose: string, value: string) =>
  crypto.createHmac('sha256', pepper).update(`${purpose}|${value}`)

const macOf = (body: string, config: PepperConfig) =>
  hmac(config.pepper, 'refresh-mac', body)
    .digest('base64url')
    .slice(0, MAC_LENGTH)

const ACCOUNT_ID = /^[1-9]\d{0,15}$/

/** A new refresh token for an account. Only its hash is ever stored. */
export const mintToken = (
  userId: number | string,
  config: PepperConfig,
): string => {
  if (!ACCOUNT_ID.test(String(userId)) || !Number.isSafeInteger(Number(userId)))
    throw new Error('mintToken: the account id must be a positive integer.')
  const body = `${TOKEN_VERSION}.${Number(userId)}.${crypto.randomBytes(RANDOM_BYTES).toString('base64url')}`
  return `${body}.${macOf(body, config)}`
}

/** What refresh_sessions.token_hash holds for a token: 64 hex characters. */
export const hashToken = (raw: string, config: PepperConfig): string =>
  hmac(config.pepper, 'refresh-hash', raw).digest('hex')

/** The account a token names when its format and mac check out, else null. */
export const parseToken = (
  raw: unknown,
  config: PepperConfig,
): { userId: number } | null => {
  if (typeof raw !== 'string') return null
  const parts = raw.split('.')
  if (parts.length !== 4) return null
  const [version, userId, random, mac] = parts
  if (
    version !== TOKEN_VERSION ||
    !ACCOUNT_ID.test(userId) ||
    mac.length !== MAC_LENGTH
  )
    return null
  if (Buffer.from(random, 'base64url').length !== RANDOM_BYTES) return null
  const expected = Buffer.from(macOf(`${version}.${userId}.${random}`, config))
  const given = Buffer.from(mac)
  if (
    given.length !== expected.length ||
    !crypto.timingSafeEqual(given, expected)
  )
    return null
  return { userId: Number(userId) }
}

const instant = (value: Date | string): Date =>
  value instanceof Date ? value : new Date(value)

/** When a session row expires: the idle limit from now, never past the cap. */
export const expiryFor = (
  {
    now,
    sessionStartedAt,
    remember,
  }: {
    now: Date | string
    sessionStartedAt: Date | string
    remember: boolean
  },
  config: SessionConfig,
): Date => {
  const pair = remember ? 'extended' : 'standard'
  const idle = instant(now).getTime() + config.idleHours[pair] * HOUR_MS
  const cap =
    instant(sessionStartedAt).getTime() + config.absoluteDays[pair] * DAY_MS
  return new Date(Math.min(idle, cap))
}

/**
 * What a refresh with this row means, checked in this order:
 *   reject    no row, or the family was revoked, or it expired: 401, cookie
 *             cleared. A revoked family raises no reuse alarm.
 *   conflict  the row was rotated within the grace window: another tab
 *             refreshed at the same moment; 409, the cookie is left alone.
 *   reuse     the row was rotated earlier than that: the token was copied;
 *             the family is revoked.
 *   ok        refresh: a new row, this one marked rotated.
 */
export const decideRefresh = (
  row: SessionRowFacts | null | undefined,
  now: Date | string,
  graceSeconds: number,
): RefreshDecision => {
  if (!row) return { outcome: 'reject', reason: 'not_found' }
  if (row.revokedAt) return { outcome: 'reject', reason: 'revoked' }
  const at = instant(now).getTime()
  if (row.rotatedAt) {
    return at - instant(row.rotatedAt).getTime() <= graceSeconds * 1000
      ? { outcome: 'conflict' }
      : { outcome: 'reuse' }
  }
  if (instant(row.expiresAt).getTime() <= at)
    return { outcome: 'reject', reason: 'expired' }
  return { outcome: 'ok' }
}

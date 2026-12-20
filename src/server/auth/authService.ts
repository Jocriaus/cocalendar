import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { env } from '#/lib/env'
import { db } from '#/server/db/client'
import { users } from '#/server/db/schema'
import { HttpError } from '#/server/http'
import { signAccessToken } from './accessToken'
import { canSendMail, sendMail } from './mailer'
import { hashPassword, passwordSchema, verifyPassword } from './password'
import {
  RESET_TTL_MS,
  hashResetToken,
  mintResetToken,
  resetRefusal,
} from './passwordReset'
import { LIMITS, createRateLimiter } from './rateLimit'
import { sessionConfig, sessions } from './sessions'
import { drizzleRateLimitStore, resetStore } from './stores'

const limiter = createRateLimiter(drizzleRateLimitStore)

const email = z
  .string({ required_error: 'Enter your email' })
  .trim()
  .toLowerCase()
  .min(1, 'Enter your email')
  .max(254, 'That email is too long')
  .email('Enter a valid email')

const timeZone = z
  .string()
  .trim()
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value })
      return true
    } catch {
      return false
    }
  }, 'Unknown time zone')

export const RegisterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name')
    .max(80, 'Use at most 80 characters'),
  email,
  password: passwordSchema,
  timeZone: timeZone.default('UTC'),
})

export const LoginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean().default(false),
})

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: passwordSchema,
})

export const ForgotPasswordSchema = z.object({ email })

export const ResetPasswordSchema = z.object({
  token: z.string().min(1, 'This reset link is not complete'),
  newPassword: passwordSchema,
})

type Meta = { ip: string; userAgent: string | null }

export type PublicUser = {
  id: number
  name: string
  email: string
  timeZone: string
}

const toPublic = (row: typeof users.$inferSelect): PublicUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  timeZone: row.timeZone,
})

const accessFor = (userId: number, familyId: string, signedInAt: Date) => {
  const { token, expiresIn } = signAccessToken(userId, familyId, {
    secret: env.JWT_SECRET,
    minutes: sessionConfig.accessMinutes,
    signedInAt,
  })
  return { accessToken: token, access_expires_in: expiresIn }
}

const findByEmail = async (address: string) => {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.email, address))
    .limit(1)
  return row ?? null
}

export const findUser = async (id: number) => {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  return row ? toPublic(row) : null
}

// Compared when the email is unknown, so a miss takes as long as a hit.
const DUMMY_HASH =
  '$2b$12$AGqHRDBm0cSYVYnB6hc7oeSwybiOK0VI9zyf/PlJ8wt/O5bYss19C'

const issue = async (
  user: typeof users.$inferSelect,
  remember: boolean,
  meta: Meta,
) => {
  const session = await sessions.issueForLogin(user, { remember, ...meta })
  return {
    refresh: { token: session.refreshToken, expiresAt: session.expiresAt },
    body: {
      ...accessFor(user.id, session.familyId, session.sessionStartedAt),
      user: toPublic(user),
    },
  }
}

export const authService = {
  async register(input: z.infer<typeof RegisterSchema>, meta: Meta) {
    if (await findByEmail(input.email))
      throw new HttpError(
        409,
        'email_taken',
        'An account with this email already exists.',
      )
    const [user] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        timeZone: input.timeZone,
      })
      .returning()
    return issue(user, false, meta)
  },

  async login(input: z.infer<typeof LoginSchema>, meta: Meta) {
    const allowed = await limiter.consume(
      `login:${input.email}:${meta.ip}`,
      LIMITS.login.limit,
      LIMITS.login.windowMs,
    )
    if (!allowed)
      throw new HttpError(
        429,
        'rate_limited',
        'Too many sign-in attempts. Wait 15 minutes and try again.',
      )
    const user = await findByEmail(input.email)
    const ok = await verifyPassword(
      input.password,
      user?.passwordHash ?? DUMMY_HASH,
    )
    if (!user || !ok || user.status !== 'active')
      throw new HttpError(
        401,
        'invalid_credentials',
        'Wrong email or password.',
      )
    return issue(user, input.remember, meta)
  },

  /** 200 with a new cookie, 409 with the cookie untouched, or 401 clearing it. */
  async refresh(raw: string | undefined, meta: Meta) {
    const result = await sessions.rotate(raw, meta)
    if (result.outcome === 'conflict')
      return {
        cookie: 'keep' as const,
        status: 409,
        body: {
          status: 409,
          code: 'REFRESH_IN_PROGRESS',
          message: 'Another tab is refreshing.',
        },
      }
    if (result.outcome === 'reject')
      return {
        cookie: 'clear' as const,
        status: 401,
        body: {
          status: 401,
          code: 'unauthorized',
          message: 'Invalid or expired token.',
        },
      }
    return {
      cookie: 'set' as const,
      status: 200,
      refresh: { token: result.refreshToken, expiresAt: result.expiresAt },
      body: accessFor(result.user.id, result.familyId, result.sessionStartedAt),
    }
  },

  logout: (raw: string | undefined) => sessions.logout(raw),

  logoutAll: (userId: number) =>
    sessions.revokeAllForUser(userId, 'logout_all'),

  /** Keeps the session making the change and ends the account's others. */
  async changePassword(
    userId: number,
    input: z.infer<typeof ChangePasswordSchema>,
    keepFamilyId: string,
  ) {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (
      !user ||
      !(await verifyPassword(input.currentPassword, user.passwordHash))
    )
      throw new HttpError(
        422,
        'wrong_password',
        'Your current password is not correct.',
        {
          errors: [
            {
              path: 'currentPassword',
              message: 'Your current password is not correct.',
            },
          ],
        },
      )
    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(input.newPassword),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, userId))
    await sessions.revokeAllForUser(userId, 'password_change', {
      exceptFamilyId: keepFamilyId,
    })
    return { message: 'Password changed. Your other devices were signed out.' }
  },

  /** Answers the same for known and unknown emails. */
  async forgotPassword(address: string) {
    if (!canSendMail())
      throw new HttpError(
        503,
        'mail_unavailable',
        'Reset by email is not available yet.',
      )
    const message = {
      message: 'If that email has an account, a reset link is on its way.',
    }
    const allowed = await limiter.consume(
      `reset:${address}`,
      LIMITS.passwordReset.limit,
      LIMITS.passwordReset.windowMs,
    )
    if (!allowed) return message
    const user = await findByEmail(address)
    if (!user || user.status !== 'active') return message

    const token = mintResetToken()
    await resetStore.insert(
      user.id,
      hashResetToken(token, sessionConfig.pepper),
      new Date(Date.now() + RESET_TTL_MS).toISOString(),
    )
    const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`
    await sendMail({
      to: user.email,
      subject: 'Reset your CoCalendar password',
      text: [
        `Hi ${user.name},`,
        '',
        'Someone asked to reset the password of your CoCalendar account. Open this link within 30 minutes to choose a new one:',
        link,
        '',
        'If it was not you, ignore this email. Your password stays the same.',
      ].join('\n'),
    })
    return message
  },

  /** Sets the new password and ends every session of the account. */
  async resetPassword(input: z.infer<typeof ResetPasswordSchema>) {
    const row = await resetStore.findByHash(
      hashResetToken(input.token, sessionConfig.pepper),
    )
    const refusal = resetRefusal(row, new Date())
    if (refusal || !row)
      throw new HttpError(
        410,
        'reset_link_invalid',
        refusal === 'expired'
          ? 'This reset link has expired. Ask for a new one.'
          : 'This reset link was already used or is not valid. Ask for a new one.',
      )
    if (!(await resetStore.markUsed(row.id, new Date().toISOString())))
      throw new HttpError(
        410,
        'reset_link_invalid',
        'This reset link was already used. Ask for a new one.',
      )
    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(input.newPassword),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, row.userId))
    await sessions.revokeAllForUser(row.userId, 'password_reset')
    return { message: 'Password changed. Sign in with your new password.' }
  },
}

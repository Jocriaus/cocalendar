/**
 * Refresh sessions: the one place a session is issued, rotated and ended.
 * There is no family cache: on Vercel each request may run on a different
 * machine, so a memory cache is never shared, and the 10-minute access token
 * already bounds how stale an answer can be.
 *
 * The rules are pure, in refreshRules.ts. The table is reached only through a
 * store, which the unit tests replace with an in-memory one.
 */
import crypto from 'node:crypto'
import {
  decideRefresh,
  expiryFor,
  hashToken,
  mintToken,
  parseToken,
} from './refreshRules'
import type { SessionConfig } from './refreshRules'
import type {
  NewSessionRow,
  RefreshSessionStore,
  SessionUser,
} from './refreshSessionStore'

const RETENTION_DAYS = 30
const DAY_MS = 86_400_000
const USER_AGENT_LENGTH = 255
const IP_LENGTH = 64

const REASONS = [
  'logout',
  'logout_all',
  'password_change',
  'password_reset',
  'deactivated',
  'reuse_detected',
] as const
export type RevokeReason = (typeof REASONS)[number]
export const REVOKE_REASONS: readonly RevokeReason[] = Object.freeze([
  ...REASONS,
])

export type RotateResult =
  | {
      outcome: 'ok'
      refreshToken: string
      familyId: string
      remember: boolean
      sessionStartedAt: Date
      expiresAt: Date
      user: SessionUser
    }
  | { outcome: 'conflict' }
  | {
      outcome: 'reject'
      reason:
        'not_found' | 'revoked' | 'expired' | 'reuse_detected' | 'inactive'
    }

/** A session just issued: the raw refresh token goes in the cookie only. */
export type IssuedSession = {
  refreshToken: string
  familyId: string
  remember: boolean
  sessionStartedAt: Date
  expiresAt: Date
}

export type RefreshSessionService = ReturnType<
  typeof createRefreshSessionService
>

const cut = (value: unknown, length: number): string | null =>
  value === undefined || value === null || value === ''
    ? null
    : String(value).slice(0, length)

export type RefreshSessionDeps = {
  store: RefreshSessionStore
  config: SessionConfig
  now?: () => Date
  onReuse?: (event: {
    userId: number
    familyId: string
    ip: string | null
  }) => Promise<void>
}

export const createRefreshSessionService = ({
  store,
  config,
  now = () => new Date(),
  onReuse = async () => {},
}: RefreshSessionDeps) => {
  const assertReason = (reason: string) => {
    if (!(REVOKE_REASONS as readonly string[]).includes(reason))
      throw new Error(`Unknown session revoke reason: ${reason}`)
  }

  const newRow = ({
    userId,
    familyId,
    raw,
    remember,
    sessionStartedAt,
    at,
    ip,
    userAgent,
  }: {
    userId: number
    familyId: string
    raw: string
    remember: boolean
    sessionStartedAt: Date | string
    at: Date
    ip: unknown
    userAgent: unknown
  }): NewSessionRow => ({
    userId,
    familyId,
    tokenHash: hashToken(raw, config),
    remember,
    sessionStartedAt: new Date(sessionStartedAt).toISOString(),
    expiresAt: expiryFor(
      { now: at, sessionStartedAt, remember },
      config,
    ).toISOString(),
    ip: cut(ip, IP_LENGTH),
    userAgent: cut(userAgent, USER_AGENT_LENGTH),
  })

  const service = {
    config,

    /** A new session (family) for a user who has just proved who they are. */
    async issueForLogin(
      user: { id: number },
      {
        remember = false,
        ip = null,
        userAgent = null,
      }: {
        remember?: boolean
        ip?: string | null
        userAgent?: string | null
      } = {},
    ): Promise<IssuedSession> {
      const at = now()
      const raw = mintToken(user.id, config)
      const familyId = crypto.randomUUID()
      await store.insert(
        newRow({
          userId: user.id,
          familyId,
          raw,
          remember,
          sessionStartedAt: at,
          at,
          ip,
          userAgent,
        }),
      )
      return {
        refreshToken: raw,
        familyId,
        remember,
        sessionStartedAt: at,
        expiresAt: expiryFor(
          { now: at, sessionStartedAt: at, remember },
          config,
        ),
      }
    },

    /** A refresh with the cookie's token. */
    async rotate(
      raw: unknown,
      {
        ip = null,
        userAgent = null,
      }: { ip?: string | null; userAgent?: string | null } = {},
    ): Promise<RotateResult> {
      const named = parseToken(raw, config)
      if (!named) return { outcome: 'reject', reason: 'not_found' }

      // parseToken returned non-null, which only happens for a string.
      const found = await store.findByHash(hashToken(raw as string, config))
      if (found && found.userId !== named.userId)
        return { outcome: 'reject', reason: 'not_found' }

      const at = now()
      const decision = decideRefresh(found, at, config.graceSeconds)
      if (decision.outcome === 'reject' || decision.outcome === 'conflict')
        return decision
      // decideRefresh rejects a missing row, so past this point it exists.
      const row = found!
      if (decision.outcome === 'reuse') {
        await service.revokeFamily(row.familyId, 'reuse_detected')
        await onReuse({
          userId: row.userId,
          familyId: row.familyId,
          ip: cut(ip, IP_LENGTH),
        })
        return { outcome: 'reject', reason: 'reuse_detected' }
      }

      const user = await store.findUser(row.userId)
      if (!user || user.status !== 'active') {
        await service.revokeFamily(row.familyId, 'deactivated')
        return { outcome: 'reject', reason: 'inactive' }
      }

      const remember = row.remember
      const fresh = mintToken(row.userId, config)
      const rotated = await store.rotate(
        row.id,
        at.toISOString(),
        newRow({
          userId: row.userId,
          familyId: row.familyId,
          raw: fresh,
          remember,
          sessionStartedAt: row.sessionStartedAt,
          at,
          ip,
          userAgent,
        }),
      )
      // Only one of two requests racing on the same token rotates it.
      if (!rotated) return { outcome: 'conflict' }

      return {
        outcome: 'ok',
        refreshToken: fresh,
        familyId: row.familyId,
        remember,
        sessionStartedAt: new Date(row.sessionStartedAt),
        expiresAt: expiryFor(
          { now: at, sessionStartedAt: row.sessionStartedAt, remember },
          config,
        ),
        user,
      }
    },

    /** Logout: ends the family of the cookie's token. A bad token is a no-op. */
    async logout(raw: unknown): Promise<void> {
      if (!parseToken(raw, config)) return
      const row = await store.findByHash(hashToken(raw as string, config))
      if (row && !row.revokedAt)
        await service.revokeFamily(row.familyId, 'logout')
    },

    async revokeFamily(
      familyId: string,
      reason: RevokeReason,
    ): Promise<number> {
      assertReason(reason)
      return store.revokeFamily(familyId, reason, now().toISOString())
    },

    /** Every live family of the account but `exceptFamilyId`. */
    async revokeAllForUser(
      userId: number,
      reason: RevokeReason,
      { exceptFamilyId = null }: { exceptFamilyId?: string | null } = {},
    ): Promise<number> {
      assertReason(reason)
      return store.revokeUser(
        userId,
        reason,
        now().toISOString(),
        exceptFamilyId,
      )
    },

    /** Whether an access token's session is still live. */
    async isFamilyActive(familyId: unknown): Promise<boolean> {
      if (typeof familyId !== 'string' || !familyId) return false
      return (
        (await store.liveFamilyUser(familyId, now().toISOString())) !== null
      )
    },

    /** Deletes rows expired or revoked more than 30 days ago. */
    async purge(): Promise<number> {
      return store.purge(
        new Date(now().getTime() - RETENTION_DAYS * DAY_MS).toISOString(),
      )
    },
  }
  return service
}

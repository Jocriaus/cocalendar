/**
 * The refresh_sessions table, as refreshSessionService.ts needs it. Times
 * come in as the UTC ISO text the service writes, never the database clock,
 * so the service's clock is the only one. The unit tests replace this with an
 * in-memory store of the same shape.
 */
import { and, eq, gt, isNull, lt, ne, or } from 'drizzle-orm'
import { db } from '#/server/db/client'
import { refreshSessions, users } from '#/server/db/schema'

export type SessionRow = typeof refreshSessions.$inferSelect

export type NewSessionRow = Pick<
  SessionRow,
  | 'userId'
  | 'familyId'
  | 'tokenHash'
  | 'remember'
  | 'sessionStartedAt'
  | 'expiresAt'
  | 'ip'
  | 'userAgent'
>

/** The account columns a refresh needs. */
export type SessionUser = { id: number; status: string }

export interface RefreshSessionStore {
  insert(row: NewSessionRow): Promise<number>
  findByHash(hash: string): Promise<SessionRow | null>
  /** Rotates the row and links its successor in one step. False when the
   * row was already rotated or revoked: another request won the race. */
  rotate(id: number, at: string, next: NewSessionRow): Promise<boolean>
  revokeFamily(familyId: string, reason: string, at: string): Promise<number>
  revokeUser(
    userId: number,
    reason: string,
    at: string,
    exceptFamilyId?: string | null,
  ): Promise<number>
  /** The account of the family's live row, else null. */
  liveFamilyUser(familyId: string, at: string): Promise<number | null>
  findUser(userId: number): Promise<SessionUser | null>
  purge(before: string): Promise<number>
}

export const drizzleSessionStore: RefreshSessionStore = {
  async insert(row) {
    const [inserted] = await db
      .insert(refreshSessions)
      .values(row)
      .returning({ id: refreshSessions.id })
    return inserted.id
  },

  async findByHash(hash) {
    const [row] = await db
      .select()
      .from(refreshSessions)
      .where(eq(refreshSessions.tokenHash, hash))
      .limit(1)
    return row ?? null
  },

  async rotate(id, at, next) {
    return db.transaction(
      async (tx) => {
        const marked = await tx
          .update(refreshSessions)
          .set({ rotatedAt: at })
          .where(
            and(
              eq(refreshSessions.id, id),
              isNull(refreshSessions.rotatedAt),
              isNull(refreshSessions.revokedAt),
            ),
          )
          .returning({ id: refreshSessions.id })
        if (marked.length !== 1) return false
        const [inserted] = await tx
          .insert(refreshSessions)
          .values(next)
          .returning({ id: refreshSessions.id })
        await tx
          .update(refreshSessions)
          .set({ replacedById: inserted.id })
          .where(eq(refreshSessions.id, id))
        return true
      },
      { behavior: 'immediate' },
    )
  },

  async revokeFamily(familyId, reason, at) {
    const rows = await db
      .update(refreshSessions)
      .set({ revokedAt: at, revokeReason: reason })
      .where(
        and(
          eq(refreshSessions.familyId, familyId),
          isNull(refreshSessions.revokedAt),
        ),
      )
      .returning({ id: refreshSessions.id })
    return rows.length
  },

  async revokeUser(userId, reason, at, exceptFamilyId = null) {
    const rows = await db
      .update(refreshSessions)
      .set({ revokedAt: at, revokeReason: reason })
      .where(
        and(
          eq(refreshSessions.userId, userId),
          isNull(refreshSessions.revokedAt),
          exceptFamilyId
            ? ne(refreshSessions.familyId, exceptFamilyId)
            : undefined,
        ),
      )
      .returning({ id: refreshSessions.id })
    return rows.length
  },

  async liveFamilyUser(familyId, at) {
    const [row] = await db
      .select({ userId: refreshSessions.userId })
      .from(refreshSessions)
      .where(
        and(
          eq(refreshSessions.familyId, familyId),
          isNull(refreshSessions.revokedAt),
          isNull(refreshSessions.rotatedAt),
          gt(refreshSessions.expiresAt, at),
        ),
      )
      .limit(1)
    return row?.userId ?? null
  },

  async findUser(userId) {
    const [row] = await db
      .select({ id: users.id, status: users.status })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    return row ?? null
  },

  async purge(before) {
    const rows = await db
      .delete(refreshSessions)
      .where(
        or(
          lt(refreshSessions.expiresAt, before),
          lt(refreshSessions.revokedAt, before),
        ),
      )
      .returning({ id: refreshSessions.id })
    return rows.length
  },
}

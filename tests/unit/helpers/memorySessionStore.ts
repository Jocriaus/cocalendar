// An in-memory refresh_sessions store with the same contract as
// src/server/auth/refreshSessionStore.ts, for the service's unit tests.
// Times are UTC ISO text, which compares in order as text.
import type {
  NewSessionRow,
  RefreshSessionStore,
  SessionRow,
  SessionUser,
} from '#/server/auth/refreshSessionStore'

export type MemorySessionStore = RefreshSessionStore & {
  rows: () => SessionRow[]
  calls: string[]
  users: Map<number, SessionUser>
}

export const memorySessionStore = ({
  users = [],
}: { users?: SessionUser[] } = {}): MemorySessionStore => {
  let rows: SessionRow[] = []
  let nextId = 1
  const calls: string[] = []
  const log = (name: string) => calls.push(name)

  const add = (row: NewSessionRow) => {
    const id = nextId++
    rows.push({
      rotatedAt: null,
      replacedById: null,
      revokedAt: null,
      revokeReason: null,
      createdAt: new Date().toISOString(),
      ...row,
      id,
    })
    return id
  }

  const store: MemorySessionStore = {
    rows: () => rows,
    calls,
    users: new Map(users.map((u) => [u.id, { ...u }])),

    async insert(row) {
      log('insert')
      return add(row)
    },
    async findByHash(hash) {
      log('findByHash')
      const row = rows.find((r) => r.tokenHash === hash)
      return row ? { ...row } : null
    },
    async rotate(id, at, next) {
      log('rotate')
      const row = rows.find((r) => r.id === id)
      if (!row || row.rotatedAt || row.revokedAt) return false
      row.rotatedAt = at
      row.replacedById = add(next)
      return true
    },
    async revokeFamily(familyId, reason, at) {
      log('revokeFamily')
      const hit = rows.filter((r) => r.familyId === familyId && !r.revokedAt)
      hit.forEach((r) => {
        r.revokedAt = at
        r.revokeReason = reason
      })
      return hit.length
    },
    async revokeUser(userId, reason, at, exceptFamilyId = null) {
      log('revokeUser')
      const hit = rows.filter(
        (r) =>
          r.userId === userId && !r.revokedAt && r.familyId !== exceptFamilyId,
      )
      hit.forEach((r) => {
        r.revokedAt = at
        r.revokeReason = reason
      })
      return hit.length
    },
    async liveFamilyUser(familyId, at) {
      log('liveFamilyUser')
      const row = rows.find(
        (r) =>
          r.familyId === familyId &&
          !r.revokedAt &&
          !r.rotatedAt &&
          r.expiresAt > at,
      )
      return row ? row.userId : null
    },
    async findUser(userId) {
      log('findUser')
      return store.users.get(userId) ?? null
    },
    async purge(before) {
      log('purge')
      const keep = rows.filter(
        (r) => !(r.expiresAt < before || (r.revokedAt && r.revokedAt < before)),
      )
      const removed = rows.length - keep.length
      rows = keep
      return removed
    },
  }
  return store
}

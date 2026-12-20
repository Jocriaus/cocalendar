import { db } from './client'

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

let queue: Promise<unknown> = Promise.resolve()

/**
 * A transaction that takes the write lock when it begins. In this process
 * they run one at a time: a local SQLite file refuses a second writer at once
 * with SQLITE_BUSY, and waiting for the lock inside the native call would
 * stall the whole process. Between processes the database's own lock decides.
 */
export function writeTransaction<T>(
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  const run = queue.then(() => db.transaction(work, { behavior: 'immediate' }))
  queue = run.catch(() => undefined)
  return run
}

import { migrate } from 'drizzle-orm/libsql/migrator'
import { afterAll, beforeAll } from 'vitest'
import { db } from '#/server/db/client'
import { users } from '#/server/db/schema'

/** Migrates this test file's database first and closes it afterwards. */
export function setupTestDb() {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: 'drizzle' })
  })
  afterAll(() => db.$client.close())
}

let made = 0

export async function makeUser(name = 'Person', timeZone = 'UTC') {
  made += 1
  const [row] = await db
    .insert(users)
    .values({
      email: `person${made}@example.com`,
      passwordHash: 'not-a-real-hash',
      name: `${name} ${made}`,
      timeZone,
    })
    .returning({ id: users.id })
  return row.id
}

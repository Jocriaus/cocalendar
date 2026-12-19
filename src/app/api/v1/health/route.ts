import { sql } from 'drizzle-orm'
import { connection } from 'next/server'
import { db } from '#/server/db/client'

export async function GET() {
  // Runs on every request, never prerendered.
  await connection()
  try {
    await db.run(sql`select 1`)
    return Response.json({ ok: true })
  } catch {
    return Response.json({ ok: false }, { status: 503 })
  }
}

import { eq } from 'drizzle-orm'
import { env } from '#/lib/env'
import { db } from '#/server/db/client'
import { users } from '#/server/db/schema'
import { HttpError } from '#/server/http'
import { verifyAccessToken } from './accessToken'
import { sessions } from './sessions'

export type SignedIn = { userId: number; familyId: string; signedInAt: Date }

const unauthorized = () =>
  new HttpError(401, 'unauthorized', 'Invalid or expired token.')

/**
 * The signed-in account of a request: a valid bearer token whose session
 * family is still live and whose account is active. A logout or a password
 * reset therefore ends access at once, not when the token expires.
 */
export async function requireUser(request: Request): Promise<SignedIn> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const claims = token ? verifyAccessToken(token, env.JWT_SECRET) : null
  if (!claims) throw unauthorized()
  if (!(await sessions.isFamilyActive(claims.sid))) throw unauthorized()
  const userId = Number(claims.sub)
  const [user] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!user || user.status !== 'active') throw unauthorized()
  return {
    userId,
    familyId: claims.sid,
    signedInAt: new Date(claims.auth_time * 1000),
  }
}

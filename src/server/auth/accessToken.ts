import jwt from 'jsonwebtoken'

export type AccessClaims = {
  /** Account id. */
  sub: string
  /** The session family it was issued under. */
  sid: string
  /** When that session's password sign-in happened, in seconds. */
  auth_time: number
}

/** A 10-minute HS256 JWT; answers expiresIn in seconds. */
export const signAccessToken = (
  userId: number,
  familyId: string,
  {
    secret,
    minutes,
    signedInAt,
  }: { secret: string; minutes: number; signedInAt: Date },
): { token: string; expiresIn: number } => {
  const expiresIn = Math.round(minutes * 60)
  const claims = {
    sid: familyId,
    auth_time: Math.floor(signedInAt.getTime() / 1000),
  }
  const token = jwt.sign(claims, secret, {
    algorithm: 'HS256',
    expiresIn,
    subject: String(userId),
  })
  return { token, expiresIn }
}

/** The claims of a valid token, else null. */
export const verifyAccessToken = (
  token: string,
  secret: string,
): AccessClaims | null => {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] })
    if (
      typeof decoded === 'object' &&
      typeof decoded.sub === 'string' &&
      typeof decoded.sid === 'string' &&
      typeof decoded.auth_time === 'number'
    )
      return {
        sub: decoded.sub,
        sid: decoded.sid,
        auth_time: decoded.auth_time,
      }
    return null
  } catch {
    return null
  }
}

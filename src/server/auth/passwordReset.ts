import crypto from 'node:crypto'

export const RESET_TTL_MS = 30 * 60_000

/** A random token for the link; only its hash is stored. */
export const mintResetToken = () => crypto.randomBytes(32).toString('base64url')

export const hashResetToken = (token: string, pepper: string) =>
  crypto
    .createHmac('sha256', pepper)
    .update(`password-reset|${token}`)
    .digest('hex')

export type ResetRowFacts = { usedAt: string | null; expiresAt: string }

/** Why a reset row cannot be used, or null when it can. */
export const resetRefusal = (
  row: ResetRowFacts | null | undefined,
  now: Date,
): 'not_found' | 'used' | 'expired' | null => {
  if (!row) return 'not_found'
  if (row.usedAt) return 'used'
  if (new Date(row.expiresAt).getTime() <= now.getTime()) return 'expired'
  return null
}

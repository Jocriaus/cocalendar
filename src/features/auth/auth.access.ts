import type { AuthUser, PermissionCode } from './auth.types'

export interface AccessRequirement {
  /** The group the check is about. */
  groupId: number
  /** Holding any one of these codes in that group passes. */
  permission: PermissionCode | readonly PermissionCode[]
}

export function evaluateUserAccess(
  user: AuthUser | null,
  { groupId, permission }: AccessRequirement,
): boolean {
  if (!user) return false
  const membership = user.memberships.find((m) => m.groupId === groupId)
  if (!membership) return false
  const codes = typeof permission === 'string' ? [permission] : permission
  return codes.some((code) => membership.permissions.includes(code))
}

// Imported from the files themselves, not the auth barrel: the barrel also
// exports screens that use components which use this hook, a load-order loop.
import { useAuthStore } from '#/features/auth/auth.store'
import { evaluateUserAccess } from '#/features/auth/auth.access'
import type { AccessRequirement } from '#/features/auth/auth.access'

export function useCanAccess(requirement?: AccessRequirement) {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  const checkAccess = (access: AccessRequirement) =>
    isAuthenticated &&
    status === 'authenticated' &&
    evaluateUserAccess(user, access)

  return {
    canAccess: requirement ? checkAccess(requirement) : false,
    checkAccess,
  }
}

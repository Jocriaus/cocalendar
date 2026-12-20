'use client'

import type { ReactNode } from 'react'
import type { AccessRequirement } from '#/features/auth/auth.access'
import { useCanAccess } from '#/hooks/use-can-access'

export interface CanAccessProps extends AccessRequirement {
  children: ReactNode
  fallback?: ReactNode
}

/** Shows its children only to someone holding the permission in the group. */
export function CanAccess({
  children,
  fallback = null,
  ...requirement
}: CanAccessProps) {
  const { canAccess } = useCanAccess(requirement)
  return <>{canAccess ? children : fallback}</>
}

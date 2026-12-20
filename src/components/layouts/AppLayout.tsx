'use client'

import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useIsMutating } from '@tanstack/react-query'
import { CalendarClock, LifeBuoy, UsersRound } from 'lucide-react'
import {
  SessionErrorScreen,
  authKeys,
  getSessionLoginUrl,
  useSession,
  useSignOut,
} from '#/features/auth'
import { LoadingScreen } from '../LoadingScreen'
import type { NavItem } from '../Sidebar'
import { AuthLayout } from './AuthLayout'

// Only pages that exist are listed; later phases add theirs.
const NAV_ITEMS: NavItem[] = [
  { href: '/groups', label: 'My groups', icon: UsersRound },
  { href: '/schedule', label: 'My schedule', icon: CalendarClock },
  { href: '/user-guide', label: 'User guide', icon: LifeBuoy },
]

/** Pages for signed-in people: checks the session, then draws the shell. */
export const AppLayout = ({ children }: { children: ReactNode }) => {
  const router = useRouter()
  const { user, status, logoutCause, retry } = useSession()
  const { signOut, signOutEverywhere } = useSignOut()
  // Signed in already, so the only session change here is a sign-out.
  const signingOut = useIsMutating({ mutationKey: authKeys.all }) > 0

  useEffect(() => {
    if (status === 'unauthenticated')
      router.replace(getSessionLoginUrl(window.location, logoutCause))
  }, [status, logoutCause, router])

  if (status === 'error') return <SessionErrorScreen retry={retry} />

  if (signingOut)
    return (
      <LoadingScreen
        title="Signing out"
        description="Ending your session on this device."
      />
    )

  if (status !== 'authenticated' || !user) return <LoadingScreen />

  return (
    <AuthLayout
      user={user}
      navItems={NAV_ITEMS}
      onLogout={signOut}
      onLogoutAll={signOutEverywhere}
    >
      {children}
    </AuthLayout>
  )
}

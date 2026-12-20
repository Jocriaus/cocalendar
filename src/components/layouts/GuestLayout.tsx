'use client'

import { useEffect } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  SessionErrorScreen,
  getSessionReturnUrl,
  useAuthStore,
  useSession,
} from '#/features/auth'
import { GuestAtmosphere } from '../background/GuestAtmosphere'
import { LoadingScreen } from '../LoadingScreen'
import { Wordmark } from '../Wordmark'
import { RootLayout } from './RootLayout'

// A reset link or an invite link works whoever is signed in, so these pages
// never redirect.
const isOpenPath = (pathname: string) =>
  pathname === '/reset-password' || pathname.startsWith('/join/')

export const GuestLayout = ({ children }: { children: ReactNode }) => {
  const router = useRouter()
  const pathname = usePathname()
  const { status, retry } = useSession()
  const gated = !isOpenPath(pathname)

  useEffect(() => {
    if (status === 'unauthenticated') {
      // The sign-in page has been reached. Later protected visits can capture
      // a fresh return URL rather than reusing the last logout cause.
      useAuthStore.setState({ logoutCause: null })
    }
    if (gated && status === 'authenticated') {
      const redirect = new URLSearchParams(window.location.search).get(
        'redirect',
      )
      router.replace(getSessionReturnUrl(redirect))
    }
  }, [status, gated, router])

  if (gated && status === 'error') return <SessionErrorScreen retry={retry} />
  if (gated && status !== 'unauthenticated') return <LoadingScreen />

  return (
    <RootLayout className="flex flex-col items-center justify-center gap-6 py-10">
      <GuestAtmosphere />
      <Link
        href="/login"
        className="rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        <Wordmark className="text-2xl" />
      </Link>
      {children}
    </RootLayout>
  )
}

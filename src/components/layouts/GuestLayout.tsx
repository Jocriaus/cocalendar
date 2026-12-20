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

// A reset link, an invite link and the legal pages work whoever is signed
// in, so these pages never redirect.
const OPEN_PATHS = ['/reset-password', '/privacy', '/terms']
const isOpenPath = (pathname: string) =>
  OPEN_PATHS.includes(pathname) || pathname.startsWith('/join/')

const footerLink =
  'rounded-sm px-1 py-1.5 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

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
      <nav
        aria-label="About CoCalendar"
        className="flex gap-3 text-sm text-muted-foreground"
      >
        <Link href="/privacy" className={footerLink}>
          Privacy
        </Link>
        <Link href="/terms" className={footerLink}>
          Terms
        </Link>
      </nav>
    </RootLayout>
  )
}

'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from '../use-session'

/** Sends someone already signed in on to their groups. Renders nothing. */
export function SignedInRedirect() {
  const router = useRouter()
  const { status } = useSession()

  useEffect(() => {
    if (status === 'authenticated') router.replace('/groups')
  }, [status, router])

  return null
}

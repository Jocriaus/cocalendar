'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { GuestAtmosphere } from '../background/GuestAtmosphere'
import { Wordmark } from '../Wordmark'
import { RootLayout } from './RootLayout'

export const GuestLayout = ({ children }: { children: ReactNode }) => {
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

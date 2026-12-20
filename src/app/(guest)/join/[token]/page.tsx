import { Suspense } from 'react'
import type { Metadata } from 'next'
import { JoinView } from '#/features/groups/components/JoinView'

// What it shows depends on who is signed in, known only in the browser.
export const instant = false

export const metadata: Metadata = { title: 'Join a group' }

// The token is read in the browser, inside this boundary.
export default function JoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinView />
    </Suspense>
  )
}

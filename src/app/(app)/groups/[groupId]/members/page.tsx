import { Suspense } from 'react'
import type { Metadata } from 'next'
import { MembersView } from '#/features/groups/components/MembersView'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'Members' }

// The group id is read in the browser, inside this boundary.
export default function MembersPage() {
  return (
    <Suspense fallback={null}>
      <MembersView />
    </Suspense>
  )
}

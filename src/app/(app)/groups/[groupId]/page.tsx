import { Suspense } from 'react'
import type { Metadata } from 'next'
import { GroupView } from '#/features/groups/components/GroupView'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'Group' }

// The group id is read in the browser, inside this boundary.
export default function GroupPage() {
  return (
    <Suspense fallback={null}>
      <GroupView />
    </Suspense>
  )
}

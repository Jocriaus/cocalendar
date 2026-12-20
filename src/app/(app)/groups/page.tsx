import type { Metadata } from 'next'
import { MyGroups } from '#/features/groups/components/MyGroups'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'My groups' }

export default function GroupsPage() {
  return <MyGroups />
}

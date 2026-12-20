import type { Metadata } from 'next'
import { UserGuide } from '#/features/practice/components/UserGuide'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'User guide' }

export default function UserGuidePage() {
  return <UserGuide />
}

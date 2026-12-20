import type { Metadata } from 'next'
import { MySchedule } from '#/features/schedule/components/MySchedule'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'My schedule' }

export default function SchedulePage() {
  return <MySchedule />
}

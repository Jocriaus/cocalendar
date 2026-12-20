'use client'

import { UsersRound } from 'lucide-react'
import { Empty } from '#/components'
import { usePageMeta } from '#/hooks/use-page-meta'

export const MyGroups = () => {
  usePageMeta({
    title: 'My groups',
    description: 'The groups you plan events with.',
  })

  // Creating and joining groups arrive with the groups feature; no button
  // is shown until it does something.
  return (
    <Empty
      icon={UsersRound}
      title="No groups yet"
      description="When you create a group or join one through an invite link, it shows up here."
      variant="dashed"
    />
  )
}

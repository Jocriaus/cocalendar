'use client'

import { CalendarDays } from 'lucide-react'
import { Empty, PageHeader } from '#/components'
import { usePageMeta } from '#/hooks/use-page-meta'
import { memberCountLabel } from '../groups.labels'
import type { GroupDetail } from '../groups.types'
import { GroupActions } from './GroupActions'
import { GroupGate } from './GroupGate'

export function GroupView() {
  return <GroupGate>{(group) => <GroupHome group={group} />}</GroupGate>
}

function GroupHome({ group }: { group: GroupDetail }) {
  usePageMeta({
    title: group.name,
    header: false,
    breadcrumbs: [
      { to: '/groups', label: 'My groups' },
      { to: `/groups/${group.id}`, label: group.name },
    ],
  })

  return (
    <>
      <PageHeader
        header={group.name}
        description={`${memberCountLabel(group.memberCount)}. Times are shown in ${group.timeZone}.`}
        action={<GroupActions group={group} />}
      />
      <Empty
        icon={CalendarDays}
        title="Nothing planned yet"
        description="Events booked in this group show up here."
        variant="dashed"
      />
    </>
  )
}

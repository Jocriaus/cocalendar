'use client'

import { PageHeader } from '#/components'
import { GroupWeek } from '#/features/availability/components/GroupWeek'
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
        description={memberCountLabel(group.memberCount)}
        action={<GroupActions group={group} />}
      />
      <GroupWeek group={group} />
    </>
  )
}

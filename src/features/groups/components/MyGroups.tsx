'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus, UsersRound } from 'lucide-react'
import { Button, Empty, ErrorState, PageHeader } from '#/components'
import { Badge } from '#/components/ui/Badge'
import { Skeleton } from '#/components/ui/skeleton'
import { usePageMeta } from '#/hooks/use-page-meta'
import { useGroupsQuery } from '../groups.query'
import { ROLE_LABELS, memberCountLabel } from '../groups.labels'
import { CreateGroupDialog } from './CreateGroupDialog'

export const MyGroups = () => {
  usePageMeta({ title: 'My groups', header: false })
  const groups = useGroupsQuery()
  const [creating, setCreating] = useState(false)
  const newGroup = (
    <Button onClick={() => setCreating(true)}>
      <Plus aria-hidden="true" />
      New group
    </Button>
  )

  return (
    <>
      <PageHeader
        header="My groups"
        description="The groups you plan events with."
        action={groups.data?.length ? newGroup : undefined}
      />

      {groups.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : groups.isError ? (
        <ErrorState
          className="min-h-0 py-8"
          title="Your groups could not be loaded"
          message="Check your connection and try again."
          onRetry={() => void groups.refetch()}
          isRetrying={groups.isFetching}
          footer={null}
        />
      ) : groups.data.length === 0 ? (
        <Empty
          icon={UsersRound}
          title="No groups yet"
          description="Create a group, or open an invite link someone sent you."
          variant="dashed"
          action={newGroup}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.data.map((group) => (
            <li key={group.id}>
              <Link
                href={`/groups/${group.id}`}
                className="group flex items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate font-semibold">{group.name}</p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Badge variant="secondary">{ROLE_LABELS[group.role]}</Badge>
                    <span>{memberCountLabel(group.memberCount)}</span>
                  </div>
                </div>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateGroupDialog open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

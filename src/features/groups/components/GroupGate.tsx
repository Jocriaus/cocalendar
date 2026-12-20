'use client'

import type { ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { isAxiosError } from 'axios'
import { ErrorState, NotFoundState } from '#/components'
import { Skeleton } from '#/components/ui/skeleton'
import { isGroupId, useGroupQuery } from '../groups.query'
import type { GroupDetail } from '../groups.types'

/**
 * Reads the group in the address. Someone outside the group gets the same
 * not-found page as for a group that does not exist.
 */
export function GroupGate({
  children,
}: {
  children: (group: GroupDetail) => ReactNode
}) {
  const router = useRouter()
  const params = useParams<{ groupId: string }>()
  const id = Number(params.groupId)
  const group = useGroupQuery(id)

  const notFound =
    !isGroupId(id) ||
    (isAxiosError(group.error) && group.error.response?.status === 404)

  if (notFound)
    return (
      <NotFoundState
        className="min-h-0 py-12"
        title="Group not found"
        message="This group does not exist, or you are not one of its members."
        onBack={() => router.push('/groups')}
        backLabel="Back to my groups"
      />
    )

  if (group.isError)
    return (
      <ErrorState
        className="min-h-0 py-12"
        title="This group could not be loaded"
        message="Check your connection and try again."
        onRetry={() => void group.refetch()}
        isRetrying={group.isFetching}
        footer={null}
      />
    )

  if (group.isPending)
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-64 rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    )

  return <>{children(group.data)}</>
}

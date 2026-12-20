'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { isAxiosError } from 'axios'
import { toast } from 'sonner'
import { Button, Card, ErrorState } from '#/components'
import { buttonVariants } from '#/components/ui/Button'
import { Skeleton } from '#/components/ui/skeleton'
import { useSession } from '#/features/auth/use-session'
import { getAxiosErrorMessage } from '#/helpers/error.helpers'
import { useMutationTools } from '#/hooks'
import { memberCountLabel } from '../groups.labels'
import { useAcceptInviteMutation, useInvitePreviewQuery } from '../groups.query'

const cardClass = 'w-full max-w-md shadow-lg'

export function JoinView() {
  const router = useRouter()
  const { token } = useParams<{ token: string }>()
  const { status } = useSession()
  const signedIn = status === 'authenticated'
  const preview = useInvitePreviewQuery(token, signedIn)
  const accept = useAcceptInviteMutation()
  const { safeMutate } = useMutationTools()
  const here = `/join/${encodeURIComponent(token)}`

  const join = async () => {
    const outcome = await safeMutate(accept.mutateAsync, token)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`You joined ${preview.data?.groupName ?? 'the group'}.`)
    router.push(`/groups/${outcome.result.groupId}`)
  }

  if (status === 'checking' || (signedIn && preview.isPending))
    return <Skeleton className="h-56 w-full max-w-md rounded-2xl" />

  if (status === 'unauthenticated' || status === 'error')
    return (
      <Card
        size="md"
        wrapperClassName={cardClass}
        title={
          <h1 className="text-2xl font-bold tracking-tight">
            You have an invite
          </h1>
        }
        description="Sign in or create a CoCalendar account to see the group and join it."
        footerClassName="flex flex-col gap-2 sm:flex-row"
        footer={
          <>
            <Link
              href={`/login?redirect=${encodeURIComponent(here)}`}
              className={buttonVariants({ className: 'h-11 w-full sm:flex-1' })}
            >
              Sign in
            </Link>
            <Link
              href={`/register?redirect=${encodeURIComponent(here)}`}
              className={buttonVariants({
                variant: 'outline',
                className: 'h-11 w-full sm:flex-1',
              })}
            >
              Create an account
            </Link>
          </>
        }
        contentClassName="hidden"
      />
    )

  if (preview.isError) {
    const refused =
      isAxiosError(preview.error) && preview.error.response?.status === 410
    return (
      <ErrorState
        className="min-h-0 py-4"
        label="Invite link"
        illustrationText="Link"
        title={
          refused
            ? getAxiosErrorMessage(preview.error)
            : 'This invite could not be checked'
        }
        message={
          refused
            ? 'Ask whoever sent it for a new link.'
            : 'Check your connection and try again.'
        }
        onRetry={refused ? undefined : () => void preview.refetch()}
        isRetrying={preview.isFetching}
        onBack={() => router.push('/groups')}
        backLabel="Go to my groups"
        footer={null}
      />
    )
  }

  const invite = preview.data
  if (!invite) return null

  return (
    <Card
      size="md"
      wrapperClassName={cardClass}
      title={
        <h1 className="text-2xl font-bold tracking-tight">
          {invite.alreadyMember
            ? `You are already in ${invite.groupName}`
            : `Join ${invite.groupName}`}
        </h1>
      }
      description={`${invite.invitedBy} invited you. ${memberCountLabel(invite.memberCount)} so far.`}
      footerClassName="flex flex-col gap-3"
      footer={
        invite.alreadyMember ? (
          <Link
            href={`/groups/${invite.groupId}`}
            className={buttonVariants({ className: 'h-11 w-full' })}
          >
            Open the group
          </Link>
        ) : invite.full ? (
          <p className="text-sm text-muted-foreground">
            This group is full. Ask {invite.invitedBy} to make room.
          </p>
        ) : (
          <Button
            className="h-11 w-full"
            onClick={() => void join()}
            disabled={accept.isPending}
          >
            Join group
          </Button>
        )
      }
      contentClassName="hidden"
    />
  )
}

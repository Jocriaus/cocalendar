'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { Copy, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Modal } from '#/components'
import { Input } from '#/components/ui/input'
import { Skeleton } from '#/components/ui/skeleton'
import { useMutationTools } from '#/hooks'
import {
  useCreateInviteMutation,
  useInvitesQuery,
  useRevokeInviteMutation,
} from '../groups.query'
import type { CreatedInvite } from '../groups.types'

const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')

export function InviteDialog({
  groupId,
  groupName,
  open,
  onClose,
}: {
  groupId: number
  groupName: string
  open: boolean
  onClose: () => void
}) {
  const [created, setCreated] = useState<CreatedInvite | null>(null)
  const invites = useInvitesQuery(groupId, open)
  const create = useCreateInviteMutation()
  const revoke = useRevokeInviteMutation()
  const { confirm, safeMutate } = useMutationTools()

  const createLink = async () => {
    const outcome = await safeMutate(create.mutateAsync, groupId)
    if (!outcome.success) return toast.error(outcome.message)
    setCreated(outcome.result)
  }

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link copied.')
    } catch {
      toast.error('Copy did not work here. Select the link and copy it.')
    }
  }

  const turnOff = async (inviteId: number) => {
    const confirmed = await confirm({
      title: 'Turn off this link?',
      message:
        'Nobody can join with it after this. People who already joined stay in the group.',
      confirmLabel: 'Turn off link',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(revoke.mutateAsync, { groupId, inviteId })
    if (!outcome.success) return toast.error(outcome.message)
    if (created?.id === inviteId) setCreated(null)
    toast.success(outcome.message ?? 'Invite link turned off.')
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={`Invite people to ${groupName}`}
      description="Anyone with a link can join for 7 days. Turn a link off to stop it working sooner."
      size="lg"
    >
      <div className="space-y-5">
        {created ? (
          <div className="space-y-2">
            <label htmlFor="invite-link" className="text-sm font-medium">
              New invite link
            </label>
            <div className="flex gap-2">
              <Input
                id="invite-link"
                readOnly
                value={created.url}
                placeholder="Invite link"
                onFocus={(event) => event.currentTarget.select()}
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void copyLink(created.url)}
              >
                <Copy aria-hidden="true" />
                Copy
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Copy it now: for safety it is not shown again. It works until{' '}
              {day(created.expiresAt)}.
            </p>
          </div>
        ) : (
          <Button type="button" onClick={() => void createLink()}>
            <Link2 aria-hidden="true" />
            Create invite link
          </Button>
        )}

        <section aria-labelledby="active-links" className="space-y-2">
          <h3 id="active-links" className="text-sm font-medium">
            Links that still work
          </h3>
          {invites.isPending ? (
            <Skeleton className="h-12 rounded-xl" />
          ) : invites.isError ? (
            <p className="text-sm text-destructive">
              The links could not be loaded.{' '}
              <button
                type="button"
                className="font-medium underline underline-offset-4"
                onClick={() => void invites.refetch()}
              >
                Try again
              </button>
            </p>
          ) : invites.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {invites.data.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    Made by {invite.createdByName} on {day(invite.createdAt)}
                    <span className="block text-muted-foreground">
                      Works until {day(invite.expiresAt)}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => void turnOff(invite.id)}
                  >
                    Turn off
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  )
}

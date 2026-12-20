'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Ellipsis, LogOut, Pencil, Trash2, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button, CanAccess, FormModal, Input } from '#/components'
import { Dropdown } from '#/components/Dropdown'
import { buttonVariants } from '#/components/ui/Button'
import { useCanAccess, useMutationTools } from '#/hooks'
import {
  useDeleteGroupMutation,
  useLeaveGroupMutation,
  useRenameGroupMutation,
} from '../groups.query'
import type { GroupNameForm } from '../groups.schema'
import { GroupNameSchema } from '../groups.schema'
import type { GroupDetail } from '../groups.types'
import { InviteDialog } from './InviteDialog'

/** The buttons beside a group's title. Each shows only to someone allowed. */
export function GroupActions({
  group,
  showMembersLink = true,
}: {
  group: GroupDetail
  showMembersLink?: boolean
}) {
  const router = useRouter()
  const [inviting, setInviting] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const { checkAccess } = useCanAccess()
  const { confirm, safeMutate } = useMutationTools()
  const rename = useRenameGroupMutation()
  const remove = useDeleteGroupMutation()
  const leave = useLeaveGroupMutation()

  const onRename = async ({ name }: GroupNameForm) => {
    const outcome = await safeMutate(rename.mutateAsync, { id: group.id, name })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success('Group renamed.')
    setRenaming(false)
  }

  const onLeave = async () => {
    const confirmed = await confirm({
      title: `Leave ${group.name}?`,
      message:
        'Your free and busy times stop showing to this group at once, and you come off its upcoming events. You need a new invite link to come back.',
      confirmLabel: 'Leave group',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(leave.mutateAsync, group.id)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`You left ${group.name}.`)
    router.replace('/groups')
  }

  const onDelete = async () => {
    const confirmed = await confirm({
      title: `Delete ${group.name}?`,
      message:
        'The group, its members list, invite links and events are removed for everyone. This cannot be undone.',
      confirmLabel: 'Delete group',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(remove.mutateAsync, group.id)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`${group.name} was deleted.`)
    router.replace('/groups')
  }

  const canRename = checkAccess({
    groupId: group.id,
    permission: 'GROUP.update',
  })
  const canDelete = checkAccess({
    groupId: group.id,
    permission: 'GROUP.delete',
  })

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showMembersLink && (
        <Link
          href={`/groups/${group.id}/members`}
          className={buttonVariants({ variant: 'outline' })}
        >
          <Users aria-hidden="true" />
          Members
        </Link>
      )}
      <CanAccess groupId={group.id} permission="GROUP.invite">
        <Button onClick={() => setInviting(true)}>
          <UserPlus aria-hidden="true" />
          Invite
        </Button>
      </CanAccess>
      <Dropdown
        align="end"
        trigger={
          <span className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
            <Ellipsis aria-hidden="true" />
            <span className="sr-only">More for {group.name}</span>
          </span>
        }
        items={[
          {
            label: 'Rename group',
            icon: Pencil,
            hidden: !canRename,
            onClick: () => setRenaming(true),
          },
          {
            label: 'Leave group',
            icon: LogOut,
            // The owner hands the group over first, on the Members page.
            hidden: group.role === 'owner',
            onClick: () => void onLeave(),
          },
          {
            label: 'Delete group',
            icon: Trash2,
            variant: 'destructive',
            hidden: !canDelete,
            onClick: () => void onDelete(),
          },
        ]}
      />

      <InviteDialog
        groupId={group.id}
        groupName={group.name}
        open={inviting}
        onClose={() => setInviting(false)}
      />
      {renaming && (
        <FormModal<GroupNameForm>
          open
          onOpenChange={(next) => {
            if (!next && !rename.isPending) setRenaming(false)
          }}
          isLoading={rename.isPending}
          title="Rename group"
          schema={GroupNameSchema}
          defaultValues={{ name: group.name }}
          onSubmit={onRename}
          submitText="Save name"
          closeOnSuccess={false}
        >
          <Input
            name="name"
            label="Group name"
            placeholder="For example, Thursday book club"
            autoComplete="off"
          />
        </FormModal>
      )}
    </div>
  )
}

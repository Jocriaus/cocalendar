'use client'

import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { Crown, LogOut, ShieldCheck, UserMinus, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable, PageHeader } from '#/components'
import { Avatar } from '#/components/Avatar'
import { Badge } from '#/components/ui/Badge'
import { useAuthStore } from '#/features/auth/auth.store'
import { useCanAccess, useMutationTools, useTableState } from '#/hooks'
import { usePageMeta } from '#/hooks/use-page-meta'
import type { DataTableAction, DataTableColumn } from '#/types'
import { MAX_MEMBERS_LABEL, ROLE_LABELS } from '../groups.labels'
import {
  useChangeRoleMutation,
  useLeaveGroupMutation,
  useMembersQuery,
  useRemoveMemberMutation,
} from '../groups.query'
import type { GroupDetail, GroupRole, Member } from '../groups.types'
import { GroupActions } from './GroupActions'
import { GroupGate } from './GroupGate'

export function MembersView() {
  return <GroupGate>{(group) => <Members group={group} />}</GroupGate>
}

const roleVariant = (role: GroupRole) =>
  role === 'owner' ? 'default' : role === 'admin' ? 'secondary' : 'outline'

function Members({ group }: { group: GroupDetail }) {
  usePageMeta({
    title: 'Members',
    header: false,
    breadcrumbs: [
      { to: '/groups', label: 'My groups' },
      { to: `/groups/${group.id}`, label: group.name },
      { to: `/groups/${group.id}/members`, label: 'Members' },
    ],
  })
  const router = useRouter()
  const me = useAuthStore((state) => state.user?.id)
  const members = useMembersQuery(group.id)
  const table = useTableState({})
  const { checkAccess } = useCanAccess()
  const { confirm, safeMutate } = useMutationTools()
  const changeRole = useChangeRoleMutation()
  const removeMember = useRemoveMemberMutation()
  const leave = useLeaveGroupMutation()

  const canManageRoles = checkAccess({
    groupId: group.id,
    permission: 'GROUP.manage_roles',
  })
  const canRemove = checkAccess({
    groupId: group.id,
    permission: 'GROUP.remove_member',
  })
  const busy = changeRole.isPending || removeMember.isPending || leave.isPending

  const setRole = async (member: Member, role: GroupRole) => {
    if (role === 'owner') {
      const confirmed = await confirm({
        title: `Make ${member.name} the owner?`,
        message: `${member.name} takes over ${group.name}, and you stay on as an admin. Only the new owner can undo this.`,
        confirmLabel: 'Hand over',
      })
      if (!confirmed) return
    }
    const outcome = await safeMutate(changeRole.mutateAsync, {
      groupId: group.id,
      userId: member.userId,
      role,
    })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(
      role === 'owner'
        ? `${member.name} now owns ${group.name}.`
        : `${member.name} is now ${role === 'admin' ? 'an admin' : 'a member'}.`,
    )
  }

  const remove = async (member: Member) => {
    const confirmed = await confirm({
      title: `Remove ${member.name}?`,
      message: `${member.name} stops seeing ${group.name} and needs a new invite link to come back.`,
      confirmLabel: 'Remove',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(removeMember.mutateAsync, {
      groupId: group.id,
      userId: member.userId,
    })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`${member.name} was removed.`)
  }

  const leaveGroup = async () => {
    const confirmed = await confirm({
      title: `Leave ${group.name}?`,
      message:
        'Your free and busy times stop showing to this group at once. You need a new invite link to come back.',
      confirmLabel: 'Leave group',
      variant: 'destructive',
    })
    if (!confirmed) return
    const outcome = await safeMutate(leave.mutateAsync, group.id)
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`You left ${group.name}.`)
    router.replace('/groups')
  }

  const isMe = (member: Member) => member.userId === me

  const columns: DataTableColumn<Member>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar alt={row.original.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium">
              {row.original.name}
              {isMe(row.original) && (
                <span className="font-normal text-muted-foreground">
                  {' '}
                  (you)
                </span>
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {row.original.email}
            </p>
            {/* Phones drop the Role column, so the role sits here. */}
            <Badge
              variant={roleVariant(row.original.role)}
              className="mt-1 sm:hidden"
            >
              {ROLE_LABELS[row.original.role]}
            </Badge>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'role',
      header: 'Role',
      headerClassName: 'max-sm:hidden',
      cellClassName: 'max-sm:hidden',
      cell: ({ row }) => (
        <Badge variant={roleVariant(row.original.role)}>
          {ROLE_LABELS[row.original.role]}
        </Badge>
      ),
    },
    {
      accessorKey: 'joinedAt',
      header: 'Joined',
      headerClassName: 'max-sm:hidden',
      cellClassName: 'max-sm:hidden',
      cell: ({ row }) => format(new Date(row.original.joinedAt), 'd MMM yyyy'),
    },
  ]

  const actions: DataTableAction<Member>[] = [
    {
      label: 'Make admin',
      icon: ShieldCheck,
      hidden: (m) => !canManageRoles || isMe(m) || m.role !== 'member',
      onClick: (m) => void setRole(m, 'admin'),
    },
    {
      label: 'Make member',
      icon: UserRound,
      hidden: (m) => !canManageRoles || isMe(m) || m.role !== 'admin',
      onClick: (m) => void setRole(m, 'member'),
    },
    {
      label: 'Make owner',
      icon: Crown,
      hidden: (m) => !canManageRoles || isMe(m),
      onClick: (m) => void setRole(m, 'owner'),
    },
    {
      label: 'Remove from group',
      icon: UserMinus,
      variant: 'destructive',
      // Nobody removes the owner, and only the owner removes an admin.
      hidden: (m) =>
        !canRemove ||
        isMe(m) ||
        m.role === 'owner' ||
        (m.role === 'admin' && group.role !== 'owner'),
      onClick: (m) => void remove(m),
    },
    {
      label: 'Leave group',
      icon: LogOut,
      variant: 'destructive',
      hidden: (m) => !isMe(m) || m.role === 'owner',
      onClick: () => void leaveGroup(),
    },
  ]

  return (
    <>
      <PageHeader
        header="Members"
        description={`${group.name} has ${members.data?.length ?? group.memberCount} of ${MAX_MEMBERS_LABEL} places filled.`}
        action={<GroupActions group={group} showMembersLink={false} />}
      />
      <DataTable
        clientSide
        table={table}
        rows={members.data ?? []}
        columns={columns}
        actions={actions}
        getRowId={(member) => String(member.userId)}
        isLoading={members.isPending}
        isFetching={members.isFetching || busy}
        error={members.error}
        onRetry={() => void members.refetch()}
        caption={`Members of ${group.name}`}
        showPagination={false}
      />
    </>
  )
}

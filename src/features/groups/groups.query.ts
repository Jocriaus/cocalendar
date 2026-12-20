import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import type { AxiosError } from 'axios'
import { authKeys } from '#/features/auth/auth.session'
import { GroupsService } from './groups.service'

export const groupKeys = {
  all: ['groups'] as const,
  list: () => [...groupKeys.all, 'list'] as const,
  detail: (id: number) => [...groupKeys.all, id] as const,
  members: (id: number) => [...groupKeys.all, id, 'members'] as const,
  invites: (id: number) => [...groupKeys.all, id, 'invites'] as const,
  invite: (token: string) => ['invite', token] as const,
}

// A membership changed: the group lists, the group and the account's own
// roles (GET /user/me) are read again.
const refreshMemberships = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: groupKeys.all }),
    client.invalidateQueries({ queryKey: authKeys.me(), exact: true }),
  ])

// The person is leaving the group's page: its own data is only marked stale,
// since reading it now would answer 404 and flash the not-found page.
const forgetGroup = (client: QueryClient, id: number) =>
  Promise.all([
    client.invalidateQueries({
      queryKey: groupKeys.detail(id),
      refetchType: 'none',
    }),
    client.invalidateQueries({ queryKey: groupKeys.list() }),
    client.invalidateQueries({ queryKey: authKeys.me(), exact: true }),
  ])

export const useGroupsQuery = () =>
  useQuery({ queryKey: groupKeys.list(), queryFn: GroupsService.LIST })

export const isGroupId = (id: number) => Number.isSafeInteger(id) && id > 0

export const useGroupQuery = (id: number) =>
  useQuery<Awaited<ReturnType<typeof GroupsService.GET>>, AxiosError>({
    queryKey: groupKeys.detail(id),
    queryFn: () => GroupsService.GET(id),
    enabled: isGroupId(id),
  })

export const useMembersQuery = (id: number) =>
  useQuery({
    queryKey: groupKeys.members(id),
    queryFn: () => GroupsService.MEMBERS(id),
    enabled: isGroupId(id),
  })

export const useInvitesQuery = (id: number, enabled: boolean) =>
  useQuery({
    queryKey: groupKeys.invites(id),
    queryFn: () => GroupsService.INVITES(id),
    enabled,
  })

export const useInvitePreviewQuery = (token: string, enabled: boolean) =>
  useQuery<
    Awaited<ReturnType<typeof GroupsService.PREVIEW_INVITE>>,
    AxiosError
  >({
    queryKey: groupKeys.invite(token),
    queryFn: () => GroupsService.PREVIEW_INVITE(token),
    enabled: enabled && Boolean(token),
  })

export const useCreateGroupMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.CREATE,
    onSuccess: () => refreshMemberships(client),
  })
}

export const useRenameGroupMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.RENAME,
    onSuccess: () => refreshMemberships(client),
  })
}

export const useDeleteGroupMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.DELETE,
    onSuccess: (_data, id) => forgetGroup(client, id),
  })
}

export const useLeaveGroupMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.LEAVE,
    onSuccess: (_data, id) => forgetGroup(client, id),
  })
}

export const useChangeRoleMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.CHANGE_ROLE,
    onSuccess: () => refreshMemberships(client),
  })
}

export const useRemoveMemberMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.REMOVE_MEMBER,
    onSuccess: (_data, { groupId }) =>
      client.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
  })
}

export const useCreateInviteMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.CREATE_INVITE,
    onSuccess: (_data, groupId) =>
      client.invalidateQueries({ queryKey: groupKeys.invites(groupId) }),
  })
}

export const useRevokeInviteMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.REVOKE_INVITE,
    onSuccess: (_data, { groupId }) =>
      client.invalidateQueries({ queryKey: groupKeys.invites(groupId) }),
  })
}

export const useAcceptInviteMutation = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: GroupsService.ACCEPT_INVITE,
    onSuccess: () => refreshMemberships(client),
  })
}

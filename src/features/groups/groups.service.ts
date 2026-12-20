import { api } from '#/lib/axios'
import type { MessageResponse } from '#/features/auth/auth.types'
import type {
  ActiveInvite,
  CreatedInvite,
  GroupDetail,
  GroupRole,
  GroupSummary,
  InvitePreview,
  JoinResult,
  Member,
} from './groups.types'

const group = (id: number) => `/v1/groups/${id}`

export const GroupsService = {
  LIST: async () => (await api.get<GroupSummary[]>('/v1/groups')).data,

  CREATE: async (body: { name: string }) =>
    (await api.post<GroupSummary>('/v1/groups', body)).data,

  GET: async (id: number) => (await api.get<GroupDetail>(group(id))).data,

  RENAME: async ({ id, name }: { id: number; name: string }) =>
    (await api.patch<MessageResponse>(group(id), { name })).data,

  DELETE: async (id: number) =>
    (await api.delete<MessageResponse>(group(id))).data,

  LEAVE: async (id: number) =>
    (await api.post<MessageResponse>(`${group(id)}/leave`, {})).data,

  MEMBERS: async (id: number) =>
    (await api.get<Member[]>(`${group(id)}/members`)).data,

  CHANGE_ROLE: async (body: {
    groupId: number
    userId: number
    role: GroupRole
  }) =>
    (
      await api.patch<MessageResponse>(
        `${group(body.groupId)}/members/${body.userId}`,
        { role: body.role },
      )
    ).data,

  REMOVE_MEMBER: async (body: { groupId: number; userId: number }) =>
    (
      await api.delete<MessageResponse>(
        `${group(body.groupId)}/members/${body.userId}`,
      )
    ).data,

  INVITES: async (id: number) =>
    (await api.get<ActiveInvite[]>(`${group(id)}/invites`)).data,

  CREATE_INVITE: async (id: number) =>
    (await api.post<CreatedInvite>(`${group(id)}/invites`, {})).data,

  REVOKE_INVITE: async (body: { groupId: number; inviteId: number }) =>
    (
      await api.delete<MessageResponse>(
        `${group(body.groupId)}/invites/${body.inviteId}`,
      )
    ).data,

  PREVIEW_INVITE: async (token: string) =>
    (await api.get<InvitePreview>(`/v1/invites/${encodeURIComponent(token)}`))
      .data,

  ACCEPT_INVITE: async (token: string) =>
    (
      await api.post<JoinResult>(
        `/v1/invites/${encodeURIComponent(token)}/accept`,
        {},
      )
    ).data,
}

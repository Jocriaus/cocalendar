export type {
  GroupDetail,
  GroupSummary,
  Member,
} from '#/server/groups/groupService'
export type { ActiveInvite } from '#/server/groups/inviteService'
export type { GroupRole } from '#/server/permissions/catalogue'

export interface CreatedInvite {
  id: number
  url: string
  expiresAt: string
}

export interface InvitePreview {
  groupId: number
  groupName: string
  invitedBy: string
  memberCount: number
  alreadyMember: boolean
  full: boolean
}

export interface JoinResult {
  groupId: number
  alreadyMember: boolean
}

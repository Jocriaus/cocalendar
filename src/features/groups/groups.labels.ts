import type { GroupRole } from './groups.types'

export const ROLE_LABELS: Record<GroupRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
}

export const memberCountLabel = (count: number) =>
  count === 1 ? '1 member' : `${count} members`

// Mirrors MAX_MEMBERS on the server.
export const MAX_MEMBERS_LABEL = 50
